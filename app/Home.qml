import QtQuick

Item {
    id: home

    required property Library library
    readonly property var latest: library.recent.count > 0 ? library.recent.get(0) : null

    Column {
        visible: home.latest !== null
        x: (parent.width - width) / 2
        y: 8
        width: Math.min(Theme.columnWidth, parent.width - 2 * Theme.sideGutter)
        spacing: Theme.messageGap

        Text {
            topPadding: 28
            text: "Pick up where you stopped"
            color: Theme.text
            font.pixelSize: Theme.sizeTitle
            font.weight: Font.DemiBold
            font.letterSpacing: Theme.trackingTitle
        }

        ContinueCard {
            width: parent.width
            heading: home.latest?.title ?? ""
            detail: home.latest ? "Free study. Last opened " + home.library.ago(home.latest.updated).toLowerCase() + "." : ""
            onContinued: home.library.openChat(home.latest.chatId)
        }
    }

    Text {
        visible: home.latest === null
        anchors.centerIn: parent
        width: Math.min(Theme.columnWidth, parent.width - 2 * Theme.sideGutter)
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.Wrap
        text: "Ask about anything, or add a folder of books whenever you want."
        color: Theme.secondText
        font.pixelSize: Theme.sizeBody
    }
}
