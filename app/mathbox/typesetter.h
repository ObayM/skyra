#pragma once

#include <QObject>
#include <QtQml/qqmlregistration.h>

class Typesetter : public QObject {
    Q_OBJECT
    QML_ELEMENT
    QML_SINGLETON

public:
    using QObject::QObject;

    Q_INVOKABLE bool typesets(const QString &tex, bool arabic = false) const;
};
