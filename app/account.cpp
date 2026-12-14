#include "account.h"
#include "chatstore.h"
#include "sync.h"

#include <QCryptographicHash>
#include <QDesktopServices>
#include <QFile>
#include <QFileInfo>
#include <QJsonDocument>
#include <QJsonObject>
#include <QNetworkAccessManager>
#include <QNetworkReply>
#include <QPointer>
#include <QRandomGenerator>
#include <QSaveFile>
#include <QSettings>
#include <QSysInfo>
#include <QTcpServer>
#include <QTcpSocket>
#include <QTimer>
#include <QUrlQuery>
#include <functional>

class FakeBackend : public AccountBackend
{
public:
    explicit FakeBackend(QObject *parent)
        : AccountBackend(parent)
    {
        QTimer::singleShot(0, this, &AccountBackend::reached);
        QTimer::singleShot(0, this, &AccountBackend::googleOffered);
    }

    void me(const QString &) override {}

    void saveProfile(const QString &, const QString &name, bool on) override
    {
        QTimer::singleShot(delay, this, [this, name, on] {
            if (failing(QStringLiteral("offline")))
                emit profileFailed(QStringLiteral("offline"));
            else if (name == QLatin1String("taken"))
                emit profileFailed(QStringLiteral("taken"));
            else
                emit profiled(name, on);
        });
    }

