#include <QCommandLineParser>
#include <QGuiApplication>
#include <QImage>
#include <QImageReader>
#include <QPainter>
#include <QPdfDocument>
#include <QTextStream>
#include <cmath>

struct Box {
    double left = 0, top = 0, right = 1, bottom = 1;
};

static constexpr int longSide = 1600;
static const QColor ink(214, 24, 120);

static bool parseBox(const QString &text, Box &box)
{
    const QStringList parts = text.split(',');
    if (parts.size() != 4)
        return false;
    double values[4];
    for (int i = 0; i < 4; ++i) {
        bool ok = false;
        values[i] = parts[i].trimmed().toDouble(&ok);
        if (!ok)
            return false;
    }
    box = {values[0], values[1], values[2], values[3]};
    return box.left >= 0 && box.left < box.right && box.right <= 1 && box.top >= 0 && box.top < box.bottom && box.bottom <= 1;
}

static QImage onWhite(const QImage &image)
{
    QImage flat(image.size(), QImage::Format_RGB32);
    flat.fill(Qt::white);
    QPainter painter(&flat);
    painter.drawImage(0, 0, image);
    return flat;
}

static bool openPdf(QPdfDocument &document, const QString &path, QString &error)
{
    if (document.load(path) == QPdfDocument::Error::None)
        return true;
    error = QStringLiteral("the PDF could not be opened");
    return false;
}

static bool hasPages(const QPdfDocument &document, int first, int last, QString &error)
{
    if (first >= 1 && first <= last && last <= document.pageCount())
        return true;
    error = QStringLiteral("the PDF has %1 pages").arg(document.pageCount());
    return false;
}

static QImage renderPage(QPdfDocument &document, int page, const Box &box, int side)
{
    const QSizeF points = document.pagePointSize(page - 1);
    const double cropWidth = points.width() * (box.right - box.left);
    const double cropHeight = points.height() * (box.bottom - box.top);
    const double scale = side / std::max(cropWidth, cropHeight);
    const QSize whole(qRound(points.width() * scale), qRound(points.height() * scale));
    const QRect clip(qRound(whole.width() * box.left), qRound(whole.height() * box.top), std::max(1, qRound(cropWidth * scale)), std::max(1, qRound(cropHeight * scale)));
    QPdfDocumentRenderOptions options;
    options.setRenderFlags(QPdfDocumentRenderOptions::RenderFlag::Annotations);
    options.setScaledSize(whole);
    options.setScaledClipRect(clip);
    return onWhite(document.render(page - 1, clip.size(), options));
}

static QImage renderPdf(const QString &path, int page, const Box &box, QString &error)
{
    QPdfDocument document;
    if (!openPdf(document, path, error) || !hasPages(document, page, page, error))
        return {};
    return renderPage(document, page, box, longSide);
}

static QImage cropImage(const QString &path, const Box &box, QString &error)
{
    QImageReader reader(path);
    reader.setAutoTransform(true);
    const QImage image = reader.read();
    if (image.isNull()) {
        error = QStringLiteral("the image could not be read");
        return {};
    }
    const QRect clip(qRound(image.width() * box.left), qRound(image.height() * box.top), std::max(1, qRound(image.width() * (box.right - box.left))), std::max(1, qRound(image.height() * (box.bottom - box.top))));
    const QImage crop = onWhite(image.copy(clip));
    if (std::max(crop.width(), crop.height()) <= longSide)
        return crop;
    return crop.scaled(longSide, longSide, Qt::KeepAspectRatio, Qt::SmoothTransformation);
}

struct Axis {
    double from, to, step;
};

static QString number(double value)
{
    return QString::number(std::round(value * 100) / 100, 'g', 4);
}

static QImage withGrid(const QImage &image, Axis across, Axis down, bool upward)
{
    const double fit = 1400.0 / std::max(image.width(), image.height());
    const QSize size(qRound(image.width() * fit), qRound(image.height() * fit));
    const int text = 22;
    const int margin = text * 3;
    QImage view(size + QSize(2 * margin, 2 * margin), QImage::Format_RGB32);
    view.fill(Qt::white);
    QPainter painter(&view);
    painter.setRenderHint(QPainter::Antialiasing);
    painter.setRenderHint(QPainter::SmoothPixmapTransform);
    const QRectF area(margin, margin, size.width(), size.height());
    painter.drawImage(area, image);
    QFont font = painter.font();
    font.setPixelSize(text);
    font.setBold(true);
    painter.setFont(font);

    const auto xAt = [&](double value) { return area.left() + (value - across.from) / (across.to - across.from) * area.width(); };
    const auto yAt = [&](double value) {
        const double t = (value - down.from) / (down.to - down.from);
        return upward ? area.bottom() - t * area.height() : area.top() + t * area.height();
    };
    const auto lines = [&](const Axis &axis, double step, const QPen &pen, auto draw) {
        painter.setPen(pen);
        for (double value = axis.from; value <= axis.to + 1e-9; value += step)
            draw(value);
    };
    QPen fine(QColor(ink.red(), ink.green(), ink.blue(), 80), 1, Qt::DashLine);
    QPen main(QColor(ink.red(), ink.green(), ink.blue(), 170), 1.6);
    lines(across, across.step / 2, fine, [&](double x) { painter.drawLine(QPointF(xAt(x), area.top()), QPointF(xAt(x), area.bottom())); });
    lines(down, down.step / 2, fine, [&](double y) { painter.drawLine(QPointF(area.left(), yAt(y)), QPointF(area.right(), yAt(y))); });
    lines(across, across.step, main, [&](double x) {
        painter.drawLine(QPointF(xAt(x), area.top()), QPointF(xAt(x), area.bottom()));
        const QRectF top(xAt(x) - margin, 0, 2 * margin, margin - 6);
        painter.drawText(top, Qt::AlignHCenter | Qt::AlignBottom, number(x));
        painter.drawText(top.translated(0, area.bottom() + 6), Qt::AlignHCenter | Qt::AlignTop, number(x));
    });
    lines(down, down.step, main, [&](double y) {
        painter.drawLine(QPointF(area.left(), yAt(y)), QPointF(area.right(), yAt(y)));
        painter.drawText(QRectF(0, yAt(y) - text, margin - 8, 2 * text), Qt::AlignRight | Qt::AlignVCenter, number(y));
        painter.drawText(QRectF(area.right() + 8, yAt(y) - text, margin, 2 * text), Qt::AlignLeft | Qt::AlignVCenter, number(y));
    });
    painter.setPen(main);
    painter.drawRect(area);
    return view;
}

