#include "sync.h"
#include "chatstore.h"

#include <QCoreApplication>
#include <QCryptographicHash>
#include <QDirIterator>
#include <QFile>
#include <QFileInfo>
#include <QJsonArray>
#include <QJsonDocument>
#include <QNetworkInformation>
#include <QNetworkReply>
#include <QRegularExpression>
#include <QSaveFile>
#include <QSet>
#include <QSettings>
#include <QUuid>
#include <functional>

static const QStringList localChatKeys = {QStringLiteral("messages"), QStringLiteral("session"), QStringLiteral("sessions"),
                                          QStringLiteral("seen"),     QStringLiteral("cwd"),     QStringLiteral("replying"),
                                          QStringLiteral("behind"),   QStringLiteral("known"),
                                          QStringLiteral("book"),     QStringLiteral("bookTitle"), QStringLiteral("pages")};
static const QStringList syncedSettings = {QStringLiteral("language"), QStringLiteral("guessFirst"), QStringLiteral("pronouns"),
                                           QStringLiteral("motion"),   QStringLiteral("interfaceLanguage"), QStringLiteral("dailyReviews")};
static const QStringList kindOrder = {QStringLiteral("subject"), QStringLiteral("file"), QStringLiteral("chat"),   QStringLiteral("message"), QStringLiteral("stroke"),
                                      QStringLiteral("typed"),   QStringLiteral("star"), QStringLiteral("memory"), QStringLiteral("setting"),
                                      QStringLiteral("card"),    QStringLiteral("review")};
static const QStringList scheduleKeys = {QStringLiteral("last"), QStringLiteral("due"),    QStringLiteral("stability"), QStringLiteral("difficulty"),
                                         QStringLiteral("reps"), QStringLiteral("lapses"), QStringLiteral("reviewed")};
static const QString figures = QStringLiteral("figures");
static const QStringList bookTypes = {QStringLiteral("*.pdf"), QStringLiteral("*.png"), QStringLiteral("*.jpg"),  QStringLiteral("*.jpeg"),
                                      QStringLiteral("*.gif"), QStringLiteral("*.webp"), QStringLiteral("*.txt"), QStringLiteral("*.md")};
static const QString gone = QStringLiteral("-");
static constexpr int perRequest = 1000;
static constexpr int booksPerSubject = 1000;
static constexpr qint64 largestBook = 300LL * 1024 * 1024;

static QString hashOf(const QByteArray &bytes)
{
    return QString::fromLatin1(QCryptographicHash::hash(bytes, QCryptographicHash::Sha1).toHex().left(20));
}

static QString hashOf(const QJsonObject &data)
{
    return hashOf(QJsonDocument(data).toJson(QJsonDocument::Compact));
}

static QJsonObject readJson(const QString &path)
{
    QFile file(path);
    return file.open(QIODevice::ReadOnly) ? QJsonDocument::fromJson(file.readAll()).object() : QJsonObject();
}

static QString readText(const QString &path)
{
    QFile file(path);
    return file.open(QIODevice::ReadOnly) ? QString::fromUtf8(file.readAll()) : QString();
}

static bool writeBytes(const QString &path, const QByteArray &bytes)
{
    QSaveFile file(path);
    if (!file.open(QIODevice::WriteOnly))
        return false;
    file.write(bytes);
    return file.commit();
}

static bool writeJson(const QString &path, const QJsonObject &json)
{
    return writeBytes(path, QJsonDocument(json).toJson(QJsonDocument::Compact));
}

static QString stampOf(const QFileInfo &info)
{
    return QStringLiteral("%1 %2").arg(info.lastModified().toMSecsSinceEpoch()).arg(info.size());
}

static QString starId(const QJsonObject &star)
{
    QString lesson = star[u"chat"].toString();
    if (lesson.isEmpty())
        lesson = star[u"sky"].toString().remove(QRegularExpression(QStringLiteral("^free:")));
    return hashOf((lesson + u'\n' + star[u"skill"].toString().simplified().toLower()).toUtf8());
}

static QJsonObject without(QJsonObject object, const QString &key)
{
    object.remove(key);
    return object;
}

static QJsonObject unscheduled(QJsonObject card)
{
    for (const QString &key : scheduleKeys)
        card.remove(key);
    return card;
}

static bool hidden(const QString &relative)
{
    const QStringList parts = relative.split(u'/');
    return std::any_of(parts.begin(), parts.end(), [](const QString &part) { return part.startsWith(u'.'); });
}

static bool safe(const QString &relative)
{
    return !relative.isEmpty() && QDir::cleanPath(relative) == relative && !QDir::isAbsolutePath(relative) && !relative.contains(u'\\')
        && !relative.contains(u':') && !relative.split(u'/').contains(QStringLiteral("..")) && !hidden(relative);
}

