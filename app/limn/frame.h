#pragma once

#include <QList>
#include <QPolygonF>
#include <QString>
#include <vector>

namespace limn {

struct Tick {
    QPointF at;
    QString text;
    int anchor = 0;
    bool title = false;
};

struct Frame {
    bool numberline = false;
    double W = 0, H = 0;
    double xMin = 0, xMax = 1, yMin = 0, yMax = 1;
    double padX = 0, padY = 0, sx = 1, sy = 1;
    double left = 0, top = 0, right = 0, bottom = 0;

    static Frame plane(double W, double H, double xMin, double xMax, double yMin, double yMax, bool equal, bool grid);
    static Frame line(double W, double H, double xMin, double xMax);

    double toX(double x) const { return padX + (x - xMin) * sx; }
    double toY(double y) const { return numberline ? H / 2 : H - padY - (y - yMin) * sy; }
    double fromX(double px) const { return xMin + (px - padX) / sx; }
    double fromY(double py) const { return numberline ? 0 : yMin + (H - padY - py) / sy; }
    double axisX() const;
    double axisY() const;
    double scale() const { return sx; }
};

struct Axes {
    QList<QPolygonF> grid;
    QList<QPolygonF> lines;
    std::vector<Tick> ticks;
};

Axes drawAxes(const Frame &f, bool grid, bool axes, const QString &xTitle, const QString &yTitle);

}
