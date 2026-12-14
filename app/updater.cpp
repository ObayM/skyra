#include "updater.h"

#include <QCoreApplication>
#include <QCryptographicHash>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QNetworkInformation>
#include <QNetworkReply>
#include <QProcess>
#include <QRegularExpression>
#include <QVersionNumber>
#include <cstdio>
#include <memory>

using namespace std::chrono_literals;

static QString assetName()
{
#if defined(Q_OS_WIN)
    return QStringLiteral("Skyra-Setup-x64.exe");
#elif defined(Q_OS_MACOS)
    return QStringLiteral("Skyra-mac.dmg");
#else
    return QStringLiteral("Skyra-x86_64.AppImage");
#endif
}

static bool installed()
{
#if defined(Q_OS_WIN)
    return QFileInfo::exists(QCoreApplication::applicationDirPath() + QStringLiteral("/unins000.exe"));
#elif defined(Q_OS_MACOS)
    return QFileInfo::exists(QCoreApplication::applicationDirPath() + QStringLiteral("/../Resources/helper/src/main.ts"));
#else
    return qEnvironmentVariableIsSet("APPIMAGE");
#endif
}

Updater::Updater(QObject *parent)
    : QObject(parent)
{
    if (!installed())
        return;
    QNetworkInformation::loadBackendByFeatures(QNetworkInformation::Feature::Metered);
    connect(&m_timer, &QTimer::timeout, this, &Updater::check);
    m_timer.start(6h);
    QTimer::singleShot(10s, this, &Updater::check);
}

QString Updater::state() const
{
    return m_state;
}

QString Updater::version() const
{
    return m_version;
}

void Updater::check()
{
    if (m_state != QLatin1String("idle"))
        return;
    QNetworkRequest request(QUrl(qEnvironmentVariable("SKYRA_UPDATES", QStringLiteral("https://api.github.com/repos/ObayM/skyra/releases/latest"))));
    request.setRawHeader("Accept", "application/vnd.github+json");
    request.setTransferTimeout(20000);
    QNetworkReply *reply = m_network.get(request);
    connect(reply, &QNetworkReply::finished, this, [this, reply] {
        reply->deleteLater();
        const QJsonObject release = QJsonDocument::fromJson(reply->readAll()).object();
        const QString version = release[QStringLiteral("tag_name")].toString().remove(QRegularExpression(QStringLiteral("^v")));
        if (QVersionNumber::fromString(version) <= QVersionNumber::fromString(QCoreApplication::applicationVersion()))
            return;
        for (const QJsonValue &value : release[QStringLiteral("assets")].toArray()) {
            const QJsonObject asset = value.toObject();
            const QString digest = asset[QStringLiteral("digest")].toString();
            if (asset[QStringLiteral("name")].toString() != assetName() || !digest.startsWith(QLatin1String("sha256:")))
                continue;
            m_version = version;
            m_asset = QUrl(asset[QStringLiteral("browser_download_url")].toString());
            m_digest = QByteArray::fromHex(digest.mid(7).toLatin1());
            settle(QStringLiteral("available"));
            QNetworkInformation *network = QNetworkInformation::instance();
            if (!network || !network->isMetered())
                download();
            return;
        }
    });
}

void Updater::download()
{
    if (m_state != QLatin1String("available"))
        return;
#if defined(Q_OS_WIN)
    m_file = QDir::temp().filePath(QStringLiteral("Skyra-Setup-%1.exe").arg(m_version));
#elif defined(Q_OS_MACOS)
    m_file = QDir::temp().filePath(QStringLiteral("Skyra-%1.dmg").arg(m_version));
#else
    m_file = qEnvironmentVariable("APPIMAGE");
#endif
    const QString part = m_file + QStringLiteral(".part");
    auto file = std::make_shared<QFile>(part);
    if (!file->open(QIODevice::WriteOnly))
        return;
    auto hash = std::make_shared<QCryptographicHash>(QCryptographicHash::Sha256);
    QNetworkReply *reply = m_network.get(QNetworkRequest(m_asset));
    settle(QStringLiteral("downloading"));
    connect(reply, &QNetworkReply::readyRead, this, [reply, file, hash] {
        const QByteArray chunk = reply->readAll();
        hash->addData(chunk);
        file->write(chunk);
    });
    connect(reply, &QNetworkReply::finished, this, [this, reply, file, hash, part] {
        reply->deleteLater();
        const QByteArray rest = reply->readAll();
        hash->addData(rest);
        file->write(rest);
        file->close();
        if (reply->error() != QNetworkReply::NoError || hash->result() != m_digest || !place(part)) {
            QFile::remove(part);
            return settle(QStringLiteral("available"));
        }
        settle(QStringLiteral("ready"));
    });
}

bool Updater::place(const QString &part)
{
#if defined(Q_OS_LINUX)
    QFile::setPermissions(part, QFile::permissions(m_file));
    return std::rename(QFile::encodeName(part).constData(), QFile::encodeName(m_file).constData()) == 0;
#else
    QFile::remove(m_file);
    return QFile::rename(part, m_file);
#endif
}

void Updater::restart()
{
    if (m_state != QLatin1String("ready"))
        return;
#if defined(Q_OS_WIN)
    QProcess::startDetached(m_file, {QStringLiteral("/VERYSILENT"), QStringLiteral("/SUPPRESSMSGBOXES"), QStringLiteral("/NORESTART")});
#elif defined(Q_OS_MACOS)
    const QString app = QDir(QCoreApplication::applicationDirPath() + QStringLiteral("/../..")).canonicalPath();
    QProcess::startDetached(QStringLiteral("/bin/sh"),
                            {QStringLiteral("-c"),
                             QStringLiteral("while kill -0 \"$1\" 2>/dev/null; do sleep 0.2; done; m=$(mktemp -d) && hdiutil attach -nobrowse -quiet -mountpoint \"$m\" \"$2\" "
                                            "&& rm -rf \"$3.new\" && ditto \"$m/Skyra.app\" \"$3.new\" && hdiutil detach -quiet \"$m\" && rm -rf \"$3\" && mv \"$3.new\" \"$3\"; open \"$3\""),
                             QStringLiteral("sh"), QString::number(QCoreApplication::applicationPid()), m_file, app});
#else
    QProcess::startDetached(QStringLiteral("/bin/sh"),
                            {QStringLiteral("-c"), QStringLiteral("while kill -0 \"$1\" 2>/dev/null; do sleep 0.2; done; exec \"$2\""), QStringLiteral("sh"),
                             QString::number(QCoreApplication::applicationPid()), m_file});
#endif
    QCoreApplication::quit();
}

void Updater::settle(const QString &state)
{
    m_state = state;
    emit changed();
}
