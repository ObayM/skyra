#include <QFontDatabase>
#include <QGuiApplication>
#include <QKeyEvent>
#include <QKeySequence>
#include <QMouseEvent>
#include <QQmlApplicationEngine>
#include <QQuickWindow>
#include <QTimer>
#include <QtQml/QQmlExtensionPlugin>

Q_IMPORT_QML_PLUGIN(LimnPlugin)

static void useFonts()
{
    for (const char *family : {"Inter", "IBMPlexSansArabic"})
        for (const char *weight : {"Regular", "Medium", "SemiBold", "Bold"})
            QFontDatabase::addApplicationFont(QStringLiteral(":/qt/qml/Skyra/fonts/%1-%2.ttf").arg(QLatin1StringView(family), QLatin1StringView(weight)));
    QGuiApplication::setFont(QFont(QStringList{QStringLiteral("Inter"), QStringLiteral("IBM Plex Sans Arabic")}));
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

static void send(QQuickWindow *window, QEvent::Type type, int key, const QString &text = {})
{
    QKeyEvent event(type, key, Qt::NoModifier, text);
    QCoreApplication::sendEvent(window, &event);
}

static void play(QQuickWindow *window, const QStringList &step)
{
    if (step[1] == QLatin1String("click")) {
        const QPointF at(step.value(2).toDouble(), step.value(3).toDouble());
        QMouseEvent press(QEvent::MouseButtonPress, at, window->mapToGlobal(at), Qt::LeftButton, Qt::LeftButton, Qt::NoModifier);
        QMouseEvent release(QEvent::MouseButtonRelease, at, window->mapToGlobal(at), Qt::LeftButton, Qt::NoButton, Qt::NoModifier);
        QCoreApplication::sendEvent(window, &press);
        QCoreApplication::sendEvent(window, &release);
    } else if (step[1] == QLatin1String("type")) {
        for (const QChar c : step.mid(2).join(u' ')) {
            send(window, QEvent::KeyPress, 0, c);
            send(window, QEvent::KeyRelease, 0, c);
        }
    } else if (step[1] == QLatin1String("key")) {
        const int key = QKeySequence::fromString(step.value(2))[0].key();
        send(window, QEvent::KeyPress, key);
        send(window, QEvent::KeyRelease, key);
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
    QGuiApplication app(argc, argv);
    QGuiApplication::setApplicationName(QStringLiteral("skyra"));
    QGuiApplication::setDesktopFileName(QStringLiteral("skyra"));
    QQuickWindow::setTextRenderType(QQuickWindow::NativeTextRendering);
    if (qEnvironmentVariableIsSet("SKYRA_SHOT"))
        QQuickWindow::setSceneGraphBackend(QStringLiteral("rhi"));
    useFonts();

    QQmlApplicationEngine engine;
    engine.setInitialProperties({{QStringLiteral("autoSend"), qEnvironmentVariable("SKYRA_SHOT_SEND")},
                                 {QStringLiteral("autoBook"), qEnvironmentVariable("SKYRA_SHOT_BOOK")}});
    QObject::connect(&engine, &QQmlApplicationEngine::objectCreationFailed, &app, [] { QCoreApplication::exit(1); }, Qt::QueuedConnection);
    engine.loadFromModule("Skyra", "Main");
    shootWhenSet(engine);
    playWhenSet(engine);
    return QCoreApplication::exec();
}