static int fail(const QString &error)
{
    QTextStream(stderr) << error << "\n";
    return 1;
}

struct Look {
    int side;
    int quality;
};

static int readBook(const QString &path, int first, int last, bool count, const QString &pages, Look look)
{
    QString error;
    QPdfDocument document;
    if (!openPdf(document, path, error))
        return fail(error);
    QTextStream out(stdout);
    if (count) {
        out << document.pageCount() << "\n";
        return 0;
    }
    if (!hasPages(document, first, last, error))
        return fail(error);
    for (int page = first; page <= last; ++page) {
        if (pages.isEmpty()) {
            out << document.getAllText(page - 1).text() << (page < last ? "\f" : "");
            continue;
        }
        const QImage image = renderPage(document, page, {}, look.side);
        const bool jpeg = look.quality > 0;
        const QString file = QStringLiteral("%1/%2.%3").arg(pages).arg(page).arg(jpeg ? QStringLiteral("jpg") : QStringLiteral("png"));
        if (!image.save(file, jpeg ? "JPG" : "PNG", jpeg ? look.quality : -1))
            return fail(QStringLiteral("page %1 could not be written").arg(page));
    }
    return 0;
}

int main(int argc, char **argv)
{
#ifndef Q_OS_WIN
    if (qEnvironmentVariableIsEmpty("QT_QPA_PLATFORM"))
        qputenv("QT_QPA_PLATFORM", "offscreen");
#endif
    QGuiApplication app(argc, argv);
    QCommandLineParser parser;
    const QCommandLineOption pageOption("page", "PDF page, from 1", "n", "1");
    const QCommandLineOption boxOption("box", "left,top,right,bottom as page fractions", "box", "0,0,1,1");
    const QCommandLineOption gridOption("grid", "page or scene", "grid", "page");
    const QCommandLineOption saveOption("save", "where to write the clean image", "png");
    const QCommandLineOption viewOption("view", "where to write the image with its grid", "png");
    const QCommandLineOption countOption("count", "print the PDF's page count");
    const QCommandLineOption textOption("text", "print the text of pages --page to --last, split by form feeds");
    const QCommandLineOption pagesOption("pages", "write pages --page to --last into this folder as <page>.png", "dir");
    const QCommandLineOption lastOption("last", "last PDF page for --text and --pages", "n");
    const QCommandLineOption sideOption("side", "long side of a page in pixels", "px", "1600");
    const QCommandLineOption qualityOption("quality", "write pages as <page>.jpg at this JPEG quality", "q", "0");
    parser.addOptions({pageOption, boxOption, gridOption, saveOption, viewOption, countOption, textOption, pagesOption, lastOption, sideOption, qualityOption});
    parser.addPositionalArgument("file", "a PDF, PNG or JPEG");
    parser.process(app);

    QTextStream err(stderr);
    const QStringList files = parser.positionalArguments();
    if (files.size() == 1 && (parser.isSet(countOption) || parser.isSet(textOption) || parser.isSet(pagesOption))) {
        const int first = parser.value(pageOption).toInt();
        const int last = parser.isSet(lastOption) ? parser.value(lastOption).toInt() : first;
        const Look look{parser.value(sideOption).toInt(), parser.value(qualityOption).toInt()};
        return readBook(files.first(), first, last, parser.isSet(countOption), parser.value(pagesOption), look);
    }
    Box box;
    if (files.size() != 1 || !parseBox(parser.value(boxOption), box) || !parser.isSet(viewOption)) {
        err << "usage: skyra-figure [--page n] [--box l,t,r,b] [--grid page|scene] [--save clean.png] --view grid.png file\n"
               "       skyra-figure --count file.pdf\n"
               "       skyra-figure --text --page n [--last n] file.pdf\n"
               "       skyra-figure --pages dir --page n [--last n] [--side px] [--quality q] file.pdf\n";
        return 2;
    }
    QString error;
    const QString file = files.first();
    const QImage image = file.endsWith(QStringLiteral(".pdf"), Qt::CaseInsensitive) ? renderPdf(file, parser.value(pageOption).toInt(), box, error) : cropImage(file, box, error);
    if (image.isNull()) {
        err << error << "\n";
        return 1;
    }
    if (parser.isSet(saveOption) && !image.save(parser.value(saveOption), "PNG")) {
        err << "the clean image could not be written\n";
        return 1;
    }
    const double height = 10.0 * image.height() / image.width();
    const QImage view = parser.value(gridOption) == QLatin1String("scene") ? withGrid(image, {0, 10, 1}, {0, std::round(height * 100) / 100, 1}, true) : withGrid(image, {0, 1, 0.1}, {0, 1, 0.1}, false);
    if (!view.save(parser.value(viewOption), "PNG")) {
        err << "the grid image could not be written\n";
        return 1;
    }
    QTextStream(stdout) << image.width() << " " << image.height() << "\n";
    return 0;
}
