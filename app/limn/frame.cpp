#include "frame.h"

#include "text.h"

#include <algorithm>
#include <cmath>

namespace limn {

namespace {

const double plotPad = 16;
const double linePad = 24;

QString tickText(double v, double step)
{
    const int digits = std::clamp(int(-std::floor(std::log10(step))) + 1, 0, 12);
    return withMinus(shortNum(QString::number(v, 'f', digits).toDouble()));
}

std::vector<double> stops(double lo, double hi, double step)
{
    std::vector<double> out;
    for (double t = std::ceil(lo / step) * step; t <= hi + step * 1e-9; t += step)
        out.push_back(std::abs(t) < step * 1e-6 ? 0 : t);
    return out;
}

double niceStep(double lo, double hi, double most)
{
    const double pow = std::pow(10.0, std::floor(std::log10((hi - lo) / most)));
    for (double m : {1.0, 2.0, 5.0, 10.0, 20.0, 50.0})
        if (double(stops(lo, hi, m * pow).size()) <= most)
            return m * pow;
    return 100 * pow;
}

double crisp(double v)
{
    return std::round(v - 0.5) + 0.5;
}

}

Frame Frame::plane(double W, double H, double xMin, double xMax, double yMin, double yMax, bool equal, bool grid)
{
    Frame f;
    f.W = W;
    f.H = H;
    f.xMin = xMin;
    f.xMax = xMax;
    f.yMin = yMin;
    f.yMax = yMax;
    f.left = grid && xMin >= 0 ? 40 : plotPad;
    f.top = plotPad;
    f.right = W - plotPad;
    f.bottom = H - (grid && yMin >= 0 ? 28 : plotPad);
    const double innerW = f.right - f.left, innerH = f.bottom - f.top;
    f.sx = equal ? std::min(innerW / (xMax - xMin), innerH / (yMax - yMin)) : innerW / (xMax - xMin);
    f.sy = equal ? f.sx : innerH / (yMax - yMin);
    f.padX = f.left + (innerW - f.sx * (xMax - xMin)) / 2;
    f.padY = H - f.bottom + (innerH - f.sy * (yMax - yMin)) / 2;
    return f;
}

Frame Frame::line(double W, double H, double xMin, double xMax)
{
    Frame f;
    f.numberline = true;
    f.W = W;
    f.H = H;
    f.xMin = xMin;
    f.xMax = xMax;
    f.padX = linePad;
    f.sx = (W - 2 * linePad) / (xMax - xMin);
    return f;
}

double Frame::axisX() const { return toX(std::clamp(0.0, xMin, xMax)); }

double Frame::axisY() const { return toY(std::clamp(0.0, yMin, yMax)); }

Axes drawAxes(const Frame &f, bool grid, bool axes, const QString &xTitle, const QString &yTitle)
{
    Axes out;
    if (f.numberline) {
        const double mid = crisp(f.H / 2);
        out.lines.append(QPolygonF{{0, mid}, {f.W, mid}});
        const double step = niceStep(f.xMin, f.xMax, std::clamp(std::floor(f.W / 110), 4.0, 10.0));
        for (double t : stops(f.xMin, f.xMax, step)) {
            const double X = f.toX(t);
            out.lines.append(QPolygonF{{crisp(X), mid - 5}, {crisp(X), mid + 5}});
            out.ticks.push_back({{X, mid + 22}, tickText(t, step), 1, false});
        }
        if (!xTitle.isEmpty())
            out.ticks.push_back({{f.W - 8, mid - 14}, xTitle, 2, true});
        return out;
    }

    const double top = f.top, bottom = f.bottom, left = f.left, right = f.right;
    const double ax = f.axisX(), ay = f.axisY();
    if (grid) {
        const double sx = niceStep(f.xMin, f.xMax, f.W < 420 ? 4 : 6);
        const double sy = niceStep(f.yMin, f.yMax, f.H < 260 ? 4 : 6);
        const bool xBelow = ay <= f.H - 22;
        const bool yRight = ax < 30;
        for (double t : stops(f.xMin, f.xMax, sx)) {
            const double X = f.toX(t);
            out.grid.append(QPolygonF{{crisp(X), top}, {crisp(X), bottom}});
            if (t != 0)
                out.ticks.push_back({{X, xBelow ? ay + 18 : ay - 8}, tickText(t, sx), 1, false});
        }
        for (double t : stops(f.yMin, f.yMax, sy)) {
            const double Y = f.toY(t);
            out.grid.append(QPolygonF{{left, crisp(Y)}, {right, crisp(Y)}});
            if (t != 0)
                out.ticks.push_back({{yRight ? ax + 8 : ax - 8, Y + 4}, tickText(t, sy), yRight ? 0 : 2, false});
        }
    }
    if (axes) {
        if (f.xMin <= 0 && f.xMax >= 0)
            out.lines.append(QPolygonF{{crisp(f.toX(0)), bottom}, {crisp(f.toX(0)), top}});
        if (f.yMin <= 0 && f.yMax >= 0)
            out.lines.append(QPolygonF{{left, crisp(f.toY(0))}, {right, crisp(f.toY(0))}});
    }
    if (!xTitle.isEmpty())
        out.ticks.push_back({{right - 4, ay - top >= 24 ? ay - 10 : ay + 24}, xTitle, 2, true});
    if (!yTitle.isEmpty()) {
        const bool titleRight = ax < right - 80;
        out.ticks.push_back({{titleRight ? ax + 12 : ax - 12, top + 10}, yTitle, titleRight ? 0 : 2, true});
    }
    return out;
}

}
