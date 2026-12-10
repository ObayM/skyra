import QtQuick

Item {
    id: bar

    property Chat chat

    height: Theme.topBarHeight

    Row {
        visible: bar.chat !== null
        x: Theme.sideGutter
        anchors.verticalCenter: parent.verticalCenter
        spacing: 10

        Text {
            id: group

            text: "Free study"
            color: Theme.secondText
            font.pixelSize: Theme.sizeHeading
        }

        Text {
            anchors.baseline: group.baseline
            text: "/"
            color: Theme.secondText
            font.pixelSize: Theme.sizeHeading
        }

        Text {
            anchors.baseline: group.baseline
            width: Math.min(implicitWidth, bar.width - 2 * Theme.sideGutter - 140)
            text: bar.chat?.title ?? ""
            elide: Text.ElideRight
            horizontalAlignment: Text.AlignLeft
            color: Theme.text
            font.pixelSize: Theme.sizeHeading
            font.weight: Font.DemiBold
        }
    }
}
