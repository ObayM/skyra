pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import QtQuick.Dialogs

FocusScope {
    id: editor

    property Library library
    property bool proposed
    property bool canFix
    property string proposedNotation
    property Chat drafter: null
    property bool draftFailed
    property var looks: ({})
    property var card: null
    property var sides: [{ front: "", back: "" }]
    property int at
    property string subject
    property string chat
    property bool dirty
    property bool leaving
    readonly property bool wide: width >= 760
    readonly property bool ready: sides.every(side => side.front.trim() && side.back.trim())
    readonly property var shown: at === 0 ? Object.assign({}, looks, sides[0]) : sides[at]
    readonly property string notation: library ? library.cardNotation(draft) : proposedNotation
    readonly property bool drafting: !!drafter?.busy
    readonly property var draft: ({ front: sides[at].front, concept: concept.text, subject })

    signal saved(var fields)
    signal closed
    signal removed
    signal fixWanted(var face)

    function open(card, subject) {
        editor.card = card
        editor.subject = card ? card.subject ?? "" : subject
        chat = card?.chat ?? ""
        fill(card ?? { front: "", back: "" })
        topic.text = ""
        draftFailed = false
        dirty = false
        leaving = false
        form.contentY = 0
        front.input.forceActiveFocus()
        front.input.cursorPosition = front.text.length
    }

    function fill(card) {
        const { frontScene, backScene, frontPicture, backPicture } = card
        looks = { frontScene, backScene, frontPicture, backPicture }
        concept.text = card.concept ?? ""
        sides = [{ front: card.front, back: card.back }].concat((card.versions ?? []).map(side => ({ front: side.front, back: side.back })))
        show(0)
    }

    function look(fields) {
        looks = Object.assign({}, looks, fields)
        dirty = true
    }

    function addPicture(side, name) {
        if (name)
            look({ [side + "Picture"]: name, [side + "Scene"]: null })
    }

    function draftIt() {
        if (!topic.text.trim() || drafting)
            return
        dropDrafter()
        draftFailed = false
        drafter = library.draftChat(subject)
        drafter.send(topic.text.trim(), "<draft_card>\n</draft_card>")
    }

    function dropDrafter() {
        if (drafter)
            library.dropDraft(drafter)
        drafter = null
    }

    function show(index) {
        at = index
        front.text = sides[index].front
        back.text = sides[index].back
    }

    function write() {
        dirty = true
        sides = sides.map((side, index) => index === at ? { front: front.text, back: back.text } : side)
    }

    function dropVersion() {
        dirty = true
        sides = sides.filter((side, index) => index !== at)
        show(Math.max(0, at - 1))
    }

    function save() {
        if (!ready)
            return
        const trimmed = sides.map(side => ({ front: side.front.trim(), back: side.back.trim() }))
        dirty = false
        saved(Object.assign({}, looks, {
            front: trimmed[0].front,
            back: trimmed[0].back,
            versions: trimmed.slice(1),
            concept: concept.text.trim(),
            subject,
            chat
        }))
    }

    function leave() {
        if (dirty && !leaving)
            leaving = true
        else
            closed()
    }

    Component.onDestruction: dropDrafter()

    Connections {
        target: editor.drafter

        function onRewritten(cards) {
            editor.fill(cards[0])
            editor.dirty = true
        }
        function onBusyChanged() {
            editor.draftFailed = !editor.drafter.busy && !editor.sides[0].front
        }
    }

    FileDialog {
        id: pictures

        property string side

        nameFilters: [qsTr("Pictures") + " (*.png *.jpg *.jpeg *.webp *.bmp)"]
        onAccepted: editor.addPicture(side, ChatStore.keepPicture(selectedFile))
    }

    Keys.onPressed: event => {
        if (event.key === Qt.Key_Escape)
            leave()
        else if (event.key === Qt.Key_S && event.modifiers & Qt.ControlModifier)
            save()
        else
            return
        event.accepted = true
    }

    component LookRow: Row {
        id: lookRow

        property bool scene
        property bool picture

        signal added
        signal removed

        anchors.left: parent.left
        anchors.leftMargin: -12
        spacing: 8

        Button {
            visible: !lookRow.scene && !lookRow.picture
            small: true
            kind: "ghost"
            label: qsTr("Add picture")
            onClicked: lookRow.added()
        }

        Button {
            visible: lookRow.scene || lookRow.picture
            small: true
            kind: "ghost"
            label: lookRow.scene ? qsTr("Remove scene") : qsTr("Remove picture")
            onClicked: lookRow.removed()
        }
    }

    Item {
        id: head

        width: parent.width
        height: Theme.topBarHeight

        Text {
            anchors.left: parent.left
            anchors.leftMargin: 20
            anchors.verticalCenter: parent.verticalCenter
            text: editor.card ? qsTr("Edit card") : qsTr("New card")
            color: Theme.text
            font.pixelSize: Theme.sizeHeading
            font.weight: Font.DemiBold
        }

        IconButton {
            anchors.right: parent.right
            anchors.rightMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            path: "M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"
            name: qsTr("Close the editor")
            onClicked: editor.leave()
        }
    }

    Flickable {
        id: form

        anchors.top: head.bottom
        anchors.bottom: foot.top
        width: editor.wide ? parent.width / 2 : parent.width
        anchors.left: parent.left
        contentHeight: fields.height + 32
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        acceptedButtons: Qt.NoButton

        Controls.ScrollBar.vertical: ScrollThumb {}

        Column {
            id: fields

            x: 20
            y: 4
            width: form.width - 40
            spacing: 16

            Row {
                visible: !editor.card && !editor.proposed
                width: parent.width
                spacing: 10

                TextBox {
                    id: topic

                    width: parent.width - draft.width - 10
                    singleLine: true
                    label: qsTr("Let the agent write it")
                    hint: qsTr("What should the card be about?")
                    onAccepted: editor.draftIt()
                }

                Button {
                    id: draft

                    anchors.bottom: parent.bottom
                    height: 40
                    kind: "second"
                    enabled: topic.text.trim() !== "" && !editor.drafting
                    label: editor.drafting ? qsTr("Writing") : qsTr("Draft")
                    onClicked: editor.draftIt()
                }
            }

            Text {
                visible: editor.draftFailed
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: qsTr("The agent could not write this card. Try again, or write it yourself.")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSmall
            }

            Row {
                visible: editor.sides.length > 1
                anchors.left: parent.left
                spacing: 6

                Repeater {
                    model: editor.sides.length

                    Button {
                        required property int index

                        small: true
                        kind: editor.at === index ? "second" : "ghost"
                        label: qsTr("Version %1").arg(index + 1)
                        onClicked: editor.show(index)
                    }
                }
            }

            TextBox {
                id: front

                width: parent.width
                label: qsTr("Question")
                onEdited: editor.write()
                onAccepted: editor.save()
                onPicturePasted: editor.addPicture("front", ChatStore.pastePicture())
            }

            LookRow {
                visible: editor.at === 0
                scene: !!editor.looks.frontScene
                picture: !!editor.looks.frontPicture
                onAdded: {
                    pictures.side = "front"
                    pictures.open()
                }
                onRemoved: editor.look({ frontScene: null, frontPicture: "" })
            }

            TextBox {
                id: back

                width: parent.width
                label: qsTr("Answer")
                onEdited: editor.write()
                onAccepted: editor.save()
                onPicturePasted: editor.addPicture("back", ChatStore.pastePicture())
            }

            LookRow {
                visible: editor.at === 0
                scene: !!editor.looks.backScene
                picture: !!editor.looks.backPicture
                onAdded: {
                    pictures.side = "back"
                    pictures.open()
                }
                onRemoved: editor.look({ backScene: null, backPicture: "" })
            }

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: qsTr("Put math between dollar signs, like $x^2$.")
                color: Theme.faintText
                font.pixelSize: Theme.sizeSmall
            }

            Button {
                visible: editor.sides.length > 1
                anchors.left: parent.left
                small: true
                kind: "second"
                label: qsTr("Remove version")
                onClicked: editor.dropVersion()
            }

            Rectangle {
                visible: !editor.wide
                width: parent.width
                height: shortPreview.height + 48
                radius: Theme.radiusCard
                color: Theme.night
                border.color: Theme.line

                CardPreview {
                    id: shortPreview

                    x: 24
                    y: 24
                    width: parent.width - 48
                    size: 19
                    face: editor.shown
                    notation: editor.notation
                }
            }

            TextBox {
                id: concept

                width: parent.width
                singleLine: true
                label: qsTr("Concept")
                hint: qsTr("Optional")
                onEdited: editor.dirty = true
                onAccepted: editor.save()
            }

            Row {
                visible: !editor.proposed
                anchors.left: parent.left
                spacing: 10

                Select {
                    name: qsTr("Subject")
                    value: editor.library?.subjectOf(editor.subject) ? editor.subject : ""
                    options: [{ value: "", label: qsTr("Free study") }].concat((editor.library?.subjects ?? []).map(subject => ({ value: subject.id, label: subject.name })))
                    onPicked: value => {
                        editor.subject = value
                        editor.chat = ""
                        editor.dirty = true
                    }
                }

                Select {
                    readonly property var lessons: ChatStore.list().filter(chat => (chat.subject ?? "") === editor.subject)

                    visible: lessons.length > 0
                    name: qsTr("Lesson")
                    value: lessons.some(chat => chat.chatId === editor.chat) ? editor.chat : ""
                    options: [{ value: "", label: qsTr("No lesson") }].concat(lessons.map(chat => ({ value: chat.chatId, label: chat.title })))
                    onPicked: value => {
                        editor.chat = value
                        editor.dirty = true
                    }
                }
            }
        }
    }

    Flickable {
        id: side

        visible: editor.wide
        anchors.top: head.bottom
        anchors.bottom: foot.top
        anchors.right: parent.right
        width: parent.width / 2
        contentHeight: sidePreview.y + sidePreview.height + 32
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        acceptedButtons: Qt.NoButton

        Controls.ScrollBar.vertical: ScrollThumb {}

        CardPreview {
            id: sidePreview

            x: 32
            y: 40
            width: side.width - 64
            size: 22
            face: editor.shown
            notation: editor.notation
        }
    }

    Rectangle {
        visible: editor.wide
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.top: head.bottom
        anchors.bottom: foot.top
        width: 1
        color: Theme.line
    }

    Item {
        id: foot

        anchors.bottom: parent.bottom
        width: parent.width
        height: 64

        Rectangle {
            width: parent.width
            height: 1
            color: Theme.line
        }

        Row {
            visible: !editor.leaving && !!editor.card && !editor.proposed
            anchors.left: parent.left
            anchors.leftMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            spacing: 4

            Button {
                small: true
                kind: "ghost"
                label: qsTr("Delete card")
                onClicked: editor.removed()
            }

            Button {
                visible: editor.canFix
                small: true
                kind: "ghost"
                label: qsTr("Fix with agent")
                onClicked: editor.fixWanted(editor.sides[editor.at])
            }
        }

        Text {
            visible: editor.leaving
            anchors.left: parent.left
            anchors.leftMargin: 20
            anchors.right: buttons.left
            anchors.rightMargin: 12
            anchors.verticalCenter: parent.verticalCenter
            horizontalAlignment: Text.AlignLeft
            elide: Text.ElideRight
            text: qsTr("Your changes are not saved.")
            color: Theme.text
            font.pixelSize: Theme.sizeSecond
        }

        Row {
            id: buttons

            anchors.right: parent.right
            anchors.rightMargin: 20
            anchors.verticalCenter: parent.verticalCenter
            spacing: 10

            Button {
                visible: editor.leaving
                small: true
                kind: "second"
                label: qsTr("Discard")
                onClicked: editor.closed()
            }

            Button {
                small: true
                enabled: editor.ready && (editor.dirty || !editor.card)
                label: qsTr("Save card")
                onClicked: editor.save()
            }
        }
    }
}
