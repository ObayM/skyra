#include "input.h"

#include <QCoreApplication>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QMouseEvent>
#include <QPointingDevice>
#include <QQuickItem>
#include <QQuickWindow>
#include <QTabletEvent>
#include <QTimer>
#include <memory>

namespace {

const int pointInterval = 2;
const int strokeGap = 15;

const QPointingDevice *pen()
{
    static auto *device = new QPointingDevice(QStringLiteral("padview pen"), 0x7a0, QInputDevice::DeviceType::Stylus, QPointingDevice::PointerType::Pen,
        QInputDevice::Capability::Position | QInputDevice::Capability::Pressure, 1, 3, {}, {}, qApp);
    return device;
}

}

Script readScript(const QByteArray &json)
{
    Script script;
    for (const QJsonValue &item : QJsonDocument::fromJson(json).object().value("strokes").toArray()) {
        const QJsonArray points = item.toObject().value("points").toArray();
        QList<Touch> stroke;
        for (qsizetype i = 0; i + 2 < points.size(); i += 3)
            stroke.append({{points[i].toDouble(), points[i + 1].toDouble()}, points[i + 2].toDouble()});
        if (!stroke.isEmpty())
            script.append(stroke);
    }
    return script;
}

void sendPen(QQuickWindow *window, QEvent::Type type, QPointF at, qreal pressure)
{
    const Qt::MouseButton button = type == QEvent::TabletMove ? Qt::NoButton : Qt::LeftButton;
    const Qt::MouseButtons held = type == QEvent::TabletRelease ? Qt::NoButton : Qt::LeftButton;
    QTabletEvent event(type, pen(), at, window->mapToGlobal(at), pressure, 0, 0, 0, 0, 0, Qt::NoModifier, button, held);
    QCoreApplication::sendEvent(window, &event);
}

void sendMouse(QQuickWindow *window, QEvent::Type type, QPointF at)
{
    const Qt::MouseButton button = type == QEvent::MouseMove ? Qt::NoButton : Qt::LeftButton;
    const Qt::MouseButtons held = type == QEvent::MouseButtonRelease ? Qt::NoButton : Qt::LeftButton;
    QMouseEvent event(type, at, at, window->mapToGlobal(at), button, held, Qt::NoModifier);
    QCoreApplication::sendEvent(window, &event);
}

void replay(QQuickWindow *window, QQuickItem *ink, const Script &script, std::function<void()> done)
{
    struct State {
        qsizetype stroke = 0;
        qsizetype point = 0;
        int wait = 0;
        QTimer timer;
    };
    auto state = std::make_shared<State>();
    state->timer.setTimerType(Qt::PreciseTimer);
    state->timer.setInterval(pointInterval);
    QObject::connect(&state->timer, &QTimer::timeout, window, [=] {
        if (state->wait > 0) {
            state->wait--;
            return;
        }
        if (state->stroke >= script.size()) {
            state->timer.stop();
            QTimer::singleShot(0, window, [state, done] { done(); });
            return;
        }
        const QList<Touch> &stroke = script[state->stroke];
        const Touch &touch = stroke[state->point];
        const QPointF at = ink->mapToScene(touch.at);
        const bool last = state->point == stroke.size() - 1;
        sendPen(window, state->point == 0 ? QEvent::TabletPress : QEvent::TabletMove, at, touch.pressure);
        if (last) {
            sendPen(window, QEvent::TabletRelease, at, 0);
            state->stroke++;
            state->point = 0;
            state->wait = strokeGap;
        } else {
            state->point++;
        }
    });
    state->timer.start();
}
