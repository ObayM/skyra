import QtQuick
import Limn

Pressable {
    id: chip

    property string text
    property string tone
    property real maxWidth: 780
    property string notation

    readonly property color ink: tone === "chosen" ? Theme.night : tone === "wrong" ? Theme.softRed : tone === "quiet" && !containsMouse ? Theme.secondText : Theme.text

    implicitWidth: label.width + 32
    implicitHeight: label.implicitHeight + 16
    hoverEnabled: enabled
    cursorShape: enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
    activeFocusOnTab: true
    Accessible.role: Accessible.Button
    Accessible.name: text
    Keys.onSpacePressed: clicked(null)
    Keys.onReturnPressed: clicked(null)

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusChip
        color: chip.tone === "chosen" ? Theme.text : chip.tone === "wrong" ? Theme.softRedFill : chip.containsMouse ? Theme.hover : "transparent"
        border.color: chip.tone === "chosen" || chip.tone === "answer" ? Theme.text
                    : chip.tone === "wrong" ? Theme.softRedLine
                    : chip.tone === "armed" ? Theme.blueLight
                    : chip.containsMouse ? Theme.inputLineHover : Theme.inputLine

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Rectangle {
        visible: chip.activeFocus
        anchors.fill: parent
        anchors.margins: -4
        radius: Theme.radiusChip + 4
        color: "transparent"
        border.width: 2
        border.color: Theme.blueLight
    }

    LimnMathText {
        id: label

        x: 16
        y: 8
        width: Math.min(implicitWidth, chip.maxWidth - 32)
        text: chip.text
        notation: chip.notation
        color: chip.ink
        font.pixelSize: Theme.sizeBody
        lineHeight: 1.55
    }
}
