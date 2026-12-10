#include "ink.h"

#include "texture.h"

#include <QFont>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QPainter>
#include <QPainterPath>
#include <QQuickWindow>
#include <QSGOpacityNode>
#include <QSGSimpleTextureNode>
#include <QtMath>
#include <algorithm>
#include <cstring>
#include <utility>

namespace {

const qreal eraserReach = 10;
const qsizetype historyLimit = 200;
const qreal exportPadding = 16;
const qreal exportGutter = 34;
const qreal exportZoom = 2;
const qreal exportLongest = 1568;
const int paperInk = 0x1a;

QRectF unite(const QRectF &a, const QRectF &b)
{
    return a.isNull() ? b : a.united(b);
}

double rounded(double value, double steps)
{
    return std::round(value * steps) / steps;
}

QImage tinted(const QImage &coverage, QRect area, QColor color)
{
    QImage piece(area.size(), QImage::Format_RGBA8888_Premultiplied);
    const int r = color.red();
    const int g = color.green();
    const int b = color.blue();
    const int a = color.alpha();
    for (int y = 0; y < area.height(); y++) {
        const uchar *in = coverage.constScanLine(area.top() + y) + area.left();
        uchar *out = piece.scanLine(y);
        for (int x = 0; x < area.width(); x++) {
            const int c = in[x] * a / 255;
            out[4 * x] = uchar(r * c / 255);
            out[4 * x + 1] = uchar(g * c / 255);
            out[4 * x + 2] = uchar(b * c / 255);
            out[4 * x + 3] = uchar(c);
        }
    }
    return piece;
}

void wipe(QImage &image, QRect area)
{
    for (int y = area.top(); y <= area.bottom(); y++)
        std::memset(image.scanLine(y) + area.left(), 0, size_t(area.width()));
}

QVariantMap describe(int number, const QRectF &box)
{
    return {{"number", number}, {"x", box.x()}, {"y", box.y()}, {"width", box.width()}, {"height", box.height()}};
}

}

PadInk::PadInk(QQuickItem *parent)
    : QQuickItem(parent)
{
    setFlag(ItemHasContents);
    resize();
}

qreal PadInk::eraserRadius() const
{
    return eraserReach;
}

void PadInk::setColor(const QColor &color)
{
    if (color == ink)
        return;
    ink = color;
    for (Layer &layer : layers)
        layer.dirty = layer.coverage.rect();
    update();
    emit colorChanged();
}

void PadInk::setFadedOpacity(qreal opacity)
{
    if (qFuzzyCompare(opacity, faded))
        return;
    faded = opacity;
    update();
    emit fadedOpacityChanged();
}

QVariantList PadInk::lines() const
{
    QVariantList list;
    for (qsizetype i = 0; i < groups.size(); i++) {
        QVariantMap line = describe(int(i + 1), groups[i].box);
        QVariantList members;
        for (int s : groups[i].strokes)
            members.append(s);
        line.insert("strokes", members);
        list.append(line);
    }
    return list;
}

void PadInk::press(QPointF at, qreal pressure, bool erase)
{
    release();
    clearMarks();
    if (erase) {
        gesture = Gesture::Erase;
        eraser = at;
        eraseAlong(at, at);
        return;
    }
    const bool wasEmpty = empty();
    gesture = Gesture::Draw;
    pad::Stroke stroke;
    stroke.id = nextId++;
    strokes.append(stroke);
    extend(at, pressure);
    noteEmpty(wasEmpty);
}

void PadInk::move(QPointF at, qreal pressure)
{
    if (gesture == Gesture::Draw) {
        extend(at, pressure);
    } else if (gesture == Gesture::Erase) {
        eraseAlong(eraser, at);
        eraser = at;
    }
}

void PadInk::release()
{
    const Gesture was = std::exchange(gesture, Gesture::None);
    if (was == Gesture::Draw) {
        tailBackup = {};
        record({true, {strokes.last()}});
    } else if (was == Gesture::Erase && !erased.isEmpty()) {
        record({false, std::exchange(erased, {})});
    }
}

