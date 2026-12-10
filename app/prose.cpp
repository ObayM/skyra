#include "prose.h"

#include "formula.h"
#include "mathlayout.h"

#include <algorithm>
#include <QPainter>
#include <QRegularExpression>
#include <QTextBlock>
#include <QTextCursor>
#include <QTextDocument>
#include <QTextList>

static constexpr char16_t leftToRightIsolate = 0x2066;
static constexpr char16_t popIsolate = 0x2069;
static constexpr char16_t firstPlaceholder = 0xE000;
static constexpr qreal displayScale = 1.12;
static constexpr qreal displayGap = 14;

static QString isolate(const QString &math)
{
    QString out(QChar{leftToRightIsolate});
    for (const QChar c : math) {
        if (c.unicode() < 128 && (c.isPunct() || c.isSymbol()))
            out += u'\\';
        out += c;
    }
    return out + QChar{popIsolate};
}

static bool rightToLeft(QChar c)
{
    const QChar::Direction direction = c.direction();
    return direction == QChar::DirR || direction == QChar::DirAL || direction == QChar::DirAN;
}

static bool leftToRight(QChar c)
{
    return c.direction() == QChar::DirL || c.direction() == QChar::DirEN;
}

static QString isolateRuns(const QString &line)
{
    static const QString loose = QStringLiteral(" .,:;!?\u060C\u061B\u061F");
    QString out;
    qsizetype start = 0;
    while (start < line.size()) {
        if (rightToLeft(line[start])) {
            out += line[start++];
            continue;
        }
        qsizetype end = start;
        while (end < line.size() && !rightToLeft(line[end]))
            ++end;
        qsizetype from = start, to = end;
        while (from < to && line[from].isSpace())
            ++from;
        while (to > from && loose.contains(line[to - 1]))
            --to;
        const QString run = line.mid(from, to - from);
        const bool latin = std::any_of(run.begin(), run.end(), leftToRight);
        out += line.mid(start, from - start);
        out += latin ? QChar{leftToRightIsolate} + run + QChar{popIsolate} : run;
        out += line.mid(to, end - to);
        start = end;
    }
    return out;
}

static QString isolateMath(const QString &markdown)
{
    static const QRegularExpression math(QStringLiteral(R"(\$([^$\n]+)\$|\$([^$\n]+)$)"));
    QString out;
    qsizetype from = 0;
    for (const QRegularExpressionMatch &match : math.globalMatch(markdown)) {
        out += markdown.mid(from, match.capturedStart() - from) + isolate(match.captured(1) + match.captured(2));
        from = match.capturedEnd();
    }
    return out + markdown.mid(from);
}

static QString closeBold(QString markdown)
{
    static const QRegularExpression code(QStringLiteral("`[^`]*`"));
    if (QString(markdown).remove(code).count(QStringLiteral("**")) % 2 == 0)
        return markdown;
    qsizetype end = markdown.size();
    while (end > 0 && markdown[end - 1].isSpace())
        --end;
    if (QStringView(markdown).first(end).endsWith(QStringLiteral("**")))
        return markdown.remove(end - 2, 2);
    return markdown.insert(end, QStringLiteral("**"));
}

static void dropIsolates(QTextCursor &cursor, const QTextBlock &block)
{
    const QString text = block.text();
    for (qsizetype i = text.size() - 1; i >= 0; --i) {
        if (text[i] == leftToRightIsolate || text[i] == popIsolate) {
            cursor.setPosition(block.position() + i);
            cursor.deleteChar();
        }
    }
}

static bool alone(const QTextBlock &block)
{
    return block.text().size() == 1 && !block.textList();
}

static bool sameList(const QTextBlock &block)
{
    return block.textList() && block.next().isValid() && block.textList() == block.next().textList();
}

static void restyle(QTextDocument *document)
{
    QTextCursor cursor(document);
    for (QTextBlock block = document->begin(); block.isValid(); block = block.next()) {
        const bool heading = block.blockFormat().headingLevel() > 0;
        for (auto it = block.begin(); !it.atEnd(); ++it) {
            const QTextFragment fragment = it.fragment();
            const QTextCharFormat current = fragment.charFormat();
            QTextCharFormat change;
            if (heading || current.fontWeight() > QFont::Normal)
                change.setFontWeight(QFont::DemiBold);
            if (heading)
                change.setProperty(QTextFormat::FontSizeAdjustment, 0);
            if (current.fontFixedPitch() || current.hasProperty(QTextFormat::FontFamilies)) {
                change.setFontFixedPitch(false);
                change.setFontFamilies(document->defaultFont().families());
            }
            if (change.properties().isEmpty())
                continue;
            cursor.setPosition(fragment.position());
            cursor.setPosition(fragment.position() + fragment.length(), QTextCursor::KeepAnchor);
            cursor.mergeCharFormat(change);
        }
    }
}

static void shape(QTextDocument *document, qreal lineHeight, qreal paragraphGap)
{
    QTextCursor cursor(document);
    cursor.beginEditBlock();
    bool rtl = document->toPlainText().isRightToLeft();
    for (QTextBlock block = document->begin(); block.isValid(); block = block.next()) {
        const bool display = alone(block) && block.text().front() == QChar::ObjectReplacementCharacter;
        if (!display)
            rtl = block.text().isRightToLeft();
        QTextBlockFormat format = block.blockFormat();
        format.setLayoutDirection(rtl ? Qt::RightToLeft : Qt::LeftToRight);
        format.setAlignment(Qt::AlignAbsolute | (rtl ? Qt::AlignRight : Qt::AlignLeft));
        format.setLineHeight(lineHeight, QTextBlockFormat::FixedHeight);
        format.setTopMargin(display && block.previous().isValid() ? displayGap : 0);
        format.setBottomMargin(!block.next().isValid() ? 0 : display ? displayGap : sameList(block) ? paragraphGap / 2 : paragraphGap);
        cursor.setPosition(block.position());
        cursor.setBlockFormat(format);
        if (!rtl)
            dropIsolates(cursor, block);
    }
    restyle(document);
    cursor.endEditBlock();
}

