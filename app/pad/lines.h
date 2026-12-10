#pragma once

#include <QList>
#include <QRectF>

namespace pad {

struct Line {
    QRectF box;
    QList<int> strokes;
};

QList<Line> groupLines(const QList<QRectF> &bounds);

}