static QFileInfoList booksIn(const QDir &folder)
{
    QFileInfoList books;
    QDirIterator it(folder.path(), bookTypes, QDir::Files, QDirIterator::Subdirectories);
    while (it.hasNext() && books.size() < booksPerSubject) {
        const QFileInfo book = it.nextFileInfo();
        if (book.size() <= largestBook && !hidden(folder.relativeFilePath(book.filePath())))
            books.append(book);
    }
    return books;
}

static void sortByPos(QJsonArray &messages)
{
    QList<QJsonValue> list(messages.begin(), messages.end());
    std::stable_sort(list.begin(), list.end(), [](const QJsonValue &a, const QJsonValue &b) { return a[u"pos"].toDouble() < b[u"pos"].toDouble(); });
    messages = QJsonArray();
    for (const QJsonValue &message : std::as_const(list))
        messages.append(message);
}

Sync &Sync::instance()
{
    static Sync *sync = new Sync(QCoreApplication::instance());
    return *sync;
}

Sync::Sync(QObject *parent)
    : QObject(parent)
    , m_root(ChatStore::dataPath())
{
    m_tick.setInterval(60000);
    m_soon.setSingleShot(true);
    m_soon.setInterval(3000);
    connect(&m_tick, &QTimer::timeout, this, &Sync::run);
    connect(&m_soon, &QTimer::timeout, this, &Sync::run);
    if (QNetworkInformation::loadBackendByFeatures(QNetworkInformation::Feature::Metered)) {
        connect(QNetworkInformation::instance(), &QNetworkInformation::isMeteredChanged, this, [this] {
            emit booksChanged();
            transfer();
        });
    }
}

QVariantMap Sync::books() const
{
    const qsizetype moving = m_uploads.size() + (m_upload ? 1 : 0) + m_downloads.size();
    return {{QStringLiteral("up"), m_uploads.size() + (m_upload ? 1 : 0)},
            {QStringLiteral("down"), m_downloads.size()},
            {QStringLiteral("checking"), m_toHash.size() + (m_hashing.isEmpty() ? 0 : 1)},
            {QStringLiteral("full"), m_full},
            {QStringLiteral("paused"), moving > 0 && paused()}};
}

void Sync::allowMetered(bool on)
{
    m_allowMetered = on;
    emit booksChanged();
    transfer();
}

bool Sync::paused() const
{
    const QNetworkInformation *network = QNetworkInformation::instance();
    return !m_allowMetered && network && network->isMetered();
}

bool Sync::giveIds(QJsonObject &chat)
{
    QJsonArray messages = chat.value(u"messages").toArray();
    const QDateTime created = QDateTime::fromString(chat.value(u"created").toString(), Qt::ISODateWithMs);
    const double start = created.isValid() ? double(created.toMSecsSinceEpoch()) : 0;
    bool changed = false;
    double last = -1;
    for (qsizetype i = 0; i < messages.size(); ++i) {
        QJsonObject message = messages[i].toObject();
        if (message.value(u"id").toString().isEmpty()) {
            message[u"id"] = QUuid::createUuid().toString(QUuid::Id128);
            changed = true;
        }
        if (!message.contains(u"pos")) {
            message[u"pos"] = qMax(start + double(i), last + 1);
            changed = true;
        }
        last = message[u"pos"].toDouble();
        messages[i] = message;
    }
    if (changed)
        chat[u"messages"] = messages;
    return changed;
}

QString Sync::strokeKey(const QJsonObject &stroke)
{
    return hashOf(QJsonDocument(stroke[u"points"].toArray()).toJson(QJsonDocument::Compact));
}

void Sync::start(const QUrl &server, const QString &token, const QString &email)
{
    m_server = server;
    m_token = token;
    load();
    if (m_email != email) {
        m_email = email;
        m_cursor = 0;
        m_records.clear();
        m_files.clear();
    }
    if (m_cursor == 0 && m_records.isEmpty()) {
        m_fresh = true;
        backUp();
    }
    m_tick.start();
    run();
}

void Sync::forget()
{
    m_token.clear();
    m_tick.stop();
    m_soon.stop();
    for (QNetworkReply *reply : {m_reply.data(), m_upload.data(), m_download.data()}) {
        if (reply)
            reply->abort();
    }
    m_email.clear();
    m_cursor = 0;
    m_fresh = false;
    m_full = false;
    m_records.clear();
    m_files.clear();
    m_hashes.clear();
    m_uploaded.clear();
    m_downloads.clear();
    m_toHash.clear();
    m_uploads.clear();
    QFile::remove(m_root.filePath(QStringLiteral("sync/state.json")));
    emit booksChanged();
}

void Sync::poke()
{
    if (!m_token.isEmpty())
        m_soon.start();
}

