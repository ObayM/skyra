import QtQuick

Item {
    id: card

    property string title
    property bool started
    property string notation

    signal opened

    implicitHeight: go.height + 22

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusCard
        color: Theme.surface
        border.color: Theme.surfaceLine
    }

    Text {
        id: label

        anchors.left: parent.left
        anchors.leftMargin: 16
        anchors.verticalCenter: parent.verticalCenter
        text: qsTr("Next:")
        color: Theme.secondText
        font.pixelSize: Theme.sizeBody
    }

    Text {
        anchors.left: label.right
        anchors.leftMargin: 6
        anchors.right: go.left
        anchors.rightMargin: 16
        anchors.verticalCenter: parent.verticalCenter
        horizontalAlignment: Text.AlignLeft
        elide: Text.ElideRight
        text: card.notation === "ar" ? Prose.bookText(card.title) : Prose.isolated(card.title)
        color: Theme.text
        font.pixelSize: Theme.sizeBody
        font.weight: Font.Medium
        font.letterSpacing: Theme.tracking
    }

    Button {
        id: go

        anchors.right: parent.right
        anchors.rightMargin: 11
        anchors.verticalCenter: parent.verticalCenter
        small: true
        kind: card.started ? "second" : "primary"
        label: card.started ? qsTr("Open") : qsTr("Start")
        onClicked: card.opened()
    }
}
