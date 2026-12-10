#include "formula.h"

#include "palette.h"

#include <QFile>
#include <QPainter>
#include <core/formula.h>
#include <core/parser.h>
#include <graphic_qt.h>
#include <microtex.h>
#include <unimath/math_type.h>

namespace limn {

namespace {

const qreal oversample = 4;

void ensureMicroTeX()
{
    static const QByteArray clm = [] {
        QFile file(QStringLiteral(":/qt/qml/Limn/fonts/FiraMath-Regular.clm2"));
        return file.open(QIODevice::ReadOnly) ? file.readAll() : QByteArray();
    }();
    static const bool ready = [] {
        const microtex::FontSrcData font(size_t(clm.size()), reinterpret_cast<const unsigned char *>(clm.constData()));
        microtex::MicroTeX::init(font);
        microtex::PlatformFactory::registerFactory("qt", std::make_unique<microtex::PlatformFactory_qt>());
        microtex::PlatformFactory::activate("qt");
        microtex::MathVersion::setMathStyle(microtex::MathStyle::upright);
        return true;
    }();
    Q_UNUSED(ready);
}

}

Formula::Formula(const QString &tex, qreal pixelSize, QColor ink)
{
    if (tex.trimmed().isEmpty())
        return;
    ensureMicroTeX();
    const float px = float(pixelSize * oversample);
    try {
        render.reset(microtex::MicroTeX::parse(texWithColors(tex).toStdString(), 0, px, px / 3, ink.rgba(), false));
    } catch (...) {
        render.reset();
    }
}

Formula::~Formula() = default;

bool Formula::parsesStrictly(const QString &tex)
{
    ensureMicroTeX();
    try {
        microtex::Formula base;
        const microtex::Parser strict(false, "", &base);
        const microtex::Formula probe(strict, texWithColors(tex).toStdString(), true, true);
        return true;
    } catch (...) {
        return false;
    }
}

qreal Formula::width() const
{
    return render ? render->getWidth() / oversample : 0;
}

qreal Formula::height() const
{
    return render ? render->getHeight() / oversample : 0;
}

qreal Formula::depth() const
{
    return render ? render->getDepth() / oversample : 0;
}

void Formula::setColor(QColor ink)
{
    if (render)
        render->setForeground(ink.rgba());
}

void Formula::draw(QPainter *painter, QPointF topLeft) const
{
    if (!render)
        return;
    painter->save();
    painter->setRenderHint(QPainter::Antialiasing);
    painter->translate(topLeft);
    painter->scale(1 / oversample, 1 / oversample);
    microtex::Graphics2D_qt g(painter);
    render->draw(g, 0, 0);
    painter->restore();
}

}
