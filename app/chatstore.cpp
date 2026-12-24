#include "chatstore.h"
#include "sync.h"

#include <QBuffer>
#include <QClipboard>
#include <QCryptographicHash>
#include <QDateTime>
#include <QGuiApplication>
#include <QImageReader>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QMimeData>
#include <QRegularExpression>
#include <QSaveFile>
#include <QStandardPaths>
#include <QUuid>

static QString dataRoot()
{
    const QString custom = qEnvironmentVariable("SKYRA_DATA");
    return custom.isEmpty() ? QStandardPaths::writableLocation(QStandardPaths::AppDataLocation) : custom;
}

static QJsonObject readJson(const QString &path)
{
    QFile file(path);
    return file.open(QIODevice::ReadOnly) ? QJsonDocument::fromJson(file.readAll()).object() : QJsonObject();
}

static QVariantMap examOf(const QJsonObject &chat)
{
    const QJsonValue raw = chat.value(u"exam");
    if (!raw.isObject())
        return {};
    QVariantMap exam = raw.toObject().toVariantMap();
    if (exam.isEmpty())
        return {};
    int marked = 0;
    const QJsonArray messages = chat.value(u"messages").toArray();
    for (const QJsonValue &message : messages) {
        const QJsonObject entry = message.toObject();
        const QString role = entry.value(u"role").toString();
        if (role == QLatin1String("mark"))
            ++marked;
        else if (role == QLatin1String("exam_done"))
            exam[QStringLiteral("done")] = entry.toVariantMap();
    }
    exam[QStringLiteral("marked")] = marked;
    return exam;
}

static QVariantMap header(const QJsonObject &chat)
{
    return {{"chatId", chat.value(u"id").toVariant()}, {"title", chat.value(u"title").toVariant()},
            {"created", chat.value(u"created").toVariant()}, {"updated", chat.value(u"updated").toVariant()},
            {"subject", chat.value(u"subject").toString()}, {"lesson", chat.value(u"lesson").toString()},
            {"page", chat.value(u"page").toInt()}, {"topic", chat.value(u"topic").toString()},
            {"provider", chat.contains(u"provider") ? chat.value(u"provider").toString() : QStringLiteral("claude")},
            {"unseen", chat.value(u"unseen").toBool()}, {"pinned", chat.value(u"pinned").toBool()},
            {"archived", chat.value(u"archived").toBool()}, {"named", chat.value(u"named").toBool()},
            {"plan", chat.value(u"plan").toVariant()}, {"language", chat.value(u"language").toString()},
            {"mathly", chat.contains(u"mathly")}, {"exam", examOf(chat)}};
}

ChatStore::ChatStore(QObject *parent)
    : QObject(parent)
    , m_root(dataRoot())
    , m_chats(m_root.filePath(QStringLiteral("chats")))
    , m_cardChats(m_root.filePath(QStringLiteral("card-chats")))
{
    m_root.mkpath(QStringLiteral("chats"));
    m_root.mkpath(QStringLiteral("free"));
    adoptBookChats();
    connect(&Sync::instance(), &Sync::settingArrived, this, &ChatStore::settingArrived);
    connect(&Sync::instance(), &Sync::arrived, this, [this](const QVariantMap &what) {
        if (m_scanned) {
            for (const QString &id : what.value(QStringLiteral("chats")).toStringList()) {
                const QJsonObject chat = readJson(m_chats.filePath(id + QStringLiteral(".json")));
                if (!chat.isEmpty())
                    m_headers.insert(id, header(chat));
            }
        }
        emit arrived(what);
    });
}

QString ChatStore::freeDir() const
{
    return m_root.filePath(QStringLiteral("free"));
}

QUrl ChatStore::settingsFile() const
{
    return QUrl::fromLocalFile(settingsPath());
}

QUrl ChatStore::figures() const
{
    return QUrl::fromLocalFile(m_root.filePath(QStringLiteral("figures")));
}

QString ChatStore::settingsPath()
{
    return QDir(dataRoot()).filePath(QStringLiteral("settings.ini"));
}

QString ChatStore::dataPath()
{
    return dataRoot();
}

static QString freshId()
{
    return QUuid::createUuid().toString(QUuid::Id128);
}

QString ChatStore::newId() const
{
    return freshId();
}

