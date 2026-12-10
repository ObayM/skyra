import QtQuick

MouseArea {
    id: root

    property string label
    property string kind: "primary"
    property bool small

    readonly property int fontSize: small ? PadTheme.sizeSecond : PadTheme.sizeBody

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
        anchors.fill: parent
        radius: PadTheme.radiusButton
        color: root.kind === "primary" ? (!root.enabled ? Qt.tint(PadTheme.night, Qt.rgba(PadTheme.blue.r, PadTheme.blue.g, PadTheme.blue.b, 0.45)) : root.containsMouse ? Qt.lighter(PadTheme.blue, 1.15) : PadTheme.blue)
                                       : (root.containsMouse ? PadTheme.hover : "transparent")
        border.width: root.kind === "second" ? 1 : 0
        border.color: root.containsMouse ? PadTheme.inputLineHover : PadTheme.inputLine

        Behavior on color {
            ColorAnimation {
                duration: PadTheme.hoverDuration
            }
        }
    }

    Text {
        id: caption

        anchors.centerIn: parent
        text: root.label
        color: root.kind === "primary" ? (root.enabled ? "white" : Qt.rgba(1, 1, 1, 0.55)) : PadTheme.text
        font.pixelSize: root.fontSize
        font.weight: Font.DemiBold
    }
}
