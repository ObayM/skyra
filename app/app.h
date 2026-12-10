#pragma once

#include <QQmlEngine>

class App : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON

public:
    using QObject::QObject;

    static void useZoom();
    Q_INVOKABLE void zoomTo(int zoom);
};
