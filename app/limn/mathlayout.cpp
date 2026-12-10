#include "mathlayout.h"

#include "formula.h"

#include <QFontMetricsF>
#include <QPainter>
#include <QTextBlock>
#include <QTextCursor>
#include <QTextLayout>

namespace limn {

namespace {

const int mathObject = QTextFormat::UserObject + 1;
const int formulaIndex = QTextFormat::UserProperty + 1;
const qreal unwrapped = 1e6;

}

MathLayout::MathLayout(QTextDocument *document)
    : QAbstractTextDocumentLayout(document)
{
    // Qt only lays out U+FFFC as an inline object when the layout has a handler registered.
    registerHandler(mathObject, this);
}

MathLayout::~MathLayout() = default;

void MathLayout::insertFormula(QTextCursor &cursor, std::unique_ptr<Formula> formula)
{
    QTextCharFormat object;
    object.setObjectType(mathObject);
    object.setProperty(formulaIndex, int(formulas.size()));
    formulas.push_back(std::move(formula));
    cursor.insertText(QString(QChar::ObjectReplacementCharacter), object);
}

void MathLayout::setWrapWidth(qreal width)
{
    wrapWidth = width;
}

void MathLayout::setMinLineHeight(qreal height)
{
    minLineHeight = height;
}

qreal MathLayout::naturalWidth()
{
    const qreal widest = arrange(unwrapped);
    arrange(wrapWidth > 0 ? wrapWidth : widest);
    return widest;
}

void MathLayout::layoutAll()
{
    const qreal widest = arrange(wrapWidth > 0 ? wrapWidth : unwrapped);
    if (wrapWidth <= 0)
        arrange(widest);
    emit documentSizeChanged(size);
}

void MathLayout::draw(QPainter *painter, const PaintContext &context)
{
    painter->setPen(context.palette.color(QPalette::Text));
    for (QTextBlock block = document()->begin(); block.isValid(); block = block.next())
        block.layout()->draw(painter, {0, 0});
}

QRectF MathLayout::blockBoundingRect(const QTextBlock &block) const
{
    return block.layout()->boundingRect();
}

QSizeF MathLayout::intrinsicSize(QTextDocument *, int, const QTextFormat &format)
{
    const Formula *formula = formulaFor(format);
    return formula ? QSizeF(formula->width(), formula->height()) : QSizeF();
}

void MathLayout::drawObject(QPainter *painter, const QRectF &rect, QTextDocument *, int, const QTextFormat &format)
{
    if (Formula *formula = formulaFor(format)) {
        formula->setColor(painter->pen().color());
        formula->draw(painter, rect.topLeft());
    }
}

void MathLayout::resizeInlineObject(QTextInlineObject item, int, const QTextFormat &format)
{
    if (const Formula *formula = formulaFor(format)) {
        item.setWidth(formula->width());
        item.setAscent(formula->ascent());
        item.setDescent(formula->depth());
    }
}

Formula *MathLayout::formulaFor(const QTextFormat &format) const
{
    if (format.objectType() != mathObject)
        return nullptr;
    const auto index = size_t(format.intProperty(formulaIndex));
    return index < formulas.size() ? formulas[index].get() : nullptr;
}

qreal MathLayout::arrange(qreal width)
{
    const QFontMetricsF metrics(document()->defaultFont());
    const qreal leading = std::max(0.0, minLineHeight - metrics.ascent() - metrics.descent());
    qreal y = 0;
    qreal widest = 0;
    for (QTextBlock block = document()->begin(); block.isValid(); block = block.next()) {
        QTextLayout *text = block.layout();
        QTextOption option;
        option.setTextDirection(block.textDirection());
        option.setWrapMode(QTextOption::WrapAtWordBoundaryOrAnywhere);
        text->setTextOption(option);
        text->beginLayout();
        for (QTextLine line = text->createLine(); line.isValid(); line = text->createLine()) {
            line.setLineWidth(width);
            const qreal extra = std::max(leading, minLineHeight - line.height());
            line.setPosition({0, y + extra / 2});
            y += line.height() + extra;
            widest = std::max(widest, line.naturalTextWidth());
        }
        text->endLayout();
    }
    size = {width < unwrapped ? width : widest, y};
    return widest;
}

}
