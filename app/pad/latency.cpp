#include "latency.h"

#include "ink.h"
#include "input.h"

#include <QElapsedTimer>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QQuickWindow>
#include <QTextStream>
#include <QTimer>
#include <QtMath>
#include <algorithm>
#include <memory>
#include <mutex>

namespace {

const int points = 750;
const int interval = 4;

struct Run {
    QQuickWindow *window = nullptr;
    PadInk *ink = nullptr;
    QString prefix;
    std::function<void(int)> done;
    QElapsedTimer clock;
    std::mutex lock;
    QList<qint64> sent;
    int base = 0;
    int reported = 0;
    int synced = 0;
    bool active = false;
    qint64 lastSwap = 0;
    qint64 syncStart = 0;
    std::vector<qint64> latency;
    std::vector<qint64> frames;
    std::vector<qint64> renderCost;
    std::vector<qint64> handling;
    QList<QPointF> path;
    QList<qreal> pressure;
    bool pen = false;
    int step = 0;
    QTimer ticker;
    std::function<void()> then;
    QStringList report;
};

QString stats(std::vector<qint64> v)
{
    if (v.empty())
        return QStringLiteral("none");
    std::sort(v.begin(), v.end());
    auto ms = [](qint64 ns) { return QString::number(ns / 1e6, 'f', 2); };
    return QStringLiteral("p50 %1 ms, p95 %2 ms, max %3 ms (%4 samples)")
        .arg(ms(v[v.size() / 2]), ms(v[std::min(v.size() - 1, v.size() * 95 / 100)]), ms(v.back()))
        .arg(v.size());
}

QList<QPointF> cursive(QSizeF area)
{
    QList<QPointF> out;
    for (int i = 0; i < points; i++) {
        const qreal t = qreal(i) / (points - 1);
        const qreal loop = 2 * M_PI * 11 * t;
        out.append({30 + (area.width() - 70) * t + 16 * std::sin(loop), area.height() * 0.45 + 30 * std::cos(loop) + area.height() * 0.22 * std::sin(2 * M_PI * t)});
    }
    return out;
}

int lastStrokeSize(PadInk *ink)
{
    const QJsonArray strokes = QJsonDocument::fromJson(ink->toJson().toUtf8()).object().value("strokes").toArray();
    return strokes.isEmpty() ? 0 : int(strokes.last().toObject().value("points").toArray().size() / 3);
}

void send(const std::shared_ptr<Run> &run, QEvent::Type mouse, QEvent::Type tablet, QPointF at, qreal pressure)
{
    const QPointF scene = run->ink->mapToScene(at);
    if (run->pen)
        sendPen(run->window, tablet, scene, pressure);
    else
        sendMouse(run->window, mouse, scene);
}

void tick(const std::shared_ptr<Run> &run)
{
    if (run->step >= run->path.size()) {
        run->ticker.stop();
        send(run, QEvent::MouseButtonRelease, QEvent::TabletRelease, run->path.last(), 0);
        QTimer::singleShot(300, run->window, run->then);
        return;
    }
    const int i = run->step++;
    const qint64 start = run->clock.nsecsElapsed();
    {
        std::lock_guard guard(run->lock);
        run->sent.append(start);
    }
    send(run, i == 0 ? QEvent::MouseButtonPress : QEvent::MouseMove, i == 0 ? QEvent::TabletPress : QEvent::TabletMove, run->path[i], run->pressure[i]);
    run->handling.push_back(run->clock.nsecsElapsed() - start);
}

void stroke(const std::shared_ptr<Run> &run, bool pen, std::function<void()> then)
{
    {
        std::lock_guard guard(run->lock);
        run->sent.clear();
        run->latency.clear();
        run->frames.clear();
        run->renderCost.clear();
        run->base = run->ink->framedSamples();
        run->reported = run->base;
        run->synced = run->base;
        run->active = true;
        run->lastSwap = 0;
    }
    run->handling.clear();
    run->pen = pen;
    run->step = 0;
    run->then = std::move(then);
    run->ticker.start();
}

void record(const std::shared_ptr<Run> &run, const QString &what)
{
    std::lock_guard guard(run->lock);
    run->active = false;
    run->report << QStringLiteral("%1: input to frame %2").arg(what, stats(run->latency));
    run->report << QStringLiteral("%1: frame interval %2").arg(what, stats(run->frames));
    run->report << QStringLiteral("%1: render thread sync+render %2").arg(what, stats(run->renderCost));
    run->report << QStringLiteral("%1: gui handling per event %2").arg(what, stats(run->handling));
    run->report << QStringLiteral("%1: points sent %2, points in the stroke %3").arg(what).arg(run->path.size()).arg(lastStrokeSize(run->ink));
}

void finish(const std::shared_ptr<Run> &run)
{
    const QString shot = run->prefix + QStringLiteral("-latency.png");
    run->window->grabWindow().save(shot);
    run->report << QStringLiteral("shot %1").arg(shot);
    QTextStream out(stdout);
    for (const QString &line : std::as_const(run->report))
        out << line << "\n";
    out.flush();
    run->done(0);
}

}

void runLatencyTest(QQuickWindow *window, PadInk *ink, const QString &prefix, std::function<void(int)> done)
{
    auto run = std::make_shared<Run>();
    run->window = window;
    run->ink = ink;
    run->prefix = prefix.endsWith(".png") ? prefix.chopped(4) : prefix;
    run->done = std::move(done);
    run->clock.start();
    run->ticker.setTimerType(Qt::PreciseTimer);
    run->ticker.setInterval(interval);
    QObject::connect(&run->ticker, &QTimer::timeout, window, [run] { tick(run); });
    QObject::connect(window, &QQuickWindow::beforeSynchronizing, window, [run] {
        std::lock_guard guard(run->lock);
        run->syncStart = run->clock.nsecsElapsed();
    }, Qt::DirectConnection);
    QObject::connect(window, &QQuickWindow::afterSynchronizing, window, [run] {
        std::lock_guard guard(run->lock);
        run->synced = run->ink->framedSamples();
    }, Qt::DirectConnection);
    QObject::connect(window, &QQuickWindow::afterRendering, window, [run] {
        std::lock_guard guard(run->lock);
        if (run->active)
            run->renderCost.push_back(run->clock.nsecsElapsed() - run->syncStart);
    }, Qt::DirectConnection);
    QObject::connect(window, &QQuickWindow::frameSwapped, window, [run] {
        std::lock_guard guard(run->lock);
        const qint64 now = run->clock.nsecsElapsed();
        if (!run->active)
            return;
        if (run->lastSwap > 0)
            run->frames.push_back(now - run->lastSwap);
        run->lastSwap = now;
        for (int k = run->reported + 1; k <= run->synced; k++) {
            const qsizetype i = k - run->base - 1;
            if (i >= 0 && i < run->sent.size())
                run->latency.push_back(now - run->sent[i]);
        }
        run->reported = std::max(run->reported, run->synced);
    }, Qt::DirectConnection);

    QTimer::singleShot(1500, window, [run] {
        run->path = cursive({run->ink->width(), std::min(run->ink->height(), 360.0)});
        for (int i = 0; i < points; i++)
            run->pressure.append(0.3 + 0.25 * std::sin(i * 0.05));
        stroke(run, false, [run] {
            record(run, "mouse");
            run->ink->clear();
            stroke(run, true, [run] {
                record(run, "pen");
                finish(run);
            });
        });
    });
}
