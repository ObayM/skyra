#pragma once

#include <QQmlEngine>
#include <QTranslator>

class Language : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON
    Q_PROPERTY(QVariantList all READ all CONSTANT)
    Q_PROPERTY(QString current READ current WRITE setCurrent NOTIFY currentChanged)
    Q_PROPERTY(bool rightToLeft READ rightToLeft NOTIFY currentChanged)

public:
    using QObject::QObject;

    QVariantList all() const;
    QString current() const;
    void setCurrent(const QString &code);
    bool rightToLeft() const;

    Q_INVOKABLE bool isRightToLeft(const QString &code) const;
    Q_INVOKABLE QString englishName(const QString &code) const;

signals:
    void currentChanged();

private:
    QString m_current = QStringLiteral("en");
    QTranslator m_translator;
};
