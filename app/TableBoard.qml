pragma ComponentBehavior: Bound

import QtQuick
import Limn
import "answers.mjs" as Answers

Item {
    id: board

    property var card

    readonly property var exercise: card.exercise
    readonly property var value: card.shown
    readonly property int blanks: Answers.tableBlanks(exercise).length
    readonly property var pieces: exercise.vector ? vectorPieces() : tablePieces()

    implicitHeight: exercise.vector ? vector.implicitHeight : grid.implicitHeight

    function tablePieces() {
        const labelled = !!exercise.rowLabels
        const head = exercise.header ? (labelled ? [{ head: "" }] : []).concat(exercise.header.map(text => ({ head: text }))) : []
        let blank = -1
        return head.concat(...exercise.rows.map((row, r) => (labelled ? [{ head: exercise.rowLabels[r] }] : []).concat(row.map(cell => (cell.blank ? { blank: ++blank } : { given: `$${cell.value}$` })))))
    }

    function vectorPieces() {
        const ijk = exercise.vector === "ijk"
        const comma = card.notation === "ar" ? "،" : ","
        let blank = -1
        const parts = Answers.flatten(exercise.rows[0].map((cell, c) => {
            const minus = ijk && c > 0 && !cell.blank && cell.value < 0
            const sign = c === 0 ? [] : [{ given: ijk ? (minus ? "$-$" : "$+$") : comma }]
            const shown = cell.blank ? { blank: ++blank } : { given: `$${minus ? -cell.value : cell.value}$` }
            return sign.concat([shown], ijk ? [{ given: `$\\hat{${"ijk"[c]}}$` }] : [])
        }))
        return ijk ? parts : [{ given: "(" }].concat(parts, [{ given: ")" }])
    }

    function type(blank, text) {
        const next = value.slice()
        next[blank] = text
        card.place(next)
    }

    Component {
        id: cellView

        Item {
            id: cell

            required property var modelData

            readonly property bool blank: modelData.blank !== undefined
            readonly property string tone: !blank ? "" : board.card.marks[modelData.blank] ? "wrong" : board.card.revealed ? "answer" : ""

            implicitWidth: blank ? 96 : shown.width + (board.exercise.vector ? 0 : 24)
            implicitHeight: Math.max(44, shown.implicitHeight + 12)

            LimnMathText {
                id: shown

                visible: !cell.blank
                anchors.centerIn: parent
                width: Math.min(implicitWidth, board.width)
                text: cell.modelData.given ?? cell.modelData.head ?? ""
                notation: board.card.notation
                color: cell.modelData.head !== undefined ? Theme.secondText : Theme.text
                font.pixelSize: cell.modelData.head !== undefined ? Theme.sizeSecond : Theme.sizeBody
                lineHeight: 1.55
            }

            Rectangle {
                visible: cell.blank
                anchors.centerIn: parent
                width: 84
                height: 40
                radius: Theme.radiusButton
                color: cell.tone === "wrong" ? Theme.softRedFill : Theme.surface
                border.color: cell.tone === "wrong" ? Theme.softRedLine
                            : cell.tone === "answer" ? Theme.text
                            : field.activeFocus && !board.card.done ? Theme.blueLight : Theme.inputLine

                TextInput {
                    id: field

                    anchors.fill: parent
                    leftPadding: 10
                    rightPadding: 10
                    verticalAlignment: TextInput.AlignVCenter
                    horizontalAlignment: TextInput.AlignHCenter
                    activeFocusOnTab: cell.blank
                    readOnly: board.card.done
                    clip: true
                    text: cell.blank ? board.value[cell.modelData.blank] : ""
                    color: cell.tone === "wrong" ? Theme.softRed : Theme.text
                    selectionColor: Theme.selection
                    selectedTextColor: Theme.text
                    font.pixelSize: Theme.sizeBody
                    font.features: Theme.numbers
                    Accessible.name: qsTr("Blank %1 of %2").arg(cell.modelData.blank + 1).arg(board.blanks)
                    onTextEdited: board.type(cell.modelData.blank, text)
                    onAccepted: {
                        if (cell.modelData.blank === board.blanks - 1)
                            board.card.check()
                        else
                            nextItemInFocusChain(true).forceActiveFocus()
                    }
                }
            }
        }
    }

    Grid {
        id: grid

        anchors.left: parent.left
        visible: !board.exercise.vector
        columns: (board.exercise.rowLabels ? 1 : 0) + board.exercise.rows[0].length
        columnSpacing: 4

        Repeater {
            model: board.exercise.vector ? [] : board.pieces
            delegate: cellView
        }
    }

    Row {
        id: vector

        anchors.left: parent.left
        visible: !!board.exercise.vector
        spacing: 6

        Repeater {
            model: board.exercise.vector ? board.pieces : []
            delegate: cellView
        }
    }
}
