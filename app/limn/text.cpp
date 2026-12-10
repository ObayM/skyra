#include "text.h"

#include <QJsonArray>
#include <QJsonObject>
#include <charconv>
#include <cmath>

namespace limn {

namespace {

QString jsNumber(double v)
{
    if (std::isnan(v))
        return QStringLiteral("NaN");
    if (std::isinf(v))
        return v > 0 ? QStringLiteral("Infinity") : QStringLiteral("-Infinity");
    if (v == 0)
        return QStringLiteral("0");
    char buf[64];
    const double a = std::abs(v);
    const auto fmt = a >= 1e-6 && a < 1e21 ? std::chars_format::fixed : std::chars_format::scientific;
    const auto end = std::to_chars(buf, buf + sizeof buf, v, fmt).ptr;
    return QString::fromLatin1(buf, end - buf);
}

double jsRound(double v) { return std::floor(v + 0.5); }

int sigDigits(double digits)
{
    return std::isfinite(digits) ? std::clamp(int(std::lround(digits)), 1, 12) : 3;
}

QString superscript(int n)
{
    static const QString digits = QStringLiteral("⁰¹²³⁴⁵⁶⁷⁸⁹");
    QString out = n < 0 ? QStringLiteral("⁻") : QString();
    for (QChar c : QString::number(std::abs(n)))
        out += digits[c.digitValue()];
    return out;
}

double precise(double x, int digits)
{
    return QString::number(x, 'e', digits - 1).toDouble();
}

}

QString shortNum(double n)
{
    if (std::abs(n) < 1e-9)
        return QStringLiteral("0");
    if (std::abs(n) >= 1)
        return jsNumber(jsRound(n * 100) / 100);
    return jsNumber(precise(n, 2));
}

QString sciText(double x, double digits)
{
    if (!std::isfinite(x))
        return QStringLiteral("?");
    if (x == 0)
        return QStringLiteral("0");
    const QString exp = QString::number(x, 'e', sigDigits(digits) - 1);
    const qsizetype e = exp.indexOf('e');
    const int power = exp.mid(e + 1).toInt();
    const QString shown = jsNumber(exp.left(e).toDouble());
    return power == 0 ? shown : shown + QStringLiteral(" × 10") + superscript(power);
}

QString sigText(double x, double digits)
{
    if (!std::isfinite(x))
        return QStringLiteral("?");
    if (x != 0 && (std::abs(x) >= 1e9 || std::abs(x) < 1e-4))
        return sciText(x, digits);
    return jsNumber(precise(x, sigDigits(digits)));
}

LiveText LiveText::compile(const QJsonValue &json, Names &names)
{
    LiveText t;
    if (json.isString()) {
        t.parts.emplace_back(json.toString());
        return t;
    }
    for (const QJsonValue &p : json.toObject()["parts"].toArray()) {
        if (p.isString())
            t.parts.emplace_back(p.toString());
        else
            t.parts.emplace_back(Expr::compile(p, names));
    }
    return t;
}

bool LiveText::isLive() const
{
    for (const auto &p : parts)
        if (std::holds_alternative<Expr>(p))
            return true;
    return false;
}

QString LiveText::eval(const Scope &scope) const
{
    QString out;
    for (const auto &p : parts) {
        if (const auto *s = std::get_if<QString>(&p))
            out += *s;
        else
            out += format(std::get<Expr>(p), scope);
    }
    return out;
}

QString LiveText::format(const Expr &e, const Scope &scope) const
{
    const Value v = e.eval(scope);
    if (v.kind == Value::Text)
        return v.text;
    if (v.kind == Value::Boolean)
        return v.number != 0 ? QStringLiteral("true") : QStringLiteral("false");
    if (!std::isfinite(v.number))
        return QStringLiteral("?");
    const QString fn = e.call();
    if (fn == "fixed" && std::isfinite(e.literalArg(1)))
        return QString::number(v.number, 'f', std::clamp(int(jsRound(e.literalArg(1))), 0, 6));
    if (fn == "sci" || fn == "sig") {
        const double digits = e.hasArg(1) ? e.arg(1, scope).toNumber() : std::nan("");
        return fn == "sci" ? sciText(v.number, digits) : sigText(v.number, digits);
    }
    return shortNum(v.number);
}

}
