import QtQuick

Rectangle {
    id: card

    required property Library library
    required property string provider
    readonly property string status: library.statusOf(provider)
    readonly property string name: library.nameOf(provider)
    readonly property string version: Agent.agents[provider]?.version ?? ""

    implicitHeight: Math.max(words.height, buttons.height) + 32
    radius: Theme.radiusCard
    color: Theme.surface
    border.color: Theme.surfaceLine

    AgentLogo {
        anchors.left: parent.left
        anchors.leftMargin: 20
        anchors.verticalCenter: parent.verticalCenter
        provider: card.provider
        size: 24
    }

    Column {
        id: words

        anchors.left: parent.left
        anchors.leftMargin: 60
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - 60 - 18 - buttons.width - 16

        Text {
            anchors.left: parent.left
            text: card.name
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
            lineHeightMode: Text.FixedHeight
            lineHeight: Theme.bodyLineHeight
        }

        Text {
            visible: card.status !== "checking"
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: card.status === "ready" ? qsTr("Signed in, version %1").arg(card.version)
                : card.status === "signed_out" ? qsTr("Not signed in, version %1").arg(card.version)
                : card.status === "stopped" ? qsTr("Not running. Check again.")
                : qsTr("Not installed. Install %1, then check again.").arg(card.name)
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }

        Item {
            visible: card.status === "checking"
            width: parent.width
            height: 21

            Rectangle {
                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                width: 160
                height: 10
                radius: 5
                color: Theme.line
            }
        }
    }

    Row {
        id: buttons

        anchors.right: parent.right
        anchors.rightMargin: 18
        anchors.verticalCenter: parent.verticalCenter
        spacing: 8

        Button {
            visible: card.status === "signed_out"
            kind: "second"
            small: true
            label: qsTr("Sign in")
            onClicked: Agent.signIn(card.provider)
        }

        Button {
            visible: card.status === "missing" && !!card.library.installPages[card.provider]
            kind: "second"
            small: true
            label: qsTr("Install")
            Accessible.name: qsTr("Open the %1 install page").arg(card.name)
            onClicked: Qt.openUrlExternally(card.library.installPages[card.provider])
        }

        Button {
            visible: card.status !== "checking"
            kind: "ghost"
            small: true
            label: qsTr("Check again")
            onClicked: Agent.check(card.provider)
        }
    }
}