void Sync::run()
{
    if (m_token.isEmpty())
        return;
    if (m_reply) {
        m_again = true;
        return;
    }
    m_soon.stop();
    QHash<QString, QString> stamps;
    QList<Change> changes = m_fresh ? QList<Change>() : scan(stamps);
    const bool rest = changes.size() > perRequest;
    if (rest) {
        changes.resize(perRequest);
        stamps.clear();
    }
    QJsonArray sent;
    for (const Change &change : std::as_const(changes)) {
        QJsonObject item{{"kind", change.kind}, {"id", change.id}, {"at", change.at}, {"deleted", change.deleted}};
        if (!change.deleted)
            item[u"data"] = change.data;
        sent.append(item);
    }
    QNetworkRequest request(m_server.resolved(QUrl(QStringLiteral("/v1/sync"))));
    request.setHeader(QNetworkRequest::ContentTypeHeader, QStringLiteral("application/json"));
    request.setRawHeader("Authorization", "Bearer " + m_token.toUtf8());
    request.setTransferTimeout(60000);
    QNetworkReply *reply = m_network.post(request, QJsonDocument(QJsonObject{{"since", m_cursor}, {"changes", sent}}).toJson(QJsonDocument::Compact));
    m_reply = reply;
    connect(reply, &QNetworkReply::finished, this, [this, reply, changes, stamps, rest] {
        reply->deleteLater();
        m_reply = nullptr;
        const int status = reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
        if (status == 401) {
            emit refused();
            return;
        }
        if (reply->error() != QNetworkReply::NoError || m_token.isEmpty())
            return;
        const QJsonObject answer = QJsonDocument::fromJson(reply->readAll()).object();
        const QJsonArray incoming = answer[u"changes"].toArray();
        const qint64 cursor = answer[u"cursor"].toInteger(m_cursor);
        const bool dirty = !changes.isEmpty() || !stamps.isEmpty() || !incoming.isEmpty() || cursor != m_cursor;
        for (const Change &change : changes)
            m_records.insert(change.kind + u'/' + change.id, {change.deleted ? gone : hashOf(change.data), change.chat});
        for (auto it = stamps.cbegin(); it != stamps.cend(); ++it)
            m_files.insert(it.key(), it.value());
        apply(incoming);
        m_cursor = cursor;
        const bool pulled = m_fresh && !answer[u"more"].toBool();
        if (pulled)
            m_fresh = false;
        if (dirty || pulled)
            store();
        const bool more = pulled || rest || answer[u"more"].toBool() || std::exchange(m_again, false);
        if (more) {
            QTimer::singleShot(0, this, &Sync::run);
            return;
        }
        emit synced(QDateTime::currentDateTimeUtc());
        transfer();
    });
    hashNext();
}

