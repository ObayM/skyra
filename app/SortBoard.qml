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
    readonly property var items: Answers.sortItems(exercise)
    readonly property var order: Answers.trayOrder(exercise)
    readonly property var unsorted: order.filter(i => value[i] === null)
    readonly property int armed: card.done ? -1 : chosen >= 0 ? chosen : unsorted[0] ?? -1
    readonly property int columns: Math.max(1, Math.min(exercise.bins.length === 4 ? 2 : 3, exercise.bins.length, Math.floor(width / 180)))

    spacing: 12

    function put(bin) {
        if (armed < 0)
            return
        const next = value.slice()
        next[armed] = bin
        chosen = -1
        card.place(next)
    }

    function toneOf(item) {
        if (card.marks[item])
            return "wrong"
        if (card.revealed)
            return "answer"
        return armed === item ? "armed" : ""
    }

    Flow {
        visible: !board.card.done
        width: parent.width
        spacing: Theme.chipGap

        Repeater {
            model: board.order

            delegate: Chip {
                required property int modelData

                text: board.items[modelData].text
                notation: board.card.notation
                maxWidth: board.width
                tone: board.armed === modelData ? "armed" : ""
                opacity: board.value[modelData] !== null && board.armed !== modelData ? 0.4 : 1
                onClicked: board.chosen = modelData
            }
        }
    }

    Grid {
        width: parent.width
        columns: board.columns
        spacing: 8

        Repeater {
            model: board.exercise.bins

            delegate: Pressable {
                id: bin

                required property var modelData
                required property int index

                width: (board.width - (board.columns - 1) * 8) / board.columns
                height: Math.max(placed.implicitHeight, 64) + label.implicitHeight + 30
                enabled: !board.card.done
                pressScale: 1
                activeFocusOnTab: true
                Accessible.role: Accessible.Button
                Accessible.name: modelData.label
                onClicked: board.put(index)
                Keys.onSpacePressed: board.put(index)
                Keys.onReturnPressed: board.put(index)

                Rectangle {
                    anchors.fill: parent
                    radius: Theme.radiusCard
                    color: bin.containsMouse && board.armed >= 0 ? Theme.hover : "transparent"
                    border.color: bin.activeFocus ? Theme.blueLight : Theme.surfaceInputLine
                }

                LimnMathText {
                    id: label

                    anchors.left: parent.left
                    anchors.leftMargin: 12
                    y: 10
                    width: Math.min(implicitWidth, parent.width - 24)
                    text: bin.modelData.label
                    notation: board.card.notation
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    lineHeight: 1.45
                }

                Flow {
                    id: placed

                    anchors.left: parent.left
                    anchors.leftMargin: 8
                    y: label.y + label.implicitHeight + 10
                    width: parent.width - 16
                    spacing: 6

                    Repeater {
                        model: board.order.filter(i => board.value[i] === bin.index)

                        delegate: Chip {
                            required property int modelData

                            text: board.items[modelData].text
                            notation: board.card.notation
                            maxWidth: placed.width
                            tone: board.toneOf(modelData)
                            enabled: false
                        }
                    }
                }
            }
        }
    }
}
