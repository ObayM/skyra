import QtQuick

Pressable {
    id: root

    property string label
    property string icon
    property string detail
    property string kind: "primary"
    property bool small
    property bool checked

    readonly property int fontSize: small ? Theme.sizeSecond : Theme.sizeBody
    readonly property bool lifted: kind !== "ghost" && enabled && !pressed
    readonly property color ink: {
        if (!enabled || kind === "ghost" && !containsMouse)
            return Theme.secondText
        if (kind === "light")
            return Theme.sidebar
        return kind === "primary" && Theme.light ? "white" : Theme.text
    }
    readonly property color fill: {
        if (kind === "ghost")
            return containsMouse ? Theme.hover : "transparent"
        if (!enabled)
            return Theme.raised
        if (kind === "light")
            return containsMouse ? Theme.textHover : Theme.text
        if (kind === "primary")
            return containsMouse ? Qt.lighter(Theme.blue, 1.12) : Theme.blue
        if (checked)
            return containsMouse ? Theme.buttonCheckedHover : Theme.buttonChecked
        return containsMouse ? Theme.buttonHover : Theme.raised
    }

    implicitWidth: content.implicitWidth + (small ? 24 : 36)
    implicitHeight: Math.round(fontSize * 1.55 + (small ? 12 : 20) + (detail ? 14 : 0))
    Accessible.role: Accessible.Button
    Accessible.name: label
    Accessible.description: detail
    Keys.onSpacePressed: clicked(null)
    Keys.onReturnPressed: clicked(null)

    Rectangle {
        visible: root.activeFocus
        anchors.fill: parent
        anchors.margins: -4
        radius: Theme.radiusButton + 4
        color: "transparent"
        border.width: 2
        border.color: Theme.blueLight
    }

    Rectangle {
        visible: root.lifted
        y: 2
        width: root.width
        height: root.height
        radius: Theme.radiusButton
        color: Theme.lift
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
            visible: root.lifted && !Theme.light
            y: 0
            inset: Theme.radiusButton
            color: root.kind === "second" ? Theme.inputLine : Theme.inputLineHover
        }

        Row {
            id: content

            anchors.centerIn: parent
            anchors.verticalCenterOffset: root.detail ? -9 : 0
            spacing: 7

            Icon {
                visible: root.icon !== ""
                anchors.verticalCenter: parent.verticalCenter
                path: root.icon
                size: 16
                color: root.kind === "second" && !root.checked && !root.containsMouse ? Theme.secondText : root.ink
            }

            Text {
                id: caption

                anchors.verticalCenter: parent.verticalCenter
                text: root.label
                color: root.ink
                font.pixelSize: root.fontSize
                font.weight: Font.Medium
                font.letterSpacing: Theme.tracking
            }
        }

        Text {
            visible: root.detail !== ""
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.top: content.bottom
            anchors.topMargin: -1
            text: root.detail
            color: root.ink
            opacity: 0.7
            font.pixelSize: Theme.sizeHint
            font.features: Theme.numbers
        }
    }
}
