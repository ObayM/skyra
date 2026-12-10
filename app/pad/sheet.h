#pragma once

#include <QColor>
#include <QQuickPaintedItem>
#include <QtQml/qqmlregistration.h>

class PadSheet : public QQuickPaintedItem {
    Q_OBJECT
    QML_ELEMENT
    Q_PROPERTY(QColor color READ color WRITE setColor NOTIFY colorChanged)
    Q_PROPERTY(qreal spacing READ spacing WRITE setSpacing NOTIFY spacingChanged)

public:
    explicit PadSheet(QQuickItem *parent = nullptr);

    QColor color() const { return dot; }
    void setColor(const QColor &color);
    qreal spacing() const { return step; }
    void setSpacing(qreal spacing);

    void paint(QPainter *painter) override;

signals:
    void colorChanged();
    void spacingChanged();

private:
    QColor dot = Qt::white;
    qreal step = 22;
};
