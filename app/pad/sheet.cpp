#include "sheet.h"

#include <QPainter>

PadSheet::PadSheet(QQuickItem *parent)
    : QQuickPaintedItem(parent)
{
}

void PadSheet::setColor(const QColor &color)
{
    if (color == dot)
        return;
    dot = color;
    update();
    emit colorChanged();
}

void PadSheet::setSpacing(qreal spacing)
{
    if (qFuzzyCompare(spacing, step) || spacing <= 0)
        return;
    step = spacing;
    update();
    emit spacingChanged();
}

void PadSheet::paint(QPainter *painter)
{
    painter->setRenderHint(QPainter::Antialiasing);
    painter->setPen(Qt::NoPen);
    painter->setBrush(dot);
    for (qreal y = step / 2; y < height(); y += step)
        for (qreal x = step / 2; x < width(); x += step)
            painter->drawEllipse(QPointF(x, y), 1, 1);
}
