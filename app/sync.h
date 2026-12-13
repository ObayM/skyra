#pragma once

#include <QDateTime>
#include <QDir>
#include <QHash>
#include <QJsonObject>
#include <QNetworkAccessManager>
#include <QPointer>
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

signals:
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

    explicit Sync(QObject *parent);
    void run();
    QList<Change> scan(QHash<QString, QString> &stamps) const;
    void apply(const QJsonArray &changes);
    void load();
    void store() const;
    void backUp() const;

    QDir m_root;
    QUrl m_server;
    QString m_token;
    QString m_email;
    qint64 m_cursor = 0;
    QHash<QString, Record> m_records;
    QHash<QString, QString> m_files;
    QVariantMap m_arrived;
    QPointer<QNetworkReply> m_reply;
    bool m_again = false;
    bool m_fresh = false;
    QTimer m_tick;
    QTimer m_soon;
    QNetworkAccessManager m_network;
};
