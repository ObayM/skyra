pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic

ListView {
    id: view

    property Chat chat
    property bool stick: true
    property bool pinning
    property Item anchor
    property real margin: Theme.sideGutter
    readonly property real anchorGap: 24
    readonly property real anchorEnd: anchor ? anchor.y - anchorGap + height - bottomMargin : 0
    readonly property real endY: contentEnd()
    readonly property bool atEnd: contentY >= endY - 48
    readonly property real columnWidth: Math.min(Theme.columnWidth, width - 2 * margin)

    signal exerciseFinished
    signal padWanted
    signal settingsWanted
    signal folderWanted
    signal nextWanted(int index)
    signal weakWanted(int index)
    signal againWanted(int index)
    signal rewriteChosen(int index, var progress)

    model: chat?.messages ?? null
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton
    topMargin: 8
    cacheBuffer: Math.max(0, height)
    currentIndex: -1
    keyNavigationEnabled: false

    function contentEnd() {
        return Math.max(originY - topMargin, originY + contentHeight + bottomMargin - height)
    }

    function pin() {
        pinning = true
        positionViewAtEnd()
        // endY still holds the old estimate here: the view signals its new origin and height later.
        contentY = contentEnd()
        pinning = false
    }

    function toEnd() {
        anchor = null
        rise.to = endY
        rise.restart()
    }

    function follow() {
        anchor = null
        stick = true
        Qt.callLater(pin)
    }

    function raise(index) {
        stick = false
        forceLayout()
        anchor = itemAtIndex(index)
        if (!anchor)
            return follow()
        rise.to = anchor.y - anchorGap
        rise.restart()
    }

    function answered() {
        for (let i = count - 2; i >= 0; i--) {
            if (chat.messages.get(i).role === "exercise")
                return i
        }
        return count - 1
    }

    onChatChanged: follow()
    onCountChanged: {
        const role = count ? chat.messages.get(count - 1).role : ""
        if (["learner", "check"].includes(role))
            Qt.callLater(raise, count - 1)
        else if (role === "result")
            Qt.callLater(raise, answered())
    }
    onContentYChanged: if (!pinning && !anchor) stick = contentY >= endY - 2
    onContentHeightChanged: if (stick) pin()
    onHeightChanged: if (stick) pin()

    ScrollBar.vertical: ScrollThumb {}

    NumberAnimation {
        id: rise

        target: view
        property: "contentY"
        duration: Theme.motion ? 400 : 0
        easing.type: Easing.Bezier
        easing.bezierCurve: Theme.glide
    }

    delegate: Message {
        id: message

        width: view.width
        heading: message.index === 0 && !view.chat?.exam && !view.chat?.review ? view.chat?.title ?? "" : ""
        inset: (view.width - view.columnWidth) / 2
        gap: {
            const next = view.chat?.messages.get(message.index + 1)?.role ?? ""
            return [message.role, next].some(role => role === "learner" || role === "check") ? Theme.turnGap : Theme.messageGap
        }
        rises: message.index >= (view.chat?.settled ?? 0)
        agent: view.chat?.provider ?? "claude"
        live: !!view.chat?.streaming && message.index === view.count - 1
        busy: view.chat?.busy ?? false
        chatId: view.chat?.chatId ?? ""
        subject: view.chat?.subject ?? ""
        folder: view.chat?.cwd ?? ""
        subjectName: view.chat?.subjectName ?? ""
        plan: view.chat?.plan ?? null
        exam: view.chat?.exam ?? null
        marks: view.chat?.marks ?? []
        notation: view.chat?.notation ?? ""
        onRose: view.chat.settled = Math.max(view.chat.settled, message.index + 1)
        onRetry: view.chat.retry()
        onPadWanted: view.padWanted()
        onSettingsWanted: view.settingsWanted()
        onFolderWanted: view.folderWanted()
        onNextWanted: view.nextWanted(message.index)
        onWeakWanted: view.weakWanted(message.index)
        onAgainWanted: view.againWanted(message.index)
        onRecorded: progress => view.chat.record(message.index, progress)
        onCardEdited: (card, fields) => view.chat.editCard(message.index, card, fields)
        onCardsKept: progress => view.chat.keepCards(message.index, progress)
        onSceneMoved: values => {
            if (message.index >= 0 && view.chat)
                view.chat.keepScene(message.index, values)
        }
        review: view.chat?.review ?? ""
        onRewriteChosen: progress => view.rewriteChosen(message.index, progress)
        onUnclear: (prompt, words) => view.chat.say(words, `<didnt_click>${prompt}</didnt_click>`)
        onFinished: result => {
            view.chat.report(result)
            view.exerciseFinished()
        }
    }

    footer: Item {
        id: waiting

        property bool long
        readonly property bool shown: !!view.chat && (view.chat.waiting || view.chat.reading > 0)
        readonly property real base: (shown ? thinking.height + Theme.messageGap : 0) + 16 - Theme.messageGap

        width: view.width

        Binding on height {
            value: view.anchor ? Math.max(waiting.base, view.anchorEnd - waiting.y) : waiting.base
            delayed: true
        }

        Timer {
            interval: 15000
            running: waiting.shown && !waiting.long
            onTriggered: waiting.long = true
        }

        Thinking {
            id: thinking

            anchors.left: parent.left
            anchors.leftMargin: (view.width - view.columnWidth) / 2
            visible: waiting.shown
            label: view.chat?.reading ? qsTr("Reading page %1").arg(view.chat.reading) : view.chat?.checking ? qsTr("Reading your pad")
                 : waiting.long ? qsTr("Still thinking. This one is taking a little longer.") : qsTr("Skyra is thinking")
        }

        onShownChanged: {
            long = false
            if (shown)
                thinkingArrive.start()
        }

        SequentialAnimation {
            id: thinkingArrive

            PropertyAction {
                target: thinking
                property: "opacity"
                value: 0
            }
            PauseAnimation {
                duration: 400
            }
            NumberAnimation {
                target: thinking
                property: "opacity"
                from: 0
                to: 1
                duration: Theme.fadeDuration
                easing.type: Easing.Bezier
                easing.bezierCurve: Theme.ease
            }
        }
    }
}
