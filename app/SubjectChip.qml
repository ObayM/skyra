pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Effects
import QtQuick.Controls.Basic as Controls

Pressable {
    id: chip

    required property Library library
    property Chat chat
    property real lift
    readonly property bool picking: menu.opened
    readonly property var options: library.subjectOrder.map(subject => ({ value: subject.id, label: subject.name }))
                                   .concat([{ value: "", label: qsTr("Free study") }, { value: "new", label: qsTr("New subject") }])

    function pick(value) {
        if (value === "new") {
            library.newSubject()
            return
        }
        chat.useSubject(value)
        library.lastSubject = value
    }

    implicitWidth: row.width + 20
    implicitHeight: Theme.minPressable
    Accessible.role: Accessible.ComboBox
    Accessible.name: qsTr("Subject")
    Accessible.description: label.text
    onClicked: menu.open()

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusChip
        color: chip.containsMouse || menu.opened ? Theme.hover : "transparent"

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Row {
        id: row

        anchors.left: parent.left
        anchors.leftMargin: 10
        anchors.verticalCenter: parent.verticalCenter
        spacing: 7

        Icon {
            anchors.verticalCenter: parent.verticalCenter
            size: 16
            path: "M216,72H131.31L104,44.69A15.86,15.86,0,0,0,92.69,40H40A16,16,0,0,0,24,56V200.62A15.4,15.4,0,0,0,39.38,216H216.89A15.13,15.13,0,0,0,232,200.89V88A16,16,0,0,0,216,72ZM40,56H92.69l16,16H40ZM216,200H40V88H216Z"
        }

        Text {
            id: label

            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(implicitWidth, 200)
            elide: Text.ElideRight
            text: chip.chat?.subjectName || qsTr("Free study")
            color: chip.containsMouse || menu.opened ? Theme.text : Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Icon {
            anchors.verticalCenter: parent.verticalCenter
            path: "M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z"
        }
    }

    Controls.Popup {
        id: menu

        x: chip.LayoutMirroring.enabled ? chip.width - width : 0
        y: -height - 8 - chip.lift
        padding: 6
        focus: true
        closePolicy: Controls.Popup.CloseOnEscape | Controls.Popup.CloseOnPressOutside
        transformOrigin: chip.LayoutMirroring.enabled ? Controls.Popup.BottomRight : Controls.Popup.BottomLeft

        background: Item {
            RectangularShadow {
                anchors.fill: parent
                offset.y: 16
                blur: 40
                spread: -12
                radius: Theme.radiusButton
                color: Qt.rgba(0, 0, 0, 0.95)
            }

            Rectangle {
                anchors.fill: parent
                radius: Theme.radiusButton
                color: Theme.raised
                border.color: Theme.surfaceInputLine

                EdgeLight {
                    inset: Theme.radiusButton
                }
            }
        }

        enter: Transition {
            NumberAnimation {
                property: "opacity"
                from: 0
                to: 1
                duration: Theme.menuInDuration
            }
            NumberAnimation {
                property: "scale"
                from: Theme.motion ? 0.98 : 1
                to: 1
                duration: Theme.menuInDuration
                easing.type: Easing.Bezier
                easing.bezierCurve: Theme.ease
            }
        }

        exit: Transition {
            NumberAnimation {
                property: "opacity"
                to: 0
                duration: Theme.menuOutDuration
            }
        }

        contentItem: Column {
            Repeater {
                model: chip.options

                delegate: Pressable {
                    id: choice

                    required property var modelData

                    width: 220
                    height: 36
                    pressScale: Theme.rowPressScale
                    Accessible.role: Accessible.MenuItem
                    Accessible.name: modelData.label
                    onClicked: {
                        menu.close()
                        chip.pick(choice.modelData.value)
                    }

                    Rectangle {
                        anchors.fill: parent
                        radius: Theme.radiusRow - 2
                        color: choice.containsMouse ? Theme.hover : "transparent"
                    }

                    Text {
                        anchors.left: parent.left
                        anchors.leftMargin: 12
                        width: parent.width - 48
                        anchors.verticalCenter: parent.verticalCenter
                        horizontalAlignment: Text.AlignLeft
                        elide: Text.ElideRight
                        text: choice.modelData.label
                        color: choice.modelData.value === "new" ? Theme.secondText : Theme.text
                        font.pixelSize: Theme.sizeSecond
                    }

                    Icon {
                        visible: choice.modelData.value === (chip.chat?.subject ?? "") || choice.modelData.value === "new"
                        anchors.right: parent.right
                        anchors.rightMargin: 10
                        anchors.verticalCenter: parent.verticalCenter
                        color: choice.modelData.value === "new" ? Theme.secondText : Theme.text
                        path: choice.modelData.value === "new" ? "M224,128a8,8,0,0,1-8,8H136v80a8,8,0,0,1-16,0V136H40a8,8,0,0,1,0-16h80V40a8,8,0,0,1,16,0v80h80A8,8,0,0,1,224,128Z" : "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"
                    }
                }
            }
        }
    }
}