void PadInk::undo()
{
    if (gesture != Gesture::None || history.isEmpty())
        return;
    clearMarks();
    const bool wasEmpty = empty();
    const Edit edit = history.takeLast();
    QRectF area;
    for (const pad::Stroke &stroke : edit.strokes) {
        area = unite(area, stroke.bounds());
        const auto at = std::lower_bound(strokes.begin(), strokes.end(), stroke.id, [](const pad::Stroke &s, int id) { return s.id < id; });
        if (edit.added)
            strokes.erase(at);
        else
            strokes.insert(at, stroke);
    }
    repaint(area);
    regroup();
    noteEmpty(wasEmpty);
    emit canUndoChanged();
    emit edited();
}

void PadInk::clear()
{
    release();
    if (strokes.isEmpty())
        return;
    clearMarks();
    const QList<pad::Stroke> all = std::exchange(strokes, {});
    repaintAll();
    record({false, all});
    emit emptyChanged();
}

bool PadInk::markWrong(int line)
{
    if (gesture != Gesture::None || line < 1 || line > groups.size())
        return false;
    setMarks(true, line);
    return true;
}

bool PadInk::markRight()
{
    if (gesture != Gesture::None || groups.isEmpty())
        return false;
    setMarks(true, 0);
    return true;
}

void PadInk::clearMarks()
{
    setMarks(false, 0);
}

QString PadInk::toJson() const
{
    QJsonArray list;
    for (const pad::Stroke &stroke : strokes) {
        QJsonArray points;
        for (const pad::Sample &sample : stroke.samples) {
            points.append(rounded(sample.at.x(), 100));
            points.append(rounded(sample.at.y(), 100));
            points.append(rounded(sample.pressure, 1000));
        }
        list.append(QJsonObject{{"points", points}});
    }
    return QString::fromUtf8(QJsonDocument(QJsonObject{{"strokes", list}}).toJson(QJsonDocument::Compact));
}

bool PadInk::fromJson(const QString &json)
{
    const QJsonDocument document = QJsonDocument::fromJson(json.toUtf8());
    if (!document.isObject())
        return false;
    release();
    const bool wasEmpty = empty();
    QList<pad::Stroke> loaded;
    for (const QJsonValue &item : document.object().value("strokes").toArray()) {
        const QJsonArray points = item.toObject().value("points").toArray();
        pad::Stroke stroke;
        stroke.id = nextId++;
        for (qsizetype i = 0; i + 2 < points.size(); i += 3)
            stroke.add({points[i].toDouble(), points[i + 1].toDouble()}, float(points[i + 2].toDouble()));
        if (!stroke.samples.isEmpty())
            loaded.append(stroke);
    }
    strokes = loaded;
    history.clear();
    setMarks(false, 0);
    repaintAll();
    regroup();
    noteEmpty(wasEmpty);
    emit canUndoChanged();
    return true;
}

QVariantMap PadInk::exportImage(const QString &path) const
{
    if (strokes.isEmpty())
        return {};
    QRectF content;
    for (const pad::Stroke &stroke : strokes)
        content = unite(content, stroke.bounds());
    content.adjust(-exportPadding, -exportPadding, exportPadding, exportPadding);
    const qreal zoom = std::min(exportZoom, exportLongest / std::max(content.width() + exportGutter, content.height()));
    const int margin = qRound(exportGutter * zoom);
    const QSize size(qCeil(content.width() * zoom) + margin, qCeil(content.height() * zoom));
    const QPointF origin = QPointF(margin, 0) - content.topLeft() * zoom;

    QImage coverage(size, QImage::Format_Alpha8);
    coverage.fill(0);
    const pad::Target target{&coverage, zoom, origin, coverage.rect()};
    for (const pad::Stroke &stroke : strokes)
        pad::drawStroke(target, stroke);

    QImage page(size, QImage::Format_RGB32);
    for (int y = 0; y < size.height(); y++) {
        const uchar *in = coverage.constScanLine(y);
        auto *out = reinterpret_cast<QRgb *>(page.scanLine(y));
        for (int x = 0; x < size.width(); x++) {
            const int v = 255 - in[x] * (255 - paperInk) / 255;
            out[x] = qRgb(v, v, v);
        }
    }

    QPainter painter(&page);
    painter.setRenderHint(QPainter::Antialiasing);
    QFont font(QStringLiteral("Inter"));
    font.setPixelSize(qRound(12 * zoom));
    painter.setFont(font);
    const qreal bracketX = margin - 7 * zoom;
    QVariantList lines;
    for (qsizetype i = 0; i < groups.size(); i++) {
        const QRectF box(groups[i].box.topLeft() * zoom + origin, groups[i].box.size() * zoom);
        QPainterPath bracket;
        bracket.moveTo(bracketX + 3 * zoom, box.top());
        bracket.lineTo(bracketX, box.top());
        bracket.lineTo(bracketX, box.bottom());
        bracket.lineTo(bracketX + 3 * zoom, box.bottom());
        painter.setPen(QPen(QColor(0xc4, 0xc4, 0xc4), zoom));
        painter.setBrush(Qt::NoBrush);
        painter.drawPath(bracket);
        painter.setPen(QColor(0x70, 0x70, 0x70));
        painter.drawText(QRectF(0, box.center().y() - 10 * zoom, bracketX - 4 * zoom, 20 * zoom), Qt::AlignRight | Qt::AlignVCenter, QString::number(i + 1));
        lines.append(describe(int(i + 1), box));
    }
    painter.end();

    if (!page.convertToFormat(QImage::Format_Grayscale8).save(path, "PNG"))
        return {};
    return {{"path", path}, {"width", size.width()}, {"height", size.height()}, {"scale", zoom}, {"lines", lines}};
}

