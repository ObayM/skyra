#pragma once

#include <QFont>
#include <QQmlEngine>
#include <QQuickPaintedItem>
#include <QQuickTextDocument>
#include <memory>

namespace limn {
class MathLayout;
}

class Prose : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON

public:
    using QObject::QObject;

    Q_INVOKABLE void render(QQuickTextDocument *target, const QString &markdown, qreal lineHeight, qreal paragraphGap) const;
    Q_INVOKABLE void renderPlain(QQuickTextDocument *target, const QString &text, qreal lineHeight) const;
    Q_INVOKABLE QString isolated(const QString &text) const;
    Q_INVOKABLE QString bookText(const QString &text) const;
    Q_INVOKABLE QString bookNames(const QString &markdown) const;
    Q_INVOKABLE qsizetype settledLength(const QString &markdown) const;
    Q_INVOKABLE QStringList settledBlocks(const QString &markdown) const;
};

class ProseText : public QQuickPaintedItem
{
    Q_OBJECT
    QML_ELEMENT
    Q_PROPERTY(QString markdown MEMBER m_markdown NOTIFY changed)
    Q_PROPERTY(bool live MEMBER m_live NOTIFY changed)
    Q_PROPERTY(QFont font MEMBER m_font NOTIFY changed)
    Q_PROPERTY(QColor color MEMBER m_color NOTIFY changed)
    Q_PROPERTY(qreal lineHeight MEMBER m_lineHeight NOTIFY changed)
    Q_PROPERTY(qreal paragraphGap MEMBER m_paragraphGap NOTIFY changed)
    Q_PROPERTY(QString notation MEMBER m_notation NOTIFY changed)
    Q_PROPERTY(QString names MEMBER m_names NOTIFY changed)
    Q_PROPERTY(int maximumLines MEMBER m_maximumLines NOTIFY changed)
    Q_PROPERTY(int centredLines MEMBER m_centredLines NOTIFY changed)

public:
    explicit ProseText(QQuickItem *parent = nullptr);
    ~ProseText() override;

    void paint(QPainter *painter) override;

signals:
    void changed();

protected:
    void componentComplete() override;
    void geometryChange(const QRectF &newGeometry, const QRectF &oldGeometry) override;

private:
    void rebuild();
    void typeset(const QStringList &math);
    void centre();

    QString m_markdown;
    bool m_live = false;
    QFont m_font;
    QColor m_color;
    qreal m_lineHeight = 0;
    qreal m_paragraphGap = 0;
    QString m_notation;
    QString m_names;
    int m_maximumLines = 0;
    int m_centredLines = 0;
    std::unique_ptr<QTextDocument> m_document;
    limn::MathLayout *m_layout = nullptr;
};
