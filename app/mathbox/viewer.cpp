#include <QElapsedTimer>
#include <QFile>
#include <QFontDatabase>
#include <QGuiApplication>
#include <QImage>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QKeyEvent>
#include <QKeySequence>
#include <QMouseEvent>
#include <QPainter>
#include <QQmlApplicationEngine>
#include <QQuickPaintedItem>
#include <QQuickWindow>
#include <QRegularExpression>
#include <QTextStream>
#include <QTimer>
#include <QtQml/QQmlExtensionPlugin>
#include <algorithm>

Q_IMPORT_QML_PLUGIN(MathBoxPlugin)
Q_IMPORT_QML_PLUGIN(LimnPlugin)
Q_IMPORT_QML_PLUGIN(PadPlugin)

namespace {

const QString benchLine = QStringLiteral("x = (-b +- sqrt(b^2 - 4*a*c))/(2*a) + 1/(1 + 1/(1 + x^2)) - sin^2(theta) + cos^2(theta)");

struct Options {
    QString lines;
    QString shot;
    QString mark;
    QString keys;
    QList<QPointF> clicks;
    int edit = 0;
    bool empty = false;
    bool bench = false;
    bool bad = false;
};

Options parse(const QStringList &args)
{
    Options o;
    for (qsizetype i = 1; i < args.size(); i++) {
        const QString &a = args[i];
        const bool hasValue = i + 1 < args.size();
        if (a == "--shot" && hasValue)
            o.shot = args[++i];
        else if (a == "--mark" && hasValue)
            o.mark = args[++i];
        else if (a == "--edit" && hasValue)
            o.edit = args[++i].toInt();
        else if (a == "--keys" && hasValue)
            o.keys = args[++i];
        else if (a == "--click" && hasValue) {
            const QStringList at = args[++i].split(u',');
            o.clicks.append(QPointF(at.value(0).toDouble(), at.value(1).toDouble()));
        }
        else if (a == "--empty")
            o.empty = true;
        else if (a == "--bench")
            o.bench = true;
        else if (!a.startsWith("--") && o.lines.isEmpty())
            o.lines = a;
        else
            o.bad = true;
    }
    return o;
}

void press(QQuickWindow *window, int key, const QString &text = {}, Qt::KeyboardModifiers modifiers = Qt::NoModifier)
{
    QKeyEvent down(QEvent::KeyPress, key, modifiers, text);
    QKeyEvent up(QEvent::KeyRelease, key, modifiers, text);
    QCoreApplication::sendEvent(window, &down);
    QCoreApplication::sendEvent(window, &up);
}

void keys(QQuickWindow *window, const QString &script)
{
    static const QRegularExpression named(QStringLiteral(R"(\{([^}]+)\})"));
    qsizetype from = 0;
    const auto type = [window](QStringView text) {
        for (const QChar c : text)
            press(window, 0, c);
    };
    for (const QRegularExpressionMatch &match : named.globalMatch(script)) {
        type(QStringView(script).mid(from, match.capturedStart() - from));
        from = match.capturedEnd();
        const QKeyCombination combo = QKeySequence::fromString(match.captured(1))[0];
        const QString text = combo.key() == Qt::Key_Backspace ? QStringLiteral("\b") : combo.key() == Qt::Key_Return ? QStringLiteral("\r") : QString();
        press(window, combo.key(), combo.keyboardModifiers() ? QString() : text, combo.keyboardModifiers());
    }
    type(QStringView(script).mid(from));
}

void click(QQuickWindow *window, QPointF at)
{
    QMouseEvent down(QEvent::MouseButtonPress, at, window->mapToGlobal(at), Qt::LeftButton, Qt::LeftButton, Qt::NoModifier);
    QMouseEvent up(QEvent::MouseButtonRelease, at, window->mapToGlobal(at), Qt::LeftButton, Qt::NoButton, Qt::NoModifier);
    QCoreApplication::sendEvent(window, &down);
    QCoreApplication::sendEvent(window, &up);
}

bool load(QQuickItem *box, const QStringList &lines)
{
    const QJsonObject saved{{"lines", QJsonArray::fromStringList(lines)}};
    QVariant ok;
    QMetaObject::invokeMethod(box, "load", Q_RETURN_ARG(QVariant, ok), Q_ARG(QVariant, QString::fromUtf8(QJsonDocument(saved).toJson())));
    return ok.toBool();
}

void edit(QQuickItem *box, int line)
{
    QMetaObject::invokeMethod(box, "edit", Q_ARG(QVariant, line - 1), Q_ARG(QVariant, QVariant()));
}

QString spread(QList<double> ms)
{
    if (ms.isEmpty())
        return QStringLiteral("no samples");
    std::sort(ms.begin(), ms.end());
    const auto at = [&ms](double q) { return ms[qMin(ms.size() - 1, qsizetype(q * ms.size()))]; };
    return QStringLiteral("p50 %1 ms, p95 %2 ms, max %3 ms").arg(at(0.5), 0, 'f', 3).arg(at(0.95), 0, 'f', 3).arg(ms.last(), 0, 'f', 3);
}

QQuickItem *named(QQuickItem *item, const QString &name)
{
    if (item->objectName() == name)
        return item;
    for (QQuickItem *child : item->childItems())
        if (QQuickItem *found = named(child, name))
            return found;
    return nullptr;
}

void bench(QQuickWindow *window, QQuickItem *box, QTextStream &out)
{
    load(box, {});
    edit(box, 1);
    window->grabWindow();
    QList<double> handle, paint, frame;
    QElapsedTimer clock;
    for (const QChar c : benchLine) {
        clock.start();
        press(window, 0, c);
        handle.append(clock.nsecsElapsed() / 1e6);
        if (auto *preview = qobject_cast<QQuickPaintedItem *>(named(window->contentItem(), QStringLiteral("preview"))); preview && preview->width() > 0) {
            QImage image(preview->size().toSize(), QImage::Format_ARGB32_Premultiplied);
            QPainter painter(&image);
            clock.start();
            preview->paint(&painter);
            paint.append(clock.nsecsElapsed() / 1e6);
        }
        clock.start();
        window->grabWindow();
        frame.append(clock.nsecsElapsed() / 1e6);
    }
    out << "typed " << benchLine.size() << " keys of: " << benchLine << "\n"
        << "key to typeset (input, notation, strict check, layout): " << spread(handle) << "\n"
        << "drawing the preview: " << spread(paint) << "\n"
        << "whole offscreen frame with readback: " << spread(frame) << "\n";
}

}

