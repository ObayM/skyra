#include <QFontDatabase>
#include <QGuiApplication>
#include <QQmlApplicationEngine>
#include <QQuickWindow>
#include <QTimer>

static void useInter()
{
    for (const char *weight : {"Regular", "Medium", "SemiBold", "Bold"})
        QFontDatabase::addApplicationFont(QStringLiteral(":/qt/qml/Skyra/fonts/Inter-%1.ttf").arg(QLatin1StringView(weight)));
    QGuiApplication::setFont(QFont(QStringList{QStringLiteral("Inter"), QStringLiteral("IBM Plex Sans Arabic")}));
}

static void shootWhenSet(QQmlApplicationEngine &engine)
{
    const QString path = qEnvironmentVariable("SKYRA_SHOT");
    if (path.isEmpty())
        return;
    const int delay = qEnvironmentVariableIsSet("SKYRA_SHOT_DELAY") ? qEnvironmentVariableIntValue("SKYRA_SHOT_DELAY") : 2500;
    QTimer::singleShot(delay, &engine, [&engine, path] {
        if (auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().value(0)))
            window->grabWindow().save(path);
        QCoreApplication::quit();
    });
}

int main(int argc, char *argv[])
{
    QGuiApplication app(argc, argv);
    QGuiApplication::setApplicationName(QStringLiteral("skyra"));
    QGuiApplication::setDesktopFileName(QStringLiteral("skyra"));
    QQuickWindow::setTextRenderType(QQuickWindow::NativeTextRendering);
    if (qEnvironmentVariableIsSet("SKYRA_SHOT"))
        QQuickWindow::setSceneGraphBackend(QStringLiteral("rhi"));
    useInter();

    QQmlApplicationEngine engine;
    engine.setInitialProperties({{QStringLiteral("autoSend"), qEnvironmentVariable("SKYRA_SHOT_SEND")}});
    QObject::connect(&engine, &QQmlApplicationEngine::objectCreationFailed, &app, [] { QCoreApplication::exit(1); }, Qt::QueuedConnection);
    engine.loadFromModule("Skyra", "Main");
    shootWhenSet(engine);
    return QCoreApplication::exec();
}