QList<Sync::Change> Sync::scan(QHash<QString, QString> &stamps)
{
    QList<Change> out;
    QSet<QString> offered;
    const auto offer = [&](const QString &kind, const QString &id, const QJsonObject &data, qint64 at, const QString &chat = {}) {
        const QString key = kind + u'/' + id;
        offered.insert(key);
        if (m_records.value(key).hash != hashOf(data))
            out.append({kind, id, at, false, data, chat});
    };
    const auto retire = [&](const QString &kind, const QString &chat, qint64 at) {
        const QString prefix = kind + u'/';
        for (auto it = m_records.cbegin(); it != m_records.cend(); ++it) {
            if (it->hash != gone && it->chat == chat && it.key().startsWith(prefix) && !offered.contains(it.key()))
                out.append({kind, it.key().mid(prefix.size()), at, true, {}, chat});
        }
    };
    const auto changed = [&](const QString &path, QFileInfo &info) {
        info = QFileInfo(path);
        if (!info.isFile() || m_files.value(path) == stampOf(info))
            return false;
        stamps.insert(path, stampOf(info));
        return true;
    };

    QFileInfo info;
    const QDir chats(m_root.filePath(QStringLiteral("chats")));
    for (const QString &name : chats.entryList({QStringLiteral("*.json")}, QDir::Files)) {
        const QString path = chats.filePath(name);
        if (!changed(path, info))
            continue;
        const QString id = name.section(u'.', 0, 0);
        const QString side = name.section(u'.', 1, -2);
        qint64 at = info.lastModified().toMSecsSinceEpoch();
        QJsonObject json = readJson(path);
        if (side.isEmpty()) {
            if (json.value(u"replying").toBool() || json.value(u"id").toString() != id) {
                stamps.remove(path);
                continue;
            }
            if (giveIds(json) && writeJson(path, json)) {
                info.refresh();
                stamps.insert(path, stampOf(info));
                at = info.lastModified().toMSecsSinceEpoch();
            }
            QJsonObject fields = json;
            for (const QString &key : localChatKeys)
                fields.remove(key);
            offer(QStringLiteral("chat"), id, fields, at);
            for (const QJsonValue &message : json.value(u"messages").toArray()) {
                QJsonObject body = message.toObject();
                const QString messageId = body.take(u"id").toString();
                offer(QStringLiteral("message"), messageId, {{"chat", id}, {"message", body}}, at, id);
            }
            retire(QStringLiteral("message"), id, at);
        } else if (side == QLatin1String("pad")) {
            for (const QJsonValue &stroke : json.value(u"strokes").toArray())
                offer(QStringLiteral("stroke"), id + u'/' + strokeKey(stroke.toObject()), {{"chat", id}, {"stroke", stroke}}, at, id);
            retire(QStringLiteral("stroke"), id, at);
        } else if (side == QLatin1String("typed")) {
            offer(QStringLiteral("typed"), id, json, at, id);
        } else {
            stamps.remove(path);
        }
    }

    if (changed(m_root.filePath(QStringLiteral("stars.json")), info)) {
        const qint64 at = info.lastModified().toMSecsSinceEpoch();
        for (const QJsonValue &star : readJson(info.filePath())[u"stars"].toArray())
            offer(QStringLiteral("star"), starId(star.toObject()), star.toObject(), at);
        retire(QStringLiteral("star"), {}, at);
    }

    if (changed(m_root.filePath(QStringLiteral("cards.json")), info)) {
        const qint64 at = info.lastModified().toMSecsSinceEpoch();
        for (const QJsonValue &card : readJson(info.filePath())[u"cards"].toArray()) {
            if (!card[u"start"].isUndefined())
                offer(QStringLiteral("card"), card[u"id"].toString(), unscheduled(card.toObject()), at);
        }
        retire(QStringLiteral("card"), {}, at);
    }

    if (changed(m_root.filePath(QStringLiteral("reviews.jsonl")), info)) {
        const QVariantList answers = ChatStore::reviewsIn(m_root);
        for (const QVariant &answer : answers) {
            const QJsonObject data = QJsonObject::fromVariantMap(answer.toMap());
            offer(QStringLiteral("review"), data[u"id"].toString(), data, QDateTime::fromString(data[u"at"].toString(), Qt::ISODateWithMs).toMSecsSinceEpoch());
        }
        retire(QStringLiteral("review"), {}, info.lastModified().toMSecsSinceEpoch());
    }

    const QJsonArray subjects = readJson(m_root.filePath(QStringLiteral("subjects.json")))[u"subjects"].toArray();
    if (changed(m_root.filePath(QStringLiteral("subjects.json")), info)) {
        const qint64 at = info.lastModified().toMSecsSinceEpoch();
        for (const QJsonValue &subject : subjects)
            offer(QStringLiteral("subject"), subject[u"id"].toString(), without(subject.toObject(), QStringLiteral("folder")), at);
        retire(QStringLiteral("subject"), {}, at);
    }

    if (changed(ChatStore::settingsPath(), info)) {
        const QSettings ini(info.filePath(), QSettings::IniFormat);
        for (const QString &key : syncedSettings) {
            if (ini.contains(key))
                offer(QStringLiteral("setting"), key, {{"value", ini.value(key).toString()}}, info.lastModified().toMSecsSinceEpoch());
        }
    }

    QList<std::pair<QString, QString>> notes{{QStringLiteral("free"), ChatStore::notesPath({})}};
    for (const QJsonValue &subject : subjects) {
        if (!subject[u"folder"].toString().isEmpty())
            notes.append({subject[u"id"].toString(), ChatStore::notesPath(subject[u"folder"].toString())});
    }
    for (const auto &[id, path] : std::as_const(notes)) {
        if (changed(path, info))
            offer(QStringLiteral("memory"), id, {{"text", readText(path)}}, info.lastModified().toMSecsSinceEpoch());
    }

    for (const Download &download : std::as_const(m_downloads))
        offered.insert(download.key);
    QJsonArray shelves = subjects;
    shelves.append(QJsonObject{{"id", figures}, {"folder", m_root.filePath(figures)}});
    for (const QJsonValue &subject : std::as_const(shelves)) {
        const QString id = subject[u"id"].toString();
        const QDir folder(subject[u"folder"].toString());
        if (subject[u"folder"].toString().isEmpty() || !folder.exists())
            continue;
        for (const QFileInfo &book : booksIn(folder)) {
            const QString relative = folder.relativeFilePath(book.filePath());
            const QString key = QStringLiteral("file/") + id + u'/' + relative;
            const auto [stamp, sha] = m_hashes.value(book.filePath());
            if (stamp != stampOf(book)) {
                offered.insert(key);
                if (m_hashing != book.filePath() && !m_toHash.contains(std::pair(book.filePath(), stampOf(book))))
                    m_toHash.append({book.filePath(), stampOf(book)});
                continue;
            }
            if (!m_uploaded.contains(sha)) {
                offered.insert(key);
                if (!m_full && std::none_of(m_uploads.begin(), m_uploads.end(), [&](const auto &queued) { return queued.second == sha; }))
                    m_uploads.append({book.filePath(), sha});
                continue;
            }
            offer(QStringLiteral("file"), id + u'/' + relative, {{"subject", id}, {"path", relative}, {"sha", sha}, {"size", book.size()}},
                  book.lastModified().toMSecsSinceEpoch(), id);
        }
        retire(QStringLiteral("file"), id, QDateTime::currentMSecsSinceEpoch());
    }
    return out;
}

