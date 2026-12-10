import QtQuick

Rectangle {
    property real inset

    x: inset
    y: 1
    width: parent.width - 2 * inset
    height: 1
    color: Theme.edgeLight
}
