#include "prose.h"

#include <QRegularExpression>
#include <QTextBlock>
#include <QTextCursor>
#include <QTextDocument>
#include <QTextList>

static constexpr char16_t leftToRightIsolate = 0x2066;
static constexpr char16_t popIsolate = 0x2069;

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
    for (QTextBlock block = document->begin(); block.isValid(); block = block.next()) {
        const bool rtl = block.text().isRightToLeft();
        QTextBlockFormat format = block.blockFormat();
        format.setLayoutDirection(rtl ? Qt::RightToLeft : Qt::LeftToRight);
        format.setAlignment(Qt::AlignAbsolute | (rtl ? Qt::AlignRight : Qt::AlignLeft));
        format.setLineHeight(lineHeight, QTextBlockFormat::FixedHeight);
        format.setTopMargin(0);
        format.setBottomMargin(!block.next().isValid() ? 0 : sameList(block) ? paragraphGap / 2 : paragraphGap);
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
    document->setPlainText(text);
    shape(document, lineHeight, 0);
}
