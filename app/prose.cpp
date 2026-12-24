#include "prose.h"

#include "artex.h"
#include "formula.h"
#include "mathlayout.h"
#include "text.h"

#include <algorithm>
#include <QPainter>
#include <QRegularExpression>
#include <QTextBlock>
#include <QTextCursor>
#include <QTextDocument>
#include <QTextList>
#include <QTextTable>

static constexpr char16_t leftToRightIsolate = 0x2066;
static constexpr char16_t rightToLeftIsolate = 0x2067;
static constexpr char16_t popIsolate = 0x2069;
static constexpr char16_t firstPlaceholder = 0xE000;
static constexpr qreal displayScale = 1.12;
static constexpr qreal displayGap = 14;
static constexpr qreal arabicScale = 1.1;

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

static QString isolatePhrases(QString text)
{
    static const QRegularExpression phrase(QStringLiteral(R"(((?:[\x{E000}-\x{F8FF}]|(?:±\s?|[+\-−])?\d+(?:[.,/:]\d+)*)(?: [A-Za-z]+)+))"));
    return text.replace(phrase, QString(QChar{leftToRightIsolate}) + QStringLiteral("\\1") + QChar{popIsolate});
}

static QString isolateMath(const QString &markdown)
{
    static const QRegularExpression math(QStringLiteral(R"(\$([^$\n]+)\$|\$([^$\n]+)$)"));
    QString out;
    qsizetype from = 0;
    for (const QRegularExpressionMatch &match : math.globalMatch(markdown)) {
        out += isolatePhrases(markdown.mid(from, match.capturedStart() - from)) + isolate(match.captured(1) + match.captured(2));
        from = match.capturedEnd();
    }
    return out + isolatePhrases(markdown.mid(from));
}

static int wordLead(const QString &text)
{
    int lead = 0;
    int depth = 0;
    bool wordGoing = false;
    for (const QChar c : text) {
        if (c.unicode() == leftToRightIsolate)
            ++depth;
        else if (c.unicode() == popIsolate)
            depth = std::max(0, depth - 1);
        else if (depth == 0 && c.isLetter() && !wordGoing)
            lead += c.script() == QChar::Script_Arabic ? 1 : -1;
        wordGoing = c.isLetter();
    }
    return lead;
}

static bool setApart(const QTextCharFormat &format)
{
    return format.fontWeight() > QFont::Normal || format.fontItalic() || format.fontFixedPitch();
}

static QString ownWords(const QTextBlock &block)
{
    QString own;
    for (auto it = block.begin(); !it.atEnd(); ++it)
        own += setApart(it.fragment().charFormat()) ? QStringLiteral(" ") : it.fragment().text();
    return own;
}

static int arabicLead(const QTextBlock &block)
{
    const int lead = wordLead(ownWords(block));
    return lead != 0 ? lead : wordLead(block.text());
}