QVariantList ChatStore::list()
{
    if (!m_scanned) {
        m_scanned = true;
        for (const QString &name : m_chats.entryList({QStringLiteral("*.json")}, QDir::Files)) {
            if (name.chopped(5).contains(u'.'))
                continue;
            const QJsonObject chat = readJson(m_chats.filePath(name));
            if (!chat.isEmpty())
                m_headers.insert(chat.value(u"id").toString(), header(chat));
        }
    }
    QList<const QVariantMap *> ordered;
    ordered.reserve(m_headers.size());
    for (auto it = m_headers.cbegin(); it != m_headers.cend(); ++it)
        ordered.append(&it.value());
    std::sort(ordered.begin(), ordered.end(), [](const QVariantMap *a, const QVariantMap *b) {
        return a->value(QStringLiteral("updated")).toString() > b->value(QStringLiteral("updated")).toString();
    });
    QVariantList chats;
    chats.reserve(ordered.size());
    for (const QVariantMap *item : ordered)
        chats.append(*item);
    return chats;
}

static bool writeJson(const QString &path, const QJsonObject &json)
{
    QSaveFile file(path);
    if (!file.open(QIODevice::WriteOnly))
        return false;
    file.write(QJsonDocument(json).toJson(QJsonDocument::Compact));
    return file.commit();
}

static QSet<QString> idsOf(const QJsonArray &messages)
{
    QSet<QString> ids;
    for (const QJsonValue &message : messages)
        ids.insert(message[u"id"].toString());
    return ids;
}

static bool besideCard(const QString &id)
{
    return id.startsWith(u"card-");
}

QString ChatStore::chatPath(const QString &id) const
{
    return (besideCard(id) ? m_cardChats : m_chats).filePath(id + ".json");
}

QVariantMap ChatStore::load(const QString &id) const
{
    const QString path = chatPath(id);
    QJsonObject chat = readJson(path);
    if (Sync::giveIds(chat))
        writeJson(path, chat);
    return chat.toVariantMap();
}

QVariantMap ChatStore::open(const QString &id)
{
    const QVariantMap chat = load(id);
    m_known.insert(id, idsOf(QJsonArray::fromVariantList(chat["messages"].toList())));
    return chat;
}

static QJsonArray stored(const QVariantList &messages)
{
    QJsonArray out;
    for (const QVariant &message : messages) {
        QJsonObject json = QJsonObject::fromVariantMap(message.toMap());
        for (const QString &key : {QStringLiteral("scene"), QStringLiteral("pose"), QStringLiteral("progress")}) {
            if (const QJsonValue raw = json.value(key); raw.isString())
                json[key] = QJsonDocument::fromJson(raw.toString().toUtf8()).object();
        }
        out.append(json);
    }
    return out;
}

static QJsonArray merged(QJsonArray mine, const QJsonArray &file, const QSet<QString> &known)
{
    QHash<QString, double> placed;
    for (const QJsonValue &message : file)
        placed.insert(message[u"id"].toString(), message[u"pos"].toDouble());
    const double now = double(QDateTime::currentMSecsSinceEpoch());
    double last = -1;
    QSet<QString> kept;
    for (qsizetype i = 0; i < mine.size(); ++i) {
        QJsonObject message = mine[i].toObject();
        if (message.value(u"id").toString().isEmpty())
            message[u"id"] = freshId();
        const QString id = message.value(u"id").toString();
        const double pos = placed.contains(id) ? placed[id] : message.contains(u"pos") ? message.value(u"pos").toDouble() : qMax(now, last + 1);
        message[u"pos"] = pos;
        last = pos;
        kept.insert(id);
        mine[i] = message;
    }
    QList<QJsonValue> all(mine.begin(), mine.end());
    for (const QJsonValue &message : file) {
        const QString id = message[u"id"].toString();
        if (!kept.contains(id) && !known.contains(id))
            all.append(message);
    }
    std::stable_sort(all.begin(), all.end(), [](const QJsonValue &a, const QJsonValue &b) { return a[u"pos"].toDouble() < b[u"pos"].toDouble(); });
    QJsonArray out;
    for (const QJsonValue &message : std::as_const(all))
        out.append(message);
    return out;
}

