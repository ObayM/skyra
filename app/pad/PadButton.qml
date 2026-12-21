import QtQuick

MouseArea {
    id: root

    property string label
    property string kind: "primary"
    property bool small

    readonly property int fontSize: small ? PadTheme.sizeSecond : PadTheme.sizeBody
    readonly property bool lifted: enabled && !pressed

    implicitWidth: caption.implicitWidth + (small ? 28 : 36)
    implicitHeight: Math.round(fontSize * 1.55 + (small ? 12 : 20))
    hoverEnabled: true
    cursorShape: Qt.PointingHandCursor
    scale: pressed && PadTheme.motion ? PadTheme.pressScale : 1
    Accessible.role: Accessible.Button
    Accessible.name: label

    Behavior on scale {
        NumberAnimation {
            duration: PadTheme.pressDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: PadTheme.spring
        }
    }

    Rectangle {
        visible: root.lifted
        y: 2
        width: root.width
        height: root.height
        radius: PadTheme.radiusButton
        color: PadTheme.lift
    }

    Rectangle {
        y: root.pressed ? 1 : 0
        width: root.width
        height: root.height
        radius: PadTheme.radiusButton
        color: !root.enabled ? PadTheme.raised : root.kind === "primary" ? (root.containsMouse ? Qt.lighter(PadTheme.blue, 1.12) : PadTheme.blue)
                                                                        : (root.containsMouse ? PadTheme.surfaceLine : PadTheme.raised)

        Rectangle {
            visible: root.lifted
            x: parent.radius
            width: parent.width - 2 * x
            height: 1
            color: root.kind === "primary" ? PadTheme.inputLineHover : PadTheme.inputLine
        }

        Behavior on color {
            ColorAnimation {
                duration: PadTheme.hoverDuration
            }
        }

        Text {
            id: caption

            anchors.centerIn: parent
            text: root.label
            color: root.enabled ? PadTheme.text : PadTheme.secondText
            font.pixelSize: root.fontSize
            font.weight: Font.Medium
        }
    }
}