void Sync::apply(const QJsonArray &changes)
{
    QHash<QString, QJsonObject> chats;
    QHash<QString, QJsonArray> pads;
    QSet<QString> typed;
    const QString starsPath = m_root.filePath(QStringLiteral("stars.json"));
    const QString subjectsPath = m_root.filePath(QStringLiteral("subjects.json"));
    QJsonArray stars = readJson(starsPath)[u"stars"].toArray();
    QJsonArray subjects = readJson(subjectsPath)[u"subjects"].toArray();
    const QString cardsPath = m_root.filePath(QStringLiteral("cards.json"));
    QJsonObject deck = readJson(cardsPath);
    QJsonArray cards = deck[u"cards"].toArray();
    QByteArray answers;
    bool cardsChanged = false;
    bool starsChanged = false;
    bool subjectsChanged = false;
    const QDir chatDir(m_root.filePath(QStringLiteral("chats")));

    const auto folderOf = [&](const QString &subject) {
        if (subject == figures)
            return m_root.filePath(figures);
        for (const QJsonValue &entry : std::as_const(subjects)) {
            if (entry[u"id"].toString() == subject)
                return entry[u"folder"].toString();
        }
        return QString();
    };
    const auto chatFor = [&](const QString &id) -> QJsonObject & {
        auto it = chats.find(id);
        if (it == chats.end()) {
            QJsonObject chat = readJson(chatDir.filePath(id + QStringLiteral(".json")));
            if (chat.isEmpty())
                chat = {{"id", id}, {"messages", QJsonArray()}, {"sessions", QJsonObject()}, {"seen", QJsonObject()}};
            giveIds(chat);
            it = chats.insert(id, chat);
        }
        return *it;
    };
    const auto padFor = [&](const QString &id) -> QJsonArray & {
        auto it = pads.find(id);
        if (it == pads.end())
            it = pads.insert(id, readJson(chatDir.filePath(id + QStringLiteral(".pad.json")))[u"strokes"].toArray());
        return *it;
    };
    const auto indexOf = [](const QJsonArray &list, const std::function<bool(const QJsonValue &)> &test) {
        for (qsizetype i = 0; i < list.size(); ++i) {
            if (test(list[i]))
                return i;
        }
        return qsizetype(-1);
    };

    for (const QString &kind : kindOrder) {
        for (const QJsonValue &value : changes) {
            if (value[u"kind"].toString() != kind)
                continue;
            const QString id = value[u"id"].toString();
            const bool deleted = value[u"deleted"].toBool();
            const QJsonObject data = value[u"data"].toObject();
            const QString key = kind + u'/' + id;
            const Record known = m_records.value(key);
            const QString hash = deleted ? gone : hashOf(data);
            if (known.hash == hash)
                continue;
            QString owner = kind == QLatin1String("message")                                    ? (deleted ? known.chat : data[u"chat"].toString())
                          : kind == QLatin1String("stroke") || kind == QLatin1String("file") ? id.section(u'/', 0, 0)
                          : kind == QLatin1String("typed")                                    ? id
                                                                                              : QString();
            m_records.insert(key, {hash, owner});

            if (kind == QLatin1String("subject")) {
                const qsizetype at = indexOf(subjects, [&](const QJsonValue &entry) { return entry[u"id"].toString() == id; });
                if (deleted) {
                    if (at >= 0)
                        subjects.removeAt(at);
                } else {
                    QJsonObject entry = data;
                    QString folder = at >= 0 ? subjects[at][u"folder"].toString() : QString();
                    if (folder.isEmpty()) {
                        folder = ChatStore::folderFor(data[u"name"].toString());
                        QDir().mkpath(folder);
                    }
                    entry[u"folder"] = folder;
                    if (at >= 0 && !entry.contains(u"finished") && subjects[at][u"finished"].isObject())
                        entry[u"finished"] = subjects[at][u"finished"];
                    if (at >= 0)
                        subjects[at] = entry;
                    else
                        subjects.append(entry);
                }
                subjectsChanged = true;
            } else if (kind == QLatin1String("file")) {
                const QString relative = id.section(u'/', 1);
                const QString folder = folderOf(owner);
                if (folder.isEmpty() || !safe(relative))
                    continue;
                const QString target = QDir(folder).filePath(relative);
                m_downloads.removeIf([&](const Download &download) { return download.target == target; });
                if (deleted) {
                    if (QFile::exists(target))
                        QFile::moveToTrash(target);
                    m_hashes.remove(target);
                } else if (m_hashes.value(target).second != data[u"sha"].toString() || !QFile::exists(target)) {
                    m_downloads.append({data[u"sha"].toString(), target, key});
                }
            } else if (kind == QLatin1String("chat")) {
                if (deleted)
                    continue;
                QJsonObject &chat = chatFor(id);
                for (const QString &field : chat.keys()) {
                    if (!localChatKeys.contains(field))
                        chat.remove(field);
                }
                for (auto it = data.begin(); it != data.end(); ++it)
                    chat.insert(it.key(), it.value());
            } else if (kind == QLatin1String("message")) {
                if (owner.isEmpty())
                    continue;
                QJsonObject &chat = chatFor(owner);
                QJsonArray messages = chat.value(u"messages").toArray();
                const qsizetype at = indexOf(messages, [&](const QJsonValue &message) { return message[u"id"].toString() == id; });
                QJsonObject message = data[u"message"].toObject();
                message[u"id"] = id;
                if (deleted && at >= 0)
                    messages.removeAt(at);
                else if (!deleted && at >= 0)
                    messages[at] = message;
                else if (!deleted)
                    messages.append(message);
                chat[u"messages"] = messages;
            } else if (kind == QLatin1String("stroke")) {
                QJsonArray &strokes = padFor(owner);
                const QString stroke = id.section(u'/', 1);
                const qsizetype at = indexOf(strokes, [&](const QJsonValue &entry) { return strokeKey(entry.toObject()) == stroke; });
                if (deleted && at >= 0)
                    strokes.removeAt(at);
                else if (!deleted && at < 0)
                    strokes.append(data[u"stroke"]);
            } else if (kind == QLatin1String("typed")) {
                const QString path = chatDir.filePath(id + QStringLiteral(".typed.json"));
                if (deleted ? QFile::remove(path) : writeJson(path, data))
                    typed.insert(id);
            } else if (kind == QLatin1String("star")) {
                const qsizetype at = indexOf(stars, [&](const QJsonValue &star) { return starId(star.toObject()) == id; });
                if (deleted && at >= 0)
                    stars.removeAt(at);
                else if (!deleted && at >= 0)
                    stars[at] = data;
                else if (!deleted)
                    stars.append(data);
                starsChanged = true;
            } else if (kind == QLatin1String("card")) {
                const qsizetype at = indexOf(cards, [&](const QJsonValue &card) { return card[u"id"].toString() == id; });
                QJsonObject card = data;
                for (const QString &field : scheduleKeys) {
                    if (at >= 0 && cards[at].toObject().contains(field))
                        card[field] = cards[at][field];
                }
                if (deleted && at >= 0)
                    cards.removeAt(at);
                else if (!deleted && at >= 0)
                    cards[at] = card;
                else if (!deleted)
                    cards.append(card);
                cardsChanged = true;
            } else if (kind == QLatin1String("review")) {
                answers += QJsonDocument(deleted ? QJsonObject{{"undo", id}} : data).toJson(QJsonDocument::Compact) + '\n';
            } else if (kind == QLatin1String("memory")) {
                const QString folder = id == QLatin1String("free") ? QString() : folderOf(id);
                if (deleted || (id != QLatin1String("free") && folder.isEmpty()))
                    continue;
                const QString path = ChatStore::notesPath(folder);
                const QString mine = readText(path).trimmed();
                QString text = data[u"text"].toString();
                if (m_fresh && !mine.isEmpty() && !text.contains(mine))
                    text = text.trimmed() + QStringLiteral("\n\n") + mine + u'\n';
                QDir().mkpath(QFileInfo(path).absolutePath());
                writeBytes(path, text.toUtf8());
            } else if (kind == QLatin1String("setting") && !deleted) {
                const QString value = data[u"value"].toString();
                QSettings(ChatStore::settingsPath(), QSettings::IniFormat).setValue(id, value);
                emit settingArrived(id, value);
            }
        }
    }

    if (subjectsChanged)
        writeJson(subjectsPath, {{"subjects", subjects}});
    if (starsChanged)
        writeJson(starsPath, {{"stars", stars}});
    if (cardsChanged) {
        deck[u"cards"] = cards;
        writeJson(cardsPath, deck);
    }
    if (QFile log(m_root.filePath(QStringLiteral("reviews.jsonl"))); !answers.isEmpty() && log.open(QIODevice::Append))
        log.write(answers);
    QStringList chatIds;
    for (auto it = chats.begin(); it != chats.end(); ++it) {
        QJsonObject &chat = *it;
        QJsonArray messages = chat.value(u"messages").toArray();
        sortByPos(messages);
        chat[u"messages"] = messages;
        if (chat.value(u"cwd").toString().isEmpty()) {
            const QString folder = folderOf(chat.value(u"subject").toString());
            chat[u"cwd"] = folder.isEmpty() ? m_root.filePath(QStringLiteral("free")) : folder;
        }
        if (writeJson(chatDir.filePath(it.key() + QStringLiteral(".json")), chat))
            chatIds.append(it.key());
    }
    QStringList padIds;
    for (auto it = pads.cbegin(); it != pads.cend(); ++it) {
        if (writeJson(chatDir.filePath(it.key() + QStringLiteral(".pad.json")), {{"strokes", it.value()}}))
            padIds.append(it.key());
    }
    for (const QString &id : std::as_const(typed)) {
        if (!padIds.contains(id))
            padIds.append(id);
    }
    QVariantMap what;
    if (!chatIds.isEmpty())
        what.insert(QStringLiteral("chats"), chatIds);
    if (!padIds.isEmpty())
        what.insert(QStringLiteral("pads"), padIds);
    if (starsChanged)
        what.insert(QStringLiteral("stars"), true);
    if (cardsChanged || !answers.isEmpty())
        what.insert(QStringLiteral("cards"), true);
    if (subjectsChanged)
        what.insert(QStringLiteral("subjects"), true);
    if (!what.isEmpty())
        emit arrived(what);
}

