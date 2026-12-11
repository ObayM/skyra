pragma ComponentBehavior: Bound

import QtQuick
import Limn
import "answers.mjs" as Answers

Column {
    id: board

    property var card
    property int chosen: -1

    readonly property var exercise: card.exercise
    readonly property var value: card.shown
    readonly property var rights: Answers.matchRights(exercise)
    readonly property int armed: card.done ? -1 : chosen >= 0 ? chosen : value.indexOf(null)
    readonly property real half: (width - 12) / 2

    spacing: 8

    function choose(row) {
        if (row === armed && value[row] !== null) {
            const next = value.slice()
            next[row] = null
            card.place(next)
        }
        chosen = row
    }

    function pick(right) {
        if (armed < 0)
            return
        const next = value.map(at => (at === right ? null : at))
        next[armed] = right
        chosen = -1
        card.place(next)
    }

    Repeater {
        model: board.exercise.pairs

        delegate: Pressable {
            id: row

            required property var modelData
            required property int index

            width: board.width
            height: Math.max(left.implicitHeight, slot.implicitHeight)
            enabled: !board.card.done
            pressScale: Theme.rowPressScale
            activeFocusOnTab: true
            Accessible.role: Accessible.Button
            Accessible.name: modelData.left
            onClicked: board.choose(index)
            Keys.onSpacePressed: board.choose(index)
            Keys.onReturnPressed: board.choose(index)

            LimnMathText {
                id: left

                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                width: board.half
                text: row.modelData.left
                notation: board.card.notation
                color: Theme.text
                font.pixelSize: Theme.sizeBody
                lineHeight: 1.55
            }

            Slot {
                id: slot

                anchors.right: parent.right
                width: board.half
                maxWidth: board.half
                text: board.value[row.index] === null ? "" : board.rights[board.value[row.index]]
                notation: board.card.notation
                focused: row.activeFocus
                tone: board.card.marks[row.index] ? "wrong"
                    : board.card.revealed ? "answer"
                    : board.armed === row.index ? "armed" : ""
            }
        }
    }

    Flow {
        visible: !board.card.done
        width: parent.width
        topPadding: 6
        spacing: Theme.chipGap

        Repeater {
            model: Answers.trayOrder(board.exercise)

            delegate: Chip {
                required property int modelData

                text: board.rights[modelData]
                notation: board.card.notation
                maxWidth: board.width
                opacity: board.value.includes(modelData) ? 0.4 : 1
                onClicked: board.pick(modelData)
            }
        }
    }
}