static int arabicLead(const QTextTable *table)
{
    int total = 0;
    for (QTextBlock block = table->firstCursorPosition().block(); block.position() <= table->lastPosition(); block = block.next())
        total += wordLead(ownWords(block));
    return total;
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

static QString keepBreaks(const QString &markdown)
{
    QStringList lines = markdown.split(u'\n');
    bool fenced = false;
    for (qsizetype i = 0; i + 1 < lines.size(); ++i) {
        const QString line = lines[i].trimmed();
        if (line.startsWith(QStringLiteral("```")) || line.startsWith(QStringLiteral("~~~")))
            fenced = !fenced;
        if (!fenced && !line.isEmpty() && !lines[i + 1].trimmed().isEmpty())
            lines[i] += QStringLiteral("  ");
    }
    return lines.join(u'\n');
}

static const QString arrowPattern = QStringLiteral(R"(\\(?:x?rightarrow|longrightarrow|to|Rightarrow|implies)(?![A-Za-z])(?:\[[^\]$]*\])?(?:\{[^{}$]*\})?)");

static QString turned(QString arrow)
{
    if (arrow.startsWith(QStringLiteral("\\to")))
        return QStringLiteral("\\leftarrow");
    if (arrow.startsWith(QStringLiteral("\\implies")))
        return QStringLiteral("\\Leftarrow");
    return arrow.replace(QStringLiteral("right"), QStringLiteral("left")).replace(QStringLiteral("Right"), QStringLiteral("Left"));
}

static QString turnArrows(const QString &line)
{
    static const QRegularExpression ending(QStringLiteral(R"(\$([^$]*?)\s*(%1)\s*\$(?=\s*[^\s.،؛:؟!]))").arg(arrowPattern));
    static const QRegularExpression leading(QStringLiteral(R"((?<=\S)(\s*)\$\s*(%1)([^$]+)\$)").arg(arrowPattern));
    static const QRegularExpression typed(QStringLiteral(R"((?<![A-Za-z])(\s*)→(?!\s*[A-Za-z]))"));
    QString out;
    qsizetype from = 0;
    for (const QRegularExpressionMatch &match : ending.globalMatch(line)) {
        const QString before = match.captured(1).trimmed();
        out += line.mid(from, match.capturedStart() - from) + (before.isEmpty() ? QString() : u'$' + before + QStringLiteral("$ ")) + u'$' + turned(match.captured(2)) + u'$';
        from = match.capturedEnd();
    }
    const QString ended = out + line.mid(from);
    out.clear();
    from = 0;
    for (const QRegularExpressionMatch &match : leading.globalMatch(ended)) {
        out += ended.mid(from, match.capturedStart() - from) + match.captured(1) + u'$' + turned(match.captured(2)) + QStringLiteral("$ $") + match.captured(3).trimmed() + u'$';
        from = match.capturedEnd();
    }
    return (out + ended.mid(from)).replace(typed, QStringLiteral("\\1←"));
}

static QString standReactions(const QString &line)
{
    static const QRegularExpression reaction(QStringLiteral(R"((\$[^$]*[^$\s][^$]*%1\s*\$)\s*((?:\$[^$]+\$|\.(?=\d)|[^$.؟!؛])*[^\s$.؟!؛،:](?:\$[^$]+\$|\.(?=\d)|[^$.؟!؛])*)(?:\.|([؟!؛])|$)\s*)").arg(arrowPattern));
    QString out;
    qsizetype from = 0;
    for (const QRegularExpressionMatch &match : reaction.globalMatch(line)) {
        if (match.captured(2).count(QStringLiteral("**")) % 2 != 0)
            continue;
        out += line.mid(from, match.capturedStart() - from).trimmed() + QStringLiteral("\n\n") + QChar{leftToRightIsolate} + match.captured(1) + u' '
            + QChar{rightToLeftIsolate} + turnArrows(match.captured(2).trimmed()) + match.captured(3) + QChar{popIsolate} + QChar{popIsolate} + QStringLiteral("\n\n");
        from = match.capturedEnd();
    }
    return out + turnArrows(line.mid(from));
}

static QString faceArabic(const QString &markdown)
{
    static const QRegularExpression math(QStringLiteral(R"(\$[^$]*\$)"));
    static const QRegularExpression joined(QStringLiteral(R"((%1)\s*\$[ \t]*\$)").arg(arrowPattern));
    static const QRegularExpression structured(QStringLiteral(R"(^\s*(?:[-*+>|#]|\d+[.)])\s|\|)"));
    QStringList lines = markdown.split(u'\n');
    for (QString &line : lines) {
        if (line.contains(QStringLiteral("$$")) || wordLead(QString(line).remove(math)) <= 0)
            continue;
        line.replace(joined, QStringLiteral("\\1 "));
        line = structured.match(line).hasMatch() ? turnArrows(line) : standReactions(line);
    }
    return lines.join(u'\n');
}

static bool standing(const QTextBlock &block)
{
    const QString text = block.text();
    return text.startsWith(leftToRightIsolate) && text.contains(rightToLeftIsolate);
}

static void dropIsolates(QTextCursor &cursor, const QTextBlock &block)
{
    const QString text = block.text();
    for (qsizetype i = text.size() - 1; i >= 0; --i) {
        if (text[i] == leftToRightIsolate || text[i] == popIsolate) {
            // deleteChar re-lays out the whole paragraph on every call, which made long replies quadratic.
            cursor.setPosition(block.position() + i);
            cursor.setPosition(block.position() + i + 1, QTextCursor::KeepAnchor);
            cursor.removeSelectedText();
        }
    }
}

static bool inTable(const QTextBlock &block)
{
    return QTextCursor(block).currentTable() != nullptr;
}

static bool alone(const QTextBlock &block)
{
    return block.text().size() == 1 && !block.textList() && !inTable(block);
}

static bool sameList(const QTextBlock &block)
{
    return block.textList() && block.next().isValid() && block.textList() == block.next().textList();
}

static void restyle(QTextDocument *document)
{
    QList<std::tuple<int, int, QTextCharFormat>> changes;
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
            if (!change.properties().isEmpty())
                changes.append({fragment.position(), fragment.position() + fragment.length(), change});
        }
    }
    QTextCursor cursor(document);
    for (const auto &[from, to, change] : std::as_const(changes)) {
        cursor.setPosition(from);
        cursor.setPosition(to, QTextCursor::KeepAnchor);
        cursor.mergeCharFormat(change);
    }
}

