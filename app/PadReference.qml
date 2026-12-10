import QtQuick
import Pad

Pressable {
    id: pill

    property int line

    width: words.implicitWidth + 45
    height: Theme.minPressable
    Accessible.role: Accessible.Button
    Accessible.name: words.text

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusChip
        color: pill.containsMouse ? Theme.softRedFill : "transparent"
        border.color: Theme.softRedLine

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Icon {
        anchors.left: parent.left
        anchors.leftMargin: 11
        anchors.verticalCenter: parent.verticalCenter
        size: 14
        color: Theme.softRed
        path: PadTheme.penPath
    }

    Text {
        id: words

        anchors.left: parent.left
        anchors.leftMargin: 32
        anchors.verticalCenter: parent.verticalCenter
        text: qsTr("Line %1 on your pad").arg(pill.line)
        color: Theme.softRed
        font.pixelSize: Theme.sizeSecond
        font.features: Theme.numbers
    }
}
