#pragma once

#include "lines.h"
#include "stroke.h"

#include <QColor>
#include <QImage>
#include <QQuickItem>
#include <QtQml/qqmlregistration.h>
#include <atomic>

class QSGSimpleTextureNode;

class PadInk : public QQuickItem {
    Q_OBJECT
    QML_ELEMENT
    Q_PROPERTY(QColor color READ color WRITE setColor NOTIFY colorChanged)
    Q_PROPERTY(qreal fadedOpacity READ fadedOpacity WRITE setFadedOpacity NOTIFY fadedOpacityChanged)
    Q_PROPERTY(bool empty READ empty NOTIFY emptyChanged)
    Q_PROPERTY(bool canUndo READ canUndo NOTIFY canUndoChanged)
    Q_PROPERTY(QVariantList lines READ lines NOTIFY linesChanged)
    Q_PROPERTY(bool marked READ marked NOTIFY marksChanged)
    Q_PROPERTY(int wrongLine READ wrongLine NOTIFY marksChanged)
    Q_PROPERTY(qreal eraserRadius READ eraserRadius CONSTANT)

public:
    explicit PadInk(QQuickItem *parent = nullptr);

    QColor color() const { return ink; }
    void setColor(const QColor &color);
    qreal fadedOpacity() const { return faded; }
    void setFadedOpacity(qreal opacity);
    bool empty() const { return strokes.isEmpty(); }
    bool canUndo() const { return !history.isEmpty(); }
    QVariantList lines() const;
    bool marked() const { return isMarked; }
    int wrongLine() const { return wrongAt; }
    qreal eraserRadius() const;
    int framedSamples() const { return framed; }

    Q_INVOKABLE void press(QPointF at, qreal pressure, bool erase);
    Q_INVOKABLE void move(QPointF at, qreal pressure);
    Q_INVOKABLE void release();
    Q_INVOKABLE void undo();
    Q_INVOKABLE void clear();
    Q_INVOKABLE bool markWrong(int line);
    Q_INVOKABLE bool markRight();
    Q_INVOKABLE void clearMarks();
    Q_INVOKABLE QString toJson() const;
    Q_INVOKABLE bool fromJson(const QString &json);
    Q_INVOKABLE QVariantMap exportImage(const QString &path) const;

signals:
    void colorChanged();
    void fadedOpacityChanged();
    void emptyChanged();
    void canUndoChanged();
    void linesChanged();
    void marksChanged();
    void edited();

protected:
    QSGNode *updatePaintNode(QSGNode *old, UpdatePaintNodeData *) override;
    void geometryChange(const QRectF &now, const QRectF &before) override;
    void itemChange(ItemChange change, const ItemChangeData &data) override;

private:
    enum class Gesture { None, Draw, Erase };

    struct Layer {
        QImage coverage;
        QRect dirty;
    };

    struct Edit {
        bool added = false;
        QList<pad::Stroke> strokes;
    };

    pad::Target target(Layer &layer, QRect clip) const;
    void extend(QPointF at, qreal pressure);
    void eraseAlong(QPointF from, QPointF to);
    void drawTail();
    void restoreTail();
    void rescale();
    void resize();
    void repaint(const QRectF &area);
    void repaintAll();
    void record(Edit edit);
    void regroup();
    void noteEmpty(bool wasEmpty);
    void setMarks(bool marked, int wrong);
    void sync(QSGSimpleTextureNode *node, Layer &layer);

    QColor ink = Qt::white;
    qreal faded = 1;
    qreal scale = 1;
    Gesture gesture = Gesture::None;
    QList<pad::Stroke> strokes;
    QList<pad::Line> groups;
    QList<Edit> history;
    QList<pad::Stroke> erased;
    QPointF eraser;
    int nextId = 1;
    Layer layers[2];
    QImage tailBackup;
    QPoint tailAt;
    bool isMarked = false;
    int wrongAt = 0;
    int samples = 0;
    std::atomic<int> framed = 0;
};