void Prose::render(QQuickTextDocument *target, const QString &markdown, qreal lineHeight, qreal paragraphGap) const
{
    QTextDocument *document = target->textDocument();
    document->setUndoRedoEnabled(false);
    document->setMarkdown(isolateMath(closeBold(markdown)));
    shape(document, lineHeight, paragraphGap);
}

void Prose::renderPlain(QQuickTextDocument *target, const QString &text, qreal lineHeight) const
{
    QTextDocument *document = target->textDocument();
    document->setUndoRedoEnabled(false);
    document->setPlainText(isolated(text));
    shape(document, lineHeight, 0);
}

QString Prose::isolated(const QString &text) const
{
    QStringList lines = text.split(u'\n');
    for (QString &line : lines) {
        if (line.isRightToLeft())
            line = isolateRuns(line);
    }
    return lines.join(u'\n');
}

qsizetype Prose::settledLength(const QString &markdown) const
{
    static const QRegularExpression listItem(QStringLiteral(R"(^([-*+]|\d+[.)])\s)"));
    for (qsizetype at = markdown.lastIndexOf(u"\n\n"); at > 0; at = markdown.lastIndexOf(u"\n\n", at - 1)) {
        const QStringView before = QStringView(markdown).first(at);
        const QString next = markdown.mid(at + 2, 8);
        if (before.count(u"$$") % 2 == 0 && before.count(u"```") % 2 == 0 && !next.isEmpty() && !next.front().isSpace() && !listItem.match(next).hasMatch())
            return at;
    }
    return 0;
}

struct MathCut
{
    QString text;
    QStringList math;
};

static MathCut cutMath(const QString &markdown, bool live)
{
    static const QRegularExpression math(QStringLiteral(R"(\$\$([^$]+)\$\$|\$([^$\n]+)\$)"));
    static const QRegularExpression unclosed(QStringLiteral(R"(\$\$?[^$]*$)"));
    MathCut cut;
    qsizetype from = 0;
    for (const QRegularExpressionMatch &match : math.globalMatch(markdown)) {
        cut.text += markdown.mid(from, match.capturedStart() - from) + QChar(char16_t(firstPlaceholder + cut.math.size()));
        cut.math.append(match.hasCaptured(1) ? QStringLiteral("\\displaystyle ") + match.captured(1) : match.captured(2));
        from = match.capturedEnd();
    }
    QString rest = markdown.mid(from);
    if (live)
        rest.remove(unclosed);
    cut.text += rest;
    return cut;
}

static bool typesettable(const QString &tex)
{
    const bool arabic = std::ranges::any_of(tex, [](QChar c) { return c.script() == QChar::Script_Arabic; });
    return !arabic && limn::Formula::parsesStrictly(tex);
}

ProseText::ProseText(QQuickItem *parent)
    : QQuickPaintedItem(parent)
{
    setAntialiasing(true);
    connect(this, &ProseText::changed, this, [this] {
        if (isComponentComplete())
            rebuild();
    });
}

ProseText::~ProseText() = default;

void ProseText::componentComplete()
{
    QQuickPaintedItem::componentComplete();
    rebuild();
}

void ProseText::rebuild()
{
    const MathCut cut = cutMath(closeBold(m_markdown), m_live);
    m_document = std::make_unique<QTextDocument>();
    m_document->setUndoRedoEnabled(false);
    m_document->setDocumentMargin(0);
    m_document->setDefaultFont(m_font);
    m_document->setMarkdown(cut.text);
    m_layout = new limn::MathLayout(m_document.get());
    m_layout->setWrapWidth(width());
    typeset(cut.math);
    shape(m_document.get(), m_lineHeight, m_paragraphGap);
    m_document->setDocumentLayout(m_layout);
    setImplicitHeight(m_layout->documentSize().height());
    update();
}

void ProseText::typeset(const QStringList &math)
{
    static const QRegularExpression placeholder(QStringLiteral("[\\x{E000}-\\x{F8FF}]"));
    for (QTextCursor hit = m_document->find(placeholder); !hit.isNull(); hit = m_document->find(placeholder, hit)) {
        const QString tex = math.value(hit.selectedText().front().unicode() - firstPlaceholder);
        const bool display = alone(hit.block());
        if (typesettable(tex))
            m_layout->insertFormula(hit, std::make_unique<limn::Formula>(display ? QStringLiteral("\\displaystyle ") + tex : tex,
                                                                         m_font.pixelSize() * limn::mathBesideInter * (display ? displayScale : 1), m_color));
        else
            hit.insertText(tex);
    }
}

void ProseText::geometryChange(const QRectF &newGeometry, const QRectF &oldGeometry)
{
    QQuickPaintedItem::geometryChange(newGeometry, oldGeometry);
    if (!m_layout || newGeometry.width() == oldGeometry.width())
        return;
    m_layout->setWrapWidth(width());
    m_layout->layoutAll();
    setImplicitHeight(m_layout->documentSize().height());
    update();
}

void ProseText::paint(QPainter *painter)
{
    if (!m_layout)
        return;
    QAbstractTextDocumentLayout::PaintContext context;
    context.palette.setColor(QPalette::Text, m_color);
    m_layout->draw(painter, context);
}
