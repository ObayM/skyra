import QtQuick

Pressable {
    id: root

    property string label
    property string icon
    property string kind: "primary"
    property bool small
    property bool checked

    readonly property int fontSize: small ? Theme.sizeSecond : Theme.sizeBody
    readonly property bool lifted: kind !== "ghost" && enabled && !pressed
    readonly property color fill: {
        if (kind === "ghost")
            return containsMouse ? Theme.hover : "transparent"
        if (!enabled)
            return Theme.raised
        if (kind === "light")
            return containsMouse ? "#ffffff" : Theme.text
        if (kind === "primary")
            return containsMouse ? Qt.lighter(Theme.blue, 1.12) : Theme.blue
        if (checked)
            return containsMouse ? Qt.lighter(Theme.surfaceInputLineHover, 1.2) : Theme.surfaceInputLineHover
        return containsMouse ? Theme.surfaceInputLine : Theme.raised
    }

    implicitWidth: content.implicitWidth + (small ? 24 : 36)
    implicitHeight: Math.round(fontSize * 1.55 + (small ? 12 : 20))
    Accessible.role: Accessible.Button
    Accessible.name: label

    Rectangle {
        visible: root.lifted
        y: 2
        width: root.width
        height: root.height
        radius: Theme.radiusButton
        color: "#55000000"
    }

    Rectangle {
        y: root.pressed && root.kind !== "ghost" ? 1 : 0
        width: root.width
        height: root.height
        radius: Theme.radiusButton
        color: root.pressed ? Qt.darker(root.fill, 1.1) : root.fill

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }

        EdgeLight {
            visible: root.lifted
            y: 0
            inset: Theme.radiusButton
            color: root.kind === "second" ? Theme.inputLine : Theme.inputLineHover
        }

        Row {
            id: content

            anchors.centerIn: parent
            spacing: 7

            Icon {
                visible: root.icon !== ""
                anchors.verticalCenter: parent.verticalCenter
                path: root.icon
                size: 16
                color: root.kind === "second" && !root.checked && !root.containsMouse ? Theme.secondText : caption.color
            }

            Text {
                id: caption

                anchors.verticalCenter: parent.verticalCenter
                text: root.label
                color: !root.enabled || root.kind === "ghost" && !root.containsMouse ? Theme.secondText : root.kind === "light" ? Theme.sidebar : Theme.text
                font.pixelSize: root.fontSize
                font.weight: Font.Medium
                font.letterSpacing: Theme.tracking
            }
        }
    }
}
