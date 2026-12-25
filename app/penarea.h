#pragma once

#include <QLocalSocket>
#include <QProcess>
#include <QQmlEngine>
#include <QRectF>
#include <QSizeF>
#include <QTimer>
#include <functional>

class PenArea : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON
    Q_PROPERTY(qreal shape READ shape NOTIFY shapeChanged)

public:
    explicit PenArea(QObject *parent = nullptr);
    ~PenArea() override;

    qreal shape() const { return m_tablet.isEmpty() ? 0 : m_tablet.width() / m_tablet.height(); }

    Q_INVOKABLE void findTablet();
    Q_INVOKABLE void keepIn(const QRectF &area, qreal windowWidth);

signals:
    void shapeChanged();

private:
    void ask(const QByteArray &request, std::function<void(const QByteArray &)> answer);
    QByteArray run(const QByteArray &lua) const;
    void follow();
    void lock(const QRectF &region);
    void unlock();
    void unlockAfterCrash();

    QString m_socket;
    bool m_speaksLua = false;
    QSizeF m_tablet;
    QRectF m_area;
    qreal m_windowWidth = 0;
    QRectF m_region;
    QTimer m_follow;
    QProcess m_guard;
};
