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

static QString displayName(const QString &provider)
{
    if (provider == QLatin1String("codex"))
        return QStringLiteral("Codex");
    if (provider == QLatin1String("agy"))
        return QStringLiteral("Gemini");
    return QStringLiteral("Claude");
}

Agent::Agent(QObject *parent)
    : QObject(parent)
    , m_name(displayName(qEnvironmentVariable("SKYRA_PROVIDER")))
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

QString Agent::status() const
{
    return m_status;
}

QString Agent::name() const
{
    return m_name;
}

QVariantMap Agent::profile() const
{
    return m_profile;
}

void Agent::setProfile(const QVariantMap &profile)
{
    if (profile == m_profile)
        return;
    m_profile = profile;
    emit profileChanged();
    reopenAll();
}

void Agent::reopenAll()
{
    for (auto it = m_sessions.cbegin(); it != m_sessions.cend(); ++it) {
        if (m_closed.contains(it.key()))
            continue;
        if (m_replying.contains(it.key()))
            m_stale.insert(it.key());
        else
            writeOpen(it.key());
    }
}

void Agent::settle(const QString &chat)
{
    if (m_closing.remove(chat))
        shut(chat);
    else if (m_stale.remove(chat))
        writeOpen(chat);
}

void Agent::open(const QString &chat, const QString &cwd, const QString &resume, const QVariantMap &book)
{
    m_closing.remove(chat);
    if (m_sessions.contains(chat) && !m_closed.contains(chat))
        return;
    m_closed.remove(chat);
    m_sessions.insert(chat, {cwd, resume, book});
    if (!start())
        writeOpen(chat);
}

void Agent::close(const QString &chat)
{
    if (!m_sessions.contains(chat) || m_closed.contains(chat))
        return;
    if (m_replying.contains(chat))
        m_closing.insert(chat);
    else
        shut(chat);
}

void Agent::shut(const QString &chat)
{
    m_closed.insert(chat);
    m_stale.remove(chat);
    write({{"type", "close"}, {"chat", chat}});
}

void Agent::send(const QString &chat, const QString &text)
{
    ask(chat, {{"type", "send"}, {"chat", chat}, {"text", text}});
}

void Agent::checkWork(const QString &chat, const QString &text, const QString &image, int lines)
{
    ask(chat, {{"type", "check_pad"}, {"chat", chat}, {"text", text}, {"image", image}, {"lines", lines}});
}

void Agent::checkTyped(const QString &chat, const QString &text, const QString &typed, int lines)
{
    ask(chat, {{"type", "check_pad"}, {"chat", chat}, {"text", text}, {"typed", typed}, {"lines", lines}});
}

void Agent::ask(const QString &chat, const QJsonObject &message)
{
    m_replying.insert(chat);
    m_closing.remove(chat);
    start();
    if (m_closed.remove(chat))
        writeOpen(chat);
    write(message);
}

void Agent::stop(const QString &chat)
{
    write({{"type", "stop"}, {"chat", chat}});
}

void Agent::check()
{
    setStatus(QStringLiteral("checking"));
    if (!start())
        write({{"type", "check"}});
}

void Agent::signIn()
{
    setStatus(QStringLiteral("checking"));
    start();
    write({{"type", "signin"}});
}

bool Agent::start()
{
    if (m_process.state() != QProcess::NotRunning)
        return false;
    m_stale.clear();
    m_process.start(bunPath(), {helperScript()});
    for (auto it = m_sessions.cbegin(); it != m_sessions.cend(); ++it) {
        if (!m_closed.contains(it.key()))
            writeOpen(it.key());
    }
    return true;
}

void Agent::exited()
{
    m_closed.unite(std::exchange(m_closing, {}));
    const QSet<QString> replying = std::exchange(m_replying, {});
    if (!m_restarted) {
        m_restarted = true;
        start();
    }
    for (const QString &chat : replying) {
        emit failed(chat, QStringLiteral("unknown"), {});
        emit done(chat, {});
    }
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

    if (type == QLatin1String("hello")) {
        const QString provider = message["provider"].toString();
        const QJsonValue path = provider.isEmpty() ? message["claude"] : message["path"];
        const QString status = path.isNull() ? QStringLiteral("missing") : message["signedIn"].toBool() ? QStringLiteral("ready") : QStringLiteral("signed_out");
        m_restarted = false;
        setName(displayName(provider));
        if (!m_greeted.isEmpty() && m_greeted != status && status == QLatin1String("ready"))
            reopenAll();
        m_greeted = status;
        setStatus(status);
    } else if (type == QLatin1String("ready")) {
        remember(chat, session);
        emit ready(chat, session);
    } else if (type == QLatin1String("reading")) {
        emit reading(chat, message["page"].toInt());
    } else if (type == QLatin1String("place")) {
        emit placed(chat, message["page"].toInt(), message["topic"].toString());
    } else if (type == QLatin1String("text")) {
        emit delta(chat, message["delta"].toString());
    } else if (type == QLatin1String("drawing")) {
        emit drawing(chat);
    } else if (type == QLatin1String("scene")) {
        emit sceneShown(chat, QString::fromUtf8(QJsonDocument(message["scene"].toObject()).toJson(QJsonDocument::Compact)), message["title"].toString());
    } else if (type == QLatin1String("exercise")) {
        QJsonObject pose = message;
        pose.remove(QStringLiteral("type"));
        pose.remove(QStringLiteral("chat"));
        emit exercisePosed(chat, QString::fromUtf8(QJsonDocument(pose).toJson(QJsonDocument::Compact)));
    } else if (type == QLatin1String("pad")) {
        emit padMarked(chat, message["wrong"].toInt());
    } else if (type == QLatin1String("done")) {
        remember(chat, session);
        m_replying.remove(chat);
        settle(chat);
        emit done(chat, session);
    } else if (type == QLatin1String("error")) {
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
    QJsonObject message = QJsonObject::fromVariantMap(m_profile);
    message.insert(QStringLiteral("type"), QStringLiteral("open"));
    message.insert(QStringLiteral("chat"), chat);
    message.insert(QStringLiteral("cwd"), session.cwd);
    message.insert(QStringLiteral("model"), QStringLiteral("sonnet"));
    if (!session.resume.isEmpty())
        message["resume"] = session.resume;
    if (!session.book.isEmpty()) {
        message["book"] = session.book["path"].toString();
        message["pages"] = session.book["pages"].toInt();
    }
    write(message);
}

void Agent::setStatus(const QString &status)
{
    if (status == m_status)
        return;
    m_status = status;
    emit statusChanged();
}

void Agent::setName(const QString &name)
{
    if (name == m_name)
        return;
    m_name = name;
    emit nameChanged();
}

void Agent::write(const QJsonObject &message)
{
    if (m_process.state() != QProcess::NotRunning)
        m_process.write(QJsonDocument(message).toJson(QJsonDocument::Compact) + '\n');
}
