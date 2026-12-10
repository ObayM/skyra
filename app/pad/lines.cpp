#include "lines.h"

#include <QHash>
#include <algorithm>
#include <numeric>

namespace pad {

namespace {

enum class Kind { Normal, Dot, Flat, Tall };

struct Sets {
    QList<int> parent;

    explicit Sets(qsizetype n)
        : parent(n)
    {
        std::iota(parent.begin(), parent.end(), 0);
    }

    int find(int i)
    {
        while (parent[i] != i)
            i = parent[i] = parent[parent[i]];
        return i;
    }

    void unite(int a, int b) { parent[find(a)] = find(b); }
};

struct Row {
    QRectF box;
    QList<int> members;
};

qreal overlap(const QRectF &a, const QRectF &b)
{
    return std::min(a.bottom(), b.bottom()) - std::max(a.top(), b.top());
}

qreal verticalGap(const QRectF &a, const QRectF &b)
{
    return std::max({0.0, a.top() - b.bottom(), b.top() - a.bottom()});
}

qreal horizontalGap(const QRectF &a, const QRectF &b)
{
    return std::max({0.0, a.left() - b.right(), b.left() - a.right()});
}

QRectF unite(const QRectF &a, const QRectF &b)
{
    return a.isNull() ? b : a.united(b);
}

qreal typicalHeight(const QList<QRectF> &bounds)
{
    QList<qreal> heights;
    for (const QRectF &r : bounds)
        if (r.height() >= 0.4 * r.width() && std::max(r.width(), r.height()) >= 8)
            heights.append(r.height());
    if (heights.isEmpty())
        for (const QRectF &r : bounds)
            heights.append(r.height());
    const auto middle = heights.begin() + heights.size() / 2;
    std::nth_element(heights.begin(), middle, heights.end());
    return std::max(*middle, 12.0);
}

Kind classify(const QRectF &r, qreal h)
{
    if (std::max(r.width(), r.height()) < 0.3 * h)
        return Kind::Dot;
    if (r.height() < 0.3 * h || (r.width() > 3 * r.height() && r.height() < 0.5 * h))
        return Kind::Flat;
    if (r.height() > 1.8 * h)
        return Kind::Tall;
    return Kind::Normal;
}

QList<int> stacked(const QList<QRectF> &bounds, const QList<Kind> &kinds, const QRectF &bar, qreal h, bool above)
{
    QList<int> found;
    for (qsizetype i = 0; i < bounds.size(); i++) {
        const QRectF &s = bounds[i];
        if (kinds[i] != Kind::Normal || s.left() < bar.left() - 0.3 * h || s.right() > bar.right() + 0.3 * h)
            continue;
        const qreal distance = above ? bar.top() - s.bottom() : s.top() - bar.bottom();
        if (distance >= -0.3 * h && distance <= 0.55 * h)
            found.append(int(i));
    }
    return found;
}

int nearestRow(const QList<QRectF> &cores, const QRectF &s, qreal h)
{
    int best = -1;
    qreal bestScore = 0;
    for (qsizetype k = 0; k < cores.size(); k++) {
        const qreal y = s.center().y();
        const qreal dy = std::max({0.0, cores[k].top() - y, y - cores[k].bottom()});
        if (dy > 0.8 * h)
            continue;
        const qreal score = dy + 0.1 * horizontalGap(cores[k], s);
        if (best < 0 || score < bestScore) {
            best = int(k);
            bestScore = score;
        }
    }
    return best;
}

int widestOverlap(const QList<QRectF> &cores, const QRectF &s)
{
    int best = -1;
    qreal most = 0;
    for (qsizetype k = 0; k < cores.size(); k++) {
        const qreal shared = overlap(cores[k], s);
        if (shared > most) {
            best = int(k);
            most = shared;
        }
    }
    return best;
}

void absorb(Row &into, const Row &from)
{
    into.members += from.members;
    into.box = unite(into.box, from.box);
}

void mergeOverlapping(QList<Row> &rows)
{
    bool merged = true;
    while (merged) {
        merged = false;
        std::sort(rows.begin(), rows.end(), [](const Row &a, const Row &b) { return a.box.top() < b.box.top(); });
        QList<Row> kept;
        for (const Row &row : rows) {
            const auto into = std::find_if(kept.begin(), kept.end(), [&row](const Row &k) {
                return overlap(k.box, row.box) > 0.5 * std::min(k.box.height(), row.box.height());
            });
            if (into == kept.end()) {
                kept.append(row);
                continue;
            }
            absorb(*into, row);
            merged = true;
        }
        rows = kept;
    }
}

bool mergeMinor(QList<Row> &rows, qreal h)
{
    const auto minor = [h](const Row &row) { return row.box.height() < 0.65 * h; };
    for (qsizetype a = 0; a < rows.size(); a++) {
        if (!minor(rows[a]))
            continue;
        qsizetype best = -1;
        qreal bestGap = 0.5 * h;
        for (qsizetype b = 0; b < rows.size(); b++) {
            if (b == a || minor(rows[b]) || horizontalGap(rows[a].box, rows[b].box) >= h)
                continue;
            const qreal gap = verticalGap(rows[a].box, rows[b].box);
            if (gap < bestGap) {
                best = b;
                bestGap = gap;
            }
        }
        if (best >= 0) {
            absorb(rows[best], rows[a]);
            rows.removeAt(a);
            return true;
        }
    }
    return false;
}

QList<Row> looseRows(const QList<QRectF> &bounds, QList<int> loose, qreal h)
{
    std::sort(loose.begin(), loose.end(), [&bounds](int a, int b) { return bounds[a].center().y() < bounds[b].center().y(); });
    QList<Row> rows;
    qreal lastY = 0;
    for (int i : loose) {
        const qreal y = bounds[i].center().y();
        if (rows.isEmpty() || y - lastY >= 0.6 * h)
            rows.append(Row{});
        rows.last().members.append(i);
        rows.last().box = unite(rows.last().box, bounds[i]);
        lastY = y;
    }
    return rows;
}

}

QList<Line> groupLines(const QList<QRectF> &bounds)
{
    const qsizetype n = bounds.size();
    if (n == 0)
        return {};
    const qreal h = typicalHeight(bounds);
    QList<Kind> kinds;
    for (const QRectF &r : bounds)
        kinds.append(classify(r, h));

    Sets sets(n);
    QList<bool> core(n);
    for (qsizetype i = 0; i < n; i++)
        core[i] = kinds[i] == Kind::Normal;
    for (qsizetype i = 0; i < n; i++)
        for (qsizetype j = i + 1; j < n; j++)
            if (core[i] && core[j] && overlap(bounds[i], bounds[j]) > 0.3 * std::min(bounds[i].height(), bounds[j].height()))
                sets.unite(int(i), int(j));
    for (qsizetype b = 0; b < n; b++) {
        if (kinds[b] != Kind::Flat || bounds[b].width() < 0.6 * h)
            continue;
        const QList<int> above = stacked(bounds, kinds, bounds[b], h, true);
        const QList<int> below = stacked(bounds, kinds, bounds[b], h, false);
        if (above.isEmpty() || below.isEmpty())
            continue;
        core[b] = true;
        for (int i : above + below)
            sets.unite(int(b), i);
    }

    QList<Row> rows;
    QHash<int, qsizetype> rowOf;
    for (qsizetype i = 0; i < n; i++) {
        if (!core[i])
            continue;
        const int root = sets.find(int(i));
        if (!rowOf.contains(root)) {
            rowOf.insert(root, rows.size());
            rows.append(Row{});
        }
        Row &row = rows[rowOf.value(root)];
        row.members.append(int(i));
        row.box = unite(row.box, bounds[i]);
    }

    QList<QRectF> cores;
    for (const Row &row : rows)
        cores.append(row.box);
    QList<int> loose;
    for (qsizetype i = 0; i < n; i++) {
        if (core[i])
            continue;
        const bool tall = kinds[i] == Kind::Tall;
        const int k = tall ? widestOverlap(cores, bounds[i]) : nearestRow(cores, bounds[i], h);
        if (k < 0) {
            loose.append(int(i));
            continue;
        }
        rows[k].members.append(int(i));
        if (!tall)
            rows[k].box = unite(rows[k].box, bounds[i]);
    }
    rows += looseRows(bounds, loose, h);

    do
        mergeOverlapping(rows);
    while (mergeMinor(rows, h));

    std::sort(rows.begin(), rows.end(), [](const Row &a, const Row &b) { return a.box.center().y() < b.box.center().y(); });
    QList<Line> lines;
    for (Row &row : rows) {
        std::sort(row.members.begin(), row.members.end());
        lines.append({row.box, row.members});
    }
    return lines;
}

}
