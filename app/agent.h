#pragma once

#include <QHash>
#include <QJsonObject>
#include <QProcess>
#include <QQmlEngine>
#include <QSet>

class Agent : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON

public:
    explicit Agent(QObject *parent = nullptr);
    ~Agent() override;

    Q_INVOKABLE void open(const QString &chat, const QString &cwd, const QString &resume);
    Q_INVOKABLE void send(const QString &chat, const QString &text);
    Q_INVOKABLE void stop(const QString &chat);

signals:
    void ready(const QString &chat, const QString &session);
    void delta(const QString &chat, const QString &text);
    void done(const QString &chat, const QString &session);
    void failed(const QString &chat, const QString &kind, const QString &resetsAt);

private:
    struct Session
    {
        QString cwd;
        QString resume;
    };

    void start();
    void exited();
    void readLines();
    void handle(const QJsonObject &message);
    void remember(const QString &chat, const QString &session);
    void writeOpen(const QString &chat);
    void write(const QJsonObject &message);

    QProcess m_process;
    QHash<QString, Session> m_sessions;
    QSet<QString> m_replying;
    bool m_restarted = false;
};
