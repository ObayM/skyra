#include "chatstore.h"

#include <QDateTime>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QRegularExpression>
#include <QSaveFile>
#include <QStandardPaths>
#include <QUuid>

static QString dataRoot()
{
    const QString custom = qEnvironmentVariable("SKYRA_DATA");
    return custom.isEmpty() ? QStandardPaths::writableLocation(QStandardPaths::AppDataLocation) : custom;
}

ChatStore::ChatStore(QObject *parent)
    : QObject(parent)
    , m_root(dataRoot())
    , m_chats(m_root.filePath(QStringLiteral("chats")))
{
    m_root.mkpath(QStringLiteral("chats"));
    m_root.mkpath(QStringLiteral("free"));
    adoptBookChats();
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

static QString freshId()
{
    return QUuid::createUuid().toString(QUuid::Id128);
}

QString ChatStore::newId() const
{
    return freshId();
}

static QVariantMap examOf(const QVariantMap &chat)
{
    QVariantMap exam = chat["exam"].toMap();
    if (exam.isEmpty())
        return {};
    int marked = 0;
    for (const QVariant &message : chat["messages"].toList()) {
        const QVariantMap entry = message.toMap();
        if (entry["role"].toString() == QLatin1String("mark"))
            ++marked;
        else if (entry["role"].toString() == QLatin1String("exam_done"))
            exam["done"] = entry;
    }
    exam["marked"] = marked;
    return exam;
}

static QVariantMap header(const QVariantMap &chat)
{
    return {{"chatId", chat["id"]}, {"title", chat["title"]}, {"created", chat["created"]}, {"updated", chat["updated"]},
            {"subject", chat["subject"].toString()}, {"page", chat["page"].toInt()}, {"topic", chat["topic"].toString()},
            {"provider", chat.value("provider", QStringLiteral("claude")).toString()},
            {"unseen", chat["unseen"].toBool()}, {"pinned", chat["pinned"].toBool()}, {"archived", chat["archived"].toBool()},
            {"named", chat["named"].toBool()}, {"plan", chat["plan"]}, {"language", chat["language"].toString()},
            {"mathly", chat.contains(QStringLiteral("mathly"))}, {"exam", examOf(chat)}};
}

QVariantList ChatStore::list()
{
    if (!m_scanned) {
        m_scanned = true;
        for (const QString &name : m_chats.entryList({QStringLiteral("*.json")}, QDir::Files)) {
            if (name.chopped(5).contains(u'.'))
                continue;
            const QVariantMap chat = load(name.chopped(5));
            if (!chat.isEmpty())
                m_headers.insert(chat["id"].toString(), header(chat));
        }
    }
    QVariantList chats(m_headers.cbegin(), m_headers.cend());
    std::sort(chats.begin(), chats.end(), [](const QVariant &a, const QVariant &b) {
        return a.toMap()["updated"].toString() > b.toMap()["updated"].toString();
    });
    return chats;
}

QVariantMap ChatStore::load(const QString &id) const
{
    QFile file(m_chats.filePath(id + ".json"));
    if (!file.open(QIODevice::ReadOnly))
        return {};
    return QJsonDocument::fromJson(file.readAll()).object().toVariantMap();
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

void ChatStore::save(const QVariantMap &chat)
{
    QSaveFile file(m_chats.filePath(chat["id"].toString() + ".json"));
    if (!file.open(QIODevice::WriteOnly))
        return;
    QVariantMap fields = chat;
    const QVariantList messages = fields.take(QStringLiteral("messages")).toList();
    QJsonObject json = QJsonObject::fromVariantMap(fields);
    json[u"messages"] = stored(messages);
    file.write(QJsonDocument(json).toJson(QJsonDocument::Compact));
    if (file.commit())
        m_headers.insert(chat["id"].toString(), header(chat));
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
    file.commit();
}

QString ChatStore::loadPad(const QString &id) const
{
    return readSidecar(id + ".pad.json");
}

void ChatStore::savePad(const QString &id, const QString &json) const
{
    writeSidecar(id + ".pad.json", json);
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
    return folder.isEmpty() ? m_root.filePath(QStringLiteral("memory.md")) : QDir(folder).filePath(QStringLiteral(".skyra/memory.md"));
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
    file.commit();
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
    file.commit();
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
