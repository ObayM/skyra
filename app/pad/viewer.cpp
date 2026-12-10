#include "ink.h"
#include "input.h"
#include "latency.h"

#include <QFile>
#include <QFontDatabase>
#include <QGuiApplication>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QQmlApplicationEngine>
#include <QQuickWindow>
#include <QTextStream>
#include <QTimer>
#include <QtQml/QQmlExtensionPlugin>

Q_IMPORT_QML_PLUGIN(PadPlugin)

namespace {

struct Options {
    QString load;
    QString replay;
    QString mark;
    QString exportTo;
    QString save;
    QString shot;
    QString latency;
    bool confirm = false;
    bool eraser = false;
    bool bad = false;
};

Options parse(const QStringList &args)
{
    Options o;
    for (qsizetype i = 1; i < args.size(); i++) {
        const QString &a = args[i];
        const bool hasValue = i + 1 < args.size();
        if (a == "--replay" && hasValue)
            o.replay = args[++i];
        else if (a == "--mark" && hasValue)
            o.mark = args[++i];
        else if (a == "--export" && hasValue)
            o.exportTo = args[++i];
        else if (a == "--save" && hasValue)
            o.save = args[++i];
        else if (a == "--shot" && hasValue)
            o.shot = args[++i];
        else if (a == "--latency" && hasValue)
            o.latency = args[++i];
        else if (a == "--confirm")
            o.confirm = true;
        else if (a == "--eraser")
            o.eraser = true;
        else if (!a.startsWith("--") && o.load.isEmpty())
            o.load = a;
        else
            o.bad = true;
    }
    return o;
}

QByteArray read(const QString &path)
{
    if (path.isEmpty())
        return {};
    QFile file(path);
    return file.open(QIODevice::ReadOnly) ? file.readAll() : QByteArray();
}

QJsonArray groupsOf(PadInk *ink)
{
    QJsonArray groups;
    for (const QVariant &line : ink->lines())
        groups.append(QJsonArray::fromVariantList(line.toMap().value("strokes").toList()));
    return groups;
}

void printLines(QTextStream &out, PadInk *ink, const QByteArray &fixture)
{
    for (const QVariant &item : ink->lines()) {
        const QVariantMap line = item.toMap();
        out << QStringLiteral("line %1: y %2, height %3, %4 strokes\n")
                   .arg(line["number"].toInt())
                   .arg(line["y"].toDouble(), 0, 'f', 1)
                   .arg(line["height"].toDouble(), 0, 'f', 1)
                   .arg(line["strokes"].toList().size());
    }
    const QJsonArray expected = QJsonDocument::fromJson(fixture).object().value("expect").toArray();
    if (expected.isEmpty())
        return;
    const QJsonArray actual = groupsOf(ink);
    if (actual == expected) {
        out << "lines match the fixture\n";
        return;
    }
    out << "lines differ from the fixture\n  expected " << QJsonDocument(expected).toJson(QJsonDocument::Compact)
        << "\n  got      " << QJsonDocument(actual).toJson(QJsonDocument::Compact) << "\n";
}

}

int main(int argc, char **argv)
{
    QGuiApplication app(argc, argv);
    const Options options = parse(app.arguments());
    QTextStream out(stdout);
    if (options.bad) {
        out << "usage: padview [strokes.json] [--replay strokes.json] [--mark N|right] [--export out.png] [--save out.json] [--confirm] [--eraser] [--shot out.png] [--latency prefix]\n";
        return 2;
    }
    for (const char *weight : {"Regular", "Medium", "SemiBold"})
        QFontDatabase::addApplicationFont(QStringLiteral(":/fonts/Inter-%1.ttf").arg(weight));
    QGuiApplication::setFont(QFont(QStringLiteral("Inter")));

    QQmlApplicationEngine engine;
    engine.loadFromModule("PadViewer", "Viewer");
    if (engine.rootObjects().isEmpty())
        return 1;
    auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().first());
    auto *pad = window->findChild<QQuickItem *>(QStringLiteral("pad"));
    auto *ink = window->findChild<PadInk *>();
    if (!pad || !ink) {
        out << "the viewer has no pad\n";
        return 1;
    }

    const QByteArray fixture = read(options.replay.isEmpty() ? options.load : options.replay);
    if (!options.load.isEmpty() && !ink->fromJson(QString::fromUtf8(read(options.load)))) {
        out << "could not read " << options.load << "\n";
        return 1;
    }

    if (options.eraser)
        pad->setProperty("tool", QStringLiteral("eraser"));

    if (!options.latency.isEmpty()) {
        runLatencyTest(window, ink, options.latency, [&app](int code) { app.exit(code); });
        return app.exec();
    }

    const auto finish = [&] {
        if (!fixture.isEmpty())
            printLines(out, ink, fixture);
        if (options.mark == "right")
            out << "mark all right: " << (ink->markRight() ? "ok" : "no lines") << "\n";
        else if (!options.mark.isEmpty())
            out << "mark line " << options.mark << ": " << (ink->markWrong(options.mark.toInt()) ? "ok" : "no such line") << "\n";
        if (!options.exportTo.isEmpty())
            out << "export " << QJsonDocument(QJsonObject::fromVariantMap(ink->exportImage(options.exportTo))).toJson(QJsonDocument::Compact) << "\n";
        if (!options.save.isEmpty()) {
            QFile file(options.save);
            const bool saved = file.open(QIODevice::WriteOnly) && file.write(ink->toJson().toUtf8()) > 0;
            out << "save " << options.save << ": " << (saved ? "ok" : "failed") << "\n";
        }
        if (options.confirm)
            QMetaObject::invokeMethod(pad, "askClear");
        out.flush();
        if (options.shot.isEmpty())
            return;
        QTimer::singleShot(700, window, [window, &options, &app] {
            app.exit(window->grabWindow().save(options.shot) ? 0 : 1);
        });
    };

    QTimer::singleShot(400, window, [&] {
        if (options.replay.isEmpty())
            finish();
        else
            replay(window, ink, readScript(fixture), finish);
    });
    return app.exec();
}
