pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Effects
import QtQuick.Controls.Basic as Controls

Pressable {
    id: select

    property var options: []
    property string value
    property string name
    property real maximumWidth: 260
    readonly property bool open: menu.opened
    readonly property string current: options.find(option => option.value === value)?.label ?? ""

    signal picked(string value)

    width: Math.ceil(row.width) + 24
    height: Math.round(Theme.sizeSecond * 1.55 + 12)
    activeFocusOnTab: true
    Accessible.role: Accessible.ComboBox
    Accessible.name: name
    Accessible.description: current
    onClicked: menu.open()
    Keys.onSpacePressed: menu.open()

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusRow
        color: select.containsMouse || menu.opened ? Theme.hover : "transparent"
        border.color: select.containsMouse || menu.opened ? Theme.inputLineHover : Theme.inputLine
        border.width: select.activeFocus ? 2 : 1

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Row {
        id: row

        anchors.left: parent.left
        anchors.leftMargin: 12
        anchors.verticalCenter: parent.verticalCenter
        spacing: 10

        Text {
            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(implicitWidth, select.maximumWidth - 52)
            elide: Text.ElideRight
            textFormat: Text.PlainText
            text: select.current
            color: Theme.text
            font.pixelSize: Theme.sizeSecond
        }

        Icon {
            anchors.verticalCenter: parent.verticalCenter
            path: "M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z"
        }
    }

    Controls.Popup {
        id: menu

        x: select.LayoutMirroring.enabled ? 0 : select.width - width
        y: select.height + 6
        padding: 6
        focus: true
        closePolicy: Controls.Popup.CloseOnEscape | Controls.Popup.CloseOnPressOutside
        transformOrigin: select.LayoutMirroring.enabled ? Controls.Popup.TopLeft : Controls.Popup.TopRight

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

        contentItem: ListView {
            implicitWidth: select.options.some(option => option.label.length > 18) ? 280 : 180
            implicitHeight: Math.min(contentHeight, 324)
            clip: true
            boundsBehavior: Flickable.StopAtBounds
            model: select.options

            Controls.ScrollBar.vertical: ScrollThumb {}

            delegate: Pressable {
                id: choice

                required property var modelData

                width: ListView.view.width
                height: 36
                pressScale: Theme.rowPressScale
                Accessible.role: Accessible.MenuItem
                Accessible.name: modelData.label
                onClicked: {
                    menu.close()
                    select.picked(choice.modelData.value)
                }

                Rectangle {
                    anchors.fill: parent
                    radius: Theme.radiusRow - 2
                    color: choice.containsMouse ? Theme.hover : "transparent"
                }

                Text {
                    id: label

                    anchors.left: parent.left
                    anchors.leftMargin: 12
                    anchors.verticalCenter: parent.verticalCenter
                    width: Math.min(implicitWidth, parent.width - 48)
                    elide: Text.ElideRight
                    textFormat: Text.PlainText
                    text: choice.modelData.label
                    color: Theme.text
                    font.pixelSize: Theme.sizeSecond
                }

                Icon {
                    visible: choice.modelData.value === select.value
                    anchors.right: parent.right
                    anchors.rightMargin: 10
                    anchors.verticalCenter: parent.verticalCenter
                    color: Theme.text
                    path: "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"
                }
            }
        }
    }
}
