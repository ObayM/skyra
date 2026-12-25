#include "penarea.h"

#include <QCoreApplication>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QRegularExpression>

namespace {

const int answerTimeout = 200;
const int followInterval = 1000;

const char *const unlockLua = "if skyra_pen then hl.config({ input = { tablet = skyra_pen } }) skyra_pen = nil end";

const char *const lockLua = R"(if not skyra_pen then
    local was = {}
    for _, key in ipairs({ "output", "region_position", "region_size", "absolute_region_position", "active_area_position", "active_area_size" }) do
        was[key] = hl.get_config("input.tablet." .. key)
    end
    if was.active_area_size.x == 0 then was.active_area_size = { %1, %2 } end
    skyra_pen = was
end
hl.config({ input = { tablet = {
    output = "",
    absolute_region_position = true,
    region_position = { %3, %4 },
    region_size = { %5, %6 },
    active_area_position = { 0, 0 },
    active_area_size = { %1, %2 },
} } }))";

QSizeF tabletIn(const QByteArray &devices)
{
    static const QRegularExpression size(QStringLiteral("size: ([\\d.]+)x([\\d.]+)mm"));
    const QRegularExpressionMatch match = size.match(QString::fromUtf8(devices));
    return match.hasMatch() ? QSizeF(match.captured(1).toDouble(), match.captured(2).toDouble()) : QSizeF();
}

}

PenArea::PenArea(QObject *parent)
    : QObject(parent)
{
    const QString instance = qEnvironmentVariable("HYPRLAND_INSTANCE_SIGNATURE");
    if (instance.isEmpty())
        return;
    m_socket = QStringLiteral("%1/hypr/%2/.socket.sock").arg(qEnvironmentVariable("XDG_RUNTIME_DIR"), instance);
    m_follow.setInterval(followInterval);
    connect(&m_follow, &QTimer::timeout, this, &PenArea::follow);
    connect(qApp, &QCoreApplication::aboutToQuit, this, &PenArea::unlock);
    findTablet();
}

PenArea::~PenArea()
{
    unlock();
}

void PenArea::findTablet()
{
    if (m_socket.isEmpty())
        return;
    if (!m_speaksLua) {
        ask("eval local _ = hl.get_config", [this](const QByteArray &answer) {
            m_speaksLua = answer.trimmed() == "ok";
            if (m_speaksLua)
                findTablet();
        });
        return;
    }
    ask("devices", [this](const QByteArray &devices) {
        const QSizeF found = tabletIn(devices);
        if (found == m_tablet)
            return;
        m_tablet = found;
        emit shapeChanged();
    });
}

void PenArea::keepIn(const QRectF &area, qreal windowWidth)
{
    if (m_socket.isEmpty())
        return;
    m_area = area;
    m_windowWidth = windowWidth;
    if (area.isEmpty()) {
        m_follow.stop();
        unlock();
        return;
    }
    m_follow.start();
    follow();
}

void PenArea::follow()
{
    ask("j/activewindow", [this](const QByteArray &answer) {
        const QJsonObject window = QJsonDocument::fromJson(answer).object();
        if (m_area.isEmpty() || window.value("pid").toInteger() != QCoreApplication::applicationPid())
            return;
        const QJsonArray at = window.value("at").toArray();
        const qreal ratio = window.value("size").toArray().at(0).toDouble() / m_windowWidth;
        const QRectF region(QPointF(at.at(0).toDouble(), at.at(1).toDouble()) + m_area.topLeft() * ratio, m_area.size() * ratio);
        if (region != m_region)
            lock(region);
    });
}

void PenArea::lock(const QRectF &region)
{
    unlockAfterCrash();
    QString lua = QString::fromLatin1(lockLua);
    for (const qreal value : {m_tablet.width(), m_tablet.height(), region.x(), region.y(), region.width(), region.height()})
        lua = lua.arg(value, 0, 'f', 2);
    if (run(lua.toUtf8()) == "ok")
        m_region = region;
}

void PenArea::unlock()
{
    if (m_region.isEmpty())
        return;
    run(unlockLua);
    m_region = {};
}

void PenArea::unlockAfterCrash()
{
    if (m_guard.state() == QProcess::NotRunning)
        m_guard.start(QStringLiteral("sh"), {QStringLiteral("-c"), QStringLiteral("cat; exec hyprctl eval \"$0\""), QString::fromLatin1(unlockLua)});
}

void PenArea::ask(const QByteArray &request, std::function<void(const QByteArray &)> answer)
{
    auto *socket = new QLocalSocket(this);
    connect(socket, &QLocalSocket::connected, socket, [socket, request] {
        socket->write(request);
        socket->flush();
    });
    connect(socket, &QLocalSocket::disconnected, this, [socket, answer] {
        answer(socket->readAll());
        socket->deleteLater();
    });
    connect(socket, &QLocalSocket::errorOccurred, socket, [socket](QLocalSocket::LocalSocketError error) {
        if (error != QLocalSocket::PeerClosedError)
            socket->deleteLater();
    });
    socket->connectToServer(m_socket);
}

QByteArray PenArea::run(const QByteArray &lua) const
{
    QLocalSocket socket;
    socket.connectToServer(m_socket);
    if (!socket.waitForConnected(answerTimeout))
        return {};
    socket.write("eval " + lua);
    socket.waitForBytesWritten(answerTimeout);
    if (socket.state() == QLocalSocket::ConnectedState)
        socket.waitForDisconnected(answerTimeout);
    return socket.readAll().trimmed();
}
