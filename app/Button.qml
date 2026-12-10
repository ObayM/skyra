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
        color: root.kind === "primary" ? (root.containsMouse ? Qt.lighter(Theme.blue, 1.15) : Theme.blue)
                                       : (root.containsMouse ? Theme.hover : "transparent")
        border.width: root.kind === "second" ? 1 : 0
        border.color: root.containsMouse ? Theme.inputLineHover : Theme.inputLine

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
        color: root.kind === "primary" ? "white" : root.kind === "ghost" && !root.containsMouse ? Theme.secondText : Theme.text
        font.pixelSize: root.fontSize
        font.weight: root.kind === "ghost" ? Font.Medium : Font.DemiBold
    }
}