    void deleteAccount(const QString &) override
    {
        QTimer::singleShot(delay, this, [this] {
            if (failing(QStringLiteral("offline")))
                emit failed(QStringLiteral("offline"));
            else
                emit deleted();
        });
    }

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
                emit verified(QStringLiteral("fake"), {});
        });
    }

    void signOut(const QString &) override {}

    void google(const QString &) override
    {
        QTimer::singleShot(delay * 3, this, [this] {
            if (failing(QStringLiteral("google")))
                emit failed(QStringLiteral("google_failed"));
            else
                emit verified(QStringLiteral("fake"), QStringLiteral("learner@gmail.com"));
        });
    }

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
        probe();
    }

    void me(const QString &token) override
    {
        handle(m_network.get(requestTo(QStringLiteral("/v1/me"), token)), [this](const QJsonObject &answer) {
            const QJsonObject profile = answer[QStringLiteral("profile")].toObject();
            emit profiled(profile[QStringLiteral("name")].toString(), profile[QStringLiteral("public")].toBool());
        }, [](const QString &) {});
    }

    void saveProfile(const QString &token, const QString &name, bool on) override
    {
        const QJsonObject body{{QStringLiteral("name"), name}, {QStringLiteral("public"), on}};
        handle(m_network.post(requestTo(QStringLiteral("/v1/profile"), token), QJsonDocument(body).toJson(QJsonDocument::Compact)), [this](const QJsonObject &answer) {
            emit profiled(answer[QStringLiteral("name")].toString(), answer[QStringLiteral("public")].toBool());
        }, [this](const QString &problem) { emit profileFailed(problem); });
    }

    void deleteAccount(const QString &token) override
    {
        handle(m_network.deleteResource(requestTo(QStringLiteral("/v1/me"), token)), [this](const QJsonObject &) { emit deleted(); },
               [this](const QString &problem) { emit failed(problem); });
    }

    void sendCode(const QString &email) override
    {
        post(QStringLiteral("/v1/code"), {{QStringLiteral("email"), email}}, [this](const QJsonObject &) { emit codeSent(); });
    }

    void verify(const QString &email, const QString &code, const QString &device) override
    {
        const QJsonObject body{{QStringLiteral("email"), email}, {QStringLiteral("code"), code}, {QStringLiteral("device"), device}};
        post(QStringLiteral("/v1/verify"), body, [this](const QJsonObject &answer) { emit verified(answer[QStringLiteral("token")].toString(), {}); });
    }

    void google(const QString &device) override
    {
        stopGoogle();
        m_listener = new QTcpServer(this);
        if (!m_listener->listen(QHostAddress::LocalHost))
            return emit failed(QStringLiteral("server"));
        const QString redirect = QStringLiteral("http://127.0.0.1:%1/").arg(m_listener->serverPort());
        const QByteArray verifier = randomText(48);
        const QString state = QString::fromLatin1(randomText(24));
        QUrlQuery query;
        query.addQueryItem(QStringLiteral("client_id"), m_client);
        query.addQueryItem(QStringLiteral("redirect_uri"), redirect);
        query.addQueryItem(QStringLiteral("response_type"), QStringLiteral("code"));
        query.addQueryItem(QStringLiteral("scope"), QStringLiteral("openid email"));
        query.addQueryItem(QStringLiteral("code_challenge"), QString::fromLatin1(QCryptographicHash::hash(verifier, QCryptographicHash::Sha256).toBase64(QByteArray::Base64UrlEncoding | QByteArray::OmitTrailingEquals)));
        query.addQueryItem(QStringLiteral("code_challenge_method"), QStringLiteral("S256"));
        query.addQueryItem(QStringLiteral("state"), state);
        query.addQueryItem(QStringLiteral("prompt"), QStringLiteral("select_account"));
        QUrl url = m_auth;
        url.setQuery(query);
        connect(m_listener, &QTcpServer::newConnection, this, [this, verifier, state, redirect, device] {
            while (QTcpSocket *socket = m_listener ? m_listener->nextPendingConnection() : nullptr) {
                socket->setParent(this);
                connect(socket, &QTcpSocket::disconnected, socket, &QObject::deleteLater);
                connect(socket, &QTcpSocket::readyRead, this, [this, socket, verifier, state, redirect, device] {
                    const QByteArray head = socket->peek(16384);
                    if (!head.contains("\r\n\r\n"))
                        return;
                    const QUrlQuery asked(QUrl(QString::fromLatin1(head.split(' ').value(1))));
                    if (!m_listener || asked.queryItemValue(QStringLiteral("state")) != state) {
                        socket->write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                        return socket->disconnectFromHost();
                    }
                    const QByteArray body = "<!doctype html><meta charset=\"utf-8\"><title>Skyra</title><body style=\"background:#000;color:#f5f5f5;font:16px system-ui,sans-serif;display:grid;place-items:center;height:90vh\"><p>"
                                          + tr("You can close this tab and go back to Skyra.").toUtf8() + "</p></body>";
                    socket->write("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\nContent-Length: " + QByteArray::number(body.size()) + "\r\n\r\n" + body);
                    socket->disconnectFromHost();
                    stopGoogle();
                    const QString code = asked.queryItemValue(QStringLiteral("code"), QUrl::FullyDecoded);
                    if (code.isEmpty())
                        return emit failed(QStringLiteral("google_cancelled"));
                    const QJsonObject sent{{QStringLiteral("code"), code}, {QStringLiteral("verifier"), QString::fromLatin1(verifier)},
                                           {QStringLiteral("redirect"), redirect}, {QStringLiteral("device"), device}};
                    post(QStringLiteral("/v1/google"), sent, [this](const QJsonObject &answer) {
                        emit verified(answer[QStringLiteral("token")].toString(), answer[QStringLiteral("email")].toString());
                    });
                });
            }
        });
        QDesktopServices::openUrl(url);
    }

    void stopGoogle() override
    {
        if (!m_listener)
            return;
        m_listener->close();
        m_listener->deleteLater();
        m_listener = nullptr;
    }

    void signOut(const QString &token) override
    {
        connect(m_network.post(requestTo(QStringLiteral("/v1/signout"), token), QByteArray("{}")), &QNetworkReply::finished, this, [] {}, Qt::SingleShotConnection);
    }

