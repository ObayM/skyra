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
    Q_PROPERTY(QString status READ status NOTIFY statusChanged)
    Q_PROPERTY(QString name READ name NOTIFY nameChanged)
    Q_PROPERTY(QVariantMap profile READ profile WRITE setProfile NOTIFY profileChanged)

public:
    explicit Agent(QObject *parent = nullptr);
    ~Agent() override;

    QString status() const;
    QString name() const;
    QVariantMap profile() const;
    void setProfile(const QVariantMap &profile);

    Q_INVOKABLE void open(const QString &chat, const QString &cwd, const QString &resume, const QVariantMap &book);
    Q_INVOKABLE void close(const QString &chat);
    Q_INVOKABLE void send(const QString &chat, const QString &text);
    Q_INVOKABLE void checkWork(const QString &chat, const QString &text, const QString &image, int lines);
    Q_INVOKABLE void checkTyped(const QString &chat, const QString &text, const QString &typed, int lines);
    Q_INVOKABLE void stop(const QString &chat);
    Q_INVOKABLE void check();
    Q_INVOKABLE void signIn();

signals:
    void statusChanged();
    void nameChanged();
    void profileChanged();
    void ready(const QString &chat, const QString &session);
    void reading(const QString &chat, int page);
    void placed(const QString &chat, int page, const QString &topic);
    void delta(const QString &chat, const QString &text);
    void drawing(const QString &chat);
    void sceneShown(const QString &chat, const QString &scene, const QString &title);
    void exercisePosed(const QString &chat, const QString &pose);
    void padMarked(const QString &chat, int wrong);
    void done(const QString &chat, const QString &session);
    void failed(const QString &chat, const QString &kind, const QString &resetsAt);

private:
    struct Session
    {
        QString cwd;
        QString resume;
        QVariantMap book;
    };

    void start();
    void ask(const QString &chat, const QJsonObject &message);
    void exited();
    void readLines();
    void handle(const QJsonObject &message);
    void remember(const QString &chat, const QString &session);
    void writeOpen(const QString &chat);
    void shut(const QString &chat);
    void reopenAll();
    void settle(const QString &chat);
    void write(const QJsonObject &message);
    void setStatus(const QString &status);
    void setName(const QString &name);

    QProcess m_process;
    QString m_status = QStringLiteral("checking");
    QString m_name;
    QHash<QString, Session> m_sessions;
    QSet<QString> m_replying;
    QSet<QString> m_stale;
    QSet<QString> m_closed;
    QSet<QString> m_closing;
    QVariantMap m_profile;
    QString m_greeted;
    bool m_restarted = false;
};
