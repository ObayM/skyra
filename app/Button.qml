import QtQuick

Pressable {
    id: root

    property string label
    property string kind: "primary"
    property bool small

    readonly property int fontSize: small ? Theme.sizeSecond : Theme.sizeBody

    implicitWidth: caption.implicitWidth + (small ? 28 : 36)
    implicitHeight: Math.round(fontSize * 1.55 + (small ? 12 : 20))

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusButton
        color: root.kind === "primary" ? (!root.enabled ? Theme.raised : root.containsMouse ? Qt.lighter(Theme.blue, 1.15) : Theme.blue)
                                       : (root.containsMouse ? Theme.hover : "transparent")
        border.width: root.kind === "second" || root.kind === "primary" && !root.enabled ? 1 : 0
        border.color: root.kind === "primary" ? Theme.surfaceInputLine : root.containsMouse ? Theme.inputLineHover : Theme.inputLine

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Text {
        id: caption

        anchors.centerIn: parent
        text: root.label
        color: root.kind === "primary" ? (root.enabled ? "white" : Theme.secondText) : root.kind === "ghost" && !root.containsMouse ? Theme.secondText : Theme.text
        font.pixelSize: root.fontSize
        font.weight: Font.Medium
        font.letterSpacing: Theme.tracking
    }
}
