#include "language.h"

#include <QCoreApplication>
#include <QLocale>

struct Row
{
    QString code;
    QString name;
    bool rightToLeft;
};

static const QList<Row> &rows()
{
    static const QList<Row> known = {
        {QStringLiteral("en"), QStringLiteral("English"), false},
        {QStringLiteral("ar"), QStringLiteral("العربية"), true},
    };
    return known;
}

static const Row *rowOf(const QString &code)
{
    for (const Row &row : rows()) {
        if (row.code == code)
            return &row;
    }
    return nullptr;
}

QVariantList Language::all() const
{
    QVariantList list;
    for (const Row &row : rows())
        list.append(QVariantMap{{"code", row.code}, {"name", row.name}, {"rightToLeft", row.rightToLeft}});
    return list;
}

QString Language::current() const
{
    return m_current;
}

void Language::setCurrent(const QString &code)
{
    const QString wanted = rowOf(code) ? code : rows().first().code;
    if (wanted == m_current)
        return;
    m_current = wanted;
    QCoreApplication::removeTranslator(&m_translator);
    if (m_translator.load(QStringLiteral(":/i18n/skyra_%1.qm").arg(wanted)))
        QCoreApplication::installTranslator(&m_translator);
    if (QQmlEngine *engine = qmlEngine(this))
        engine->retranslate();
    emit currentChanged();
}

bool Language::rightToLeft() const
{
    return isRightToLeft(m_current);
}

bool Language::isRightToLeft(const QString &code) const
{
    const Row *row = rowOf(code);
    return row && row->rightToLeft;
}

QString Language::englishName(const QString &code) const
{
    return QLocale::languageToString(QLocale(code).language());
}
