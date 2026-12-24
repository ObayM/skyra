#pragma once

#include <QDir>
#include <QImage>
#include <QQmlEngine>
#include <QSet>
#include <QUrl>
#include <QVariant>

class ChatStore : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON
    Q_PROPERTY(QString freeDir READ freeDir CONSTANT)
    Q_PROPERTY(QUrl settingsFile READ settingsFile CONSTANT)
    Q_PROPERTY(QUrl figures READ figures CONSTANT)

public:
    explicit ChatStore(QObject *parent = nullptr);

    QString freeDir() const;
    QUrl settingsFile() const;
    QUrl figures() const;
    static QString settingsPath();
    static QString dataPath();
    static QString notesPath(const QString &folder);
    static QVariantList reviewsIn(const QDir &root);
    static QString folderFor(const QString &name);

    Q_INVOKABLE QString newId() const;
    Q_INVOKABLE QVariantList list();
    Q_INVOKABLE QVariantMap load(const QString &id) const;
    Q_INVOKABLE QVariantMap open(const QString &id);
    Q_INVOKABLE void save(const QVariantMap &chat);
    Q_INVOKABLE void touch(const QString &id, const QString &updated);
    Q_INVOKABLE QString loadPad(const QString &id);
    Q_INVOKABLE void savePad(const QString &id, const QString &json);
    Q_INVOKABLE QString loadTyped(const QString &id) const;
    Q_INVOKABLE void saveTyped(const QString &id, const QString &json) const;
    Q_INVOKABLE QString padImage(const QString &id) const;
    Q_INVOKABLE QVariantList loadStars() const;
    Q_INVOKABLE void saveStars(const QVariantList &stars) const;
    Q_INVOKABLE QVariantMap loadCards() const;
    Q_INVOKABLE void saveCards(const QString &json) const;
    Q_INVOKABLE QVariantList loadReviews() const;
    Q_INVOKABLE void appendReview(const QVariantMap &line) const;
    Q_INVOKABLE bool pictureCopied() const;
    Q_INVOKABLE QString pastePicture() const;
    Q_INVOKABLE QString keepPicture(const QUrl &url) const;
    Q_INVOKABLE QVariantList loadSubjects() const;
    Q_INVOKABLE void saveSubjects(const QVariantList &subjects) const;
    Q_INVOKABLE QString notesFile(const QString &folder) const;
    Q_INVOKABLE QUrl ensureFile(const QString &path) const;
    Q_INVOKABLE QUrl urlOf(const QString &path) const;
    Q_INVOKABLE QString localPath(const QUrl &url) const;
    Q_INVOKABLE QString label(const QString &path) const;
    Q_INVOKABLE QString subjectFolder(const QString &name) const;
    Q_INVOKABLE bool makeFolder(const QString &path) const;
    Q_INVOKABLE bool holdsHome(const QString &folder) const;
    Q_INVOKABLE QStringList copyInto(const QList<QUrl> &urls, const QString &folder) const;

signals:
    void arrived(const QVariantMap &what);
    void settingArrived(const QString &key, const QVariant &value);

private:
    void adoptBookChats();
    void carryNotes(const QVariantList &subjects) const;
    QString keep(const QImage &picture) const;
    QString chatPath(const QString &id) const;
    QString readSidecar(const QString &name) const;
    void writeSidecar(const QString &name, const QString &json) const;

    QDir m_root;
    QDir m_chats;
    QDir m_cardChats;
    QHash<QString, QVariantMap> m_headers;
    QHash<QString, QSet<QString>> m_known;
    QHash<QString, QSet<QString>> m_knownStrokes;
    bool m_scanned = false;
};
