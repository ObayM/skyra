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
    readonly property int current: Answers.workedAt(exercise, value)
    readonly property var step: card.done ? null : exercise.steps[current]?.options ? exercise.steps[current] : null
    readonly property var tried: step ? value[current] : []
    readonly property var lastWrong: tried.length ? step.options[tried[tried.length - 1]] : null
    readonly property var parts: exercise.steps.map(line => splitAtRelation(line.tex))
    readonly property bool mirrored: card.notation === "ar"
    readonly property real leadWidth: widest(line => line.leadWidth)
    readonly property real restWidth: widest(line => line.restWidth)
    readonly property real fullWidth: widest(line => line.leadWidth + line.restWidth)
    readonly property bool aligned: parts.every((part, i) => i === 0 || part.related) && leadWidth <= width / 2 && fitsBeside(leadWidth + restWidth)
    readonly property real mathWidth: aligned ? leadWidth + restWidth : fullWidth
    readonly property bool beside: fitsBeside(mathWidth)
    readonly property int mathSize: 20
    readonly property int whyGap: 32
    readonly property int whyMinimum: 200
    property bool settled

    topPadding: 4
    spacing: beside ? 14 : 18
    Component.onCompleted: settled = true

    function edge(item) {
        return card.rtl ? width - item.width : 0
    }

    function fitsBeside(taken) {
        return width - taken - whyGap >= whyMinimum
    }

    function shownMath(tex) {
        return `\\displaystyle ${tex.replace(/([\w})\]])\s*(\\textcolor\{\w+\}\{)(?=\s*(?:[-+]|\\(?:times|cdot|div|pm)(?![A-Za-z])))/g, "$1$2\\mathord{}")}`
    }

    function widest(measure) {
        let most = 0
        for (let i = 0; i < lines.count; i++) {
            const line = lines.itemAt(i)
            most = Math.max(most, line ? measure(line) : 0)
        }
        return most
    }

    function splitAtRelation(tex) {
        const [, colour, inside] = /^\s*(\\textcolor\{\w+\})\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}\s*$/.exec(tex) ?? [null, "", tex]
        const painted = part => colour ? `${colour}{${part}}` : part
        let depth = 0
        let at = 0
        for (const token of inside.match(/\\(?:left|right)(?![A-Za-z])\s*(?:\\[A-Za-z]+|\\?[\s\S])|\\[A-Za-z]+|\\?[\s\S]/g) ?? []) {
            if (/^(\\left(?![A-Za-z])|\\begin$|[{([]$)/.test(token))
                depth++
            else if (/^(\\right(?![A-Za-z])|\\end$|[})\]]$)/.test(token))
                depth--
            else if (depth === 0 && /^([=<>]|\\(leq?|leqslant|geq?|geqslant|neq?|approx|simeq|cong|equiv|sim|propto|in|to|rightarrow|longrightarrow|rightleftharpoons|xrightarrow|xrightleftharpoons))$/.test(token))
                return { lead: at ? painted(inside.slice(0, at)) : "", rest: painted(`\\mathord{}${inside.slice(at)}`), related: true }
            at += token.length
        }
        return { lead: tex, rest: "", related: false }
    }

    component Part: LimnMath {
        property string source

        visible: source !== ""
        tex: source ? board.shownMath(source) : ""
        notation: board.card.notation
        color: Theme.text
        size: board.mathSize
        width: implicitWidth + 2
        height: implicitHeight + 2
    }

    Repeater {
        id: lines

        model: board.exercise.steps.length

        delegate: Item {
            id: line

            required property int index

            readonly property var made: board.exercise.steps[index]
            readonly property bool out: index < board.current
            readonly property real leadWidth: lead.source ? lead.implicitWidth : 0
            readonly property real restWidth: rest.source ? rest.implicitWidth : 0
            readonly property bool whole: leadWidth + restWidth > board.width || [lead, rest].some(part => part.source && !part.valid)
            readonly property real inset: board.aligned ? board.leadWidth - leadWidth : 0
            readonly property real start: board.mirrored === board.card.rtl ? 0 : board.width - (board.aligned ? board.mathWidth : leadWidth + restWidth)
            readonly property real mathAscent: Math.max(lead.source ? lead.baselineOffset : 0, rest.source ? rest.baselineOffset : 0)
            readonly property real mathDepth: Math.max(lead.source ? lead.implicitHeight - lead.baselineOffset : 0, rest.source ? rest.implicitHeight - rest.baselineOffset : 0)
            readonly property real whyAscent: (why.font.pixelSize * why.lineHeight - metrics.height) / 2 + metrics.ascent
            readonly property real ground: board.beside && why.visible ? Math.max(mathAscent, whyAscent) : mathAscent
            readonly property real mathBottom: whole ? long.height : ground + mathDepth
            readonly property int turn: {
                const opened = board.exercise.steps.slice(0, index + 1).map(step => !!step.options).lastIndexOf(true)
                return opened < 0 ? 0 : index - opened
            }

            function place(from, wide) {
                return Math.round(board.mirrored ? board.width - start - from - wide : start + from)
            }

            visible: out
            width: board.width
            height: why.visible ? Math.max(mathBottom, why.y + why.height) : mathBottom
            transform: Translate {
                id: rise
            }
            onOutChanged: if (out && board.settled) arrive.restart()

            FontMetrics {
                id: metrics

                font: why.font
            }

            Part {
                id: lead

                visible: source !== "" && !line.whole
                x: line.place(line.inset, line.leadWidth)
                y: Math.round(line.ground - baselineOffset)
                source: board.parts[line.index].lead
            }

            Part {
                id: rest

                visible: source !== "" && !line.whole
                x: line.place(line.inset + line.leadWidth, line.restWidth)
                y: Math.round(line.ground - baselineOffset)
                source: board.parts[line.index].rest
            }

            LimnMathText {
                id: long

                visible: line.whole
                x: board.edge(this)
                width: Math.min(implicitWidth, board.width)
                text: line.whole ? `$${board.shownMath(line.made.tex)}$` : ""
                notation: board.card.notation
                color: Theme.text
                font.pixelSize: board.mathSize / 1.06
                lineHeight: 1.4
            }

            LimnMathText {
                id: why

                readonly property real room: board.beside ? board.width - board.mathWidth - board.whyGap : board.width

                visible: !!line.made.why
                x: Math.round(board.card.rtl ? room - width : board.width - room)
                y: Math.round(board.beside ? line.ground - line.whyAscent : line.mathBottom + 6)
                width: Math.min(implicitWidth, room)
                text: line.made.why ?? ""
                notation: board.card.notation
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
                lineHeight: 1.55
            }

            SequentialAnimation {
                id: arrive

                PropertyAction {
                    target: line
                    property: "opacity"
                    value: 0
                }
                PauseAnimation {
                    duration: Theme.motion ? line.turn * 120 : 0
                }
                ParallelAnimation {
                    NumberAnimation {
                        target: rise
                        property: "y"
                        from: Theme.motion ? Theme.arriveRise : 0
                        to: 0
                        duration: Theme.arriveDuration
                        easing.type: Easing.Bezier
                        easing.bezierCurve: Theme.spring
                    }
                    NumberAnimation {
                        target: line
                        property: "opacity"
                        to: 1
                        duration: Theme.motion ? Theme.arriveDuration : Theme.fadeDuration
                        easing.type: Easing.Bezier
                        easing.bezierCurve: Theme.ease
                    }
                }
            }
        }
    }

    LimnMathText {
        x: board.edge(this)
        width: Math.min(implicitWidth, board.width)
        visible: !!board.exercise.text && board.current === board.exercise.steps.length
        text: board.exercise.text ?? ""
        notation: board.card.notation
        color: Theme.text
        font.pixelSize: Theme.sizeBody
        lineHeight: 1.55
    }

    Text {
        x: board.edge(this)
        visible: !!board.step
        topPadding: 4
        text: qsTr("What comes next?")
        color: Theme.secondText
        font.pixelSize: Theme.sizeSecond
    }

    Flow {
        visible: !!board.step
        width: board.width
        spacing: Theme.chipGap
        layoutDirection: board.card.rtl ? Qt.RightToLeft : Qt.LeftToRight
        LayoutMirroring.enabled: false
        LayoutMirroring.childrenInherit: true

        Repeater {
            model: board.step ? board.orders[board.current] : []

            delegate: Chip {
                required property int modelData

                readonly property string line: board.step?.options[modelData]?.tex ?? ""

                text: `$${board.shownMath(line)}$`
                notation: board.card.notation
                maxWidth: board.width
                tone: board.tried.includes(modelData) ? "wrong" : ""
                enabled: !board.tried.includes(modelData)
                Accessible.name: line
                onClicked: board.card.place(Answers.workedStep(board.exercise, board.value, modelData))
            }
        }
    }

    LimnMathText {
        visible: !!board.lastWrong?.why
        x: board.edge(this)
        width: Math.min(implicitWidth, board.width)
        text: board.lastWrong?.why ?? ""
        notation: board.card.notation
        color: Theme.softRed
        font.pixelSize: Theme.sizeNote
        lineHeight: 1.55
    }
}
