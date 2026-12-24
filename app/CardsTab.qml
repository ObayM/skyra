pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import "reviews.mjs" as Rules

Item {
    id: view

    required property Library library
    property real gutter
    property string deck: "all"
    property string lesson
    property string order: "due"
    property string editing
    property bool adding
    property bool fixing
    readonly property bool open: adding || editing !== ""
    readonly property bool beside: open && width >= 900
    readonly property real editorWidth: beside ? Math.max(400, Math.min(520, width * 0.42)) : width
    readonly property var titles: ChatStore.list().reduce((all, chat) => Object.assign(all, { [chat.chatId]: chat.title }), {})
    readonly property var decks: library.subjects.filter(subject => Reviews.inside(subject.id).length).map(subject => ({ value: subject.id, label: subject.name }))
                                                 .concat(Reviews.inside("free").length ? [{ value: "free", label: qsTr("Free study") }] : [])
    readonly property var lessons: [...new Set(Reviews.inside(deck).map(card => card.chat))].filter(chat => titles[chat]).map(chat => ({ value: chat, label: titles[chat] }))
    readonly property var texts: Reviews.cards.reduce((all, card) => Object.assign(all, { [card.id]: folded(card) }), {})
    property var known: ({})
    readonly property var shown: {
        const wanted = Rules.folded(search.text)
        const orders = {
            due: (a, b) => a.due.localeCompare(b.due) || a.created.localeCompare(b.created),
            newest: (a, b) => b.created.localeCompare(a.created),
            missed: (a, b) => b.lapses - a.lapses || a.due.localeCompare(b.due)
        }
        return Reviews.inside(deck).filter(card => (!lesson || card.chat === lesson) && (!wanted || texts[card.id].includes(wanted)))
                                   .sort(orders[order])
    }

    signal removed(string id)

    function folded(card) {
        const key = card.front + "\n" + card.back + "\n" + card.concept
        if (known[card.id]?.key !== key)
            known[card.id] = { key, text: Rules.folded(key) }
        return known[card.id].text
    }

    function showDeck(id) {
        deck = id
        lesson = ""
    }

    function edit(id) {
        fixing = false
        editing = id
        adding = false
        editor.open(Reviews.cardOf(id), "")
    }

    function add() {
        fixing = false
        editing = ""
        adding = true
        editor.open(null, deck === "all" ? library.lastSubject : deck === "free" ? "" : deck)
    }

    function close() {
        editing = ""
        adding = false
        fixing = false
        list.forceActiveFocus()
    }

    function goBack() {
        if (!open)
            return false
        fixing ? fixing = false : editor.leave()
        return true
    }

    Item {
        id: filters

        x: view.gutter
        width: view.beside ? view.width - view.editorWidth - x - Theme.sideGutter : view.width - 2 * x
        height: 60
        visible: !view.open || view.beside

        Rectangle {
            anchors.left: parent.left
            anchors.right: picks.left
            anchors.rightMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            height: 34
            radius: Theme.radiusRow
            color: Theme.surface
            border.color: search.activeFocus ? Theme.blueLight : Theme.inputLine

            Icon {
                anchors.left: parent.left
                anchors.leftMargin: 10
                anchors.verticalCenter: parent.verticalCenter
                size: 15
                path: "M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z"
            }

            TextInput {
                id: search

                anchors.left: parent.left
                anchors.leftMargin: 34
                width: parent.width - 44
                anchors.verticalCenter: parent.verticalCenter
                horizontalAlignment: TextInput.AlignLeft
                clip: true
                color: Theme.text
                selectionColor: Theme.selection
                selectedTextColor: Theme.text
                font.pixelSize: Theme.sizeSecond
                Accessible.name: qsTr("Search cards")
                Keys.onShortcutOverride: event => event.accepted = event.key === Qt.Key_Escape && text !== ""
                Keys.onEscapePressed: clear()

                Text {
                    visible: !search.text && !search.preeditText
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    elide: Text.ElideRight
                    text: qsTr("Search cards")
                    color: Theme.faintText
                    font: search.font
                }
            }
        }

        Row {
            id: picks

            anchors.right: parent.right
            anchors.verticalCenter: parent.verticalCenter
            spacing: 8

            Select {
                maximumWidth: 150
                name: qsTr("Subject")
                value: view.deck
                options: [{ value: "all", label: qsTr("All subjects") }].concat(view.decks)
                onPicked: value => view.showDeck(value)
            }

            Select {
                visible: view.lessons.length > 1 && !view.beside
                maximumWidth: 150
                name: qsTr("Lesson")
                value: view.lesson
                options: [{ value: "", label: qsTr("All lessons") }].concat(view.lessons)
                onPicked: value => view.lesson = value
            }

            Select {
                visible: !view.beside
                name: qsTr("Sort by")
                value: view.order
                options: [{ value: "due", label: qsTr("Due first") }, { value: "newest", label: qsTr("Newest first") }, { value: "missed", label: qsTr("Most missed") }]
                onPicked: value => view.order = value
            }
        }
    }

    ListView {
        id: list

        visible: filters.visible
        anchors.top: filters.bottom
        anchors.bottom: parent.bottom
        x: filters.x
        width: filters.width
        bottomMargin: 80
        clip: true
        reuseItems: true
        cacheBuffer: 400
        boundsBehavior: Flickable.StopAtBounds
        acceptedButtons: Qt.NoButton
        currentIndex: -1
        model: view.shown.length

        Controls.ScrollBar.vertical: ScrollThumb {}

        delegate: Pressable {
            id: row

            required property int index
            readonly property var card: view.shown[index] ?? null
            readonly property bool chosen: !!card && card.id === view.editing

            width: list.width
            height: 62
            pressScale: 1
            Accessible.role: Accessible.Button
            Accessible.name: card?.front ?? ""
            onClicked: view.edit(card.id)

            Rectangle {
                anchors.fill: parent
                radius: Theme.radiusRow
                color: row.chosen ? Theme.selected : row.containsMouse ? Theme.hover : "transparent"
            }

            ProseText {
                y: (parent.height - height) / 2 - (where.visible ? 9 : 0)
                width: Math.min(implicitWidth, parent.width - 24 - when.width - 16)
                anchors.left: parent.left
                anchors.leftMargin: 12
                maximumLines: 1
                markdown: row.card?.front ?? ""
                notation: row.card ? view.library.cardNotation(row.card) : ""
                color: Theme.text
                font.pixelSize: Theme.sizeNote
                font.letterSpacing: Theme.tracking
                lineHeight: Theme.sizeNote * 1.5
            }

            Text {
                id: where

                anchors.left: parent.left
                anchors.leftMargin: 12
                anchors.bottom: parent.bottom
                anchors.bottomMargin: 9
                width: parent.width - 24 - when.width - 16
                horizontalAlignment: Text.AlignLeft
                elide: Text.ElideRight
                textFormat: Text.PlainText
                text: [view.library.subjectOf(row.card?.subject ?? "")?.name ?? qsTr("Free study"), view.titles[row.card?.chat ?? ""]].filter(Boolean).map(name => Prose.isolated(name)).join(" · ")
                color: Theme.faintText
                font.pixelSize: Theme.sizeSmall
            }

            Text {
                id: when

                anchors.right: parent.right
                anchors.rightMargin: 12
                anchors.verticalCenter: parent.verticalCenter
                text: row.card ? Reviews.when(row.card) : ""
                color: row.card && Rules.isDue(row.card, Reviews.today) ? Theme.blueLight : Theme.secondText
                font.pixelSize: Theme.sizeSmall
                font.features: Theme.numbers
            }
        }

        Text {
            visible: !view.shown.length
            x: 12
            y: 20
            width: parent.width - 24
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: Reviews.cards.length ? qsTr("No cards match. Try another word or subject.") : qsTr("No cards yet. Add one, or finish a lesson and keep the cards the agent suggests.")
            color: Theme.secondText
            font.pixelSize: Theme.sizeBody
        }
    }

    Rectangle {
        visible: view.open
        anchors.right: parent.right
        anchors.rightMargin: view.fixing && view.width >= 820 ? fixer.width : 0
        width: view.fixing ? Math.min(view.width - anchors.rightMargin, view.editorWidth) : view.editorWidth
        height: parent.height
        color: Theme.night

        Rectangle {
            visible: view.beside
            anchors.left: parent.left
            width: 1
            height: parent.height
            color: Theme.line
        }

        CardEditor {
            id: editor

            anchors.fill: parent
            anchors.leftMargin: 1
            library: view.library
            canFix: true
            onFixWanted: face => {
                view.fixing = true
                fixer.open(Reviews.cardOf(view.editing), face, 0)
            }
            onClosed: view.close()
            onRemoved: {
                const id = view.editing
                view.close()
                view.removed(id)
            }
            onSaved: fields => {
                if (view.adding)
                    Reviews.add(fields)
                else
                    Reviews.change(view.editing, fields)
                view.close()
            }
        }
    }

    CardPanel {
        id: fixer

        visible: view.fixing
        anchors.right: parent.right
        width: Math.min(420, view.width)
        height: parent.height
        library: view.library
        onClosed: view.fixing = false
        onReplaced: editor.open(Reviews.cardOf(view.editing), "")
    }
}
