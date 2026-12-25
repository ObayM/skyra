pragma ComponentBehavior: Bound

import QtQuick
import Limn

Item {
    id: message

    required property int index
    required property string role
    required property string text
    required property string kind
    required property string resetsAt
    required property string title
    required property string progress
    required property int number
    property string heading
    property bool rises
    property string agent
    property bool live
    property bool busy
    property string chatId
    property string subject
    property string folder
    property string subjectName
    property var plan: null
    property var exam: null
    property var marks: []
    property string notation
    property string review
    property real gap
    property real inset

    signal rose
    signal retry
    signal recorded(var progress)
    signal sceneMoved(var values)
    signal finished(string result)
    signal unclear(string prompt, string words)
    signal padWanted
    signal settingsWanted
    signal folderWanted
    signal nextWanted
    signal cardsKept(var progress)
    signal weakWanted
    signal againWanted
    signal rewriteChosen(var progress)
    signal cardEdited(int card, var fields)

    readonly property bool card: !["learner", "check", "agent"].includes(role)

    visible: role !== "result"
    implicitHeight: visible ? body.y + body.implicitHeight + gap : 0
    layer.enabled: card && arrive.running
    transform: Translate {
        id: shift
    }

    Text {
        id: lessonTitle

        visible: message.heading !== ""
        x: message.inset
        width: parent.width - 2 * message.inset
        horizontalAlignment: Text.AlignLeft
        text: Prose.isolated(message.heading)
        textFormat: Text.PlainText
        wrapMode: Text.Wrap
        maximumLineCount: 2
        elide: Text.ElideRight
        font.pixelSize: width > 540 ? 33 : 26
        font.weight: Font.DemiBold
        font.letterSpacing: Theme.trackingTitle
        color: Theme.text
    }

    Loader {
        id: body

        y: lessonTitle.visible ? lessonTitle.height + 20 : 0
        x: message.inset
        width: parent.width - 2 * message.inset
        sourceComponent: {
            switch (message.role) {
            case "learner":
            case "check":
                return bubble
            case "pad":
                return padReference
            case "agent":
                return message.text.includes("$") ? mathReply : reply
            case "scene":
                return scene
            case "exercise":
                return exercise
            case "plan":
                return planCard
            case "next":
                return nextCard
            case "cards":
                return cardsCard
            case "rewrite":
                return rewriteCard
            case "mark":
                return examMark
            case "exam_done":
                return examSummary
            case "result":
                return null
            case "added":
            case "switch":
                return quietLine
            default:
                return note
            }
        }
    }

    Component {
        id: bubble

        Bubble {
            photo: message.role === "learner" && message.progress ? JSON.parse(message.progress) : null
            text: message.role === "check" && !message.text ? qsTr("Check my work") : message.text
        }
    }

    Component {
        id: padReference

        Item {
            implicitHeight: pill.height

            PadReference {
                id: pill

                line: message.number
                onClicked: message.padWanted()
            }
        }
    }

    Component {
        id: reply

        Column {
            id: replyColumn

            readonly property int settled: message.live ? Prose.settledLength(message.text) : message.text.length
            readonly property string tail: message.text.slice(settled).replace(/^\n+/, "")

            spacing: Theme.paragraphGap

            Reply {
                width: parent.width
                visible: markdown !== ""
                markdown: message.text.slice(0, replyColumn.settled)
            }

            Loader {
                width: parent.width
                active: replyColumn.tail !== ""
                visible: active

                sourceComponent: Reply {
                    markdown: replyColumn.tail
                }
            }
        }
    }

    component MathProse: ProseText {
        width: parent.width
        visible: markdown !== ""
        color: Theme.text
        font.pixelSize: Theme.sizeBody
        font.letterSpacing: Theme.tracking
        lineHeight: Theme.bodyLineHeight
        paragraphGap: Theme.paragraphGap
        notation: message.notation
    }

    Component {
        id: mathReply

        Column {
            id: mathColumn

            readonly property int settled: message.live ? Prose.settledLength(message.text) : message.text.length
            readonly property string settledText: message.text.slice(0, settled)
            readonly property var blocks: Prose.settledBlocks(settledText)
            readonly property string tail: message.text.slice(settled).replace(/^\n+/, "")
            readonly property string names: message.notation === "ar" ? Prose.bookNames(message.text) : ""

            spacing: Theme.paragraphGap

            Repeater {
                model: mathColumn.blocks.length

                delegate: MathProse {
                    required property int index

                    width: mathColumn.width
                    markdown: mathColumn.blocks[index] ?? ""
                    names: mathColumn.names
                }
            }

            Loader {
                width: parent.width
                active: mathColumn.tail !== ""
                visible: active

                sourceComponent: MathProse {
                    markdown: mathColumn.tail
                    names: mathColumn.names
                    live: true
                }
            }
        }
    }

    Component {
        id: scene

        SceneView {
            id: sceneView

            title: message.title
            imageFolder: ChatStore.figures
            unsupportedText: qsTr("Skyra cannot draw this scene yet. Continue in words.")
            Component.onCompleted: {
                sceneView.notation = message.notation
                sceneView.json = message.text
                if (message.progress)
                    sceneView.scene.restore(JSON.parse(message.progress))
                sceneView.scene.valuesChanged.connect(() => message.sceneMoved(sceneView.scene.values()))
            }
        }
    }

    Component {
        id: exercise

        Exercise {
            pose: JSON.parse(message.text)
            progress: JSON.parse(message.progress || "{}")
            chatId: message.chatId
            subject: message.subject
            plan: message.plan
            notation: message.notation
            exam: message.exam !== null
            starless: message.review !== ""
            busy: message.busy
            onRecorded: progress => message.recorded(progress)
            onFinished: result => message.finished(result)
            onUnclear: words => message.unclear(exercise.prompt, words)
        }
    }

    Component {
        id: planCard

        PlanCard {
            plan: message.plan
            chatId: message.chatId
            notation: message.notation
        }
    }

    Component {
        id: nextCard

        NextCard {
            title: message.title
            started: message.text !== ""
            notation: message.notation
            onOpened: message.nextWanted()
        }
    }

    Component {
        id: cardsCard

        CardProposal {
            cards: JSON.parse(message.text)
            progress: JSON.parse(message.progress || "{}")
            notation: message.notation
            subjectName: message.subjectName
            onChanged: progress => message.cardsKept(progress)
            onEdited: (card, fields) => message.cardEdited(card, fields)
        }
    }

    Component {
        id: rewriteCard

        CardRewrite {
            offer: JSON.parse(message.text)
            progress: JSON.parse(message.progress || "{}")
            notation: message.notation
            onChosen: progress => message.rewriteChosen(progress)
        }
    }

    Component {
        id: examMark

        ExamMark {
            readonly property var noted: JSON.parse(message.progress || "{}")

            number: message.number
            result: message.kind
            concept: message.text
            star: !!noted.star
            lights: message.rises
            chatId: message.chatId
            subject: message.subject
            notation: message.notation
        }
    }

    Component {
        id: examSummary

        ExamSummary {
            result: JSON.parse(message.text)
            marks: message.marks
            exam: message.exam
            chatId: message.chatId
            notation: message.notation
            onWeakWanted: message.weakWanted()
            onAgainWanted: message.againWanted()
        }
    }

    Component {
        id: quietLine

        Text {
            wrapMode: Text.Wrap
            text: message.role === "switch" ? qsTr("Switched to %1").arg(Prose.isolated(message.text))
                                            : qsTr("Added %1 to this subject's folder.").arg(message.text.split("\n").map(name => Prose.isolated(name)).join(", "))
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }
    }

    Component {
        id: note

        ErrorNote {
            kind: message.kind
            agent: Agent.agents[message.agent]?.name ?? ""
            provider: message.agent
            resetsAt: message.resetsAt
            folder: message.folder
            onMoveWanted: message.folderWanted()
            onRetry: {
                if (message.kind === "signed_out" && message.agent === "api")
                    message.settingsWanted()
                else if (message.kind === "signed_out")
                    Agent.signIn(message.agent)
                else if (["no_claude", "no_codex", "no_agy"].includes(message.kind))
                    Agent.check(message.agent)
                else if (message.kind === "limit")
                    message.settingsWanted()
                else
                    message.retry()
            }
        }
    }

    ParallelAnimation {
        id: arrive

        NumberAnimation {
            target: shift
            property: "y"
            from: Theme.motion && message.card ? Theme.arriveRise : 0
            to: 0
            duration: Theme.arriveDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: Theme.spring
        }
        NumberAnimation {
            target: message
            property: "opacity"
            from: 0
            to: 1
            duration: message.role === "agent" ? 140 : Theme.motion && message.card ? Theme.arriveDuration : Theme.fadeDuration
            easing.type: message.role === "agent" ? Easing.Linear : Easing.Bezier
            easing.bezierCurve: Theme.ease
        }
    }

    Component.onCompleted: {
        if (!rises)
            return
        arrive.start()
        rose()
    }
}
