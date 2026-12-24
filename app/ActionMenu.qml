pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Effects
import QtQuick.Controls.Basic as Controls

Controls.Popup {
    id: menu

    property var actions: []

    padding: 6
    focus: true
    closePolicy: Controls.Popup.CloseOnEscape | Controls.Popup.CloseOnPressOutside

    background: Item {
        RectangularShadow {
            anchors.fill: parent
            offset.y: 16
            blur: 40
            spread: -12
            radius: Theme.radiusButton
            color: Theme.menuShadow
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
            model: menu.actions

            delegate: Pressable {
                id: action

                required property var modelData

                width: 160
                height: 36
                pressScale: Theme.rowPressScale
                Accessible.role: Accessible.MenuItem
                Accessible.name: modelData.label
                onClicked: {
                    menu.close()
                    action.modelData.act()
                }

                Rectangle {
                    anchors.fill: parent
                    radius: Theme.radiusRow - 2
                    color: action.containsMouse ? Theme.hover : "transparent"
                }

                Text {
                    anchors.left: parent.left
                    anchors.leftMargin: 12
                    anchors.verticalCenter: parent.verticalCenter
                    text: action.modelData.label
                    color: Theme.text
                    font.pixelSize: Theme.sizeSecond
                }

                KeyHint {
                    visible: !!action.modelData.key
                    anchors.right: parent.right
                    anchors.rightMargin: 10
                    anchors.verticalCenter: parent.verticalCenter
                    key: action.modelData.key ?? ""
                }
            }
        }
    }
}
