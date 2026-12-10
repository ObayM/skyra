#include "app.h"
#include "chatstore.h"

#include <QCoreApplication>
#include <QProcess>
#include <QSettings>

void App::useZoom()
{
    // offscreen grabs come out clipped when the scale factor is not 1
    if (qgetenv("QT_QPA_PLATFORM") == "offscreen")
        return;
    const int zoom = QSettings(ChatStore::settingsPath(), QSettings::IniFormat).value(QStringLiteral("zoom"), 125).toInt();
    qputenv("QT_SCALE_FACTOR", QByteArray::number(zoom / 100.0));
}

void App::restart()
{
    QProcess::startDetached(QCoreApplication::applicationFilePath(), QCoreApplication::arguments().mid(1));
    QCoreApplication::quit();
}
