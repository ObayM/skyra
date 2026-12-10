#pragma once

#include <QQmlEngine>
#include <QQuickTextDocument>

class Prose : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON

public:
    using QObject::QObject;

    Q_INVOKABLE void render(QQuickTextDocument *target, const QString &markdown, qreal lineHeight, qreal paragraphGap) const;
    Q_INVOKABLE void renderPlain(QQuickTextDocument *target, const QString &text, qreal lineHeight) const;
};