void Sync::load()
{
    const QJsonObject state = readJson(m_root.filePath(QStringLiteral("sync/state.json")));
    m_email = state[u"email"].toString();
    // Older versions skipped the kinds they didn't know but moved the cursor past them.
    m_cursor = state[u"kinds"].toInt() == kindOrder.size() ? state[u"cursor"].toInteger() : 0;
    m_fresh = state[u"fresh"].toBool();
    m_hashes.clear();
    m_uploaded.clear();
    m_downloads.clear();
    const QJsonObject hashes = state[u"hashes"].toObject();
    for (auto it = hashes.begin(); it != hashes.end(); ++it)
        m_hashes.insert(it.key(), {it.value()[0].toString(), it.value()[1].toString()});
    for (const QJsonValue &sha : state[u"uploaded"].toArray())
        m_uploaded.insert(sha.toString());
    for (const QJsonValue &download : state[u"downloads"].toArray())
        m_downloads.append({download[0].toString(), download[1].toString(), download[2].toString()});
    m_records.clear();
    m_files.clear();
    const QJsonObject records = state[u"records"].toObject();
    for (auto it = records.begin(); it != records.end(); ++it) {
        const QJsonArray record = it.value().toArray();
        m_records.insert(it.key(), {record[0].toString(), record[1].toString()});
    }
    const QJsonObject files = state[u"files"].toObject();
    for (auto it = files.begin(); it != files.end(); ++it)
        m_files.insert(it.key(), it.value().toString());
}

