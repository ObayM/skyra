pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Controls.Popup {
    id: dialog

    property string learner
    property int paletteIndex
    property int picked
    readonly property var skies: Theme.light ? ["art/twilight-day.jpg", "art/aurora-day.jpg", "art/ember-day.jpg"] : ["art/twilight.jpg", "art/aurora.jpg", "art/ember.jpg"]

    width: 440
    padding: 24
    modal: true
    focus: true
    onAboutToShow: {
        picked = paletteIndex
        field.text = learner
    }
    onOpened: field.forceActiveFocus()

    Controls.Overlay.modal: Rectangle {
        color: Qt.alpha("black", Theme.light ? 0.3 : 0.6)
    }

    background: Rectangle {
        radius: 20
        color: Theme.surface
        border.color: Theme.surfaceInputLine
    }

    contentItem: Column {
        spacing: 16

        Text {
            text: qsTr("Your space")
            font.pixelSize: 22
            font.weight: Font.DemiBold
            color: Theme.text
        }

        Controls.TextField {
            id: field

            width: parent.width
            height: 44
            leftPadding: 12
            rightPadding: 12
            font.pixelSize: Theme.sizeBody
            maximumLength: 24
            color: Theme.text
            placeholderText: qsTr("Your name")
            placeholderTextColor: Theme.secondText
            background: Rectangle {
                radius: Theme.radiusRow
                color: Theme.night
                border.color: field.activeFocus ? Theme.blueLight : Theme.line
            }
        }

        Row {
            spacing: 8

            Repeater {
                model: [qsTr("Twilight"), qsTr("Aurora"), qsTr("Ember")]

                delegate: Pressable {
                    id: option

                    required property int index
                    required property string modelData

                    width: 125
                    height: 112
                    Accessible.role: Accessible.RadioButton
                    Accessible.name: modelData
                    Accessible.checked: dialog.picked === index
                    onClicked: dialog.picked = index

                    Rectangle {
                        anchors.fill: parent
                        radius: Theme.radiusRow
                        color: option.containsMouse ? Theme.hover : "transparent"
                        border.color: dialog.picked === option.index ? Theme.blueLight : Theme.line
                    }

                    Image {
                        x: 6
                        y: 6
                        width: parent.width - 12
                        height: 72
                        source: dialog.skies[option.index]
                        sourceSize.width: 240
                    }

                    Text {
                        anchors.horizontalCenter: parent.horizontalCenter
                        y: 84
                        text: option.modelData
                        color: Theme.text
                        font.pixelSize: Theme.sizeSecond
                    }
                }
            }
        }

        Row {
            anchors.right: parent.right
            spacing: 12

            Button {
                kind: "ghost"
                label: qsTr("Cancel")
                onClicked: dialog.close()
            }

            Button {
                kind: "light"
                label: qsTr("Save changes")
                onClicked: {
                    dialog.learner = field.text.trim()
                    dialog.paletteIndex = dialog.picked
                    dialog.close()
                }
            }
        }
    }
}
