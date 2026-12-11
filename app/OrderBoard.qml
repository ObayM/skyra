pragma ComponentBehavior: Bound

import QtQuick
import Limn
import "answers.mjs" as Answers

Item {
    id: board

    property var card

    readonly property var exercise: card.exercise
    readonly property var value: card.shown
    readonly property var bank: Answers.orderBank(exercise)
    readonly property bool full: value.length >= exercise.items.length

    implicitHeight: column.implicitHeight

    function take(at) {
        if (!full && !value.includes(at))
            card.place(value.concat([at]))
    }

    function remove(place) {
        card.place(value.filter((_, i) => i !== place))
    }

    function drop(from, place) {
        const next = value.slice()
        if (from.place >= 0) {
            const [moved] = next.splice(from.place, 1)
            next.splice(Math.min(place, next.length), 0, moved)
        } else if (!full && !value.includes(from.bank)) {
            next.splice(Math.min(place, next.length), 0, from.bank)
        } else {
            return
        }
        card.place(next)
    }

    function lift(source, text, from) {
        const at = source.mapToItem(board, 0, 0)
        ghost.x = at.x
        ghost.y = at.y
        ghost.text = text
        ghost.from = from
    }

    function land() {
        if (ghost.Drag.active && ghost.Drag.target)
            ghost.Drag.drop()
        ghost.carried = false
    }

    Column {
        id: column

        width: parent.width
        spacing: 8

        Repeater {
            model: board.exercise.items.length

            delegate: Pressable {
                id: row

                required property int index

                readonly property bool filled: index < board.value.length

                width: board.width
                height: slot.implicitHeight
                enabled: !board.card.done && filled
                pressScale: Theme.rowPressScale
                activeFocusOnTab: true
                preventStealing: true
                drag.target: enabled ? ghost : null
                drag.threshold: 6
                Accessible.role: Accessible.Button
                Accessible.name: filled ? `${index + 1}. ${board.bank[board.value[index]]}` : `${index + 1}.`
                onPressed: board.lift(slot, slot.text, { place: index })
                onClicked: board.remove(index)
                onReleased: board.land()
                drag.onActiveChanged: if (drag.active) ghost.carried = true
                Keys.onSpacePressed: board.remove(index)
                Keys.onReturnPressed: board.remove(index)

                Text {
                    id: number

                    width: 28
                    anchors.left: parent.left
                    horizontalAlignment: Text.AlignLeft
                    anchors.verticalCenter: parent.verticalCenter
                    text: `${row.index + 1}.`
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    font.features: Theme.numbers
                }

                Slot {
                    id: slot

                    anchors.left: number.right
                    width: board.width - number.width
                    maxWidth: width
                    opacity: ghost.carried && ghost.from.place === row.index ? 0.4 : 1
                    text: row.filled ? board.bank[board.value[row.index]] : ""
                    notation: board.card.notation
                    focused: row.activeFocus
                    tone: board.card.marks[row.index] ? "wrong"
                        : board.card.revealed ? "answer"
                        : dropArea.containsDrag ? "armed" : ""
                }

                DropArea {
                    id: dropArea

                    anchors.fill: parent
                    keys: ["order"]
                    onDropped: board.drop(drag.source.from, row.index)
                }
            }
        }

        Item {
            visible: !board.card.done
            width: parent.width
            height: tray.implicitHeight

            DropArea {
                anchors.fill: parent
                keys: ["order"]
                onDropped: if (drag.source.from.place >= 0) board.remove(drag.source.from.place)
            }

            Flow {
                id: tray

                width: parent.width
                topPadding: 6
                spacing: Theme.chipGap

                Repeater {
                    model: Answers.trayOrder(board.exercise)

                    delegate: Chip {
                        id: token

                        required property int modelData

                        text: board.bank[modelData]
                        notation: board.card.notation
                        maxWidth: board.width
                        enabled: !board.full && !board.value.includes(modelData)
                        opacity: board.value.includes(modelData) ? 0.4 : 1
                        preventStealing: true
                        drag.target: enabled ? ghost : null
                        drag.threshold: 6
                        onPressed: board.lift(token, text, { place: -1, bank: modelData })
                        onClicked: board.take(modelData)
                        onReleased: board.land()
                        drag.onActiveChanged: if (drag.active) ghost.carried = true
                    }
                }
            }
        }
    }

    Rectangle {
        id: ghost

        property string text
        property var from: ({ place: -1 })
        property bool carried

        visible: carried
        z: 2
        width: ghostLabel.width + 28
        height: Math.max(40, ghostLabel.implicitHeight + 12)
        radius: Theme.radiusChip
        color: Theme.raised
        border.color: Theme.blueLight
        Drag.active: carried
        Drag.keys: ["order"]
        Drag.hotSpot.x: width / 2
        Drag.hotSpot.y: height / 2

        LimnMathText {
            id: ghostLabel

            anchors.centerIn: parent
            width: Math.min(implicitWidth, board.width - 28)
            text: ghost.text
            notation: board.card.notation
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            lineHeight: 1.55
        }
    }
}
