import QtQuick

Rectangle {
    id: card

    property alias heading: title.text
    property alias detail: line.text
    property bool canContinue: true
    property bool loading
    property string action: "Continue"
    property string sky

    signal continued

    implicitHeight: 151
    radius: Theme.radiusCard
    color: Theme.surface
    border.color: Theme.surfaceLine

    Column {
        x: 22
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - 44 - (sky.visible ? sky.width + 18 : 0)

        Text {
            id: title

            visible: text !== ""
            width: parent.width
            height: 26
            verticalAlignment: Text.AlignVCenter
            horizontalAlignment: Text.AlignLeft
            elide: Text.ElideRight
            color: Theme.text
            font.pixelSize: Theme.sizeHeading
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
        }

        Item {
            visible: card.loading
            width: parent.width
            height: 25

            Rectangle {
                anchors.verticalCenter: parent.verticalCenter
                width: 260
                height: 12
                radius: 6
                color: Theme.line
            }
        }

        Text {
            id: line

            visible: !card.loading
            width: parent.width
            height: 25
            verticalAlignment: Text.AlignVCenter
            elide: Text.ElideRight
            color: Theme.secondText
            font.pixelSize: Theme.sizeBody
        }

        Item {
            visible: card.canContinue
            width: 1
            height: 14
        }

        Button {
            visible: card.canContinue
            label: card.action
            onClicked: card.continued()
        }
    }

    Item {
        id: sky

        visible: !stars.empty
        anchors.right: parent.right
        anchors.rightMargin: 22
        anchors.verticalCenter: parent.verticalCenter
        width: 190
        height: 106

        Constellation {
            id: stars

            sky: card.sky
            anchors.centerIn: parent
            width: 296
            height: 150
            scale: parent.width / 296
            margin: 16
            lineOpacity: 0.5
        }
    }
}
