#pragma once

#include <QDateTime>
#include <QDir>
#include <QHash>
#include <QJsonObject>
#include <QNetworkAccessManager>
#include <QPointer>
#include <QSet>
#include <QThreadPool>
#include <QTimer>
#include <QUrl>
#include <QVariant>

class QNetworkReply;

class Sync : public QObject
{
    Q_OBJECT

public:
    static Sync &instance();
    static bool giveIds(QJsonObject &chat);
    static QString strokeKey(const QJsonObject &stroke);

    void start(const QUrl &server, const QString &token, const QString &email);
    void forget();
    void poke();
    QVariantMap books() const;
    void allowMetered(bool on);

signals:
    void booksChanged();
    void synced(const QDateTime &at);
    void refused();
    void arrived(const QVariantMap &what);
    void settingArrived(const QString &key, const QVariant &value);

private:
    struct Record
    {
        QString hash;
        QString chat;
    };
    struct Change
    {
        QString kind;
        QString id;
        qint64 at;
        bool deleted;
        QJsonObject data;
        QString chat;
    };
    struct Download
    {
        QString sha;
        QString target;
        QString key;
    };

    explicit Sync(QObject *parent);
    void run();
    QList<Change> scan(QHash<QString, QString> &stamps);
    void apply(const QJsonArray &changes);
    void hashNext();
    void transfer();
    void upload();
    void download();
    QNetworkRequest blobRequest(const QString &sha) const;
    void load();
    void store() const;
    void backUp() const;
    bool paused() const;

    QDir m_root;
    QUrl m_server;
    QString m_token;
    QString m_email;
    qint64 m_cursor = 0;
    QHash<QString, Record> m_records;
    QHash<QString, QString> m_files;
    QVariantMap m_arrived;
    QHash<QString, std::pair<QString, QString>> m_hashes;
    QSet<QString> m_uploaded;
    QList<Download> m_downloads;
    QList<std::pair<QString, QString>> m_toHash;
    QList<std::pair<QString, QString>> m_uploads;
    QString m_hashing;
    bool m_full = false;
    bool m_allowMetered = false;
    QPointer<QNetworkReply> m_reply;
    QPointer<QNetworkReply> m_upload;
    QPointer<QNetworkReply> m_download;
    bool m_again = false;
    bool m_fresh = false;
    QTimer m_tick;
    QTimer m_soon;
    QNetworkAccessManager m_network;
    QThreadPool m_pool;
};
