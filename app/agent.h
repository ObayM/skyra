#pragma once

#include <QElapsedTimer>
#include <QFile>
#include <QHash>
#include <QJsonArray>
#include <QJsonObject>
#include <QProcess>
#include <QQmlEngine>
#include <QSet>

class Agent : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON
    Q_PROPERTY(QVariantMap agents READ agents NOTIFY agentsChanged)
    Q_PROPERTY(QVariantMap profile READ profile WRITE setProfile NOTIFY profileChanged)

public:
    explicit Agent(QObject *parent = nullptr);
    ~Agent() override;

    QVariantMap agents() const;
    QVariantMap profile() const;
    void setProfile(const QVariantMap &profile);

    Q_INVOKABLE void open(const QString &chat, const QString &cwd, const QString &resume, const QVariantMap &subject, const QVariantMap &choice);
    Q_INVOKABLE void choose(const QString &chat, const QVariantMap &choice, const QString &resume);
    Q_INVOKABLE void plan(const QString &chat, const QVariantMap &plan);
    Q_INVOKABLE void lesson(const QString &chat, const QVariantMap &lesson);
    Q_INVOKABLE void close(const QString &chat);
    Q_INVOKABLE void send(const QString &chat, const QString &text);
    Q_INVOKABLE void steer(const QString &chat, const QString &id, const QString &text);
    Q_INVOKABLE void checkWork(const QString &chat, const QString &text, const QString &image, int lines);
    Q_INVOKABLE void sendPhoto(const QString &chat, const QString &text, const QUrl &photo, bool working);
    Q_INVOKABLE void checkTyped(const QString &chat, const QString &text, const QString &typed, int lines);
    Q_INVOKABLE void stop(const QString &chat);
    Q_INVOKABLE void title(const QString &chat, const QString &text, const QVariantMap &choice);
    Q_INVOKABLE void check(const QString &provider = {});
    Q_INVOKABLE void look();
    Q_INVOKABLE void signIn(const QString &provider);
    Q_INVOKABLE QVariantMap apiSetup() const;
    Q_INVOKABLE void setApi(const QString &preset, const QString &baseUrl, const QString &key);
    Q_INVOKABLE void mathly(const QVariantMap &message);
    Q_INVOKABLE void phone(const QVariantMap &message);
    Q_INVOKABLE void syllabus(const QString &subject, const QString &folder, const QVariantMap &choice);

signals:
    void agentsChanged();
    void agentReady(const QString &provider);
    void profileChanged();
    void ready(const QString &chat, const QString &session);
    void reading(const QString &chat, int page);
    void placed(const QString &chat, int page, const QString &topic);
    void languageSet(const QString &chat, const QString &language);
    void delta(const QString &chat, const QString &text);
    void steered(const QString &chat, const QString &id);
    void drawing(const QString &chat);
    void sceneShown(const QString &chat, const QString &scene, const QString &title);
    void exercisePosed(const QString &chat, const QString &pose);
    void padMarked(const QString &chat, int wrong);
    void photoMarked(const QString &chat, const QVariantList &box);
    void planned(const QString &chat, const QVariantMap &plan);
    void suggested(const QString &chat, const QString &title, const QString &mathly);
    void cardsProposed(const QString &chat, const QVariantList &cards);
    void cardRewritten(const QString &chat, const QVariantList &cards);
    void examMarked(const QString &chat, const QVariantMap &mark);
    void examDone(const QString &chat, const QVariantMap &result);
    void done(const QString &chat, const QString &session);
    void failed(const QString &chat, const QString &kind, const QString &resetsAt);
    void titled(const QString &chat, const QString &title);
    void fieldGuessed(const QString &chat, const QString &field);
    void mathlyAnswered(const QVariantMap &answer);
    void phoneAnswered(const QVariantMap &answer);
    void syllabusAnswered(const QVariantMap &answer);

private:
    struct Session
    {
        QString cwd;
        QString resume;
        QVariantMap subject;
        QVariantMap choice;
        QVariantMap plan;
        QVariantMap lesson;
    };

    bool start();
    void ask(const QString &chat, QJsonObject message);
    void exited();
    void readLines();
    void handle(const QJsonObject &message);
    void remember(const QString &chat, const QString &session);
    void keepExam(const QString &chat, const QJsonObject &event);
    void writeOpen(const QString &chat);
    void shut(const QString &chat);
    void reopenAll();
    void reopen(const QString &provider);
    void greet(const QJsonArray &entries);
    void list(const QString &provider, const QJsonArray &models);
    void settle(const QString &chat);
    void write(const QJsonObject &message);
    void note(const QByteArray &text);
    void setStatus(const QString &provider, const QString &status);

    QProcess m_process;
    QVariantMap m_agents;
    QHash<QString, Session> m_sessions;
    QSet<QString> m_replying;
    QSet<QString> m_stale;
    QSet<QString> m_closed;
    QSet<QString> m_closing;
    QVariantMap m_profile;
    QHash<QString, QString> m_greeted;
    QFile m_log;
    QElapsedTimer m_running;
    int m_restarts = 0;
};
