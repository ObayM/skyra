#include "app.h"
#include "chatstore.h"

#include <QGuiApplication>
#include <QSettings>
#include <QWindow>
#include <private/qhighdpiscaling_p.h>
#include <qpa/qplatformwindow.h>
#include <qpa/qwindowsysteminterface.h>

static bool offscreen()
{
    // offscreen grabs come out clipped when the scale factor is not 1
    return qgetenv("QT_QPA_PLATFORM") == "offscreen";
}

void App::useZoom()
{
    if (offscreen())
        return;
    const int zoom = QSettings(ChatStore::settingsPath(), QSettings::IniFormat).value(QStringLiteral("zoom"), 125).toInt();
    qputenv("QT_SCALE_FACTOR", QByteArray::number(zoom / 100.0));
}

void App::zoomTo(int zoom)
{
    if (offscreen())
        return;
    QHighDpiScaling::setGlobalFactor(zoom / 100.0);
    for (QWindow *window : QGuiApplication::topLevelWindows()) {
        if (!window->handle())
            continue;
        QWindowSystemInterface::handleWindowDevicePixelRatioChanged<QWindowSystemInterface::SynchronousDelivery>(window);
        QWindowSystemInterface::handleGeometryChange<QWindowSystemInterface::SynchronousDelivery>(window, window->handle()->geometry());
    }
}