QSGNode *PadInk::updatePaintNode(QSGNode *old, UpdatePaintNodeData *)
{
    QSGNode *root = old;
    if (!root) {
        root = new QSGNode;
        root->appendChildNode(new QSGSimpleTextureNode);
        auto *fade = new QSGOpacityNode;
        fade->appendChildNode(new QSGSimpleTextureNode);
        root->appendChildNode(fade);
    }
    auto *fade = static_cast<QSGOpacityNode *>(root->lastChild());
    fade->setOpacity(faded);
    sync(static_cast<QSGSimpleTextureNode *>(root->firstChild()), layers[0]);
    sync(static_cast<QSGSimpleTextureNode *>(fade->firstChild()), layers[1]);
    framed = samples;
    return root;
}

void PadInk::geometryChange(const QRectF &now, const QRectF &before)
{
    QQuickItem::geometryChange(now, before);
    if (now.size() != before.size())
        resize();
}

void PadInk::itemChange(ItemChange change, const ItemChangeData &data)
{
    QQuickItem::itemChange(change, data);
    if ((change == ItemSceneChange && data.window) || change == ItemDevicePixelRatioHasChanged)
        rescale();
}

pad::Target PadInk::target(Layer &layer, QRect clip) const
{
    return {&layer.coverage, scale, {}, clip};
}

void PadInk::extend(QPointF at, qreal pressure)
{
    pad::Stroke &stroke = strokes.last();
    if (!stroke.samples.isEmpty() && stroke.samples.last().at == at)
        return;
    stroke.add(at, float(pressure));
    samples++;
    restoreTail();
    const qsizetype n = stroke.samples.size();
    if (n >= 2)
        layers[0].dirty |= pad::drawPiece(target(layers[0], layers[0].coverage.rect()), stroke, n - 2);
    drawTail();
    update();
}

void PadInk::eraseAlong(QPointF from, QPointF to)
{
    const bool wasEmpty = empty();
    QRectF area;
    for (qsizetype i = strokes.size() - 1; i >= 0; i--) {
        if (!pad::touches(strokes[i], from, to, eraserReach))
            continue;
        area = unite(area, strokes[i].bounds());
        erased.append(strokes.takeAt(i));
    }
    if (area.isNull())
        return;
    repaint(area);
    noteEmpty(wasEmpty);
}

void PadInk::drawTail()
{
    Layer &layer = layers[0];
    const pad::Target canvas = target(layer, layer.coverage.rect());
    const QRect area = pad::tailRect(canvas, strokes.last());
    if (area.isEmpty()) {
        tailBackup = {};
        return;
    }
    tailAt = area.topLeft();
    tailBackup = layer.coverage.copy(area);
    layer.dirty |= pad::drawTail(canvas, strokes.last());
}

