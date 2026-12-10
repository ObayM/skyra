pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic

ListView {
    id: view

    property Chat chat
    property bool stick: true
    property bool pinning
    readonly property real columnWidth: Math.min(Theme.columnWidth, width - 2 * Theme.sideGutter)

    signal exerciseFinished
    signal padWanted
    signal settingsWanted

    model: chat?.messages ?? null
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton
    topMargin: 8
    cacheBuffer: Math.max(0, height)
    currentIndex: -1
    keyNavigationEnabled: false

    function pin() {
        pinning = true
        positionViewAtEnd()
        contentY = Math.max(originY - topMargin, originY + contentHeight + bottomMargin - height)
        pinning = false
    }

    function follow() {
        stick = true
        Qt.callLater(pin)
    }

    onChatChanged: follow()
    onCountChanged: if (count && ["learner", "check"].includes(chat.messages.get(count - 1).role)) follow()
    onContentYChanged: if (!pinning) stick = contentY + height >= originY + contentHeight - 2
    onContentHeightChanged: if (stick) pin()
    onHeightChanged: if (stick) pin()

    ScrollBar.vertical: ScrollThumb {}

    delegate: Message {
        id: message

        width: view.width
        inset: (view.width - view.columnWidth) / 2
        gap: Theme.messageGap
        rises: message.index >= (view.chat?.settled ?? 0)
        freeStudy: !view.chat?.book
        agent: view.chat?.provider ?? "claude"
        live: !!view.chat?.streaming && message.index === view.count - 1
        constellation: view.chat?.constellation ?? ""
        chatId: view.chat?.chatId ?? ""
        onRose: view.chat.settled = Math.max(view.chat.settled, message.index + 1)
        onRetry: view.chat.retry()
        onPadWanted: view.padWanted()
        onSettingsWanted: view.settingsWanted()
        onRecorded: progress => view.chat.record(message.index, progress)
        onSceneMoved: values => view.chat.keepScene(message.index, values)
        onFinished: result => {
            view.chat.report(result)
            view.exerciseFinished()
        }
    }

    footer: Item {
        id: waiting

        property bool long
        readonly property bool shown: !!view.chat && (view.chat.waiting || view.chat.reading > 0)

        width: view.width
        height: (shown ? thinking.height + Theme.messageGap : 0) + 16 - Theme.messageGap

        Timer {
            interval: 15000
            running: waiting.shown && !waiting.long
            onTriggered: waiting.long = true
        }

        Thinking {
            id: thinking

            x: (view.width - view.columnWidth) / 2
            visible: waiting.shown
            label: view.chat?.reading ? `Reading page ${view.chat.reading}` : view.chat?.checking ? "Reading your pad"
                 : waiting.long ? "Still thinking. This one is taking a little longer." : "Skyra is thinking"

            transform: Translate {
                id: thinkingShift
            }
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
                duration: 300
            }
            ParallelAnimation {
                NumberAnimation {
                    target: thinkingShift
                    property: "y"
                    from: Theme.motion ? Theme.arriveRise : 0
                    to: 0
                    duration: Theme.arriveDuration
                    easing.type: Easing.Bezier
                    easing.bezierCurve: Theme.spring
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
}
