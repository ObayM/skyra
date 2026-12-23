pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import Limn
import "lesson.mjs" as Lesson

Flickable {
    id: view

    required property Library library
    readonly property string subjectId: library.reviewing === "all" ? "" : library.reviewing
    readonly property string subjectName: library.subjectOf(subjectId)?.name ?? ""
    property var deck: []
    property var titles: ({})
    property int at
    property bool flipped
    property bool faded
    property int back
    property bool asking
    property int remembered
    property int missed
    readonly property var card: deck[at] ?? null
    readonly property var face: card ? Reviews.face(card) : null
    readonly property bool finished: at >= deck.length
    readonly property string notation: card ? Lesson.mathNotation(/[؀-ۿ]/.test(card.concept + card.front) ? "ar" : "en", library.subjectOf(card.subject)) : ""

    function start() {
        deck = Reviews.queue(subjectId)
        titles = ChatStore.list().reduce((all, chat) => Object.assign(all, { [chat.chatId]: chat.title }), {})
        at = 0
        remembered = 0
        missed = 0
        reset()
        forceActiveFocus()
    }

    function reset() {
        flipped = false
        faded = false
        asking = false
        askField.text = ""
        contentY = 0
    }

    function flip() {
        if (card && !flipped)
            flipped = true
    }

    function grade(knew) {
        if (!card || !flipped || faded)
            return
        back = Reviews.grade(card.id, knew)
        if (knew) {
            remembered++
            advance()
        } else {
            missed++
            faded = true
        }
    }

    function advance() {
        at++
        reset()
        forceActiveFocus()
    }

    function ask() {
        const question = askField.text.trim()
        if (question)
            library.askAboutCard(card, face, question)
    }

    onVisibleChanged: if (visible) start()
    Component.onCompleted: start()

    Keys.onPressed: event => {
        if (asking || finished)
            return
        if (event.key === Qt.Key_Space || event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
            if (!flipped)
                flip()
            else if (faded)
                advance()
            else
                grade(true)
        } else if (event.key === Qt.Key_1) {
            grade(false)
        } else if (event.key === Qt.Key_2) {
            grade(true)
        } else {
            return
        }
        event.accepted = true
    }

    contentHeight: column.y + column.height
    bottomMargin: 40
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    Controls.ScrollBar.vertical: ScrollThumb {}

    Column {
        id: column

        x: (view.width - width) / 2
        y: 40
        width: Math.min(Theme.columnWidth, view.width - 2 * Theme.sideGutter)
        spacing: 20

        Item {
            width: parent.width
            height: heading.height

            Text {
                id: heading

                anchors.left: parent.left
                anchors.right: counter.left
                anchors.rightMargin: 16
                text: view.subjectName ? qsTr("Reviews in %1").arg(Prose.isolated(view.subjectName)) : qsTr("Reviews")
                textFormat: Text.PlainText
                horizontalAlignment: Text.AlignLeft
                elide: Text.ElideRight
                color: Theme.text
                font.pixelSize: Theme.sizeTitle
                font.weight: Font.DemiBold
                font.letterSpacing: Theme.trackingTitle
            }

            Text {
                id: counter

                visible: !view.finished
                anchors.right: parent.right
                anchors.baseline: heading.baseline
                text: qsTr("Card %1 of %2").arg(view.at + 1).arg(view.deck.length)
                color: Theme.faintText
                font.pixelSize: Theme.sizeSecond
                font.features: Theme.numbers
            }
        }

        Rectangle {
            visible: !view.finished
            width: parent.width
            height: cardColumn.implicitHeight + 2 * 28
            radius: Theme.radiusCard
            color: Theme.surface
            border.color: Theme.surfaceLine

            Column {
                id: cardColumn

                x: 28
                y: 28
                width: parent.width - 56
                spacing: 18

                ProseText {
                    width: parent.width
                    markdown: view.face?.front ?? ""
                    notation: view.notation
                    color: Theme.text
                    font.pixelSize: 19
                    font.weight: Font.Medium
                    font.letterSpacing: -0.011 * 19
                    lineHeight: 19 * 1.5
                    paragraphGap: Theme.paragraphGap
                }

                Rectangle {
                    visible: view.flipped
                    width: parent.width
                    height: 1
                    color: Theme.line
                }

                ProseText {
                    visible: view.flipped
                    width: parent.width
                    markdown: view.flipped ? view.face?.back ?? "" : ""
                    notation: view.notation
                    color: Theme.text
                    font.pixelSize: Theme.sizeBody
                    font.letterSpacing: Theme.tracking
                    lineHeight: Theme.bodyLineHeight
                    paragraphGap: Theme.paragraphGap
                }

                Text {
                    visible: view.flipped
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    wrapMode: Text.Wrap
                    text: {
                        const lesson = view.titles[view.card?.chat ?? ""] ?? ""
                        const concept = view.card ? Prose.isolated(view.notation === "ar" ? Prose.bookText(view.card.concept) : view.card.concept) : ""
                        return lesson ? qsTr("%1, from %2").arg(concept).arg(Prose.isolated(lesson)) : concept
                    }
                    color: Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                }
            }
        }

        Text {
            visible: view.faded && !view.finished
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: view.back === 1 ? qsTr("That faded a little, and that is normal. It comes back tomorrow.") : qsTr("That faded a little, and that is normal. It comes back in %n days.", "", view.back)
            color: Theme.text
            font.pixelSize: Theme.sizeBody
        }

        Item {
            visible: !view.finished
            width: parent.width
            height: actions.height

            Button {
                visible: !view.asking
                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                kind: "ghost"
                small: true
                label: qsTr("Ask about it")
                onClicked: {
                    view.asking = true
                    askField.forceActiveFocus()
                }
            }

            Row {
                id: actions

                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 12

                Button {
                    visible: !view.flipped
                    label: qsTr("Show answer")
                    onClicked: view.flip()
                }

                Button {
                    visible: view.flipped && !view.faded
                    kind: "second"
                    label: qsTr("Missed")
                    onClicked: view.grade(false)
                }

                Button {
                    visible: view.flipped && !view.faded
                    label: qsTr("Got it")
                    onClicked: view.grade(true)
                }

                Button {
                    visible: view.faded
                    kind: "second"
                    label: qsTr("Teach it again")
                    onClicked: view.library.reteach(view.card, view.face)
                }

                Button {
                    visible: view.faded
                    label: view.at + 1 < view.deck.length ? qsTr("Next card") : qsTr("Finish")
                    onClicked: view.advance()
                }
            }
        }

        Rectangle {
            visible: view.asking && !view.finished
            width: parent.width
            height: 44
            radius: Theme.radiusRow
            color: Theme.surface
            border.color: askField.activeFocus ? Theme.blueLight : Theme.inputLine

            TextInput {
                id: askField

                anchors.left: parent.left
                anchors.leftMargin: 14
                width: parent.width - 28
                anchors.verticalCenter: parent.verticalCenter
                horizontalAlignment: TextInput.AlignLeft
                clip: true
                color: Theme.text
                selectionColor: Theme.selection
                selectedTextColor: Theme.text
                font.pixelSize: Theme.sizeBody
                Accessible.name: qsTr("Ask about this card")
                onAccepted: view.ask()
                Keys.onEscapePressed: event => {
                    view.asking = false
                    view.forceActiveFocus()
                    event.accepted = true
                }

                Text {
                    visible: !askField.text && !askField.preeditText
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    elide: Text.ElideRight
                    text: qsTr("Ask about this card. It opens in the lesson it came from.")
                    color: Theme.faintText
                    font: askField.font
                }
            }
        }

        Row {
            visible: !view.finished && !view.asking
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: 16

            Repeater {
                model: view.flipped && !view.faded ? [["1", qsTr("Missed")], ["2", qsTr("Got it")]] : [["Space", view.faded ? qsTr("Next card") : qsTr("Show answer")]]

                Row {
                    required property var modelData

                    spacing: 6

                    KeyHint {
                        key: parent.modelData[0]
                    }

                    Text {
                        text: parent.modelData[1]
                        color: Theme.faintText
                        font.pixelSize: Theme.sizeSmall
                    }
                }
            }
        }

        Column {
            visible: view.finished
            width: parent.width
            spacing: 18

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: view.deck.length ? qsTr("That was every review for today.") : qsTr("No reviews due. Concepts come back here when it is time to see them again.")
                color: Theme.text
                font.pixelSize: Theme.sizeBody
            }

            Text {
                visible: view.deck.length > 0
                width: parent.width
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: view.missed ? qsTr("You still knew %1 of %2 cards. The ones that faded come back sooner.").arg(view.remembered).arg(view.deck.length)
                                  : qsTr("You still knew all %n cards.", "", view.deck.length)
                color: Theme.secondText
                font.pixelSize: Theme.sizeBody
                font.features: Theme.numbers
            }

            Button {
                kind: "second"
                label: view.subjectId ? qsTr("Back to %1").arg(Prose.isolated(view.subjectName)) : qsTr("Back home")
                onClicked: view.library.closeReviews()
            }
        }
    }
}