private:
    void probe()
    {
        QNetworkReply *reply = m_network.get(requestTo(QStringLiteral("/v1/google")));
        connect(reply, &QNetworkReply::finished, this, [this, reply] {
            reply->deleteLater();
            const QJsonObject answer = QJsonDocument::fromJson(reply->readAll()).object();
            if (!answer.contains(QStringLiteral("client")) && answer[QStringLiteral("error")].toString() != QLatin1String("no_google"))
                return QTimer::singleShot(60000, this, [this] { probe(); });
            emit reached();
            m_client = answer[QStringLiteral("client")].toString();
            m_auth = QUrl(answer[QStringLiteral("auth")].toString());
            if (reply->error() == QNetworkReply::NoError && !m_client.isEmpty() && m_auth.isValid())
                emit googleOffered();
        });
    }

    QNetworkRequest requestTo(const QString &path, const QString &token = {}) const
    {
        QNetworkRequest request(m_server.resolved(QUrl(path)));
        request.setHeader(QNetworkRequest::ContentTypeHeader, QStringLiteral("application/json"));
        request.setTransferTimeout(15000);
        if (!token.isEmpty())
            request.setRawHeader("Authorization", "Bearer " + token.toUtf8());
        return request;
    }

    void post(const QString &path, const QJsonObject &body, const std::function<void(const QJsonObject &)> &done)
    {
        handle(m_network.post(requestTo(path), QJsonDocument(body).toJson(QJsonDocument::Compact)), done, [this](const QString &problem) { emit failed(problem); });
    }

    void handle(QNetworkReply *reply, const std::function<void(const QJsonObject &)> &done, const std::function<void(const QString &)> &fail)
    {
        connect(reply, &QNetworkReply::finished, this, [reply, done, fail] {
            reply->deleteLater();
            const QJsonObject answer = QJsonDocument::fromJson(reply->readAll()).object();
            if (reply->error() == QNetworkReply::NoError)
                return done(answer);
            if (!reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).isValid())
                return fail(QStringLiteral("offline"));
            static const QStringList known{QStringLiteral("wrong_code"), QStringLiteral("expired"), QStringLiteral("too_many"),
                                           QStringLiteral("google_failed"), QStringLiteral("taken"), QStringLiteral("bad_name")};
            const QString error = answer[QStringLiteral("error")].toString();
            fail(known.contains(error) ? error : QStringLiteral("server"));
        });
    }

    static QByteArray randomText(int bytes)
    {
        QByteArray random(bytes, Qt::Uninitialized);
        QRandomGenerator::system()->fillRange(reinterpret_cast<quint32 *>(random.data()), bytes / 4);
        return random.toBase64(QByteArray::Base64UrlEncoding | QByteArray::OmitTrailingEquals);
    }

    QUrl m_server;
    QString m_client;
    QUrl m_auth;
    QPointer<QTcpServer> m_listener;
    QNetworkAccessManager m_network;
};

static QUrl serverUrl()
{
    const QString server = qEnvironmentVariable("SKYRA_SERVER");
    return QUrl(server.isEmpty() ? QStringLiteral("https://skyra.obayy.dev") : server);
}

