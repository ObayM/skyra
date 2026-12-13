#include "account.h"
#include "chatstore.h"
#include "sync.h"

#include <QFile>
#include <QFileInfo>
#include <QJsonDocument>
#include <QJsonObject>
#include <QNetworkAccessManager>
#include <QNetworkReply>
#include <QSaveFile>
#include <QSysInfo>
#include <QTimer>
#include <functional>

class FakeBackend : public AccountBackend
{
public:
    using AccountBackend::AccountBackend;

    void sendCode(const QString &) override
    {
        QTimer::singleShot(delay, this, [this] {
            if (failing(QStringLiteral("offline")))
                emit failed(QStringLiteral("offline"));
            else
                emit codeSent();
        });
    }

    void verify(const QString &, const QString &code, const QString &) override
    {
        QTimer::singleShot(delay, this, [this, code] {
            if (failing(QStringLiteral("offline")))
                emit failed(QStringLiteral("offline"));
            else if (code != QLatin1String("000000") || failing(QStringLiteral("code")))
                emit failed(QStringLiteral("wrong_code"));
            else
                emit verified(QStringLiteral("fake"));
        });
    }

    void signOut(const QString &) override {}

private:
    static constexpr int delay = 800;

    static bool failing(const QString &how)
    {
        return qEnvironmentVariable("SKYRA_ACCOUNT_FAIL") == how;
    }
};

class ServerBackend : public AccountBackend
{
public:
    ServerBackend(const QUrl &server, QObject *parent)
        : AccountBackend(parent)
        , m_server(server)
    {
    }

    void sendCode(const QString &email) override
    {
        post(QStringLiteral("/v1/code"), {{QStringLiteral("email"), email}}, [this](const QJsonObject &) { emit codeSent(); });
    }

    void verify(const QString &email, const QString &code, const QString &device) override
    {
        const QJsonObject body{{QStringLiteral("email"), email}, {QStringLiteral("code"), code}, {QStringLiteral("device"), device}};
        post(QStringLiteral("/v1/verify"), body, [this](const QJsonObject &answer) { emit verified(answer[QStringLiteral("token")].toString()); });
    }

    void signOut(const QString &token) override
    {
        QNetworkRequest request = requestTo(QStringLiteral("/v1/signout"));
        request.setRawHeader("Authorization", "Bearer " + token.toUtf8());
        connect(m_network.post(request, QByteArray("{}")), &QNetworkReply::finished, this, [] {}, Qt::SingleShotConnection);
    }

private:
    QNetworkRequest requestTo(const QString &path) const
    {
        QNetworkRequest request(m_server.resolved(QUrl(path)));
        request.setHeader(QNetworkRequest::ContentTypeHeader, QStringLiteral("application/json"));
        request.setTransferTimeout(15000);
        return request;
    }

    void post(const QString &path, const QJsonObject &body, const std::function<void(const QJsonObject &)> &done)
    {
        QNetworkReply *reply = m_network.post(requestTo(path), QJsonDocument(body).toJson(QJsonDocument::Compact));
        connect(reply, &QNetworkReply::finished, this, [this, reply, done] {
            reply->deleteLater();
            const QJsonObject answer = QJsonDocument::fromJson(reply->readAll()).object();
            if (reply->error() == QNetworkReply::NoError)
                return done(answer);
            if (!reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).isValid())
                return emit failed(QStringLiteral("offline"));
            static const QStringList known{QStringLiteral("wrong_code"), QStringLiteral("expired"), QStringLiteral("too_many")};
            const QString error = answer[QStringLiteral("error")].toString();
            emit failed(known.contains(error) ? error : QStringLiteral("server"));
        });
    }

    QUrl m_server;
    QNetworkAccessManager m_network;
};

static AccountBackend *backendFor(QObject *parent)
{
    const QString server = qEnvironmentVariable("SKYRA_SERVER");
    if (!server.isEmpty())
        return new ServerBackend(QUrl(server), parent);
    return qEnvironmentVariable("SKYRA_FAKE") == QLatin1String("1") ? new FakeBackend(parent) : nullptr;
}

