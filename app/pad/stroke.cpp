#include "stroke.h"

#include <QLineF>
#include <algorithm>
#include <cmath>
#include <utility>

namespace pad {

namespace {

const float thinnest = 1.1f;
const float widest = 4.7f;
const float mouse = 0.45f;
const float follow = 0.35f;
const qreal curveStep = 2.5;

struct Point {
    QPointF at;
    float width = 0;
};

Point point(const Stroke &stroke, qsizetype i)
{
    return {stroke.samples[i].at, widthOf(stroke.samples[i].level)};
}

Point midway(const Stroke &stroke, qsizetype i)
{
    const Point a = point(stroke, i);
    const Point b = point(stroke, i + 1);
    return {(a.at + b.at) / 2, (a.width + b.width) / 2};
}

QPointF device(const Target &target, QPointF at)
{
    return at * target.scale + target.offset;
}

QRect box(const Target &target, Point from, Point to)
{
    const QPointF a = device(target, from.at);
    const QPointF b = device(target, to.at);
    const qreal ra = from.width * target.scale / 2;
    const qreal rb = to.width * target.scale / 2;
    const QPoint topLeft(int(std::floor(std::min(a.x() - ra, b.x() - rb))) - 1, int(std::floor(std::min(a.y() - ra, b.y() - rb))) - 1);
    const QPoint bottomRight(int(std::ceil(std::max(a.x() + ra, b.x() + rb))), int(std::ceil(std::max(a.y() + ra, b.y() + rb))));
    return QRect(topLeft, bottomRight) & target.clip;
}

QRect segment(const Target &target, Point from, Point to)
{
    const QRect area = box(target, from, to);
    if (area.isEmpty())
        return {};
    const QPointF a = device(target, from.at);
    const QPointF b = device(target, to.at);
    const float ra = float(from.width * target.scale / 2);
    const float rb = float(to.width * target.scale / 2);
    const float dx = float(b.x() - a.x());
    const float dy = float(b.y() - a.y());
    const float length2 = dx * dx + dy * dy;
    for (int y = area.top(); y <= area.bottom(); y++) {
        uchar *row = target.image->scanLine(y);
        const float py = float(y + 0.5 - a.y());
        for (int x = area.left(); x <= area.right(); x++) {
            const float px = float(x + 0.5 - a.x());
            const float k = length2 > 0 ? std::clamp((px * dx + py * dy) / length2, 0.f, 1.f) : 0.f;
            const float ex = px - k * dx;
            const float ey = py - k * dy;
            const float cover = ra + k * (rb - ra) + 0.5f - std::sqrt(ex * ex + ey * ey);
            if (cover <= 0)
                continue;
            const uchar value = cover >= 1 ? 255 : uchar(cover * 255.f + 0.5f);
            if (value > row[x])
                row[x] = value;
        }
    }
    return area;
}

QRect curve(const Target &target, Point from, QPointF control, Point to)
{
    const qreal length = (QLineF(from.at, control).length() + QLineF(control, to.at).length()) * target.scale;
    const int steps = std::clamp(int(std::ceil(length / curveStep)), 1, 64);
    QRect dirty;
    Point last = from;
    for (int k = 1; k <= steps; k++) {
        const qreal u = qreal(k) / steps;
        const Point next{(1 - u) * (1 - u) * from.at + 2 * (1 - u) * u * control + u * u * to.at, from.width + float(u) * (to.width - from.width)};
        dirty |= segment(target, last, next);
        last = next;
    }
    return dirty;
}

std::pair<Point, Point> tail(const Stroke &stroke)
{
    const qsizetype n = stroke.samples.size();
    if (n == 1)
        return {point(stroke, 0), point(stroke, 0)};
    return {midway(stroke, n - 2), point(stroke, n - 1)};
}

qreal distance(QPointF p, QPointF a, QPointF b)
{
    const QPointF d = b - a;
    const qreal length2 = QPointF::dotProduct(d, d);
    const qreal k = length2 > 0 ? std::clamp(QPointF::dotProduct(p - a, d) / length2, 0.0, 1.0) : 0.0;
    return QLineF(p, a + k * d).length();
}

qreal distance(QPointF a0, QPointF a1, QPointF b0, QPointF b1)
{
    if (QLineF(a0, a1).intersects(QLineF(b0, b1)) == QLineF::BoundedIntersection)
        return 0;
    return std::min({distance(a0, b0, b1), distance(a1, b0, b1), distance(b0, a0, a1), distance(b1, a0, a1)});
}

}

float widthOf(float level)
{
    return thinnest + (widest - thinnest) * level;
}

void Stroke::add(QPointF at, float pressure)
{
    const float p = pressure < 0 ? mouse : std::clamp(pressure, 0.f, 1.f);
    const float level = samples.isEmpty() ? p : samples.last().level + follow * (p - samples.last().level);
    if (samples.isEmpty())
        path = QRectF(at, QSizeF(0, 0));
    else
        path = QRectF(QPointF(std::min(path.left(), at.x()), std::min(path.top(), at.y())), QPointF(std::max(path.right(), at.x()), std::max(path.bottom(), at.y())));
    samples.append({at, p, level});
}

QRectF Stroke::bounds() const
{
    float heaviest = 0;
    for (const Sample &sample : samples)
        heaviest = std::max(heaviest, sample.level);
    const qreal r = widthOf(heaviest) / 2;
    return path.adjusted(-r, -r, r, r);
}

QRect drawPiece(const Target &target, const Stroke &stroke, qsizetype index)
{
    if (index == 0)
        return segment(target, point(stroke, 0), midway(stroke, 0));
    return curve(target, midway(stroke, index - 1), stroke.samples[index].at, midway(stroke, index));
}

QRect tailRect(const Target &target, const Stroke &stroke)
{
    const auto [from, to] = tail(stroke);
    return box(target, from, to);
}

QRect drawTail(const Target &target, const Stroke &stroke)
{
    const auto [from, to] = tail(stroke);
    return segment(target, from, to);
}

QRect drawSettled(const Target &target, const Stroke &stroke)
{
    QRect dirty;
    for (qsizetype i = 0; i + 1 < stroke.samples.size(); i++)
        dirty |= drawPiece(target, stroke, i);
    return dirty;
}

QRect drawStroke(const Target &target, const Stroke &stroke)
{
    return drawSettled(target, stroke) | drawTail(target, stroke);
}

bool touches(const Stroke &stroke, QPointF from, QPointF to, qreal radius)
{
    const QRectF reach = QRectF(from, to).normalized().adjusted(-radius, -radius, radius, radius);
    const QRectF ink = stroke.bounds();
    if (!reach.intersects(ink))
        return false;
    const qreal limit = radius + (ink.width() - stroke.path.width()) / 2;
    if (stroke.samples.size() == 1)
        return distance(stroke.samples[0].at, from, to) <= limit;
    for (qsizetype i = 1; i < stroke.samples.size(); i++)
        if (distance(from, to, stroke.samples[i - 1].at, stroke.samples[i].at) <= limit)
            return true;
    return false;
}

}