static AccountBackend *backendFor(QObject *parent)
{
    if (qEnvironmentVariable("SKYRA_FAKE") == QLatin1String("1") && qEnvironmentVariableIsEmpty("SKYRA_SERVER"))
        return new FakeBackend(parent);
    return new ServerBackend(serverUrl(), parent);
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
    m_publicName = saved[QStringLiteral("publicName")].toString();
    m_publicOn = saved[QStringLiteral("publicOn")].toBool();
    if (!m_email.isEmpty())
        m_state = QStringLiteral("signed_in");
    Sync::instance().allowMetered(booksOnMetered());
    connect(&Sync::instance(), &Sync::booksChanged, this, &Account::booksChanged);

    connect(m_backend, &AccountBackend::reached, this, [this] {
        m_reached = true;
        emit changed();
    });
    connect(m_backend, &AccountBackend::profiled, this, [this](const QString &name, bool on) {
        m_publicName = name;
        m_publicOn = on;
        m_profileBusy = false;
        m_profileProblem.clear();
        save();
        emit profileChanged();
    });
    connect(m_backend, &AccountBackend::profileFailed, this, [this](const QString &problem) {
        m_profileBusy = false;
        m_profileProblem = problem;
        emit profileChanged();
    });
    connect(m_backend, &AccountBackend::deleted, this, [this] {
        if (m_busy)
            forget();
    });

    connect(m_backend, &AccountBackend::codeSent, this, [this] {
        if (m_busy)
            settle(QStringLiteral("signing_in"));
    });
    connect(m_backend, &AccountBackend::googleOffered, this, [this] {
        m_google = true;
        emit changed();
    });
    connect(m_backend, &AccountBackend::verified, this, [this](const QString &token, const QString &email) {
        if (!m_busy)
            return;
        if (!email.isEmpty())
            m_email = email;
        m_token = token;
        settle(QStringLiteral("signed_in"));
        save();
        startSync();
        m_backend->me(m_token);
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
    if (m_state == QLatin1String("signed_in"))
        m_backend->me(m_token);
    connect(m_backend, &AccountBackend::failed, this, [this](const QString &problem) {
        if (!m_busy)
            return;
        m_busy = false;
        if (m_state == QLatin1String("google"))
            m_state = QStringLiteral("signed_out");
        m_problem = problem == QLatin1String("google_cancelled") ? QString() : problem;
        emit changed();
    });
}

bool Account::available() const
{
    return m_reached || m_state == QLatin1String("signed_in");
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

bool Account::google() const
{
    return m_google;
}

QString Account::publicName() const
{
    return m_publicName;
}

bool Account::publicOn() const
{
    return m_publicOn;
}

QString Account::publicLink() const
{
    return m_publicName.isEmpty() ? QString() : serverUrl().resolved(QUrl(QStringLiteral("/@") + m_publicName)).toString();
}

bool Account::profileBusy() const
{
    return m_profileBusy;
}

QString Account::profileProblem() const
{
    return m_profileProblem;
}

QVariantMap Account::books() const
{
    return Sync::instance().books();
}

bool Account::booksOnMetered() const
{
    return QSettings(ChatStore::settingsPath(), QSettings::IniFormat).value(QStringLiteral("booksOnMetered"), false).toBool();
}

void Account::setBooksOnMetered(bool on)
{
    QSettings(ChatStore::settingsPath(), QSettings::IniFormat).setValue(QStringLiteral("booksOnMetered"), on);
    Sync::instance().allowMetered(on);
}

void Account::setPublicSky(const QString &name, bool on)
{
    if (m_state != QLatin1String("signed_in") || m_profileBusy)
        return;
    m_profileBusy = true;
    m_profileProblem.clear();
    emit profileChanged();
    m_backend->saveProfile(m_token, name.trimmed().toLower(), on);
}

void Account::deleteAccount()
{
    if (m_state != QLatin1String("signed_in") || m_busy)
        return;
    m_busy = true;
    m_problem.clear();
    emit changed();
    m_backend->deleteAccount(m_token);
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

void Account::signInWithGoogle()
{
    if (!m_backend || !m_google || m_busy || m_state == QLatin1String("signed_in"))
        return;
    m_state = QStringLiteral("google");
    m_busy = true;
    m_problem.clear();
    emit changed();
    m_backend->google(device());
}

void Account::cancel()
{
    if (m_state == QLatin1String("signed_in"))
        return;
    if (m_backend)
        m_backend->stopGoogle();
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
    m_publicName.clear();
    m_publicOn = false;
    QFile::remove(accountPath());
    settle(QStringLiteral("signed_out"));
    emit profileChanged();
}

void Account::startSync()
{
    if (m_state == QLatin1String("signed_in") && !m_token.isEmpty())
        Sync::instance().start(serverUrl(), m_token, m_email);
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
    file.write(QJsonDocument(QJsonObject{{QStringLiteral("email"), m_email}, {QStringLiteral("token"), m_token}, {QStringLiteral("lastSynced"), m_lastSynced},
                                       {QStringLiteral("publicName"), m_publicName}, {QStringLiteral("publicOn"), m_publicOn}}).toJson());
    file.commit();
}
