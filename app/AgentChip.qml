import QtQuick

Pressable {
    id: chip

    required property Library library
    property string provider
    property string model
    property string effort
    property string replying
    property bool outlined
    property bool below
    property real lift
    readonly property bool picking: picker.opened

    signal chosen(var choice)

    implicitWidth: row.width + 20
    implicitHeight: Theme.minPressable
    Accessible.role: Accessible.ComboBox
    Accessible.name: qsTr("Model")
    Accessible.description: label.text
    onClicked: picker.open()

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusChip
        color: chip.containsMouse || picker.opened ? Theme.hover : "transparent"
        border.width: chip.outlined ? 1 : 0
        border.color: chip.containsMouse || picker.opened ? Theme.inputLineHover : Theme.inputLine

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

        AgentLogo {
            anchors.verticalCenter: parent.verticalCenter
            provider: chip.provider
            size: 16
        }

        Text {
            id: label

            anchors.verticalCenter: parent.verticalCenter
            text: chip.library.modelName(chip.provider, chip.model)
            color: chip.containsMouse || picker.opened ? Theme.text : Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Icon {
            anchors.verticalCenter: parent.verticalCenter
            path: "M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z"
        }
    }

    ModelPicker {
        id: picker

        library: chip.library
        provider: chip.provider
        model: chip.model
        effort: chip.effort
        replying: chip.replying
        x: chip.below !== chip.LayoutMirroring.enabled ? chip.width - width : 0
        y: chip.below ? chip.height + 6 : -height - 8 - chip.lift
        onChosen: choice => chip.chosen(choice)
    }
}
