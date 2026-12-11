pragma ComponentBehavior: Bound

import QtQuick
import Limn
import "answers.mjs" as Answers

Item {
    id: board

    property var card
    property string picked
    property int chosenCell: -1

    readonly property var exercise: card.exercise
    readonly property var value: card.shown
    readonly property var blankCells: Answers.tableBlanks(exercise)
    readonly property int blanks: blankCells.length
    readonly property var pieces: exercise.vector ? vectorPieces() : tablePieces()
    readonly property var bank: (exercise.bank ?? []).filter((word, i, all) => all.indexOf(word) === i)
    readonly property var lastTry: card.tries[card.tries.length - 1] ?? []
    readonly property real cellWidth: Math.max(96, (width - (exercise.rowLabels ? 110 : 0)) / Math.max(1, exercise.rows[0].length) - 4)

    implicitHeight: (exercise.vector ? vector.implicitHeight : grid.implicitHeight) + (tray.visible ? tray.height + 16 : 0)

    function copiesLeft(word) {
        return exercise.bank.filter(w => w === word).length - value.filter(w => w === word).length
    }

    function pick(word) {
        if (card.done || copiesLeft(word) < 1)
            return
        if (chosenCell >= 0) {
            fill(chosenCell, word)
            return
        }
        picked = picked === word ? "" : word
    }

    function tapCell(blank) {
        if (card.done)
            return
        if (picked !== "") {
            fill(blank, picked)
            return
        }
        if (value[blank] !== "") {
            const held = value[blank]
            type(blank, "")
            picked = held
            return
        }
        chosenCell = chosenCell === blank ? -1 : blank
    }

    function fill(blank, word) {
        picked = ""
        chosenCell = -1
        type(blank, word)
    }

    function tablePieces() {
        const labelled = !!exercise.rowLabels
        const head = exercise.header ? (labelled ? [{ head: "" }] : []).concat(exercise.header.map(text => ({ head: text }))) : []
        let blank = -1
        return head.concat(...exercise.rows.map((row, r) => (labelled ? [{ head: exercise.rowLabels[r] }] : []).concat(row.map(cell => (cell.blank ? { blank: ++blank, word: Answers.isWordBlank(cell) } : { given: cell.text ?? `$${cell.value}$` })))))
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
            readonly property bool word: !!modelData.word
            readonly property string tone: !blank ? "" : board.card.marks[modelData.blank] ? "wrong" : board.card.revealed ? "answer" : word && board.chosenCell === modelData.blank ? "armed" : ""
            readonly property string struck: word && board.card.revealed && (board.lastTry[modelData.blank] ?? "") !== "" && board.lastTry[modelData.blank] !== board.value[modelData.blank] ? board.lastTry[modelData.blank] : ""

            implicitWidth: word ? Math.min(board.cellWidth, Math.max(wordSlot.implicitWidth, struckText.implicitWidth + 28) + 8) : blank ? 96 : Math.min(shown.implicitWidth, board.bank.length ? board.cellWidth : board.width) + (board.exercise.vector ? 0 : 24)
            implicitHeight: Math.max(44, (word ? wordSlot.implicitHeight + (struck ? struckText.implicitHeight : 0) : shown.implicitHeight) + 12)

            LimnMathText {
                id: shown

                visible: !cell.blank
                anchors.centerIn: parent
                width: Math.min(implicitWidth, cell.width - (board.exercise.vector ? 0 : 24))
                text: cell.modelData.given ?? cell.modelData.head ?? ""
                notation: board.card.notation
                color: cell.modelData.head !== undefined ? Theme.secondText : Theme.text
                font.pixelSize: cell.modelData.head !== undefined ? Theme.sizeSecond : Theme.sizeBody
                lineHeight: 1.55
            }

            Column {
                visible: cell.word
                anchors.centerIn: parent

                Text {
                    id: struckText

                    visible: cell.struck !== ""
                    anchors.horizontalCenter: parent.horizontalCenter
                    width: Math.min(implicitWidth, cell.width - 8)
                    text: cell.struck
                    elide: Text.ElideRight
                    color: Theme.softRed
                    font.pixelSize: Theme.sizeSecond
                    font.strikeout: true
                }

                Slot {
                    id: wordSlot

                    width: Math.min(implicitWidth, cell.width - 8)
                    minWidth: 96
                    maxWidth: board.cellWidth - 8
                    text: cell.blank ? board.value[cell.modelData.blank] ?? "" : ""
                    tone: cell.tone
                    notation: board.card.notation
                    focused: tapArea.activeFocus

                    Pressable {
                        id: tapArea

                        anchors.fill: parent
                        enabled: !board.card.done
                        activeFocusOnTab: cell.word
                        Accessible.role: Accessible.Button
                        Accessible.name: qsTr("Blank %1 of %2").arg(cell.modelData.blank + 1).arg(board.blanks)
                        onClicked: board.tapCell(cell.modelData.blank)
                        Keys.onSpacePressed: board.tapCell(cell.modelData.blank)
                        Keys.onReturnPressed: board.tapCell(cell.modelData.blank)
                    }
                }
            }

            Rectangle {
                visible: cell.blank && !cell.word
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
                    activeFocusOnTab: cell.blank && !cell.word
                    readOnly: board.card.done
                    clip: true
                    text: cell.blank && !cell.word ? board.value[cell.modelData.blank] : ""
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

    Flow {
        id: tray

        anchors.top: grid.bottom
        anchors.topMargin: 16
        visible: board.bank.length > 0 && !board.card.done
        width: parent.width
        spacing: Theme.chipGap

        Repeater {
            model: board.bank

            delegate: Chip {
                required property string modelData

                readonly property int count: board.copiesLeft(modelData)

                text: count > 1 ? `${modelData}  ×${count}` : modelData
                notation: board.card.notation
                maxWidth: board.width
                tone: board.picked === modelData ? "armed" : ""
                opacity: count < 1 ? 0.4 : 1
                Accessible.name: modelData
                onClicked: board.pick(modelData)
            }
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