int main(int argc, char **argv)
{
    QGuiApplication app(argc, argv);
    const Options options = parse(app.arguments());
    QTextStream out(stdout);
    if (options.bad) {
        out << "usage: mathview [lines.txt] [--empty] [--edit N] [--click x,y].. [--keys text{Return}{Up}] [--mark N|right] [--shot out.png] [--bench]\n";
        return 2;
    }
    for (const char *weight : {"Regular", "Medium", "SemiBold"})
        QFontDatabase::addApplicationFont(QStringLiteral(":/fonts/Inter-%1.ttf").arg(weight));
    QFontDatabase::addApplicationFont(QStringLiteral(":/fonts/IBMPlexSansArabic-Regular.ttf"));
    QGuiApplication::setFont(QFont(QStringList{QStringLiteral("Inter"), QStringLiteral("IBM Plex Sans Arabic")}));

    QQmlApplicationEngine engine;
    engine.loadFromModule("MathViewer", "Viewer");
    if (engine.rootObjects().isEmpty())
        return 1;
    auto *window = qobject_cast<QQuickWindow *>(engine.rootObjects().first());
    auto *box = window->findChild<QQuickItem *>(QStringLiteral("box"));
    if (!box) {
        out << "the viewer has no math box\n";
        return 1;
    }
    window->requestActivate();

    if (!options.lines.isEmpty()) {
        QFile file(options.lines);
        if (!file.open(QIODevice::ReadOnly) || !load(box, QString::fromUtf8(file.readAll()).split(u'\n', Qt::SkipEmptyParts))) {
            out << "could not read " << options.lines << "\n";
            return 1;
        }
    } else if (options.empty) {
        load(box, {});
    }

    QTimer::singleShot(300, window, [&] {
        if (options.bench) {
            bench(window, box, out);
            out.flush();
            app.exit(0);
            return;
        }
        if (options.edit > 0)
            edit(box, options.edit);
        QVariant ok;
        if (options.mark == "right")
            QMetaObject::invokeMethod(box, "markRight", Q_RETURN_ARG(QVariant, ok));
        else if (!options.mark.isEmpty())
            QMetaObject::invokeMethod(box, "markWrong", Q_RETURN_ARG(QVariant, ok), Q_ARG(QVariant, options.mark.toInt()));
        if (!options.mark.isEmpty())
            out << "mark " << options.mark << ": " << (ok.toBool() ? "ok" : "no such line") << "\n";
        for (qsizetype n = 0; n < options.clicks.size(); n++)
            QTimer::singleShot(200 + 400 * n, window, [window, at = options.clicks[n]] { click(window, at); });
        QTimer::singleShot(200 + 400 * options.clicks.size(), window, [&] {
            if (!options.keys.isEmpty())
                keys(window, options.keys);
            QVariant working;
            QMetaObject::invokeMethod(box, "working", Q_RETURN_ARG(QVariant, working));
            out << working.toString() << "\n"
                << "current line " << box->property("current").toInt() + 1 << ", marked " << box->property("marked").toBool()
                << ", wrong line " << box->property("wrongLine").toInt() << ", note: " << window->property("note").toString() << "\n";
            out.flush();
            if (options.shot.isEmpty())
                return;
            QTimer::singleShot(700, window, [window, &options, &app] {
                app.exit(window->grabWindow().save(options.shot) ? 0 : 1);
            });
        });
    });
    return app.exec();
}
