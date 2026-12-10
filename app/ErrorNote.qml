import QtQuick

Rectangle {
    id: note

    property string kind
    property string resetsAt
    property string folder
    property bool freeStudy

    signal retry

    readonly property bool canRetry: !["signed_out", "limit", "no_claude"].includes(kind)
    readonly property string wording: {
        switch (kind) {
        case "signed_out":
            return "Claude is not signed in right now. Sign in and try again."
        case "limit":
            return resetsAt ? `Your Claude subscription reached its limit until ${until(resetsAt)}. Come back then, or switch agents in settings.`
                            : "Your Claude subscription reached its limit for now. Try again later, or switch agents in settings."
        case "offline":
            return "Skyra cannot reach Claude without an internet connection. Check your connection and try again."
        case "no_claude":
            return "No supported agent installed. Install Claude, Codex or Gemini, then check again."
        case "folder_gone":
            return `Skyra cannot find your books folder at ${folder}. Put the folder back, or choose its new location.`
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

    implicitHeight: Math.max(message.height, retryButton.visible ? retryButton.height : 0) + 20
    radius: Theme.radiusNote
    color: Theme.softRedFill

    Text {
        id: message

        x: 14
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - 28 - (retryButton.visible ? retryButton.width + 14 : 0)
        wrapMode: Text.Wrap
        text: note.wording
        color: Theme.softRed
        font.pixelSize: Theme.sizeNote
        lineHeightMode: Text.FixedHeight
        lineHeight: Theme.sizeNote * 1.55
    }

    Button {
        id: retryButton

        visible: note.canRetry
        anchors.right: parent.right
        anchors.rightMargin: 10
        anchors.verticalCenter: parent.verticalCenter
        kind: "second"
        small: true
        label: note.kind === "folder_gone" ? "Choose folder" : "Try again"
        onClicked: note.retry()
    }
}
