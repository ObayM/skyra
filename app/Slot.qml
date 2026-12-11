import QtQuick
import Limn

Rectangle {
    id: slot

    property string text
    property string tone
    property string notation
    property real maxWidth: 780
    property real minWidth: 72
    property bool focused

    implicitWidth: Math.max(minWidth, label.width + 28)
    implicitHeight: Math.max(40, label.implicitHeight + 12)
    radius: Theme.radiusChip
    color: tone === "wrong" ? Theme.softRedFill : text ? Theme.raised : "transparent"
    border.color: tone === "armed" ? Theme.blueLight
                : tone === "wrong" ? Theme.softRedLine
                : tone === "answer" ? Theme.text
                : Theme.surfaceInputLine

    Behavior on border.color {
        ColorAnimation {
            duration: Theme.hoverDuration
        }
    }

    LimnMathText {
        id: label

        anchors.centerIn: parent
        width: Math.min(implicitWidth, slot.maxWidth - 28)
        text: slot.text
        notation: slot.notation
        color: slot.tone === "wrong" ? Theme.softRed : Theme.text
        font.pixelSize: Theme.sizeBody
        lineHeight: 1.55
    }

    Rectangle {
        visible: slot.focused
        anchors.fill: parent
        anchors.margins: -4
        radius: Theme.radiusChip + 4
        color: "transparent"
        border.width: 2
        border.color: Theme.blueLight
    }
}
