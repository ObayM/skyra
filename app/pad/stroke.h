#pragma once

#include <QImage>
#include <QList>
#include <QPointF>
#include <QRectF>

namespace pad {

struct Sample {
    QPointF at;
    float pressure = 0;
    float level = 0;
};

struct Stroke {
    int id = 0;
    int line = 0;
    bool faded = false;
    QList<Sample> samples;
    QRectF path;

    void add(QPointF at, float pressure);
    QRectF bounds() const;
};

struct Target {
    QImage *image = nullptr;
    qreal scale = 1;
    QPointF offset;
    QRect clip;
};

float widthOf(float level);

QRect drawPiece(const Target &target, const Stroke &stroke, qsizetype index);
QRect drawTail(const Target &target, const Stroke &stroke);
QRect tailRect(const Target &target, const Stroke &stroke);
QRect drawStroke(const Target &target, const Stroke &stroke);
QRect drawSettled(const Target &target, const Stroke &stroke);

bool touches(const Stroke &stroke, QPointF from, QPointF to, qreal radius);

}