void Sync::store() const
{
    QJsonObject records;
    for (auto it = m_records.cbegin(); it != m_records.cend(); ++it)
        records.insert(it.key(), QJsonArray{it->hash, it->chat});
    QJsonObject files;
    for (auto it = m_files.cbegin(); it != m_files.cend(); ++it)
        files.insert(it.key(), it.value());
    QJsonObject hashes;
    for (auto it = m_hashes.cbegin(); it != m_hashes.cend(); ++it)
        hashes.insert(it.key(), QJsonArray{it->first, it->second});
    QJsonArray downloads;
    for (const Download &download : m_downloads)
        downloads.append(QJsonArray{download.sha, download.target, download.key});
    m_root.mkpath(QStringLiteral("sync"));
    writeJson(m_root.filePath(QStringLiteral("sync/state.json")), {{"email", m_email},   {"cursor", m_cursor},
                                                                   {"kinds", kindOrder.size()},
                                                                   {"fresh", m_fresh},   {"records", records},
                                                                   {"files", files},     {"hashes", hashes},
                                                                   {"uploaded", QJsonArray::fromStringList(QStringList(m_uploaded.begin(), m_uploaded.end()))},
                                                                   {"downloads", downloads}});
}

void Sync::backUp() const
{
    const QDir backup(m_root.filePath(QStringLiteral("backup/") + QDateTime::currentDateTimeUtc().toString(QStringLiteral("yyyyMMdd-HHmmss"))));
    backup.mkpath(QStringLiteral("chats"));
    backup.mkpath(QStringLiteral("memory"));
    const QDir chats(m_root.filePath(QStringLiteral("chats")));
    for (const QString &name : chats.entryList(QDir::Files))
        QFile::copy(chats.filePath(name), backup.filePath(QStringLiteral("chats/") + name));
    for (const QString &name : {QStringLiteral("stars.json"), QStringLiteral("cards.json"), QStringLiteral("reviews.jsonl"), QStringLiteral("subjects.json"), QStringLiteral("settings.ini"), QStringLiteral("memory.md")})
        QFile::copy(m_root.filePath(name), backup.filePath(name));
    for (const QJsonValue &subject : readJson(m_root.filePath(QStringLiteral("subjects.json")))[u"subjects"].toArray()) {
        if (!subject[u"folder"].toString().isEmpty())
            QFile::copy(ChatStore::notesPath(subject[u"folder"].toString()), backup.filePath(QStringLiteral("memory/") + subject[u"id"].toString() + QStringLiteral(".md")));
    }
}

