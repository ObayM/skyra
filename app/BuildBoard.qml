pragma ComponentBehavior: Bound

import QtQuick
import Limn
import "answers.mjs" as Answers

Column {
    id: board

    property var card

    readonly property var exercise: card.exercise
    readonly property var value: card.shown
    readonly property var pieces: {
        let slot = -1
        return Answers.flatten(Answers.buildTemplate(exercise).map(part => part.slot ? [{ slot: ++slot }] : (part.text.match(/(?:\$[^$]*\$|\*\*[^*]*\*\*|[^\s$*]+|\*)+/g) ?? []).map(word => ({ word }))))
    }
    readonly property bool formula: card.notation === "latin" && pieces.every(piece => piece.slot !== undefined || !/[؀-ۿ]/.test(piece.word.replace(/\$[^$]*\$/g, "")))

    spacing: 16

    function take(id) {
        const empty = value.indexOf(null)
        if (empty < 0 || !exercise.reusable && value.includes(id))
            return
        const next = value.slice()
        next[empty] = id
        card.place(next)
    }

    function clear(slot) {
        const next = value.slice()
        next[slot] = null
        card.place(next)
    }

    Flow {
        width: parent.width
        spacing: 6
        LayoutMirroring.enabled: board.card.rtl && !board.formula
        LayoutMirroring.childrenInherit: true

        Repeater {
            model: board.pieces

            delegate: Item {
                id: piece

                required property var modelData

                readonly property bool slot: modelData.slot !== undefined

                implicitWidth: slot ? hole.implicitWidth : word.width
                implicitHeight: Math.max(40, slot ? hole.implicitHeight : word.implicitHeight)

                LimnMathText {
                    id: word

                    visible: !piece.slot
                    anchors.verticalCenter: parent.verticalCenter
                    width: Math.min(implicitWidth, board.width)
                    text: piece.modelData.word ?? ""
                    notation: board.card.notation
                    color: Theme.text
                    font.pixelSize: Theme.sizeBody
                    font.letterSpacing: Theme.tracking
                    lineHeight: 1.55
                }

                Pressable {
                    id: hole

                    readonly property var placed: piece.slot ? board.value[piece.modelData.slot] : null

                    visible: piece.slot
                    implicitWidth: holeSlot.implicitWidth
                    implicitHeight: holeSlot.implicitHeight
                    width: implicitWidth
                    height: implicitHeight
                    enabled: piece.slot && !board.card.done && placed !== null
                    activeFocusOnTab: true
                    Accessible.role: Accessible.Button
                    Accessible.name: placed === null ? "" : Answers.buildLabel(board.exercise, placed)
                    onClicked: board.clear(piece.modelData.slot)
                    Keys.onSpacePressed: board.clear(piece.modelData.slot)
                    Keys.onReturnPressed: board.clear(piece.modelData.slot)

                    Slot {
                        id: holeSlot

                        anchors.fill: parent
                        minWidth: 64
                        maxWidth: board.width
                        text: hole.placed === null ? "" : Answers.buildLabel(board.exercise, hole.placed)
                        notation: board.card.notation
                        focused: hole.activeFocus
                        tone: board.card.marks[piece.modelData.slot] ? "wrong" : board.card.revealed ? "answer" : ""
                    }
                }
            }
        }
    }

    Flow {
        visible: !board.card.done
        width: parent.width
        spacing: Theme.chipGap

        Repeater {
            model: Answers.trayOrder(board.exercise)

            delegate: Chip {
                required property int modelData

                readonly property string token: board.exercise.bank[modelData].id
                readonly property bool used: !board.exercise.reusable && board.value.includes(token)

                text: board.exercise.bank[modelData].label
                notation: board.card.notation
                maxWidth: board.width
                enabled: !used && board.value.includes(null)
                opacity: used ? 0.4 : 1
                onClicked: board.take(token)
            }
        }
    }
}
