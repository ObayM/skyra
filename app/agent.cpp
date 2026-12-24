#include "agent.h"

#include <QCoreApplication>
#include <QDateTime>
#include <QDir>
#include <QFileInfo>
#include <QJsonDocument>
#include <QSaveFile>
#include <QStandardPaths>
#include <QTimer>
#include <QUrl>
#include <cstdio>

static const QStringList agentIds = {QStringLiteral("claude"), QStringLiteral("codex"), QStringLiteral("agy"), QStringLiteral("api")};

static QString bunPath()
{
    const QString bundled = QStandardPaths::findExecutable(QStringLiteral("bun"), {QCoreApplication::applicationDirPath()});
    if (!bundled.isEmpty())
        return bundled;
    const QString bun = QStandardPaths::findExecutable(QStringLiteral("bun"));
    return bun.isEmpty() ? QStandardPaths::findExecutable(QStringLiteral("bun"), {QDir::homePath() + "/.bun/bin"}) : bun;
}

static QString bundled(const QString &name)
{
#ifdef Q_OS_MACOS
    return QCoreApplication::applicationDirPath() + QStringLiteral("/../Resources/") + name;
#else
    return QCoreApplication::applicationDirPath() + QLatin1Char('/') + name;
#endif
}

static QString helperDir()
{
    const QString dir = bundled(QStringLiteral("helper"));
    return QFileInfo::exists(dir + QStringLiteral("/src/main.ts")) ? dir : QStringLiteral(SKYRA_HELPER_DIR);
}

static QString helperScript()
{
    const bool fake = qEnvironmentVariable("SKYRA_FAKE") == QLatin1String("1");
    return helperDir() + QStringLiteral("/src/") + (fake ? "fake.ts" : "main.ts");
}

static QString dataDir()
{
    const QString custom = qEnvironmentVariable("SKYRA_DATA");
    return custom.isEmpty() ? QStandardPaths::writableLocation(QStandardPaths::AppDataLocation) : custom;
}

static QProcessEnvironment helperEnvironment()
{
    QProcessEnvironment env = QProcessEnvironment::systemEnvironment();
    env.insert(QStringLiteral("SKYRA_DATA"), dataDir());
    const QString limn = bundled(QStringLiteral("limn/index.js"));
    if (QFileInfo::exists(limn))
        env.insert(QStringLiteral("LIMN"), QUrl::fromLocalFile(limn).toString());
    const QString figure = QStandardPaths::findExecutable(QStringLiteral("skyra-figure"), {QCoreApplication::applicationDirPath()});
    if (!figure.isEmpty())
        env.insert(QStringLiteral("SKYRA_FIGURE"), figure);
    return env;
}

static QString displayName(const QString &provider)
{
    if (provider == QLatin1String("codex"))
        return QStringLiteral("Codex");
    if (provider == QLatin1String("agy"))
        return QStringLiteral("Gemini");
    if (provider == QLatin1String("api"))
        return QStringLiteral("API");
    return QStringLiteral("Claude");
}

static QString modelsFile()
{
    return QDir(dataDir()).filePath(QStringLiteral("models.json"));
}

static QString apiFile()
{
    return QDir(dataDir()).filePath(QStringLiteral("api.json"));
}

static constexpr int restartsAllowed = 3;

