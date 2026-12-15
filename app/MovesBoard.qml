pragma ComponentBehavior: Bound

import QtQuick
import Limn
import "answers.mjs" as Answers

Column {
    id: board

    property var card

    readonly property var exercise: card.exercise
    readonly property var value: card.shown
    readonly property var orders: Answers.trayOrder(exercise)
    readonly property int current: Answers.movesAt(exercise, value)
    readonly property var step: exercise.steps[current] ?? null
    readonly property var tried: step ? value[current] ?? [] : []
    readonly property var lastWrong: tried.length ? step.options[tried[tried.length - 1]] : null

    function edge(item) {
        return card.rtl ? width - item.width : 0
    }

    spacing: 10

    function pick(option) {
        if (card.done || !step || tried.includes(option))
            return
        const next = value.map(picks => picks.slice())
        next[current] = tried.concat([option])
        card.place(next)
    }

    component Said: Rectangle {
        property alias text: words.text
        property color ink: Theme.text

        x: board.edge(this)
        width: Math.min(board.width, words.implicitWidth + 28)
        height: words.implicitHeight + 16
        radius: Theme.radiusNote
        color: Theme.raised

        LimnMathText {
            id: words

            x: 14
            y: 8
            width: Math.min(implicitWidth, board.width - 28)
            notation: board.card.notation
            color: parent.ink
            font.pixelSize: Theme.sizeBody
            lineHeight: 1.55
        }
    }

    Said {
        text: board.exercise.start
    }

    Repeater {
        model: board.current

        delegate: Column {
            id: reached

            required property int index

            readonly property var passed: board.exercise.steps[index]

            width: board.width
            spacing: 10

            Row {
                x: board.edge(this)
                leftPadding: 12
                rightPadding: 12
                spacing: 8

                Icon {
                    y: (chosen.implicitHeight - size) / 2 + 3
                    size: 14
                    color: Theme.secondText
                    path: "M208.49,152.49l-72,72a12,12,0,0,1-17,0l-72-72a12,12,0,0,1,17-17L116,187V40a12,12,0,0,1,24,0V187l51.51-51.52a12,12,0,0,1,17,17Z"
                }

                LimnMathText {
                    id: chosen

                    width: Math.min(implicitWidth, board.width - 40)
                    text: reached.passed.options[reached.passed.correct].text
                    notation: board.card.notation
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    lineHeight: 1.55
                }
            }

            Said {
                text: reached.passed.result
            }
        }
    }

    Text {
        x: board.edge(this)
        visible: !!board.step && !board.card.done
        topPadding: 6
        text: qsTr("Pick the next move")
        color: Theme.secondText
        font.pixelSize: Theme.sizeSecond
    }

    Repeater {
        model: board.step && !board.card.done ? board.orders[board.current] : []

        delegate: Chip {
            required property int modelData

            x: board.edge(this)
            text: board.step.options[modelData].text
            notation: board.card.notation
            maxWidth: board.width
            tone: board.tried.includes(modelData) ? "wrong" : ""
            enabled: !board.tried.includes(modelData)
            onClicked: board.pick(modelData)
        }
    }

    Said {
        visible: !!board.lastWrong?.then && !board.card.done
        text: board.lastWrong?.then ?? ""
        color: Theme.softRedFill
        ink: Theme.softRed
    }

    LimnMathText {
        visible: !!board.lastWrong?.why && !board.card.done
        x: board.card.rtl ? board.width - width - 6 : 6
        width: Math.min(implicitWidth, board.width - 12)
        text: board.lastWrong?.why ?? ""
        notation: board.card.notation
        color: Theme.softRed
        font.pixelSize: Theme.sizeNote
        lineHeight: 1.55
    }
}
