import QtQuick

Rectangle {
    id: note

    property string kind
    property string resetsAt
    property string folder
    property string book
    property bool freeStudy

    signal retry

    readonly property string action: {
        switch (kind) {
        case "signed_out":
            return "Sign in"
        case "limit":
            return "Open settings"
        case "no_claude":
        case "no_codex":
        case "no_agy":
            return "Check again"
        case "folder_gone":
        case "folder_unreadable":
            return "Choose folder"
        default:
            return "Try again"
        }
    }
    readonly property string wording: {
        switch (kind) {
        case "signed_out":
            return `${Agent.name} is not signed in right now. Sign in and try again.`
        case "limit":
            return resetsAt ? `Your ${Agent.name} subscription reached its limit until ${until(resetsAt)}. Come back then, or switch agents in settings.`
                            : `Your ${Agent.name} subscription reached its limit for now. Try again later, or switch agents in settings.`
        case "offline":
            return `Skyra cannot reach ${Agent.name} without an internet connection. Check your connection and try again.`
        case "no_claude":
            return "No supported agent installed. Install Claude, Codex or Gemini, then check again."
        case "no_codex":
        case "no_agy":
            return `Skyra cannot find ${Agent.name} on this computer. Install ${Agent.name}, then check again.`
        case "folder_gone":
            return `Skyra cannot find your books folder at ${folder}. Put the folder back, or choose its new location.`
        case "folder_unreadable":
            return `Skyra cannot open your books folder at ${folder}. Check the folder on your computer, or choose another folder.`
        case "book_failed":
            return `Skyra could not open ${book}. Try again, or open another book.`
        default:
            return freeStudy ? "Something went wrong on Skyra's side. Try again, or start a new chat."
                             : "Something went wrong on Skyra's side. Try again, or reopen the chapter."
        }
    }

    function until(iso) {
        const at = new Date(iso)
        const time = at.toLocaleTimeString(Qt.locale(), Locale.ShortFormat)
        const today = new Date()
        if (at.toDateString() === today.toDateString())
            return time
        const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
        if (at.toDateString() === tomorrow.toDateString())
            return "tomorrow at " + time
        return at.toLocaleDateString(Qt.locale(), "dddd") + " at " + time
    }

    implicitHeight: Math.max(message.height, retryButton.height) + 20
    radius: Theme.radiusNote
    color: Theme.raised

    Text {
        id: message

        x: 14
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - 28 - retryButton.width - 14
        wrapMode: Text.Wrap
        text: note.wording
        color: Theme.text
        font.pixelSize: Theme.sizeNote
        lineHeightMode: Text.FixedHeight
        lineHeight: Theme.sizeNote * 1.55
    }

    Button {
        id: retryButton

        anchors.right: parent.right
        anchors.rightMargin: 10
        anchors.verticalCenter: parent.verticalCenter
        kind: "second"
        small: true
        label: note.action
        onClicked: note.retry()
    }
}
