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
        x: 20
        anchors.verticalCenter: parent.verticalCenter
        provider: card.provider
        size: 24
    }

    Column {
        id: words

        x: 60
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - x - 18 - buttons.width - 16

        Text {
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
            wrapMode: Text.Wrap
            text: card.status === "ready" ? `Signed in, version ${card.version}`
                : card.status === "signed_out" ? `Not signed in, version ${card.version}`
                : `Not installed. Install ${card.name}, then check again.`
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
            label: "Sign in"
            onClicked: Agent.signIn(card.provider)
        }

        Button {
            visible: card.status !== "checking"
            kind: "ghost"
            small: true
            label: "Check again"
            onClicked: Agent.check(card.provider)
        }
    }
}
