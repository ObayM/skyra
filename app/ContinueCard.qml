import QtQuick

Rectangle {
    id: card

    property alias heading: title.text
    property alias detail: line.text
    property bool canContinue: true
    property bool loading
    property string action: qsTr("Continue")
    property string sky
    property int stars

    signal continued

    implicitHeight: 151
    radius: Theme.radiusCard
    color: Theme.surface
    border.color: Theme.surfaceLine

    Column {
        anchors.left: parent.left
        anchors.leftMargin: 22
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - 44 - (sky.visible ? sky.width + 18 : 0)

        Row {
            visible: title.text !== ""
            width: parent.width
            spacing: 10

            Text {
                id: title

                width: Math.min(implicitWidth, parent.width - (count.visible ? count.width + parent.spacing : 0))
                height: 26
                verticalAlignment: Text.AlignVCenter
                horizontalAlignment: Text.AlignLeft
                elide: Text.ElideRight
                color: Theme.text
                font.pixelSize: Theme.sizeHeading
                font.weight: Font.Medium
                font.letterSpacing: Theme.tracking
            }

            Text {
                id: count

                visible: card.stars > 0
                height: 26
                verticalAlignment: Text.AlignVCenter
                text: `${card.stars} ★`
                color: Theme.gold
                font.pixelSize: Theme.sizeSecond
                font.features: Theme.numbers
            }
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
            horizontalAlignment: Text.AlignLeft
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
            anchors.left: parent.left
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
