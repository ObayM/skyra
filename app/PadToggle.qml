import QtQuick
import Pad

Pressable {
    id: toggle

    property bool on

    width: 36
    height: 36
    cursorShape: Qt.ArrowCursor
    Accessible.role: Accessible.Button
    Accessible.name: qsTr("Pad")

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusRow
        color: toggle.on || toggle.containsMouse ? Theme.selected : Theme.hover
        border.color: Theme.line

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Icon {
        anchors.centerIn: parent
        color: toggle.on || toggle.containsMouse ? Theme.text : Theme.secondText
        path: PadTheme.penPath
    }
}
