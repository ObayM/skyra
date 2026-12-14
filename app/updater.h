#pragma once

#include <QNetworkAccessManager>
#include <QQmlEngine>
#include <QTimer>
#include <QUrl>

class Updater : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON
    Q_PROPERTY(QString state READ state NOTIFY changed)
    Q_PROPERTY(QString version READ version NOTIFY changed)

public:
    explicit Updater(QObject *parent = nullptr);

    QString state() const;
    QString version() const;

    Q_INVOKABLE void download();
    Q_INVOKABLE void restart();

signals:
    void changed();

private:
    void check();
    void settle(const QString &state);
    bool place(const QString &part);

    QNetworkAccessManager m_network;
    QTimer m_timer;
    QString m_state = QStringLiteral("idle");
    QString m_version;
    QUrl m_asset;
    QByteArray m_digest;
    QString m_file;
};