void Sync::hashNext()
{
    if (!m_hashing.isEmpty() || m_toHash.isEmpty())
        return;
    const auto [path, stamp] = m_toHash.takeFirst();
    m_hashing = path;
    m_pool.start([this, path, stamp] {
        QFile file(path);
        QCryptographicHash hash(QCryptographicHash::Sha256);
        const QString sha = file.open(QIODevice::ReadOnly) && hash.addData(&file) ? QString::fromLatin1(hash.result().toHex()) : QString();
        QMetaObject::invokeMethod(this, [this, path, stamp, sha] {
            m_hashing.clear();
            if (!sha.isEmpty())
                m_hashes.insert(path, {stamp, sha});
            if (m_toHash.isEmpty())
                poke();
            hashNext();
        });
    });
}

QNetworkRequest Sync::blobRequest(const QString &sha) const
{
    QNetworkRequest request(m_server.resolved(QUrl(QStringLiteral("/v1/blobs/") + sha)));
    request.setRawHeader("Authorization", "Bearer " + m_token.toUtf8());
    request.setTransferTimeout(60000);
    return request;
}

void Sync::transfer()
{
    emit booksChanged();
    if (m_token.isEmpty() || paused())
        return;
    if (!m_upload && !m_uploads.isEmpty())
        upload();
    if (!m_download && !m_downloads.isEmpty())
        download();
}

void Sync::upload()
{
    const auto [path, sha] = m_uploads.takeFirst();
    QNetworkReply *head = m_network.head(blobRequest(sha));
    m_upload = head;
    connect(head, &QNetworkReply::finished, this, [this, head, path, sha] {
        head->deleteLater();
        m_upload = nullptr;
        emit booksChanged();
        const int status = head->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
        if (status == 401)
            return emit refused();
        if (status == 200) {
            m_uploaded.insert(sha);
            store();
            poke();
            return transfer();
        }
        auto *file = new QFile(path);
        if (status != 404 || !file->open(QIODevice::ReadOnly)) {
            delete file;
            return;
        }
        QNetworkRequest request = blobRequest(sha);
        request.setHeader(QNetworkRequest::ContentLengthHeader, file->size());
        QNetworkReply *put = m_network.put(request, file);
        file->setParent(put);
        m_upload = put;
        connect(put, &QNetworkReply::finished, this, [this, put, sha] {
            put->deleteLater();
            m_upload = nullptr;
            emit booksChanged();
            const int status = put->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
            if (status == 200) {
                m_uploaded.insert(sha);
                store();
                poke();
            } else if (status == 413) {
                m_full = true;
                m_uploads.clear();
                return;
            } else if (status == 0) {
                return;
            }
            transfer();
        });
    });
}

void Sync::download()
{
    const Download next = m_downloads.first();
    for (auto it = m_hashes.cbegin(); it != m_hashes.cend(); ++it) {
        if (it->second == next.sha && it.key() != next.target && QFileInfo(it.key()).isFile() && stampOf(QFileInfo(it.key())) == it->first) {
            QDir().mkpath(QFileInfo(next.target).absolutePath());
            if (QFile::exists(next.target))
                QFile::moveToTrash(next.target);
            if (QFile::copy(it.key(), next.target)) {
                m_hashes.insert(next.target, {stampOf(QFileInfo(next.target)), next.sha});
                m_downloads.removeIf([&](const Download &download) { return download.target == next.target; });
                store();
                return transfer();
            }
        }
    }
    const QFileInfo target(next.target);
    QDir().mkpath(target.absolutePath());
    const QString part = target.dir().filePath(u'.' + target.fileName() + QStringLiteral(".skyra-part"));
    QNetworkReply *get = m_network.get(blobRequest(next.sha));
    m_download = get;
    auto *file = new QFile(part, get);
    file->open(QIODevice::WriteOnly | QIODevice::Truncate);
    auto hash = std::make_shared<QCryptographicHash>(QCryptographicHash::Sha256);
    connect(get, &QNetworkReply::readyRead, file, [get, file, hash] {
        const QByteArray bytes = get->readAll();
        hash->addData(bytes);
        file->write(bytes);
    });
    connect(get, &QNetworkReply::finished, this, [this, get, file, hash, next, part] {
        get->deleteLater();
        m_download = nullptr;
        emit booksChanged();
        const QByteArray rest = get->readAll();
        hash->addData(rest);
        file->write(rest);
        file->close();
        const int status = get->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
        const bool whole = status == 200 && QString::fromLatin1(hash->result().toHex()) == next.sha;
        if (whole) {
            if (QFile::exists(next.target))
                QFile::moveToTrash(next.target);
            QFile::rename(part, next.target);
            m_hashes.insert(next.target, {stampOf(QFileInfo(next.target)), next.sha});
            m_uploaded.insert(next.sha);
        } else {
            QFile::remove(part);
        }
        if (status == 401)
            return emit refused();
        if (whole || status == 404)
            m_downloads.removeIf([&](const Download &download) { return download.target == next.target && download.sha == next.sha; });
        store();
        if (whole || status == 404)
            transfer();
    });
}

