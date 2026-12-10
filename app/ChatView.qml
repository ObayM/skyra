pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic

Flickable {
    id: view

    property Chat chat
    property bool stick: true
    property bool pinning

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
    onContentYChanged: if (!pinning) stick = contentY >= contentHeight - height - 2
    onContentHeightChanged: if (stick) pin()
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
                onRetry: view.chat.retry()
            }
        }

        Item {
            visible: !!view.chat && (view.chat.waiting || view.chat.reading > 0)
            width: column.width
            height: thinking.height

            Thinking {
                id: thinking

                label: view.chat?.reading ? `Reading page ${view.chat.reading}` : "Skyra is thinking"

                transform: Translate {
                    id: thinkingShift
                }
            }

            onVisibleChanged: if (visible) thinkingArrive.start()

            NumberAnimation {
                id: thinkingArrive

                target: thinkingShift
                property: "y"
                from: Theme.arriveRise
                to: 0
                duration: Theme.arriveDuration
                easing.type: Easing.Bezier
                easing.bezierCurve: Theme.spring
            }
        }
    }
}