Agent::Agent(QObject *parent)
    : QObject(parent)
{
    QFile cache(modelsFile());
    const QJsonObject cached = cache.open(QIODevice::ReadOnly) ? QJsonDocument::fromJson(cache.readAll()).object() : QJsonObject();
    for (const QString &id : agentIds)
        m_agents.insert(id, QVariantMap{{"id", id}, {"name", displayName(id)}, {"status", "checking"}, {"version", ""}, {"models", cached[id].toArray().toVariantList()}});

    QDir().mkpath(dataDir());
    m_log.setFileName(QDir(dataDir()).filePath(QStringLiteral("helper.log")));
    m_log.open(m_log.size() > 1'000'000 ? QIODevice::WriteOnly : QIODevice::Append);
    m_process.setWorkingDirectory(helperDir());
    m_process.setProcessEnvironment(helperEnvironment());
    connect(&m_process, &QProcess::readyReadStandardOutput, this, &Agent::readLines);
    connect(&m_process, &QProcess::readyReadStandardError, this, [this] { note(m_process.readAllStandardError()); });
    connect(&m_process, &QProcess::finished, this, &Agent::exited);
    connect(&m_process, &QProcess::errorOccurred, this, [this](QProcess::ProcessError error) {
        if (error != QProcess::FailedToStart)
            return;
        note(QStringLiteral("[app] helper did not start: %1\n").arg(m_process.errorString()).toUtf8());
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

QVariantMap Agent::agents() const
{
    return m_agents;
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

void Agent::reopen(const QString &provider)
{
    for (auto it = m_sessions.cbegin(); it != m_sessions.cend(); ++it) {
        if (it->choice["provider"].toString() != provider || m_closed.contains(it.key()))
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

void Agent::open(const QString &chat, const QString &cwd, const QString &resume, const QVariantMap &subject, const QVariantMap &choice)
{
    m_closing.remove(chat);
    if (m_sessions.contains(chat) && !m_closed.contains(chat))
        return;
    m_closed.remove(chat);
    m_sessions.insert(chat, {cwd, resume, subject, choice, {}, {}});
    if (!start())
        writeOpen(chat);
}

void Agent::choose(const QString &chat, const QVariantMap &choice, const QString &resume)
{
    const auto it = m_sessions.find(chat);
    if (it == m_sessions.end() || it->choice == choice)
        return;
    if (choice["provider"] != it->choice["provider"])
        it->resume = resume;
    it->choice = choice;
    if (m_closed.contains(chat))
        return;
    if (m_replying.contains(chat))
        m_stale.insert(chat);
    else
        writeOpen(chat);
}

void Agent::plan(const QString &chat, const QVariantMap &plan)
{
    const auto it = m_sessions.find(chat);
    if (it == m_sessions.end() || it->plan == plan)
        return;
    it->plan = plan;
    if (!m_closed.contains(chat))
        write({{"type", "plan"}, {"chat", chat}, {"plan", QJsonObject::fromVariantMap(plan)}});
}

void Agent::lesson(const QString &chat, const QVariantMap &lesson)
{
    if (const auto it = m_sessions.find(chat); it != m_sessions.end())
        it->lesson = lesson;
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

void Agent::sendPhoto(const QString &chat, const QString &text, const QUrl &photo, bool working)
{
    QFile file(photo.toLocalFile());
    if (!file.open(QIODevice::ReadOnly))
        return send(chat, text);
    const QJsonObject sent{{"data", QString::fromLatin1(file.readAll().toBase64())}, {"working", working}};
    ask(chat, {{"type", "send"}, {"chat", chat}, {"text", text}, {"photo", sent}});
}

void Agent::steer(const QString &chat, const QString &id, const QString &text)
{
    write({{"type", "steer"}, {"chat", chat}, {"id", id}, {"text", text}});
}

void Agent::checkWork(const QString &chat, const QString &text, const QString &image, int lines)
{
    ask(chat, {{"type", "check_pad"}, {"chat", chat}, {"text", text}, {"image", image}, {"lines", lines}});
}

void Agent::checkTyped(const QString &chat, const QString &text, const QString &typed, int lines)
{
    ask(chat, {{"type", "check_pad"}, {"chat", chat}, {"text", text}, {"typed", typed}, {"lines", lines}});
}

void Agent::ask(const QString &chat, QJsonObject message)
{
    m_replying.insert(chat);
    m_closing.remove(chat);
    start();
    if (m_closed.remove(chat))
        writeOpen(chat);
    const QVariantMap lesson = m_sessions.value(chat).lesson;
    for (auto it = lesson.cbegin(); it != lesson.cend(); ++it)
        message.insert(it.key(), it.value().toString());
    write(message);
}

void Agent::stop(const QString &chat)
{
    write({{"type", "stop"}, {"chat", chat}});
}

void Agent::title(const QString &chat, const QString &text, const QVariantMap &choice)
{
    start();
    write({{"type", "title"}, {"chat", chat}, {"text", text}, {"provider", choice["provider"].toString()},
           {"model", choice["model"].toString()}, {"effort", choice["effort"].toString()}});
}

void Agent::check(const QString &provider)
{
    m_restarts = 0;
    for (const QString &id : agentIds) {
        if (provider.isEmpty() || provider == id)
            setStatus(id, QStringLiteral("checking"));
    }
    emit agentsChanged();
    if (start())
        return;
    QJsonObject message{{"type", "check"}};
    if (!provider.isEmpty())
        message["provider"] = provider;
    write(message);
}

void Agent::look()
{
    write({{"type", "look"}});
}

QVariantMap Agent::apiSetup() const
{
    QFile file(apiFile());
    return file.open(QIODevice::ReadOnly) ? QJsonDocument::fromJson(file.readAll()).object().toVariantMap() : QVariantMap();
}

void Agent::setApi(const QString &preset, const QString &baseUrl, const QString &key)
{
    const QFileDevice::Permissions ownerOnly = QFileDevice::ReadOwner | QFileDevice::WriteOwner;
    QDir().mkpath(dataDir());
    QFile file(apiFile());
    if (file.exists())
        file.setPermissions(ownerOnly);
    if (file.open(QIODevice::WriteOnly | QIODevice::Truncate, ownerOnly))
        file.write(QJsonDocument(QJsonObject{{"preset", preset}, {"baseUrl", baseUrl.trimmed()}, {"key", key.trimmed()}}).toJson(QJsonDocument::Compact));
    file.close();
    check(QStringLiteral("api"));
}

void Agent::mathly(const QVariantMap &message)
{
    start();
    QJsonObject json = QJsonObject::fromVariantMap(message);
    json.insert(QStringLiteral("type"), QStringLiteral("mathly"));
    write(json);
}

void Agent::phone(const QVariantMap &message)
{
    start();
    QJsonObject json = QJsonObject::fromVariantMap(message);
    json.insert(QStringLiteral("type"), QStringLiteral("phone"));
    write(json);
}

void Agent::syllabus(const QString &subject, const QString &folder, const QVariantMap &choice)
{
    start();
    write({{"type", "syllabus"}, {"subject", subject}, {"folder", folder}, {"provider", choice["provider"].toString()},
           {"model", choice["model"].toString()}, {"effort", choice["effort"].toString()}});
}

void Agent::signIn(const QString &provider)
{
    setStatus(provider, QStringLiteral("checking"));
    emit agentsChanged();
    start();
    write({{"type", "signin"}, {"provider", provider}});
}

bool Agent::start()
{
    if (m_process.state() != QProcess::NotRunning)
        return false;
    m_stale.clear();
    m_running.start();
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
    if (m_running.elapsed() > 60'000)
        m_restarts = 0;
    const QString how = m_process.exitStatus() == QProcess::CrashExit ? QStringLiteral("crashed") : QStringLiteral("exit code %1").arg(m_process.exitCode());
    const QString ended = QStringLiteral("[app] %1 helper ended, %2").arg(QDateTime::currentDateTime().toString(Qt::ISODate), how);
    if (m_restarts < restartsAllowed) {
        const int delay = 500 << m_restarts++;
        note(QStringLiteral("%1, starting it again in %2 ms\n").arg(ended).arg(delay).toUtf8());
        QTimer::singleShot(delay, this, [this] { start(); });
    } else {
        note(QStringLiteral("%1, stopped after %2 restarts\n").arg(ended).arg(restartsAllowed).toUtf8());
        for (const QString &id : agentIds)
            setStatus(id, QStringLiteral("stopped"));
        emit agentsChanged();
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
        greet(message["providers"].toArray());
    } else if (type == QLatin1String("models")) {
        list(message["provider"].toString(), message["models"].toArray());
    } else if (type == QLatin1String("ready")) {
        remember(chat, session);
        emit ready(chat, session);
    } else if (type == QLatin1String("reading")) {
        emit reading(chat, message["page"].toInt());
    } else if (type == QLatin1String("place")) {
        emit placed(chat, message["page"].toInt(), message["topic"].toString());
    } else if (type == QLatin1String("language")) {
        emit languageSet(chat, message["language"].toString());
    } else if (type == QLatin1String("text")) {
        emit delta(chat, message["delta"].toString());
    } else if (type == QLatin1String("steered")) {
        emit steered(chat, message["id"].toString());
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
    } else if (type == QLatin1String("photo_mark")) {
        emit photoMarked(chat, message["box"].toArray().toVariantList());
    } else if (type == QLatin1String("planned")) {
        emit planned(chat, message["plan"].toObject().toVariantMap());
    } else if (type == QLatin1String("cards")) {
        emit cardsProposed(chat, message["cards"].toArray().toVariantList());
    } else if (type == QLatin1String("rewrite")) {
        emit cardRewritten(chat, message["cards"].toArray().toVariantList());
    } else if (type == QLatin1String("next")) {
        emit suggested(chat, message["title"].toString(), message.contains(QLatin1String("mathly")) ? QString::fromUtf8(QJsonDocument(message["mathly"].toObject()).toJson(QJsonDocument::Compact)) : QString());
    } else if (type == QLatin1String("exam_mark")) {
        keepExam(chat, message);
        emit examMarked(chat, message.toVariantMap());
    } else if (type == QLatin1String("exam_done")) {
        keepExam(chat, message);
        emit examDone(chat, message.toVariantMap());
    } else if (type == QLatin1String("done")) {
        remember(chat, session);
        m_replying.remove(chat);
        settle(chat);
        emit done(chat, session);
    } else if (type == QLatin1String("error")) {
        emit failed(chat, message["kind"].toString(), message["resetsAt"].toString());
    } else if (type == QLatin1String("title")) {
        emit titled(chat, message["title"].toString());
    } else if (type == QLatin1String("field")) {
        emit fieldGuessed(chat, message["field"].toString());
    } else if (type == QLatin1String("mathly")) {
        emit mathlyAnswered(message.toVariantMap());
    } else if (type == QLatin1String("phone")) {
        emit phoneAnswered(message.toVariantMap());
    } else if (type == QLatin1String("syllabus")) {
        emit syllabusAnswered(message.toVariantMap());
    }
}

void Agent::remember(const QString &chat, const QString &session)
{
    if (auto it = m_sessions.find(chat); it != m_sessions.end() && !session.isEmpty())
        it->resume = session;
}

void Agent::keepExam(const QString &chat, const QJsonObject &event)
{
    const auto it = m_sessions.find(chat);
    if (it == m_sessions.end())
        return;
    QVariantMap exam = it->subject["exam"].toMap();
    if (event["type"].toString() == QLatin1String("exam_done"))
        exam["finished"] = true;
    else
        exam["marks"] = exam["marks"].toList() << QVariantMap{{"number", event["number"].toInt()}, {"result", event["result"].toString()}, {"concept", event["concept"].toString()}};
    it->subject["exam"] = exam;
}

void Agent::writeOpen(const QString &chat)
{
    const Session &session = m_sessions[chat];
    QJsonObject message = QJsonObject::fromVariantMap(m_profile);
    message.insert(QStringLiteral("type"), QStringLiteral("open"));
    message.insert(QStringLiteral("chat"), chat);
    message.insert(QStringLiteral("cwd"), session.cwd);
    for (const QVariantMap &fields : {session.subject, session.choice, session.lesson}) {
        for (auto it = fields.cbegin(); it != fields.cend(); ++it) {
            if (it.value().typeId() == QMetaType::QVariantMap)
                message.insert(it.key(), QJsonObject::fromVariantMap(it.value().toMap()));
            else if (!it.value().toString().isEmpty())
                message.insert(it.key(), it.value().toString());
        }
    }
    if (!session.resume.isEmpty())
        message["resume"] = session.resume;
    if (!session.plan.isEmpty())
        message["plan"] = QJsonObject::fromVariantMap(session.plan);
    write(message);
}

void Agent::greet(const QJsonArray &entries)
{
    QStringList readied;
    for (const QJsonValue &entry : entries) {
        const QJsonObject agent = entry.toObject();
        const QString id = agent["id"].toString();
        if (!m_agents.contains(id))
            continue;
        const QString status = agent["path"].isNull() ? QStringLiteral("missing") : agent["signedIn"].toBool() ? QStringLiteral("ready") : QStringLiteral("signed_out");
        QVariantMap state = m_agents[id].toMap();
        if (state["status"] != status && status == QLatin1String("ready"))
            readied.append(id);
        state["status"] = status;
        state["version"] = agent["version"].toString();
        state["problem"] = agent["problem"].toString();
        m_agents[id] = state;
        if (m_greeted.contains(id) && m_greeted[id] != status && status == QLatin1String("ready"))
            reopen(id);
        m_greeted[id] = status;
    }
    emit agentsChanged();
    for (const QString &id : readied)
        emit agentReady(id);
}

void Agent::list(const QString &provider, const QJsonArray &models)
{
    if (!m_agents.contains(provider))
        return;
    QVariantMap state = m_agents[provider].toMap();
    state["models"] = models.toVariantList();
    m_agents[provider] = state;
    emit agentsChanged();
    QJsonObject cache;
    for (const QString &id : agentIds)
        cache[id] = QJsonArray::fromVariantList(m_agents[id].toMap()["models"].toList());
    QSaveFile file(modelsFile());
    if (file.open(QIODevice::WriteOnly)) {
        file.write(QJsonDocument(cache).toJson(QJsonDocument::Compact));
        file.commit();
    }
}

void Agent::note(const QByteArray &text)
{
    m_log.write(text);
    m_log.flush();
    std::fwrite(text.constData(), 1, size_t(text.size()), stderr);
}

void Agent::setStatus(const QString &provider, const QString &status)
{
    if (!m_agents.contains(provider))
        return;
    QVariantMap state = m_agents[provider].toMap();
    state["status"] = status;
    m_agents[provider] = state;
}

void Agent::write(const QJsonObject &message)
{
    if (m_process.state() != QProcess::NotRunning)
        m_process.write(QJsonDocument(message).toJson(QJsonDocument::Compact) + '\n');
}