void ChatStore::save(const QVariantMap &chat)
{
    const QString id = chat["id"].toString();
    const QString path = chatPath(id);
    if (besideCard(id))
        m_root.mkpath(QStringLiteral("card-chats"));
    QVariantMap fields = chat;
    const QJsonArray mine = stored(fields.take(QStringLiteral("messages")).toList());
    QJsonObject json = QJsonObject::fromVariantMap(fields);
    json[u"messages"] = merged(mine, readJson(path)[u"messages"].toArray(), m_known.value(id));
    if (!writeJson(path, json))
        return;
    m_known.insert(id, idsOf(mine));
    if (besideCard(id))
        return;
    m_headers.insert(id, header(json));
    Sync::instance().poke();
}

void ChatStore::touch(const QString &id, const QString &updated)
{
    if (const auto it = m_headers.find(id); it != m_headers.end())
        (*it)[QStringLiteral("updated")] = updated;
}

QString ChatStore::readSidecar(const QString &name) const
{
    QFile file(m_chats.filePath(name));
    return file.open(QIODevice::ReadOnly) ? QString::fromUtf8(file.readAll()) : QStringLiteral("{}");
}

void ChatStore::writeSidecar(const QString &name, const QString &json) const
{
    QSaveFile file(m_chats.filePath(name));
    if (!file.open(QIODevice::WriteOnly))
        return;
    file.write(json.toUtf8());
    if (file.commit())
        Sync::instance().poke();
}

static QSet<QString> strokesOf(const QJsonArray &strokes)
{
    QSet<QString> keys;
    for (const QJsonValue &stroke : strokes)
        keys.insert(Sync::strokeKey(stroke.toObject()));
    return keys;
}

QString ChatStore::loadPad(const QString &id)
{
    const QString json = readSidecar(id + ".pad.json");
    m_knownStrokes.insert(id, strokesOf(QJsonDocument::fromJson(json.toUtf8()).object()[u"strokes"].toArray()));
    return json;
}

void ChatStore::savePad(const QString &id, const QString &json)
{
    QJsonObject pad = QJsonDocument::fromJson(json.toUtf8()).object();
    QJsonArray strokes = pad.value(u"strokes").toArray();
    const QSet<QString> mine = strokesOf(strokes);
    const QSet<QString> known = m_knownStrokes.value(id);
    for (const QJsonValue &stroke : readJson(m_chats.filePath(id + ".pad.json"))[u"strokes"].toArray()) {
        const QString key = Sync::strokeKey(stroke.toObject());
        if (!mine.contains(key) && !known.contains(key))
            strokes.append(stroke);
    }
    pad[u"strokes"] = strokes;
    m_knownStrokes.insert(id, mine);
    writeSidecar(id + ".pad.json", QString::fromUtf8(QJsonDocument(pad).toJson(QJsonDocument::Compact)));
}

QString ChatStore::loadTyped(const QString &id) const
{
    return readSidecar(id + ".typed.json");
}

void ChatStore::saveTyped(const QString &id, const QString &json) const
{
    writeSidecar(id + ".typed.json", json);
}

QString ChatStore::padImage(const QString &id) const
{
    return m_chats.filePath(id + ".pad.png");
}

QVariantList ChatStore::loadStars() const
{
    QFile file(m_root.filePath(QStringLiteral("stars.json")));
    if (!file.open(QIODevice::ReadOnly))
        return {};
    return QJsonDocument::fromJson(file.readAll()).object()["stars"].toArray().toVariantList();
}

QString ChatStore::notesFile(const QString &folder) const
{
    return notesPath(folder);
}

QString ChatStore::notesPath(const QString &folder)
{
    return folder.isEmpty() ? QDir(dataRoot()).filePath(QStringLiteral("memory.md")) : QDir(folder).filePath(QStringLiteral(".skyra/memory.md"));
}

QUrl ChatStore::ensureFile(const QString &path) const
{
    const QFileInfo info(path);
    if (!info.exists() && !(QDir(info.absolutePath()).exists() || QDir().mkdir(info.absolutePath())))
        return {};
    QFile file(path);
    if (!file.open(QIODevice::Append))
        return {};
    return QUrl::fromLocalFile(info.absoluteFilePath());
}

QUrl ChatStore::urlOf(const QString &path) const
{
    return QUrl::fromLocalFile(path);
}

QString ChatStore::localPath(const QUrl &url) const
{
    return url.toLocalFile();
}

QString ChatStore::label(const QString &path) const
{
    const QString home = QDir::homePath();
    if (path == home)
        return QStringLiteral("~");
    if (path.startsWith(home + u'/'))
        return u'~' + path.mid(home.size());
    return path;
}

