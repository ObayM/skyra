#include "agent.h"
#include "app.h"
#include "chatstore.h"
#include "crash.h"
#include "ink.h"
#include "input.h"
#include "latency.h"

#include <QFileInfo>
#include <QFontDatabase>
#include <QGuiApplication>
#include <QInputDevice>
#include <QKeySequence>
#include <QQmlApplicationEngine>
#include <QQuickWindow>
#include <QTimer>
#include <QtQml/QQmlExtensionPlugin>
#include <qpa/qwindowsysteminterface.h>

Q_IMPORT_QML_PLUGIN(LimnPlugin)
Q_IMPORT_QML_PLUGIN(PadPlugin)
Q_IMPORT_QML_PLUGIN(MathBoxPlugin)

static void useFonts()
{
    for (const char *family : {"Inter", "IBMPlexSansArabic"})
        for (const char *weight : {"Regular", "Medium", "SemiBold", "Bold"})
            QFontDatabase::addApplicationFont(QStringLiteral(":/qt/qml/Skyra/fonts/%1-%2.ttf").arg(QLatin1StringView(family), QLatin1StringView(weight)));
    QGuiApplication::setFont(QFont(QStringList{QStringLiteral("Inter"), QStringLiteral("IBM Plex Sans Arabic")}));
}

static bool hasStylus()
{
    const auto devices = QInputDevice::devices();
    return std::any_of(devices.begin(), devices.end(), [](const QInputDevice *device) {
        return device->type() == QInputDevice::DeviceType::Stylus || device->type() == QInputDevice::DeviceType::Airbrush;
    });
}

static void shootWhenSet(QQmlApplicationEngine &engine)
{
    const QString path = qEnvironmentVariable("SKYRA_SHOT");
    if (path.isEmpty())
        return;
    const QStringList delays = qEnvironmentVariable("SKYRA_SHOT_DELAY", QStringLiteral("2500")).split(u',');
    for (qsizetype i = 0; i < delays.size(); ++i) {
        const QString target = delays.size() == 1 ? path : path.left(path.lastIndexOf(u'.')) + QStringLiteral("-%1.png").arg(i + 1);
        QTimer::singleShot(delays[i].toInt(), &engine, [&engine, target, last = i == delays.size() - 1] {
            if (auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().value(0)))
                window->grabWindow().save(target);
            if (last)
                QCoreApplication::quit();
        });
    }
}

static void press(QQuickWindow *window, QKeyCombination key, const QString &text = {})
{
    for (const QEvent::Type type : {QEvent::KeyPress, QEvent::KeyRelease})
        QWindowSystemInterface::handleKeyEvent<QWindowSystemInterface::SynchronousDelivery>(window, type, key.key(), key.keyboardModifiers(), text);
}

static void drag(QQuickWindow *window, QPointF from, QPointF to)
{
    const int steps = 24;
    sendMouse(window, QEvent::MouseButtonPress, from);
    for (int i = 1; i <= steps; ++i)
        sendMouse(window, QEvent::MouseMove, from + (to - from) * i / steps);
    sendMouse(window, QEvent::MouseButtonRelease, to);
}

static void play(QQuickWindow *window, const QStringList &step)
{
    const QPointF at(step.value(2).toDouble(), step.value(3).toDouble());
    if (step[1] == QLatin1String("click")) {
        sendMouse(window, QEvent::MouseButtonPress, at);
        sendMouse(window, QEvent::MouseButtonRelease, at);
    } else if (step[1] == QLatin1String("drag")) {
        drag(window, at, {step.value(4).toDouble(), step.value(5).toDouble()});
    } else if (step[1] == QLatin1String("type")) {
        for (const QChar c : step.mid(2).join(u' '))
            press(window, Qt::Key(c.toUpper().unicode()), c);
    } else if (step[1] == QLatin1String("key")) {
        press(window, QKeySequence::fromString(step.value(2))[0]);
    } else if (step[1] == QLatin1String("hover")) {
        QWindowSystemInterface::handleMouseEvent<QWindowSystemInterface::SynchronousDelivery>(window, at, window->mapToGlobal(at), Qt::NoButton, Qt::NoButton, QEvent::MouseMove);
    } else if (step[1] == QLatin1String("rclick")) {
        QWindowSystemInterface::handleMouseEvent<QWindowSystemInterface::SynchronousDelivery>(window, at, window->mapToGlobal(at), Qt::RightButton, Qt::RightButton, QEvent::MouseButtonPress);
        QWindowSystemInterface::handleMouseEvent<QWindowSystemInterface::SynchronousDelivery>(window, at, window->mapToGlobal(at), Qt::NoButton, Qt::RightButton, QEvent::MouseButtonRelease);
    } else if (step[1] == QLatin1String("wheel")) {
        const QPoint delta(0, step.value(4).toInt());
        QWindowSystemInterface::handleWheelEvent(window, at, window->mapToGlobal(at), delta, delta);
    }
}

static void playWhenSet(QQmlApplicationEngine &engine)
{
    for (const QString &line : qEnvironmentVariable("SKYRA_SHOT_INPUT").split(u'|', Qt::SkipEmptyParts)) {
        const QStringList step = line.trimmed().split(u' ');
        if (step.size() < 3)
            continue;
        QTimer::singleShot(step[0].toInt(), &engine, [&engine, step] {
            if (auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().value(0)))
                play(window, step);
        });
    }
}

int main(int argc, char *argv[])
{
    QCoreApplication::setApplicationName(QStringLiteral("skyra"));
    QCoreApplication::setApplicationVersion(QStringLiteral(SKYRA_VERSION));
    keepCrashLogs(QFileInfo(ChatStore::settingsPath()).path() + QStringLiteral("/crashes"));
    App::useZoom();
    if (!qEnvironmentVariableIsSet("QT_QUICK_CONTROLS_STYLE"))
        qputenv("QT_QUICK_CONTROLS_STYLE", "Basic");
    QGuiApplication app(argc, argv);
    QGuiApplication::setDesktopFileName(QStringLiteral("skyra"));
    QQuickWindow::setTextRenderType(QQuickWindow::NativeTextRendering);
    if (qEnvironmentVariableIsSet("SKYRA_SHOT"))
        QQuickWindow::setSceneGraphBackend(QStringLiteral("rhi"));
    useFonts();

    QQmlApplicationEngine engine;
    engine.setInitialProperties({{QStringLiteral("autoSend"), qEnvironmentVariable("SKYRA_SHOT_SEND")},
                                 {QStringLiteral("stylus"), hasStylus()}});
    QObject::connect(&engine, &QQmlApplicationEngine::objectCreationFailed, &app, [] { QCoreApplication::exit(1); }, Qt::QueuedConnection);
    engine.singletonInstance<Agent *>("Skyra", "Agent");
    engine.loadFromModule("Skyra", "Main");
    shootWhenSet(engine);
    playWhenSet(engine);
    if (const QString latency = qEnvironmentVariable("SKYRA_LATENCY"); !latency.isEmpty()) {
        auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().value(0));
        auto *ink = window ? window->findChild<PadInk *>() : nullptr;
        if (!ink)
            return 1;
        runLatencyTest(window, ink, latency, [](int code) { QCoreApplication::exit(code); });
    }
    return QCoreApplication::exec();
}
