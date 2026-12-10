pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic

Flickable {
    id: view

    property Chat chat
    property bool stick: true
    property bool pinning
    property real knownHeight

    signal exerciseFinished
    signal padWanted
    signal settingsWanted

    contentHeight: column.height + 36
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    function pin() {
        pinning = true
        contentY = Math.max(0, contentHeight - height)
        pinning = false
    }

    function follow() {
        stick = true
        Qt.callLater(pin)
    }

    onChatChanged: follow()
    onContentYChanged: if (!pinning) stick = contentY >= knownHeight - height - 2
    onContentHeightChanged: {
        if (stick)
            pin()
        knownHeight = contentHeight
    }
    onHeightChanged: if (stick) pin()

    ScrollBar.vertical: ScrollThumb {}

    Column {
        id: column

        x: (view.width - width) / 2
        y: 8
        width: Math.min(Theme.columnWidth, view.width - 2 * Theme.sideGutter)
        spacing: Theme.messageGap

        Repeater {
            model: view.chat?.messages ?? null

            delegate: Message {
                id: message

                width: column.width
                rises: message.index >= view.chat.settled
                freeStudy: !view.chat.book
                live: view.chat.streaming && message.index === view.chat.messages.count - 1
                constellation: view.chat.constellation
                chatId: view.chat.chatId
                onRetry: view.chat.retry()
                onPadWanted: view.padWanted()
                onSettingsWanted: view.settingsWanted()
                onRecorded: progress => view.chat.record(message.index, progress)
                onFinished: result => {
                    view.chat.report(result)
                    view.exerciseFinished()
                }
            }
        }

        Item {
            id: waiting

            property bool long

            visible: !!view.chat && (view.chat.waiting || view.chat.reading > 0)
            width: column.width
            height: thinking.height

            Timer {
                interval: 15000
                running: waiting.visible && !waiting.long
                onTriggered: waiting.long = true
            }

            Thinking {
                id: thinking

                label: view.chat?.reading ? `Reading page ${view.chat.reading}` : view.chat?.checking ? "Reading your pad"
                     : waiting.long ? "Still thinking. This one is taking a little longer." : "Skyra is thinking"

                transform: Translate {
                    id: thinkingShift
                }
            }

            onVisibleChanged: {
                long = false
                if (visible)
                    thinkingArrive.start()
            }

            NumberAnimation {
                id: thinkingArrive

                target: thinkingShift
                property: "y"
                from: Theme.motion ? Theme.arriveRise : 0
                to: 0
                duration: Theme.arriveDuration
                easing.type: Easing.Bezier
                easing.bezierCurve: Theme.spring
            }
        }
    }
}
