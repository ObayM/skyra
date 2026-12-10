import QtQuick

Item {
    id: bar

    property Chat chat
    property string folder

    readonly property string group: chat ? (chat.book ? chat.bookTitle : "Free study") : folder

    height: Theme.topBarHeight

    Row {
        visible: bar.group !== ""
        x: Theme.sideGutter
        anchors.verticalCenter: parent.verticalCenter
        spacing: 10

        Text {
            id: group

            width: Math.min(implicitWidth, (bar.width - 2 * Theme.sideGutter) / 2)
            text: bar.group
            elide: Text.ElideRight
            horizontalAlignment: Text.AlignLeft
            color: Theme.secondText
            font.pixelSize: Theme.sizeHeading
        }

        Text {
            visible: !!bar.chat?.title
            anchors.baseline: group.baseline
            text: "/"
            color: Theme.secondText
            font.pixelSize: Theme.sizeHeading
        }

        Text {
            visible: !!bar.chat?.title
            anchors.baseline: group.baseline
            width: Math.min(implicitWidth, bar.width - 2 * Theme.sideGutter - group.width - 40)
            text: Prose.isolated(bar.chat?.title ?? "")
            elide: Text.ElideRight
            horizontalAlignment: Text.AlignLeft
            color: Theme.text
            font.pixelSize: Theme.sizeHeading
            font.weight: Font.DemiBold
        }
    }
}
