pragma ComponentBehavior: Bound

import QtQuick
import Limn
import "answers.mjs" as Answers

Item {
    id: card

    property var pose: ({})
    property var progress: ({})
    property string chatId
    property string subject
    property var plan: null
    property string notation
    property bool exam
    property bool starless
    property bool busy
    property bool flying
    property bool settled

    signal recorded(var progress)
    signal finished(string result)
    signal unclear(string words)

    readonly property var exercise: pose.exercise
    readonly property bool guess: !!pose.guess
    readonly property bool recall: !!pose.recall
    readonly property bool probe: !!pose.probe
    readonly property bool worked: exercise.kind === "worked"
    readonly property bool example: worked && Answers.isExample(exercise)
    readonly property bool quiz: exercise.kind === "quiz"
    readonly property bool numeric: exercise.kind === "numeric"
    readonly property bool placing: !quiz && !numeric
    readonly property bool tapping: exercise.kind === "hotspot"
    readonly property bool reaching: exercise.kind === "reach"
    readonly property bool stepping: exercise.kind === "moves" || (worked && !example) || (tapping && !!exercise.path)
    readonly property var tries: progress.tries ?? []
    readonly property string outcome: progress.outcome ?? ""
    readonly property bool done: outcome !== ""
    readonly property int misses: stepping ? Answers.wrongPicks(exercise, draft) : tries.filter(given => !isRight(given)).length
    readonly property int allowed: exam ? 1 : quiz ? Math.min(2, exercise.options.length - 1) : 3
    readonly property int hintsSeen: progress.hints ?? 0
    readonly property var draft: progress.draft ?? Answers.emptyPlacement(exercise)
    readonly property bool revealed: placing && done && outcome !== "right" && outcome !== "with_misses"
    readonly property var shown: revealed ? Answers.solution(exercise) : draft
    readonly property var marks: placing && !done && tries.length > 0 && JSON.stringify(draft) === JSON.stringify(tries[tries.length - 1]) ? Answers.misplaced(exercise, draft) : []
    readonly property bool rtl: {
        const lead = text => (text.match(/[؀-ۿ]+/g) ?? []).length - (text.match(/[A-Za-z]+/g) ?? []).length
        const words = exercise.prompt.replace(/\$[^$]*\$/g, "")
        return (lead(words.replace(/\*\*[^*]+\*\*|\*[^*]+\*|`[^`]*`/g, " ")) || lead(words)) > 0
    }
    readonly property Item figure: sceneLoader.item
    readonly property var note: outcome === "right" ? null : progress.note ?? null
    readonly property string feedback: outcome === "right" ? "right" : noteWording(note)
    readonly property string heading: recall ? qsTr("From an earlier lesson") : exam ? (pose.number && pose.total ? Exam.question(pose.number, pose.total) : qsTr("Question"))
                                    : example ? qsTr("Worked example") : probe ? qsTr("Quick check")
                                    : pose.number && pose.total ? qsTr("Exercise %1 of %2").arg(pose.number).arg(pose.total) : qsTr("Exercise")
    readonly property string rightLine: {
        if (placing)
            return progress.star ? qsTr("Right. That one is yours now") : progress.held ? qsTr("Right. You still know this one") : qsTr("Right.")
        const given = tries[tries.length - 1] ?? ""
        const printed = quiz ? given : given.replace(/(^|[\s(,=])-(?=[\d.])/g, "$1\u2212")
        const shown = quiz || !exercise.unit || given.endsWith(exercise.unit) ? printed : `${printed} ${exercise.unit}`
        const isolated = `\u2068${shown}\u2069`
        return (progress.star ? qsTr("Right, %1. That one is yours now") : progress.held ? qsTr("Right, %1. You still know this one") : qsTr("Right, %1.")).arg(isolated)
    }

    implicitHeight: column.implicitHeight

    function isRight(given) {
        if (placing)
            return Answers.placedRight(exercise, given)
        return quiz ? given === exercise.options[exercise.correct].text : Answers.checkNumber(given, exercise).verdict === "right"
    }

    function why(given) {
        if (placing)
            return placedWhy(given)
        return quiz ? exercise.options.find(option => option.text === given)?.why ?? "" : Answers.checkNumber(given, exercise).why
    }

    function placedWhy(given) {
        const whys = Answers.placedWhys(exercise, given).join(" ")
        if (exercise.kind === "mark" && exercise.right.length > 1) {
            const found = given.filter(unit => exercise.right.includes(unit)).length
            return [qsTr("%1 of %2 found.").arg(found).arg(exercise.right.length), whys].filter(Boolean).join(" ")
        }
        if (exercise.kind === "place") {
            const right = Answers.misplaced(exercise, given).filter(off => !off).length
            return [qsTr("%1 of %2 names are right.").arg(right).arg(given.length), whys].filter(Boolean).join(" ")
        }
        if (exercise.kind !== "table" || given.length < 2)
            return whys
        const right = Answers.misplaced(exercise, given).filter(off => !off).length
        return [qsTr("%1 of %2 blanks are right.").arg(right).arg(given.length), whys].filter(Boolean).join(" ")
    }

    function record(next) {
        progress = next
        recorded(next)
    }

    function report(next) {
        if (example) {
            finished(`<exercise_result>${JSON.stringify({ skill: exercise.skill, result: next.outcome, worked: "example" })}</exercise_result>`)
            return
        }
        const marked = exercise.correct !== undefined
        const body = guess ? Object.assign({ guess: next.tries[0] }, marked ? { matches_your_answer: isRight(next.tries[0]) } : {})
                           : Object.assign({ skill: exercise.skill, result: next.outcome, answers: placing ? (next.tries ?? []).map(given => Answers.describePlacement(exercise, given, pose.scene)) : next.tries, hints_seen: next.hints ?? 0 },
                                           recall ? { recall: true } : probe ? { probe: true } : worked ? { worked: "blanks" } : next.outcome === "right" ? { new_star: next.star } : {},
                                           next.star && Sky.inPlan(plan, exercise.skill) && Sky.complete(chatId, plan) ? { plan_complete: true } : {})
        finished(`<exercise_result>${JSON.stringify(body)}</exercise_result>`)
    }

    function missNote(given, missed, last) {
        const opening = missed === 1 ? qsTr("Not yet.") : qsTr("Still not quite.")
        const firstReason = reaching ? qsTr("Look at the scene again.") : placing ? qsTr("Look again at the marked ones.") : qsTr("Check each step again.")
        const reason = why(given) || (last ? "" : missed === 1 ? firstReason : qsTr("Try a hint, or show the answer."))
        return reason ? `${opening} ${reason}` : opening
    }

    function noteWording(shown) {
        if (!shown)
            return ""
        if (shown.text !== undefined)
            return shown.text
        if (shown.finished)
            return qsTr("You got there. Next time, try it with no wrong turns.")
        if (shown.miss)
            return exercise.miss || qsTr("Not yet.")
        if (shown.tone === "wrong")
            return missNote(shown.given, shown.missed, shown.last)
        if (shown.hint !== undefined)
            return shown.hint < exercise.hints.length ? exercise.hints[shown.hint] : qsTr("No hints left for this exercise.")
        return unfinishedWording()
    }

    function unfinishedWording() {
        switch (exercise.kind) {
        case "match":
            return qsTr("Match each one first.")
        case "order":
            return qsTr("Fill every place in the list first.")
        case "sort":
            return qsTr("Sort each one first.")
        case "build":
            return qsTr("Fill every blank first.")
        case "table":
            return qsTr("Write a number in every blank first.")
        case "hotspot":
            return qsTr("Tap a spot above first.")
        case "place":
            return qsTr("Put a name on every spot first.")
        case "mark":
            return exercise.by === "line" ? qsTr("Tap a line first.") : qsTr("Tap at least one word first.")
        case "reach":
            return qsTr("Change the scene first.")
        }
        return qsTr("Write a number first.")
    }

    function answer(given) {
        if (done)
            return
        const planned = guess || recall ? "" : Sky.inPlan(plan, exercise.skill)
        const next = Object.assign({}, progress, { tries: tries.concat([given]) })
        if (guess) {
            next.outcome = "picked"
        } else if (isRight(given)) {
            next.outcome = "right"
            if (recall)
                next.held = !misses && !hintsSeen
            next.star = !starless && !recall && !probe && !worked && (planned ? !Sky.earned(chatId, planned) : !Sky.has(exercise.skill))
        } else if (stepping) {
            next.outcome = "with_misses"
            next.note = { tone: "plain", finished: true }
        } else {
            const missed = misses + 1
            next.outcome = missed >= allowed ? "out_of_tries" : ""
            next.note = { tone: "wrong", given, missed, last: missed >= allowed }
        }
        record(next)
        if (next.star) {
            flying = true
            column.forceLayout()
            Sky.light(planned || exercise.skill, chatId, subject, learnedStar)
        }
        if (next.held)
            Sky.hold(exercise.skill, subject)
        if (next.outcome)
            report(next)
    }

    function place(value) {
        if (stepping && Answers.placementDone(exercise, value)) {
            record(Object.assign({}, progress, { draft: value, note: null }))
            answer(value)
            return
        }
        const missed = !!exercise.path && Answers.tracePath(exercise.path, value).lastMissed
        record(Object.assign({}, progress, { draft: value }, exercise.path ? { note: missed ? { tone: "wrong", miss: true } : null } : {}))
    }

    function nextStep() {
        if (Answers.placementDone(exercise, draft)) {
            const next = Object.assign({}, progress, { outcome: "read" })
            record(next)
            report(next)
        } else {
            place(Answers.workedStep(exercise, draft))
        }
    }

    function tap(at) {
        place(exercise.path ? draft.concat([[at.x, at.y]]) : [at.x, at.y])
    }

    function check() {
        if (reaching) {
            const values = Answers.reachValues(figure.scene.values())
            if (JSON.stringify(values) === JSON.stringify(Answers.reachValues(figure.initial)))
                record(Object.assign({}, progress, { note: { tone: "plain" } }))
            else
                answer(values)
            return
        }
        if (placing) {
            if (Answers.placementDone(exercise, draft))
                answer(draft)
            else
                record(Object.assign({}, progress, { note: { tone: "plain" } }))
            return
        }
        const typed = field.text.trim()
        if (Answers.checkNumber(typed, exercise).verdict === "unreadable")
            record(Object.assign({}, progress, { note: { tone: "plain" } }))
        else
            answer(typed)
    }

    function hint() {
        const left = hintsSeen < exercise.hints.length
        record(Object.assign({}, progress, {
            hints: hintsSeen + (left ? 1 : 0),
            note: { tone: "plain", hint: left ? hintsSeen : exercise.hints.length }
        }))
    }

    function reveal() {
        const next = Object.assign({}, progress, { outcome: "asked_for_answer", note: null })
        record(next)
        report(next)
    }

    function toneOf(index) {
        const text = exercise.options[index].text
        if (tries.includes(text))
            return guess || index === exercise.correct ? "chosen" : "wrong"
        if (!guess && done && index === exercise.correct)
            return "answer"
        return ""
    }

    component Unclear: Button {
        visible: !card.done && !card.exam && !card.recall
        enabled: !card.busy
        opacity: card.busy ? 0 : 1
        kind: "ghost"
        label: qsTr("It didn't click")
        onClicked: card.unclear(label)

        Behavior on opacity {
            NumberAnimation {
                duration: Theme.fadeDuration
            }
        }
    }

    onFeedbackChanged: if (settled && feedback) arrive.restart()
    Component.onCompleted: settled = true

    Connections {
        target: Sky

        function onLanded(skill) {
            if (card.flying && Sky.key(skill) === Sky.key(card.exercise.skill))
                card.flying = false
        }
    }

    Rectangle {
        visible: !card.guess
        anchors.fill: parent
        radius: Theme.radiusCard
        color: Theme.surface
        border.color: Theme.surfaceLine
    }

    Column {
        id: column

        x: card.guess ? 0 : 16
        width: parent.width - 2 * x
        topPadding: card.guess ? 0 : 12
        bottomPadding: card.guess ? 0 : 16
        spacing: card.guess ? Theme.messageGap : 14

        Item {
            visible: !card.guess
            width: parent.width
            height: 22

            Text {
                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                text: card.heading
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Text {
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                width: Math.min(implicitWidth, parent.width * 0.6)
                visible: !card.recall || card.done
                text: card.exercise.skill ?? ""
                elide: Text.ElideRight
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }
        }

        ProseText {
            width: parent.width
            markdown: card.exercise.prompt
            notation: card.notation
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            font.letterSpacing: Theme.tracking
            lineHeight: Theme.bodyLineHeight
            paragraphGap: Theme.paragraphGap
        }

        Loader {
            id: sceneLoader

            active: !!card.pose.scene
            visible: active
            width: parent.width

            sourceComponent: SceneView {
                id: figure

                property var initial: null
                readonly property var moved: {
                    if (!initial)
                        return null
                    if (card.exercise.kind === "moves")
                        return Answers.movesSceneSet(card.exercise, card.shown, initial)
                    if (card.reaching && (card.revealed || card.tries.length))
                        return Answers.sceneValues(card.revealed ? card.shown : card.tries[card.tries.length - 1])
                    return null
                }

                json: JSON.stringify(card.pose.scene)
                notation: card.notation
                imageFolder: ChatStore.figures
                unsupportedText: qsTr("Skyra cannot draw this scene yet. Continue in words.")
                tappable: card.tapping && !card.done
                onTapped: at => card.tap(at)
                onMovedChanged: if (moved) scene.restore(moved)
                Component.onCompleted: initial = scene.values()

                Item {
                    parent: figure.plot
                    anchors.fill: parent
                    visible: card.tapping
                    z: 1e6

                    Rectangle {
                        readonly property var target: card.exercise.target ?? {}
                        readonly property point low: {
                            figure.scene.height
                            return figure.scene.toPixel(target.x - (target.r ?? 0), target.y - (target.r ?? 0))
                        }
                        readonly property point high: {
                            figure.scene.height
                            return figure.scene.toPixel(target.x + (target.r ?? target.w), target.y + (target.r ?? target.h))
                        }

                        visible: card.revealed && !card.exercise.path
                        x: low.x
                        y: high.y
                        width: high.x - low.x
                        height: low.y - high.y
                        radius: target.kind === "circle" ? width / 2 : 6
                        color: "transparent"
                        border.width: 2
                        border.color: Theme.text
                    }

                    Rectangle {
                        readonly property point at: {
                            figure.scene.height
                            return card.draft.length === 2 && !card.exercise.path ? figure.scene.toPixel(card.draft[0], card.draft[1]) : Qt.point(-100, -100)
                        }
                        readonly property color tone: card.marks[0] || (card.done && card.outcome !== "right") ? Theme.softRed
                                                    : card.done ? Theme.text : Theme.blueLight

                        visible: card.draft.length === 2 && !card.exercise.path
                        x: at.x - width / 2
                        y: at.y - height / 2
                        width: 22
                        height: 22
                        radius: 11
                        color: "transparent"
                        border.width: 2
                        border.color: tone

                        Rectangle {
                            anchors.centerIn: parent
                            width: 6
                            height: 6
                            radius: 3
                            color: parent.tone
                        }
                    }

                    Repeater {
                        model: card.exercise.path ?? []

                        delegate: Rectangle {
                            id: part

                            required property var modelData
                            required property int index

                            readonly property point low: {
                                figure.scene.height
                                return figure.scene.toPixel(modelData.x, modelData.y)
                            }
                            readonly property point high: {
                                figure.scene.height
                                return figure.scene.toPixel(modelData.x + modelData.w, modelData.y + modelData.h)
                            }

                            visible: index < Answers.tracePath(card.exercise.path, card.shown).reached
                            x: low.x
                            y: high.y
                            width: high.x - low.x
                            height: low.y - high.y
                            radius: 6
                            color: Qt.rgba(0.353, 0.569, 1, 0.16)
                            border.width: card.revealed ? 2 : 1
                            border.color: card.revealed ? Theme.text : Theme.blueLight

                            Rectangle {
                                x: -6
                                y: -6
                                width: 18
                                height: 18
                                radius: 9
                                color: card.revealed ? Theme.text : Theme.blueLight

                                Text {
                                    anchors.centerIn: parent
                                    text: part.index + 1
                                    color: Theme.night
                                    font.pixelSize: 11
                                    font.weight: Font.DemiBold
                                    font.features: Theme.numbers
                                }
                            }
                        }
                    }
                }
            }
        }

        Loader {
            active: card.placing && !card.tapping && !card.reaching
            visible: active && height > 0
            width: parent.width
            LayoutMirroring.enabled: card.rtl
            LayoutMirroring.childrenInherit: true
            Component.onCompleted: {
                if (active)
                    setSource(Qt.resolvedUrl(`${card.exercise.kind[0].toUpperCase()}${card.exercise.kind.slice(1)}Board.qml`), { card })
            }
        }

        Flow {
            visible: card.quiz
            width: parent.width
            spacing: Theme.chipGap
            layoutDirection: card.rtl ? Qt.RightToLeft : Qt.LeftToRight
            LayoutMirroring.enabled: false
            LayoutMirroring.childrenInherit: true

            Repeater {
                model: card.quiz ? card.exercise.options : []

                delegate: Chip {
                    required property var modelData
                    required property int index

                    text: modelData.text
                    notation: card.notation
                    tone: card.toneOf(index)
                    maxWidth: column.width
                    enabled: !card.done && tone === ""
                    opacity: card.done && tone === "" ? 0.55 : 1
                    onClicked: card.answer(modelData.text)
                }
            }
        }

        Flow {
            visible: !card.quiz && !((card.stepping || card.example) && card.done)
            x: card.stepping ? (card.rtl ? 18 : -18) : 0
            width: parent.width
            spacing: 10
            layoutDirection: card.rtl ? Qt.RightToLeft : Qt.LeftToRight
            LayoutMirroring.enabled: false
            LayoutMirroring.childrenInherit: true

            Rectangle {
                visible: card.numeric
                width: 110
                height: check.height
                radius: Theme.radiusButton
                color: Theme.surface
                border.color: field.activeFocus && !card.done ? Theme.blueLight : Theme.inputLine

                Behavior on border.color {
                    ColorAnimation {
                        duration: Theme.hoverDuration
                    }
                }

                TextInput {
                    id: field

                    anchors.fill: parent
                    leftPadding: 14
                    rightPadding: 14
                    verticalAlignment: TextInput.AlignVCenter
                    horizontalAlignment: TextInput.AlignRight
                    readOnly: card.done
                    clip: true
                    text: card.numeric ? card.tries[card.tries.length - 1] ?? "" : ""
                    color: card.note?.tone === "wrong" && text === card.tries[card.tries.length - 1] ? Theme.softRed : Theme.text
                    selectionColor: Theme.selection
                    selectedTextColor: Theme.text
                    font.pixelSize: Theme.sizeBody
                    font.features: Theme.numbers
                    Accessible.name: card.exercise.unit ? qsTr("Your answer in %1").arg(card.exercise.unit) : qsTr("Your answer")
                    onAccepted: card.check()

                    Text {
                        visible: !field.text && !field.preeditText
                        anchors.right: parent.right
                        anchors.rightMargin: 14
                        anchors.verticalCenter: parent.verticalCenter
                        text: "0"
                        color: Theme.faintText
                        font: field.font
                    }
                }
            }

            Text {
                visible: !!card.exercise.unit
                height: check.height
                verticalAlignment: Text.AlignVCenter
                text: card.exercise.unit ?? ""
                color: Theme.secondText
                font.pixelSize: Theme.sizeBody
            }

            Button {
                id: check

                visible: !card.done && !card.stepping && !card.example
                label: qsTr("Check")
                onClicked: card.check()
            }

            Button {
                visible: card.example && !card.done
                label: Answers.placementDone(card.exercise, card.draft) ? qsTr("Got it, my turn") : qsTr("Next step")
                activeFocusOnTab: true
                onClicked: card.nextStep()
            }

            Button {
                visible: !card.done && !card.exam && card.exercise.hints.length > 0
                kind: "ghost"
                label: qsTr("Hint")
                onClicked: card.hint()
            }

            Button {
                visible: !card.done && card.misses > 0
                kind: "ghost"
                label: qsTr("Show answer")
                onClicked: card.reveal()
            }

            Unclear {}
        }

        Row {
            visible: card.quiz && !card.done && !card.exam && (!card.recall || card.exercise.hints.length > 0 || card.misses > 0)
            anchors.left: parent.left
            anchors.leftMargin: -18

            Button {
                visible: !card.guess && card.exercise.hints.length > 0
                kind: "ghost"
                label: qsTr("Hint")
                onClicked: card.hint()
            }

            Button {
                visible: card.misses > 0
                kind: "ghost"
                label: qsTr("Show answer")
                onClicked: card.reveal()
            }

            Unclear {}
        }

        Item {
            id: feedbackSlot

            visible: card.feedback !== ""
            width: parent.width
            height: card.outcome === "right" ? learned.height : noteBox.height

            transform: Translate {
                id: rise
            }

            Rectangle {
                id: noteBox

                visible: card.outcome !== "right"
                width: parent.width
                height: noteText.implicitHeight + 20
                radius: Theme.radiusNote
                color: card.note?.tone === "wrong" ? Theme.softRedFill : Theme.raised

                LimnMathText {
                    id: noteText

                    x: 14
                    y: 10
                    width: parent.width - 28
                    text: card.feedback
                    notation: card.notation
                    color: card.note?.tone === "wrong" ? Theme.softRed : Theme.text
                    font.pixelSize: Theme.sizeNote
                    lineHeight: 1.55
                }
            }

            Row {
                id: learned

                readonly property real firstLine: rightText.font.pixelSize * rightText.lineHeight

                anchors.left: parent.left
                width: parent.width
                visible: card.outcome === "right"
                spacing: 8

                Star {
                    id: learnedStar

                    visible: !!card.progress.star || !!card.progress.held
                    opacity: card.flying ? 0 : 1
                    y: (learned.firstLine - size) / 2
                    size: 16
                    color: Theme.gold
                }

                Icon {
                    visible: !learnedStar.visible
                    y: (learned.firstLine - size) / 2
                    size: 16
                    color: Theme.gold
                    path: "M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z"
                }

                LimnMathText {
                    id: rightText

                    width: learned.width - 16 - learned.spacing
                    text: card.rightLine
                    notation: card.notation
                    color: Theme.gold
                    font.pixelSize: Theme.sizeSecond
                }
            }

            ParallelAnimation {
                id: arrive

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
                    target: feedbackSlot
                    property: "opacity"
                    from: 0
                    to: 1
                    duration: Theme.motion ? Theme.arriveDuration : Theme.fadeDuration
                    easing.type: Easing.Bezier
                    easing.bezierCurve: Theme.ease
                }
            }
        }
    }
}