void PadInk::restoreTail()
{
    if (tailBackup.isNull())
        return;
    Layer &layer = layers[0];
    for (int y = 0; y < tailBackup.height(); y++)
        std::memcpy(layer.coverage.scanLine(tailAt.y() + y) + tailAt.x(), tailBackup.constScanLine(y), size_t(tailBackup.width()));
    layer.dirty |= QRect(tailAt, tailBackup.size());
    tailBackup = {};
}

void PadInk::rescale()
{
    if (!window())
        return;
    const qreal ratio = window()->effectiveDevicePixelRatio();
    if (qFuzzyCompare(ratio, scale))
        return;
    scale = ratio;
    resize();
}

void PadInk::resize()
{
    const QSize size(std::max(1, qCeil(width() * scale)), std::max(1, qCeil(height() * scale)));
    if (layers[0].coverage.size() == size)
        return;
    for (Layer &layer : layers)
        layer.coverage = QImage(size, QImage::Format_Alpha8);
    repaintAll();
}

void PadInk::repaint(const QRectF &area)
{
    const QRect clip = QRectF(area.topLeft() * scale, area.size() * scale).toAlignedRect().adjusted(-1, -1, 1, 1) & layers[0].coverage.rect();
    if (clip.isEmpty())
        return;
    for (Layer &layer : layers) {
        wipe(layer.coverage, clip);
        layer.dirty |= clip;
    }
    for (const pad::Stroke &stroke : std::as_const(strokes))
        if (stroke.bounds().intersects(area))
            pad::drawStroke(target(layers[stroke.faded], clip), stroke);
    update();
}

void PadInk::repaintAll()
{
    tailBackup = {};
    for (Layer &layer : layers) {
        layer.coverage.fill(0);
        layer.dirty = layer.coverage.rect();
    }
    for (qsizetype i = 0; i < strokes.size(); i++) {
        const pad::Stroke &stroke = strokes[i];
        Layer &layer = layers[stroke.faded];
        const pad::Target canvas = target(layer, layer.coverage.rect());
        if (gesture == Gesture::Draw && i == strokes.size() - 1) {
            pad::drawSettled(canvas, stroke);
            drawTail();
        } else {
            pad::drawStroke(canvas, stroke);
        }
    }
    update();
}

void PadInk::record(Edit edit)
{
    history.append(std::move(edit));
    if (history.size() > historyLimit)
        history.removeFirst();
    regroup();
    emit canUndoChanged();
    emit edited();
}

void PadInk::regroup()
{
    QList<QRectF> bounds;
    for (const pad::Stroke &stroke : std::as_const(strokes))
        bounds.append(stroke.bounds());
    groups = pad::groupLines(bounds);
    for (qsizetype i = 0; i < groups.size(); i++)
        for (int s : std::as_const(groups[i].strokes))
            strokes[s].line = int(i + 1);
    emit linesChanged();
}

void PadInk::noteEmpty(bool wasEmpty)
{
    if (wasEmpty != empty())
        emit emptyChanged();
}

void PadInk::setMarks(bool marked, int wrong)
{
    if (marked == isMarked && wrong == wrongAt)
        return;
    isMarked = marked;
    wrongAt = wrong;
    if (marked) {
        for (pad::Stroke &stroke : strokes)
            stroke.faded = wrong > 0 && stroke.line > wrong;
        repaintAll();
    }
    emit marksChanged();
}

void PadInk::sync(QSGSimpleTextureNode *node, Layer &layer)
{
    const QSize size = layer.coverage.size();
    auto *texture = static_cast<pad::InkTexture *>(node->texture());
    if (!texture || texture->textureSize() != size) {
        texture = new pad::InkTexture(size);
        node->setOwnsTexture(true);
        node->setTexture(texture);
        node->setFiltering(QSGTexture::Nearest);
        layer.dirty = layer.coverage.rect();
    }
    node->setRect(QRectF(QPointF(0, 0), QSizeF(size) / scale));
    if (layer.dirty.isEmpty())
        return;
    texture->upload(layer.dirty.topLeft(), tinted(layer.coverage, layer.dirty, ink));
    layer.dirty = {};
    node->markDirty(QSGNode::DirtyMaterial);
}
