import QtQuick

Rectangle {
    id: note

    property string kind
    property string agent
    property string resetsAt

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
        default:
            return "Try again"
        }
    }
    readonly property string wording: {
        switch (kind) {
        case "signed_out":
            return `${agent} is not signed in right now. Sign in and try again.`
        case "limit":
            return resetsAt ? `Your ${agent} subscription reached its limit until ${until(resetsAt)}. Come back then, or switch agents in settings.`
                            : `Your ${agent} subscription reached its limit for now. Try again later, or switch agents in settings.`
        case "offline":
            return `Skyra cannot reach ${agent} without an internet connection. Check your connection and try again.`
        case "no_claude":
        case "no_codex":
        case "no_agy":
            return `Skyra cannot find ${agent} on this computer. Install ${agent}, then check again.`
        default:
            return "Something went wrong on Skyra's side. Try again, or start a new chat."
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