QString ChatStore::subjectFolder(const QString &name) const
{
    return folderFor(name);
}

QString ChatStore::folderFor(const QString &name)
{
    QString clean = QString(name).replace(QRegularExpression(QStringLiteral("[\\\\/:*?\"<>|]")), QStringLiteral("-")).trimmed();
    while (clean.startsWith(u'.'))
        clean.remove(0, 1);
    clean = clean.trimmed();
    return clean.isEmpty() ? QString() : QDir::home().filePath(QStringLiteral("Skyra/") + clean);
}

bool ChatStore::makeFolder(const QString &path) const
{
    return !path.isEmpty() && QDir().mkpath(path);
}

bool ChatStore::holdsHome(const QString &folder) const
{
    const QString real = QFileInfo(folder).canonicalFilePath();
    if (real.isEmpty())
        return false;
    return (QDir::home().canonicalPath() + u'/').startsWith(real.endsWith(u'/') ? real : real + u'/');
}

static QString freeName(const QDir &dir, const QFileInfo &file)
{
    const QString suffix = file.suffix().isEmpty() ? QString() : u'.' + file.suffix();
    QString name = file.fileName();
    for (int n = 2; dir.exists(name); ++n)
        name = QStringLiteral("%1 (%2)%3").arg(file.completeBaseName()).arg(n).arg(suffix);
    return name;
}

QStringList ChatStore::copyInto(const QList<QUrl> &urls, const QString &folder) const
{
    const QDir target(folder);
    QStringList copied;
    for (const QUrl &url : urls) {
        const QFileInfo source(url.toLocalFile());
        if (!source.isFile() || source.canonicalPath() == target.canonicalPath())
            continue;
        const QString name = freeName(target, source);
        if (QFile::copy(source.absoluteFilePath(), target.filePath(name)))
            copied.append(name);
    }
    return copied;
}

void ChatStore::saveStars(const QVariantList &stars) const
{
    QSaveFile file(m_root.filePath(QStringLiteral("stars.json")));
    if (!file.open(QIODevice::WriteOnly))
        return;
    file.write(QJsonDocument(QJsonObject{{"stars", QJsonArray::fromVariantList(stars)}}).toJson());
    if (file.commit())
        Sync::instance().poke();
}

QVariantMap ChatStore::loadCards() const
{
    QFile file(m_root.filePath(QStringLiteral("cards.json")));
    if (!file.open(QIODevice::ReadOnly))
        return {};
    return QJsonDocument::fromJson(file.readAll()).object().toVariantMap();
}

void ChatStore::saveCards(const QString &json) const
{
    const QJsonDocument cards = QJsonDocument::fromJson(json.toUtf8());
    QSaveFile file(m_root.filePath(QStringLiteral("cards.json")));
    if (cards.isObject() && file.open(QIODevice::WriteOnly)) {
        file.write(cards.toJson());
        file.commit();
        Sync::instance().poke();
    }
}

QVariantList ChatStore::loadReviews() const
{
    return reviewsIn(m_root);
}

QVariantList ChatStore::reviewsIn(const QDir &root)
{
    QFile file(root.filePath(QStringLiteral("reviews.jsonl")));
    if (!file.open(QIODevice::ReadOnly))
        return {};
    QList<QJsonObject> lines;
    QSet<QString> seen;
    while (!file.atEnd()) {
        const QJsonObject line = QJsonDocument::fromJson(file.readLine()).object();
        if (const QString undone = line[u"undo"].toString(); !undone.isEmpty())
            seen.insert(undone);
        else if (!line.isEmpty())
            lines.append(line);
    }
    QVariantList answers;
    for (const QJsonObject &line : std::as_const(lines)) {
        const QString id = line[u"id"].toString();
        if (seen.contains(id))
            continue;
        seen.insert(id);
        answers.append(line.toVariantMap());
    }
    return answers;
}

void ChatStore::appendReview(const QVariantMap &line) const
{
    QFile file(m_root.filePath(QStringLiteral("reviews.jsonl")));
    if (file.open(QIODevice::Append))
        file.write(QJsonDocument(QJsonObject::fromVariantMap(line)).toJson(QJsonDocument::Compact) + '\n');
    Sync::instance().poke();
}

bool ChatStore::pictureCopied() const
{
    return QGuiApplication::clipboard()->mimeData()->hasImage();
}

