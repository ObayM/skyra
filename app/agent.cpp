#include "agent.h"

#include <QDir>
#include <QJsonDocument>
#include <QStandardPaths>

static QString bunPath()
{
    const QString bun = QStandardPaths::findExecutable(QStringLiteral("bun"));
    return bun.isEmpty() ? QStandardPaths::findExecutable(QStringLiteral("bun"), {QDir::homePath() + "/.bun/bin"}) : bun;
}

static QString helperScript()
{
    const bool fake = qEnvironmentVariable("SKYRA_FAKE") == QLatin1String("1");
    return QStringLiteral(SKYRA_HELPER_DIR "/src/") + (fake ? "fake.ts" : "main.ts");
}

Agent::Agent(QObject *parent)
    : QObject(parent)
{
    m_process.setProcessChannelMode(QProcess::ForwardedErrorChannel);
    m_process.setWorkingDirectory(QStringLiteral(SKYRA_HELPER_DIR));
    connect(&m_process, &QProcess::readyReadStandardOutput, this, &Agent::readLines);
    connect(&m_process, &QProcess::finished, this, &Agent::exited);
    connect(&m_process, &QProcess::errorOccurred, this, [this](QProcess::ProcessError error) {
        if (error == QProcess::FailedToStart)
            exited();
    });
    start();
}

Agent::~Agent()
{
    disconnect(&m_process, nullptr, this, nullptr);
    m_process.closeWriteChannel();
    if (m_process.waitForFinished(1000))
        return;
    m_process.kill();
    m_process.waitForFinished();
}

void Agent::open(const QString &chat, const QString &cwd, const QString &resume)
{
    m_sessions.insert(chat, {cwd, resume});
    writeOpen(chat);
}

void Agent::send(const QString &chat, const QString &text)
{
    m_replying.insert(chat);
    if (m_process.state() == QProcess::NotRunning)
        start();
    write({{"type", "send"}, {"chat", chat}, {"text", text}});
}

void Agent::stop(const QString &chat)
{
    write({{"type", "stop"}, {"chat", chat}});
}

void Agent::start()
{
    m_process.start(bunPath(), {helperScript()});
    for (auto it = m_sessions.cbegin(); it != m_sessions.cend(); ++it)
        writeOpen(it.key());
}

void Agent::exited()
{
    for (const QString &chat : std::exchange(m_replying, {}))
        emit failed(chat, QStringLiteral("unknown"), {});
    if (m_restarted)
        return;
    m_restarted = true;
    start();
}

void Agent::readLines()
{
    while (m_process.canReadLine())
        handle(QJsonDocument::fromJson(m_process.readLine()).object());
}

void Agent::handle(const QJsonObject &message)
{
    const QString type = message["type"].toString();
    const QString chat = message["chat"].toString();
    const QString session = message["session"].toString();

    if (type == QLatin1String("ready")) {
        remember(chat, session);
        emit ready(chat, session);
    } else if (type == QLatin1String("text")) {
        emit delta(chat, message["delta"].toString());
    } else if (type == QLatin1String("done")) {
        remember(chat, session);
        m_replying.remove(chat);
        emit done(chat, session);
    } else if (type == QLatin1String("error")) {
        m_replying.remove(chat);
        emit failed(chat, message["kind"].toString(), message["resetsAt"].toString());
    }
}

void Agent::remember(const QString &chat, const QString &session)
{
    if (auto it = m_sessions.find(chat); it != m_sessions.end() && !session.isEmpty())
        it->resume = session;
}

void Agent::writeOpen(const QString &chat)
{
    const Session &session = m_sessions[chat];
    QJsonObject message{{"type", "open"}, {"chat", chat}, {"cwd", session.cwd}, {"model", "sonnet"}};
    if (!session.resume.isEmpty())
        message["resume"] = session.resume;
    write(message);
}

void Agent::write(const QJsonObject &message)
{
    if (m_process.state() != QProcess::NotRunning)
        m_process.write(QJsonDocument(message).toJson(QJsonDocument::Compact) + '\n');
}
