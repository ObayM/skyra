pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import "fsrs.mjs" as Grade
import "reviews.mjs" as Rules

FocusScope {
    id: view

    required property Library library
    readonly property string deck: library.reviewing
    property var session: Rules.begin([])
    property var titles: ({})
    property var days: [1, 1, 1, 1]
    property bool flipped
    property bool asking
    property bool editing
    readonly property bool panelBeside: asking && width - panel.width >= 620
    readonly property string cardId: Rules.current(session)
    readonly property var card: Reviews.cardOf(cardId)
    readonly property var face: card ? Rules.face(card) : null
    readonly property bool repeating: Rules.repeating(session)
    readonly property int remaining: session.waiting.length + session.repeats.length
    readonly property int stillDue: Reviews.due(deck).length
    readonly property int tomorrow: Rules.forecast(Reviews.inside(deck), Reviews.today, 2)[1]
    readonly property real room: panelBeside ? width - panel.width : width
    readonly property string notation: card ? library.cardNotation(card) : ""
    readonly property string lesson: card ? titles[card.chat ?? ""] ?? "" : ""

    function start(cards) {
        session = Rules.begin(cards.map(card => card.id))
        show(false)
    }

    function show(answerToo) {
        flipped = answerToo
        asking = false
        body.contentY = 0
        if (card)
            days = Rules.choices(card, Reviews.today)
        if (Theme.motion)
            arrive.restart()
    }

    function flip() {
        if (!card || flipped)
            return
        flipped = true
        if (Theme.motion)
            reveal.restart()
        answer.forceLayout()
        content.forceLayout()
        const top = content.y + divider.y
        if (top > body.height * 0.6)
            body.contentY = Math.max(0, Math.min(body.contentHeight - body.height, top - body.height * 0.3))
    }

    function grade(value) {
        if (!card || !flipped)
            return
        const was = session
        const repeat = repeating
        const answer = Reviews.grade(cardId, value, repeat ? 1 : days[value - 1], repeat)
        session = Rules.answered(was, value, { answer, flipped: true })
        show(false)
    }

    function ask() {
        if (!card)
            return
        asking = true
        panel.open(card, face, lastAnswer())
    }

    function lastAnswer() {
        const answers = Reviews.answers.filter(answer => answer.card === cardId && answer.day === Reviews.today)
        return answers.length ? answers[answers.length - 1].grade : 0
    }

    function edit() {
        if (!card)
            return
        editing = true
        editor.open(card, "")
    }

    function back() {
        asking = false
        editing = false
        forceActiveFocus()
    }

    function skip() {
        if (!card)
            return
        const before = { id: cardId, skipped: card.skipped ?? "" }
        const was = session
        Reviews.change(cardId, { skipped: Reviews.today })
        session = Rules.dropped(was, { skip: before, flipped })
        show(false)
    }

    function remove() {
        if (!card)
            return
        const was = session
        const removed = Reviews.remove(cardId)
        session = Rules.dropped(was, { removed, flipped })
        show(false)
    }

    function undo() {
        const last = session.past[session.past.length - 1]?.effect
        if (!last)
            return
        if (last.answer)
            Reviews.ungrade(last.answer)
        else if (last.removed)
            Reviews.restore(last.removed)
        else
            Reviews.change(last.skip.id, { skipped: last.skip.skipped })
        session = Rules.undone(session)
        show(last.flipped)
    }

    function leave() {
        library.closeReviews()
    }

    Component.onCompleted: {
        titles = ChatStore.list().reduce((all, chat) => Object.assign(all, { [chat.chatId]: chat.title }), {})
        start(Reviews.queue(deck))
    }

    Keys.onPressed: event => {
        const shift = body.height * 0.4
        if (event.key === Qt.Key_Escape)
            asking ? back() : leave()
        else if (event.key === Qt.Key_Z && event.modifiers & Qt.ControlModifier)
            undo()
        else if (event.modifiers & ~Qt.KeypadModifier || !card)
            return
        else if ([Qt.Key_Space, Qt.Key_Return, Qt.Key_Enter].includes(event.key))
            flipped ? grade(Grade.good) : flip()
        else if (event.key === Qt.Key_1)
            grade(Grade.again)
        else if (event.key === Qt.Key_2)
            grade(repeating ? Grade.good : Grade.hard)
        else if (event.key === Qt.Key_3)
            grade(Grade.good)
        else if (event.key === Qt.Key_4)
            grade(repeating ? Grade.good : Grade.easy)
        else if (event.key === Qt.Key_S)
            skip()
        else if (event.key === Qt.Key_E)
            edit()
        else if (event.key === Qt.Key_A)
            ask()
        else if (event.key === Qt.Key_Down)
            body.contentY = Math.min(Math.max(0, body.contentHeight - body.height), body.contentY + shift)
        else if (event.key === Qt.Key_Up)
            body.contentY = Math.max(0, body.contentY - shift)
        else
            return
        event.accepted = true
    }

    Rectangle {
        anchors.fill: parent
        color: Theme.night
    }

    MouseArea {
        anchors.fill: parent
        hoverEnabled: true
        onWheel: wheel => wheel.accepted = true
    }

    Rectangle {
        id: track

        width: parent.width
        height: 2
        color: Theme.line

        Rectangle {
            anchors.left: parent.left
            width: view.session.total ? parent.width * (view.session.total - view.remaining) / view.session.total : 0
            height: parent.height
            color: Theme.blueLight

            Behavior on width {
                enabled: Theme.motion

                NumberAnimation {
                    duration: Theme.arriveDuration
                    easing.type: Easing.Bezier
                    easing.bezierCurve: Theme.ease
                }
            }
        }
    }

    Item {
        id: strip

        y: track.height
        width: parent.width
        height: Theme.topBarHeight

        IconButton {
            anchors.left: parent.left
            anchors.leftMargin: Theme.sideGutter / 2
            anchors.verticalCenter: parent.verticalCenter
            path: "M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"
            name: qsTr("Leave reviews")
            onClicked: view.leave()
        }

        Text {
            anchors.right: parent.right
            anchors.rightMargin: Theme.sideGutter
            anchors.verticalCenter: parent.verticalCenter
            visible: view.remaining > 0
            text: view.repeating ? qsTr("%n cards to see again", "", view.remaining) : qsTr("%n cards left", "", view.remaining)
            color: Theme.faintText
            font.pixelSize: Theme.sizeSmall
            font.features: Theme.numbers
        }
    }

    Flickable {
        id: body

        visible: !!view.card
        anchors.top: strip.bottom
        anchors.bottom: bar.top
        width: view.room
        contentHeight: content.y + content.height + 40
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        acceptedButtons: Qt.NoButton

        Controls.ScrollBar.vertical: ScrollThumb {}

        Column {
            id: content

            x: (body.width - width) / 2
            y: Math.max(24, body.height * 0.2)
            width: Math.min(Theme.columnWidth, body.width - 2 * Theme.sideGutter)
            spacing: 28

            NumberAnimation on opacity {
                id: arrive

                running: false
                from: 0
                to: 1
                duration: Theme.hoverDuration
            }

            CardSide {
                width: parent.width
                text: view.face?.front ?? ""
                scene: view.face?.frontScene ?? null
                picture: view.face?.frontPicture ?? ""
                notation: view.notation
                size: 26
                weight: Font.Medium
                centredLines: 3
            }

            Rectangle {
                id: divider

                visible: view.flipped
                width: parent.width
                height: 1
                color: Theme.line
            }

            Column {
                id: answer

                visible: view.flipped
                width: parent.width
                spacing: 28

                NumberAnimation on opacity {
                    id: reveal

                    running: false
                    from: 0
                    to: 1
                    duration: Theme.hoverDuration
                }

                CardSide {
                    width: parent.width
                    text: view.flipped ? view.face?.back ?? "" : ""
                    scene: view.flipped ? view.face?.backScene ?? null : null
                    picture: view.flipped ? view.face?.backPicture ?? "" : ""
                    notation: view.notation
                    size: 19
                    centredLines: 3
                }

                Text {
                    width: parent.width
                    horizontalAlignment: Text.AlignHCenter
                    wrapMode: Text.Wrap
                    text: {
                        const concept = view.card ? Prose.isolated(view.notation === "ar" ? Prose.bookText(view.card.concept) : view.card.concept) : ""
                        return view.lesson ? qsTr("%1, from %2").arg(`\u2068${concept}\u2069`).arg(`\u2068${Prose.isolated(view.lesson)}\u2069`) : concept
                    }
                    color: Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                }
            }
        }
    }

    Item {
        id: bar

        visible: !!view.card
        anchors.bottom: parent.bottom
        width: view.room
        height: 84

        Rectangle {
            width: parent.width
            height: 1
            color: Theme.line
        }

        Row {
            anchors.left: parent.left
            anchors.leftMargin: Theme.sideGutter / 2
            anchors.verticalCenter: parent.verticalCenter
            spacing: 2

            IconButton {
                enabled: view.session.past.length > 0
                path: "M232,144a64.07,64.07,0,0,1-64,64H80a8,8,0,0,1,0-16h88a48,48,0,0,0,0-96H51.31l34.35,34.34a8,8,0,0,1-11.32,11.32l-48-48a8,8,0,0,1,0-11.32l48-48A8,8,0,0,1,85.66,45.66L51.31,80H168A64.07,64.07,0,0,1,232,144Z"
                directional: true
                name: qsTr("Undo")
                onClicked: view.undo()
            }

            IconButton {
                path: "M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z"
                name: qsTr("Edit card")
                onClicked: view.edit()
            }

            IconButton {
                id: more

                path: "M140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128Zm56-12a12,12,0,1,0,12,12A12,12,0,0,0,196,116ZM60,116a12,12,0,1,0,12,12A12,12,0,0,0,60,116Z"
                name: qsTr("More")
                onClicked: menu.open()

                ActionMenu {
                    id: menu

                    x: view.LayoutMirroring.enabled ? more.width - width : 0
                    y: -height - 6
                    actions: [
                        { label: qsTr("Skip today"), key: "S", act: () => view.skip() },
                        { label: qsTr("Delete card"), act: () => view.remove() }
                    ]
                    onClosed: view.forceActiveFocus()
                }
            }
        }

        Button {
            anchors.right: parent.right
            anchors.rightMargin: Theme.sideGutter / 2
            anchors.verticalCenter: parent.verticalCenter
            visible: !view.asking
            kind: "ghost"
            icon: Theme.freeIcon
            label: qsTr("Ask")
            onClicked: view.ask()
        }

        Button {
            visible: !view.flipped
            anchors.centerIn: parent
            width: 220
            height: 52
            label: qsTr("Show answer")
            onClicked: view.flip()
        }

        Row {
            visible: view.flipped
            anchors.centerIn: parent
            spacing: 8

            Repeater {
                model: view.repeating ? [[Grade.again, qsTr("Again")], [Grade.good, qsTr("Good")]]
                                      : [[Grade.again, qsTr("Again")], [Grade.hard, qsTr("Hard")], [Grade.good, qsTr("Good")], [Grade.easy, qsTr("Easy")]]

                Button {
                    required property var modelData

                    width: 104
                    height: 52
                    kind: modelData[0] === Grade.good ? "primary" : "second"
                    label: modelData[1]
                    detail: view.repeating ? "" : Reviews.wait(view.days[modelData[0] - 1])
                    onClicked: view.grade(modelData[0])
                }
            }
        }
    }

    Column {
        visible: !view.card
        anchors.centerIn: parent
        width: Math.min(420, parent.width - 2 * Theme.sideGutter)
        spacing: 12

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.Wrap
            text: view.session.total ? qsTr("Done. You knew %1 of %2 cards the first time.").arg(view.session.firstTime).arg(view.session.total)
                : view.stillDue ? qsTr("You finished your %n reviews for today.", "", Reviews.dailyLimit)
                : qsTr("No reviews due. Cards come back here when it is time to see them again.")
            color: Theme.text
            font.pixelSize: Theme.sizeHeading
            font.weight: Font.DemiBold
            font.features: Theme.numbers
        }

        Text {
            visible: view.stillDue > 0 || view.tomorrow > 0
            width: parent.width
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.Wrap
            text: view.stillDue ? qsTr("%n more cards are due today.", "", view.stillDue) : qsTr("%n cards come back tomorrow.", "", view.tomorrow)
            color: Theme.secondText
            font.pixelSize: Theme.sizeBody
            font.features: Theme.numbers
        }

        Item {
            width: 1
            height: 8
        }

        Row {
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: 12

            Button {
                kind: view.stillDue ? "second" : "primary"
                label: qsTr("Finish")
                onClicked: view.leave()
            }

            Button {
                visible: view.stillDue > 0
                label: qsTr("Keep going")
                onClicked: view.start(Reviews.due(view.deck).slice(0, Reviews.dailyLimit))
            }
        }

        Button {
            visible: view.session.past.length > 0
            anchors.horizontalCenter: parent.horizontalCenter
            kind: "ghost"
            small: true
            label: qsTr("Undo last card")
            onClicked: view.undo()
        }
    }

    CardPanel {
        id: panel

        visible: view.asking
        anchors.right: parent.right
        width: Math.min(420, view.width - 40)
        height: parent.height
        library: view.library
        onClosed: view.back()
    }

    Rectangle {
        visible: view.editing
        anchors.fill: parent
        color: Theme.night

        MouseArea {
            anchors.fill: parent
            hoverEnabled: true
        }

        CardEditor {
            id: editor

            anchors.horizontalCenter: parent.horizontalCenter
            width: Math.min(1120, parent.width)
            height: parent.height
            library: view.library
            onClosed: view.back()
            onRemoved: {
                view.back()
                view.remove()
            }
            onSaved: fields => {
                Reviews.change(view.cardId, fields)
                view.back()
            }
        }
    }
}
