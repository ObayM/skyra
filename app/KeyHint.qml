import QtQuick

Rectangle {
    property alias key: label.text

    implicitWidth: label.implicitWidth + 12
    implicitHeight: label.implicitHeight + 2
    radius: 5
    color: "transparent"
    border.color: Theme.line

    Text {
        id: label

        anchors.centerIn: parent
        color: Theme.faintText
        font.pixelSize: Theme.sizeHint
    }
}
