import QtQuick

Rectangle {
    id: note

    property string kind
    property string agent
    property string provider
    property string resetsAt
    property string folder

    signal retry
    signal moveWanted

    readonly property string action: {
        switch (kind) {
        case "signed_out":
            return provider === "api" ? qsTr("Open settings") : qsTr("Sign in")
        case "limit":
            return qsTr("Open settings")
        case "no_claude":
        case "no_codex":
        case "no_agy":
            return qsTr("Check again")
        default:
            return qsTr("Try again")
        }
    }
    readonly property string wording: {
        if (provider === "api" && ["signed_out", "limit", "offline"].includes(kind))
            return apiWording
        switch (kind) {
        case "signed_out":
            return qsTr("%1 is not signed in right now. Sign in and try again.").arg(agent)
        case "limit":
            return resetsAt ? qsTr("Your %1 subscription reached its limit until %2. Come back then, or switch agents in settings.").arg(agent).arg(until(resetsAt))
                            : qsTr("Your %1 subscription reached its limit for now. Try again later, or switch agents in settings.").arg(agent)
        case "offline":
            return qsTr("Skyra cannot reach %1 without an internet connection. Check your connection and try again.").arg(agent)
        case "no_claude":
        case "no_codex":
        case "no_agy":
            return qsTr("Skyra cannot find %1 on this computer. Install %1, then check again.").arg(agent)
        case "folder_gone":
            return qsTr("Skyra cannot find %1. Put the folder back, then try again.").arg(ChatStore.label(folder))
        case "images":
            return qsTr("This model cannot see images, so it cannot read the pad or book pages. Pick another model, then try again.")
        case "cut":
            return qsTr("Skyra closed before this reply finished.")
        default:
            return qsTr("Something went wrong on Skyra's side. Try again, or start a new chat.")
        }
    }
    readonly property string apiWording: {
        switch (kind) {
        case "signed_out":
            return qsTr("The API key did not work. Check it in settings, then try again.")
        case "limit":
            return qsTr("Your API key reached its limit for now. Wait a little or check your credit, then try again.")
        default:
            return qsTr("Skyra cannot reach the API address. Check your connection and the address in settings, then try again.")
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
            return qsTr("tomorrow at %1").arg(time)
        return qsTr("%1 at %2").arg(at.toLocaleDateString(Qt.locale(), "dddd")).arg(time)
    }

    implicitHeight: Math.max(message.height, retryButton.height) + 20
    radius: Theme.radiusNote
    color: Theme.raised

    Text {
        id: message

        anchors.left: parent.left
        anchors.leftMargin: 14
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - 28 - retryButton.width - 14 - (moveButton.visible ? moveButton.width + 8 : 0)
        horizontalAlignment: Text.AlignLeft
        wrapMode: Text.Wrap
        text: note.wording
        color: Theme.text
        font.pixelSize: Theme.sizeNote
        lineHeightMode: Text.FixedHeight
        lineHeight: Theme.sizeNote * 1.55
    }

    Button {
        id: moveButton

        visible: note.kind === "folder_gone"
        anchors.right: retryButton.left
        anchors.rightMargin: 8
        anchors.verticalCenter: parent.verticalCenter
        kind: "second"
        small: true
        label: qsTr("Choose new location")
        onClicked: note.moveWanted()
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
