#include "chatstore.h"

#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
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
}

QString ChatStore::freeDir() const
{
    return m_root.filePath(QStringLiteral("free"));
}

QUrl ChatStore::settingsFile() const
{
    return QUrl::fromLocalFile(m_root.filePath(QStringLiteral("settings.ini")));
}

QString ChatStore::newId() const
{
    return QUuid::createUuid().toString(QUuid::Id128);
}

QVariantList ChatStore::list() const
{
    QVariantList chats;
    for (const QString &name : m_chats.entryList({QStringLiteral("*.json")}, QDir::Files)) {
        if (name.chopped(5).contains(u'.'))
            continue;
        const QVariantMap chat = load(name.chopped(5));
        if (!chat.isEmpty())
            chats.append(QVariantMap{{"chatId", chat["id"]}, {"title", chat["title"]}, {"updated", chat["updated"]},
                                     {"book", chat["book"].toString()}, {"bookTitle", chat["bookTitle"].toString()},
                                     {"page", chat["page"].toInt()}, {"topic", chat["topic"].toString()}});
    }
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

void ChatStore::save(const QVariantMap &chat) const
{
    QSaveFile file(m_chats.filePath(chat["id"].toString() + ".json"));
    if (!file.open(QIODevice::WriteOnly))
        return;
    file.write(QJsonDocument(QJsonObject::fromVariantMap(chat)).toJson());
    file.commit();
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

void ChatStore::saveStars(const QVariantList &stars) const
{
    QSaveFile file(m_root.filePath(QStringLiteral("stars.json")));
    if (!file.open(QIODevice::WriteOnly))
        return;
    file.write(QJsonDocument(QJsonObject{{"stars", QJsonArray::fromVariantList(stars)}}).toJson());
    file.commit();
}