QString ChatStore::pastePicture() const
{
    return keep(QGuiApplication::clipboard()->image());
}

QString ChatStore::keepPicture(const QUrl &url) const
{
    QImageReader reader(url.toLocalFile());
    reader.setAutoTransform(true);
    return keep(reader.read());
}

QString ChatStore::keep(const QImage &picture) const
{
    if (picture.isNull())
        return {};
    const int side = 1600;
    const bool big = picture.width() > side || picture.height() > side;
    QByteArray png;
    QBuffer buffer(&png);
    buffer.open(QIODevice::WriteOnly);
    (big ? picture.scaled(side, side, Qt::KeepAspectRatio, Qt::SmoothTransformation) : picture).save(&buffer, "PNG");
    const QString name = QString::fromLatin1(QCryptographicHash::hash(png, QCryptographicHash::Sha256).toHex().first(16)) + QStringLiteral(".png");
    m_root.mkpath(QStringLiteral("figures"));
    QSaveFile file(m_root.filePath(QStringLiteral("figures/") + name));
    if (!file.open(QIODevice::WriteOnly))
        return {};
    file.write(png);
    return file.commit() ? name : QString();
}

QVariantList ChatStore::loadSubjects() const
{
    QFile file(m_root.filePath(QStringLiteral("subjects.json")));
    if (!file.open(QIODevice::ReadOnly))
        return {};
    return QJsonDocument::fromJson(file.readAll()).object()["subjects"].toArray().toVariantList();
}

void ChatStore::saveSubjects(const QVariantList &subjects) const
{
    QSaveFile file(m_root.filePath(QStringLiteral("subjects.json")));
    if (!file.open(QIODevice::WriteOnly))
        return;
    file.write(QJsonDocument(QJsonObject{{"subjects", QJsonArray::fromVariantList(subjects)}}).toJson());
    if (file.commit())
        Sync::instance().poke();
}

static QString subjectFor(QVariantList &subjects, const QString &folder)
{
    for (const QVariant &subject : std::as_const(subjects)) {
        if (subject.toMap()["folder"].toString() == folder)
            return subject.toMap()["id"].toString();
    }
    const QString id = freshId();
    subjects.append(QVariantMap{{"id", id}, {"name", QFileInfo(folder).fileName()}, {"folder", folder},
                                {"created", QDateTime::currentDateTimeUtc().toString(Qt::ISODateWithMs)}});
    return id;
}

static QString nearestNotes(const QString &folder, const QString &fallback)
{
    for (QDir dir(folder); dir.cdUp();) {
        const QString notes = dir.filePath(QStringLiteral(".skyra/memory.md"));
        if (QFile::exists(notes))
            return notes;
    }
    return QFile::exists(fallback) ? fallback : QString();
}

void ChatStore::carryNotes(const QVariantList &subjects) const
{
    for (const QVariant &subject : subjects) {
        const QString folder = subject.toMap()["folder"].toString();
        const QString notes = notesFile(folder);
        const QString source = QFile::exists(notes) ? QString() : nearestNotes(folder, notesFile({}));
        if (!source.isEmpty() && QDir().mkpath(QFileInfo(notes).absolutePath()))
            QFile::copy(source, notes);
    }
}

void ChatStore::adoptBookChats()
{
    if (m_root.exists(QStringLiteral("subjects.json")))
        return;
    QVariantList subjects;
    QHash<QString, QJsonObject> adopted;
    for (const QString &name : m_chats.entryList({QStringLiteral("*.json")}, QDir::Files)) {
        if (name.chopped(5).contains(u'.'))
            continue;
        QFile file(m_chats.filePath(name));
        if (!file.open(QIODevice::ReadOnly))
            continue;
        QJsonObject chat = QJsonDocument::fromJson(file.readAll()).object();
        const QString book = chat["book"].toString();
        if (book.isEmpty() || chat.contains(u"subject"))
            continue;
        chat[u"subject"] = subjectFor(subjects, QFileInfo(book).absolutePath());
        adopted.insert(name, chat);
    }
    for (auto it = adopted.cbegin(); it != adopted.cend(); ++it) {
        QSaveFile file(m_chats.filePath(it.key()));
        if (file.open(QIODevice::WriteOnly)) {
            file.write(QJsonDocument(it.value()).toJson(QJsonDocument::Compact));
            file.commit();
        }
    }
    carryNotes(subjects);
    saveSubjects(subjects);
}