static QString accountPath()
{
    return QFileInfo(ChatStore::settingsPath()).dir().filePath(QStringLiteral("account.json"));
}

Account::Account(QObject *parent)
    : QObject(parent)
    , m_backend(backendFor(this))
{
    QFile file(accountPath());
    const QJsonObject saved = file.open(QIODevice::ReadOnly) ? QJsonDocument::fromJson(file.readAll()).object() : QJsonObject();
    m_email = saved[QStringLiteral("email")].toString();
    m_token = saved[QStringLiteral("token")].toString();
    m_lastSynced = saved[QStringLiteral("lastSynced")].toString();
    if (!m_email.isEmpty())
        m_state = QStringLiteral("signed_in");
    if (!m_backend)
        return;

    connect(m_backend, &AccountBackend::codeSent, this, [this] {
        if (m_busy)
            settle(QStringLiteral("signing_in"));
    });
    connect(m_backend, &AccountBackend::verified, this, [this](const QString &token) {
        if (!m_busy)
            return;
        m_token = token;
        settle(QStringLiteral("signed_in"));
        save();
        startSync();
    });
    connect(&Sync::instance(), &Sync::synced, this, [this](const QDateTime &at) {
        if (m_state != QLatin1String("signed_in"))
            return;
        m_lastSynced = at.toString(Qt::ISODate);
        emit changed();
    });
    connect(&Sync::instance(), &Sync::refused, this, [this] {
        if (m_state == QLatin1String("signed_in"))
            forget();
    });
    startSync();
    connect(m_backend, &AccountBackend::failed, this, [this](const QString &problem) {
        if (!m_busy)
            return;
        m_busy = false;
        m_problem = problem;
        emit changed();
    });
}

bool Account::available() const
{
    return m_backend;
}

QString Account::state() const
{
    return m_state;
}

QString Account::email() const
{
    return m_email;
}

QString Account::device() const
{
    return QSysInfo::machineHostName();
}

QString Account::lastSynced() const
{
    return m_lastSynced;
}

bool Account::busy() const
{
    return m_busy;
}

QString Account::problem() const
{
    return m_problem;
}

void Account::signIn(const QString &email)
{
    if (!m_backend || m_busy || m_state == QLatin1String("signed_in"))
        return;
    m_email = email.trimmed();
    m_busy = true;
    m_problem.clear();
    emit changed();
    m_backend->sendCode(m_email);
}

void Account::verify(const QString &code)
{
    if (!m_backend || m_busy || m_state != QLatin1String("signing_in"))
        return;
    m_busy = true;
    m_problem.clear();
    emit changed();
    m_backend->verify(m_email, code, device());
}

void Account::cancel()
{
    if (m_state == QLatin1String("signed_in"))
        return;
    settle(QStringLiteral("signed_out"));
}

void Account::signOut()
{
    if (!m_backend || m_state != QLatin1String("signed_in"))
        return;
    m_backend->signOut(m_token);
    forget();
}

void Account::forget()
{
    Sync::instance().forget();
    m_token.clear();
    m_lastSynced.clear();
    QFile::remove(accountPath());
    settle(QStringLiteral("signed_out"));
}

void Account::startSync()
{
    const QString server = qEnvironmentVariable("SKYRA_SERVER");
    if (m_state == QLatin1String("signed_in") && !m_token.isEmpty() && !server.isEmpty())
        Sync::instance().start(QUrl(server), m_token, m_email);
}

void Account::settle(const QString &state)
{
    m_state = state;
    m_busy = false;
    m_problem.clear();
    emit changed();
}

void Account::save() const
{
    QSaveFile file(accountPath());
    if (!file.open(QIODevice::WriteOnly))
        return;
    file.setPermissions(QFileDevice::ReadOwner | QFileDevice::WriteOwner);
    file.write(QJsonDocument(QJsonObject{{QStringLiteral("email"), m_email}, {QStringLiteral("token"), m_token}, {QStringLiteral("lastSynced"), m_lastSynced}}).toJson());
    file.commit();
}
