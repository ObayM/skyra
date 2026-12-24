pragma ComponentBehavior: Bound

import QtQuick

FocusScope {
    id: panel

    required property Library library
    property Chat chat
    property var card: null
    property var face: null
    property int grade
    property bool told

    signal closed
    signal replaced

    function open(card, face, grade) {
        panel.card = card
        panel.face = face
        panel.grade = grade
        chat = library.cardChat(card)
        told = false
        field.input.forceActiveFocus()
    }

    function say(text) {
        if (!text.trim())
            return
        const context = told ? "" : library.cardNote(card, face, grade)
        told = true
        if (chat.busy)
            chat.queue(text.trim())
        else
            chat.send(text.trim(), context)
        field.text = ""
    }

    Keys.onEscapePressed: closed()

    Rectangle {
        anchors.fill: parent
        color: Theme.sidebar
    }

    MouseArea {
        anchors.fill: parent
        hoverEnabled: true
    }

    Rectangle {
        anchors.left: parent.left
        width: 1
        height: parent.height
        color: Theme.line
    }

    Item {
        id: head

        width: parent.width
        height: Theme.topBarHeight

        Text {
            anchors.left: parent.left
            anchors.leftMargin: 20
            anchors.verticalCenter: parent.verticalCenter
            text: qsTr("Ask about this card")
            color: Theme.text
            font.pixelSize: Theme.sizeNote
            font.weight: Font.DemiBold
        }

        IconButton {
            anchors.right: parent.right
            anchors.rightMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            path: "M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"
            name: qsTr("Close the panel")
            onClicked: panel.closed()
        }
    }

    ChatView {
        id: view

        anchors.top: head.bottom
        anchors.bottom: starters.top
        width: parent.width
        margin: 20
        bottomMargin: 16
        chat: panel.chat
        onExerciseFinished: field.input.forceActiveFocus()
        onSettingsWanted: {
            panel.library.closeReviews()
            panel.library.openSettings("agents")
        }
        onRewriteChosen: (index, progress) => {
            if (progress.choice === "replaced")
                panel.library.replaceCard(panel.card.id, JSON.parse(panel.chat.messages.get(index).text).cards)
            panel.chat.record(index, progress)
            if (progress.choice === "replaced")
                panel.replaced()
        }
    }

    Flow {
        id: starters

        visible: !panel.chat?.busy
        anchors.bottom: write.top
        anchors.bottomMargin: 10
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.leftMargin: 20
        anchors.rightMargin: 20
        height: visible ? implicitHeight : 0
        spacing: 8

        Repeater {
            model: [qsTr("Explain it"), qsTr("Teach it again"), qsTr("Fix this card")]

            Button {
                required property string modelData

                small: true
                kind: "second"
                label: modelData
                onClicked: panel.say(modelData)
            }
        }
    }

    Item {
        id: write

        anchors.bottom: parent.bottom
        anchors.bottomMargin: 20
        x: 20
        width: parent.width - 40
        height: field.height

        TextBox {
            id: field

            anchors.left: parent.left
            width: parent.width - send.width - 10
            singleLine: true
            maximumHeight: 140
            hint: qsTr("Ask anything about it")
            onAccepted: panel.say(text)
        }

        SendButton {
            id: send

            anchors.right: parent.right
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 1
            stopping: !!panel.chat?.busy && !field.text.trim()
            enabled: stopping || field.text.trim() !== ""
            Accessible.role: Accessible.Button
            Accessible.name: stopping ? qsTr("Stop") : qsTr("Send")
            onClicked: stopping ? panel.chat.stop() : panel.say(field.text)
        }
    }
}