static void enlarge(QTextCursor &cursor, const QTextBlock &block, qreal pixelSize)
{
    QTextCharFormat bigger;
    bigger.setProperty(QTextFormat::FontPixelSize, qRound(pixelSize));
    cursor.setPosition(block.position());
    cursor.setPosition(block.position() + block.length() - 1, QTextCursor::KeepAnchor);
    cursor.mergeCharFormat(bigger);
    cursor.mergeBlockCharFormat(bigger);
}

static void shape(QTextDocument *document, qreal lineHeight, qreal paragraphGap, bool rightToLeft = false)
{
    document->setIndentWidth(24);
    QTextCursor cursor(document);
    cursor.beginEditBlock();
    int total = 0;
    for (QTextBlock block = document->begin(); block.isValid(); block = block.next())
        total += arabicLead(block);
    bool rtl = total > 0 || (total == 0 && rightToLeft);
    const QTextTable *table = nullptr;
    for (QTextBlock block = document->begin(); block.isValid(); block = block.next()) {
        const bool display = alone(block) && block.text().front() == QChar::ObjectReplacementCharacter;
        const QTextTable *around = QTextCursor(block).currentTable();
        const int lead = !around ? arabicLead(block) : around != table ? arabicLead(around) : 0;
        table = around;
        if (!display && lead != 0)
            rtl = lead > 0;
        QTextBlockFormat format = block.blockFormat();
        format.setLayoutDirection(rtl && !standing(block) ? Qt::RightToLeft : Qt::LeftToRight);
        format.setAlignment(Qt::AlignAbsolute | (rtl ? Qt::AlignRight : Qt::AlignLeft));
        const bool arabic = rtl && !display;
        format.setLineHeight(arabic ? lineHeight * arabicScale : lineHeight, QTextBlockFormat::FixedHeight);
        format.setTopMargin(display && block.previous().isValid() ? displayGap : 0);
        format.setBottomMargin(!block.next().isValid() || table ? 0 : display ? displayGap : sameList(block) ? paragraphGap / 2 : paragraphGap);
        cursor.setPosition(block.position());
        cursor.setBlockFormat(format);
        if (arabic)
            enlarge(cursor, block, document->defaultFont().pixelSize() * arabicScale);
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
    document->setMarkdown(isolateMath(keepBreaks(faceArabic(closeBold(markdown)))));
    shape(document, lineHeight, paragraphGap);
}

void Prose::renderPlain(QQuickTextDocument *target, const QString &text, qreal lineHeight) const
{
    QTextDocument *document = target->textDocument();
    document->setUndoRedoEnabled(false);
    document->setPlainText(limn::isolated(text));
    shape(document, lineHeight, 0);
}

QString Prose::isolated(const QString &text) const
{
    return limn::isolated(text);
}

QString Prose::bookText(const QString &text) const
{
    return limn::arabicSceneText(QString(text).remove(u'$'));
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

QStringList Prose::settledBlocks(const QString &markdown) const
{
    const qsizetype end = markdown.size();
    if (end <= 0)
        return {};
    static const QRegularExpression listItem(QStringLiteral(R"(^([-*+]|\d+[.)])\s)"));
    const QStringView view(markdown);
    QStringList blocks;
    qsizetype start = 0;
    qsizetype scanned = 0;
    bool inMath = false;
    bool inFence = false;
    for (qsizetype at = view.indexOf(u"\n\n"); at >= 0; at = view.indexOf(u"\n\n", at + 2)) {
        const QStringView segment = view.mid(scanned, at - scanned);
        if (segment.count(u"$$") % 2 != 0)
            inMath = !inMath;
        if (segment.count(u"```") % 2 != 0)
            inFence = !inFence;
        scanned = at + 2;
        if (inMath || inFence)
            continue;
        qsizetype nextStart = at + 2;
        while (nextStart < end && view[nextStart] == u'\n')
            ++nextStart;
        if (nextStart >= end)
            continue;
        const QStringView prev = view.mid(start, at - start).trimmed();
        const QStringView rest = view.mid(nextStart);
        const qsizetype lineEnd = rest.indexOf(u'\n');
        const QString nextLine = (lineEnd >= 0 ? rest.first(lineEnd) : rest).toString();
        const QString trimmedNext = nextLine.trimmed();
        if (prev.isEmpty() || prev.endsWith(u"$$") || nextLine.isEmpty() || nextLine.front().isSpace()
            || trimmedNext.startsWith(u"$$") || listItem.match(nextLine).hasMatch() || wordLead(nextLine) == 0)
            continue;
        blocks.append(view.mid(start, at - start).toString());
        start = nextStart;
    }
    const QString last = view.mid(start).toString();
    if (!last.isEmpty())
        blocks.append(last);
    return blocks;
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
    cut.text = isolatePhrases(cut.text + rest);
    return cut;
}

QString Prose::bookNames(const QString &markdown) const
{
    return limn::bookNames(cutMath(markdown, true).math.join(u'\n'));
}

static bool hasArabic(const QString &tex)
{
    return std::ranges::any_of(tex, [](QChar c) { return c.script() == QChar::Script_Arabic; });
}

static bool hasLatinLetters(const QString &tex)
{
    static const QRegularExpression command(QStringLiteral(R"(\\[A-Za-z]+)"));
    static const QRegularExpression latin(QStringLiteral("[A-Za-z]"));
    return QString(tex).remove(command).contains(latin);
}

// MicroTeX lays out the words of a \text left to right, so an Arabic phrase in a left-to-right formula needs them reversed.
static QString arabicWordsReversed(const QString &tex)
{
    static const QRegularExpression text(QStringLiteral(R"(\\text[a-z]*\{([^{}]*)\})"));
    static const QRegularExpression token(QStringLiteral(R"([\p{Arabic}\p{Mn}]+|[0-9A-Za-z.]+|.)"));
    QString out;
    qsizetype from = 0;
    for (const QRegularExpressionMatch &match : text.globalMatch(tex)) {
        QString words;
        for (const QRegularExpressionMatch &part : token.globalMatch(match.captured(1))) {
            const QString piece = part.captured();
            words.prepend(piece.size() == 1 ? QString(piece.front().mirroredChar()) : piece);
        }
        out += tex.mid(from, match.capturedStart(1) - from) + (hasArabic(words) ? words : match.captured(1));
        from = match.capturedEnd(1);
    }
    return out + tex.mid(from);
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
    const MathCut cut = cutMath(keepBreaks(faceArabic(closeBold(m_markdown))), m_live);
    m_document = std::make_unique<QTextDocument>();
    m_document->setUndoRedoEnabled(false);
    m_document->setDocumentMargin(0);
    m_document->setDefaultFont(m_font);
    m_document->setMarkdown(cut.text);
    m_layout = new limn::MathLayout(m_document.get());
    m_layout->setMaximumLines(m_maximumLines);
    m_layout->setWrapWidth(width());
    typeset(cut.math);
    shape(m_document.get(), m_lineHeight, m_paragraphGap, m_notation == u"ar");
    m_document->setDocumentLayout(m_layout);
    if (m_maximumLines)
        setImplicitWidth(std::ceil(m_layout->naturalWidth()));
    centre();
    setImplicitHeight(m_layout->documentSize().height());
    update();
}

void ProseText::centre()
{
    if (!m_centredLines)
        return;
    int lines = 0;
    bool plain = true;
    for (QTextBlock block = m_document->begin(); block.isValid(); block = block.next()) {
        lines += block.layout()->lineCount();
        plain = plain && !block.textList() && !QTextCursor(block).currentTable();
    }
    QTextCursor cursor(m_document.get());
    cursor.beginEditBlock();
    for (QTextBlock block = m_document->begin(); block.isValid(); block = block.next()) {
        const bool rightToLeft = block.textDirection() == Qt::RightToLeft;
        QTextBlockFormat format;
        format.setAlignment(plain && lines <= m_centredLines ? Qt::AlignHCenter : Qt::AlignAbsolute | (rightToLeft ? Qt::AlignRight : Qt::AlignLeft));
        cursor.setPosition(block.position());
        cursor.mergeBlockFormat(format);
    }
    cursor.endEditBlock();
}

void ProseText::typeset(const QStringList &math)
{
    static const QRegularExpression placeholder(QStringLiteral("[\\x{E000}-\\x{F8FF}]"));
    const bool book = m_notation == u"ar";
    const QString names = !book ? QString() : m_names.isEmpty() ? limn::bookNames(math.join(u'\n')) : m_names;
    for (QTextCursor hit = m_document->find(placeholder); !hit.isNull(); hit = m_document->find(placeholder, hit)) {
        const QString tex = math.value(hit.selectedText().front().unicode() - firstPlaceholder);
        const bool display = alone(hit.block());
        const bool arabic = hasArabic(tex);
        const bool rightToLeft = book || (arabic && !hasLatinLetters(tex));
        const QString source = arabic && !rightToLeft ? arabicWordsReversed(tex) : tex;
        if (limn::Formula::parsesStrictly(source, rightToLeft))
            m_layout->insertFormula(hit, std::make_unique<limn::Formula>(display ? QStringLiteral("\\displaystyle ") + source : source,
                                                                         m_font.pixelSize() * limn::mathBesideInter * (display ? displayScale : 1), m_color, rightToLeft, names));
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
    centre();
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
