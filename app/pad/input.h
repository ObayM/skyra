#pragma once

#include <QEvent>
#include <QList>
#include <QPointF>
#include <functional>

class QQuickItem;
class QQuickWindow;

struct Touch {
    QPointF at;
    qreal pressure = 0;
};

using Script = QList<QList<Touch>>;

Script readScript(const QByteArray &json);
void sendPen(QQuickWindow *window, QEvent::Type type, QPointF at, qreal pressure);
void sendMouse(QQuickWindow *window, QEvent::Type type, QPointF at);
void replay(QQuickWindow *window, QQuickItem *ink, const Script &script, std::function<void()> done);
