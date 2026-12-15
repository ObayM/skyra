import QtQuick
import QtQuick.Controls.Basic as Controls
import QtQuick.Effects

Item {
    id: composer

    required property Library library
    property Chat chat
    property string placeholder
    property bool busy
    property string blocked
    property string fixLabel
    property alias text: input.text

    signal submitted(string text)
    signal steered(string text)
    signal queued(string text)
    signal stopped
    signal fixed

    property bool ctrlHeld
    readonly property real lineHeight: input.implicitHeight / Math.max(1, input.lineCount)
    readonly property bool picking: chip.picking || subjectChip.picking
    readonly property real boxHeight: box.height
    readonly property bool typed: input.text.trim() !== ""
    readonly property bool queueing: !(chat?.canSteer ?? true) || ctrlHeld
    readonly property var held: [...(chat?.steering ?? []).map(s => ({ text: s.text, steer: true, index: -1 })), ...(chat?.queued ?? []).map((text, index) => ({ text, steer: false, index }))]
    readonly property string steerIcon: "M232.49,112.49l-48,48a12,12,0,0,1-17-17L195,116H128a84.09,84.09,0,0,0-84,84,12,12,0,0,1-24,0A108.12,108.12,0,0,1,128,92h67L167.51,64.48a12,12,0,0,1,17-17l48,48A12,12,0,0,1,232.49,112.49Z"
    readonly property string queueIcon: "M28,64A12,12,0,0,1,40,52H216a12,12,0,0,1,0,24H40A12,12,0,0,1,28,64Zm12,76H216a12,12,0,0,0,0-24H40a12,12,0,0,0,0,24Zm104,40H40a12,12,0,0,0,0,24H144a12,12,0,0,0,0-24Zm88,0H220V168a12,12,0,0,0-24,0v12H184a12,12,0,0,0,0,24h12v12a12,12,0,0,0,24,0V204h12a12,12,0,0,0,0-24Z"

    implicitHeight: box.height + 20

    onChatChanged: restore()

    Connections {
        target: composer.chat

        function onDraftChanged() {
            composer.restore()
        }
    }

    function restore() {
        const draft = chat?.draft ?? ""
        if (!draft)
            return
        chat.draft = ""
        input.text = typed ? `${draft}\n\n${input.text}` : draft
        input.cursorPosition = input.length
    }

    function focusInput() {
        input.forceActiveFocus()
    }

    function take() {
        const text = input.text.trim()
        input.clear()
        return text
    }

    function submit(toQueue) {
        if (!typed || (blocked && !busy))
            return
        if (!busy)
            submitted(take())
        else if (toQueue || queueing)
            queued(take())
        else
            steered(take())
    }

    RectangularShadow {
        anchors.fill: box
        offset.y: 2
        blur: 44
        spread: 4
        radius: box.radius
        color: Qt.rgba(0, 0, 0, 0.95)
    }

    Rectangle {
        id: box

        x: Theme.sideGutter
        width: parent.width - 2 * Theme.sideGutter
        height: field.height + 82 + strip.room
        radius: Theme.radiusComposer
        color: Theme.surface
        border.color: input.activeFocus ? Theme.surfaceInputLineHover : Theme.surfaceInputLine

        Behavior on border.color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }

        EdgeLight {
            inset: box.radius
        }

        MouseArea {
            anchors.fill: parent
            cursorShape: Qt.IBeamCursor
            onClicked: input.forceActiveFocus()
        }

        Column {
            id: strip

            readonly property real room: visible ? height + 4 : 0

            visible: composer.held.length > 0
            x: 10
            y: 10
            width: box.width - 20

            Repeater {
                model: composer.held

                delegate: Item {
                    id: heldRow

                    required property var modelData

                    width: strip.width
                    height: 28

                    Icon {
                        id: heldIcon

                        anchors.left: parent.left
                        anchors.leftMargin: 8
                        anchors.verticalCenter: parent.verticalCenter
                        size: 14
                        color: Theme.faintText
                        path: heldRow.modelData.steer ? composer.steerIcon : composer.queueIcon
                        directional: true
                    }

                    Text {
                        anchors.left: heldIcon.right
                        anchors.leftMargin: 10
                        anchors.right: heldState.left
                        anchors.rightMargin: 12
                        anchors.verticalCenter: parent.verticalCenter
                        text: heldRow.modelData.text.replace(/\s+/g, " ")
                        horizontalAlignment: Text.AlignLeft
                        elide: Text.ElideRight
                        maximumLineCount: 1
                        color: Theme.secondText
                        font.pixelSize: Theme.sizeSecond
                    }

                    Text {
                        id: heldState

                        anchors.right: unqueue.visible ? unqueue.left : parent.right
                        anchors.rightMargin: unqueue.visible ? 4 : 8
                        anchors.verticalCenter: parent.verticalCenter
                        text: heldRow.modelData.steer ? qsTr("Waiting to steer") : qsTr("Queued")
                        color: Theme.faintText
                        font.pixelSize: Theme.sizeSmall
                    }

                    Pressable {
                        id: unqueue

                        visible: !heldRow.modelData.steer
                        anchors.right: parent.right
                        anchors.verticalCenter: parent.verticalCenter
                        width: 24
                        height: 24
                        Accessible.role: Accessible.Button
                        Accessible.name: qsTr("Remove from queue")
                        onClicked: composer.chat.unqueue(heldRow.modelData.index)

                        Rectangle {
                            anchors.fill: parent
                            radius: Theme.radiusRow - 2
                            color: unqueue.containsMouse ? Theme.selected : "transparent"
                        }

                        Icon {
                            anchors.centerIn: parent
                            size: 14
                            color: unqueue.containsMouse ? Theme.text : Theme.faintText
                            path: "M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"
                        }
                    }
                }
            }
        }

        Flickable {
            id: field

            anchors.left: parent.left
            anchors.leftMargin: 18
            anchors.right: parent.right
            anchors.rightMargin: 14
            y: 19 + strip.room
            height: Math.min(input.implicitHeight, 6 * composer.lineHeight)
            contentHeight: input.implicitHeight
            clip: true
            boundsBehavior: Flickable.StopAtBounds
            acceptedButtons: Qt.NoButton

            function reveal(rect) {
                if (rect.y < contentY)
                    contentY = rect.y
                else if (rect.y + rect.height > contentY + height)
                    contentY = rect.y + rect.height - height
            }

            Controls.ScrollBar.vertical: ScrollThumb {
                thickness: 4
            }

            TextEdit {
                id: input

                width: field.width - 4
                horizontalAlignment: (text ? /^[^A-Za-z؀-ۿ]*[؀-ۿ]/.test(text) : Language.rightToLeft) ? TextEdit.AlignRight : TextEdit.AlignLeft
                LayoutMirroring.enabled: false
                LayoutMirroring.childrenInherit: true
                wrapMode: TextEdit.Wrap
                textFormat: TextEdit.PlainText
                color: Theme.text
                font.pixelSize: Theme.sizeBody
                font.letterSpacing: Theme.tracking
                selectionColor: Theme.selection
                selectedTextColor: Theme.text
                onCursorRectangleChanged: field.reveal(cursorRectangle)

                Keys.onPressed: event => {
                    composer.ctrlHeld = (event.modifiers & Qt.ControlModifier) !== 0
                    if (event.key !== Qt.Key_Return && event.key !== Qt.Key_Enter)
                        return
                    if (event.modifiers & Qt.ShiftModifier)
                        return
                    event.accepted = true
                    composer.submit((event.modifiers & Qt.ControlModifier) !== 0)
                }
                Keys.onReleased: event => composer.ctrlHeld = (event.modifiers & Qt.ControlModifier) !== 0 && event.key !== Qt.Key_Control
                onActiveFocusChanged: composer.ctrlHeld = false

                Text {
                    visible: !input.text && !input.preeditText
                    width: parent.width
                    horizontalAlignment: Language.rightToLeft ? Text.AlignRight : Text.AlignLeft
                    text: composer.placeholder
                    color: Theme.faintText
                    font: input.font
                }
            }
        }

        Row {
            id: tools

            anchors.left: parent.left
            anchors.leftMargin: 8
            anchors.verticalCenter: sendButton.verticalCenter
            spacing: 12

            AgentChip {
                id: chip

                visible: composer.chat !== null
                anchors.verticalCenter: parent.verticalCenter
                library: composer.library
                provider: composer.chat?.provider ?? ""
                model: composer.chat?.model ?? ""
                effort: composer.chat?.effort ?? ""
                locked: composer.chat?.busy ?? false
                lift: tools.y + y
                onChosen: choice => composer.chat.choose(choice, true, composer.library.modelName(choice.provider, choice.model))
            }

            SubjectChip {
                id: subjectChip

                visible: composer.chat !== null && !composer.chat.started
                anchors.verticalCenter: parent.verticalCenter
                library: composer.library
                chat: composer.chat
                lift: tools.y + y
            }

            Pressable {
                id: examChip

                visible: composer.chat !== null && !composer.chat.exam
                anchors.verticalCenter: parent.verticalCenter
                implicitWidth: examRow.width + 20
                implicitHeight: Theme.minPressable
                Accessible.role: Accessible.Button
                Accessible.name: qsTr("Start exam")
                onClicked: composer.library.askExam(composer.chat.subject, composer.chat.started ? composer.chat.title : "")

                Rectangle {
                    anchors.fill: parent
                    radius: Theme.radiusChip
                    color: examChip.containsMouse ? Theme.hover : "transparent"

                    Behavior on color {
                        ColorAnimation {
                            duration: Theme.hoverDuration
                        }
                    }
                }

                Row {
                    id: examRow

                    anchors.left: parent.left
                    anchors.leftMargin: 10
                    anchors.verticalCenter: parent.verticalCenter
                    spacing: 7

                    Icon {
                        anchors.verticalCenter: parent.verticalCenter
                        size: 16
                        color: examChip.containsMouse ? Theme.text : Theme.secondText
                        path: Exam.icon
                    }

                    Text {
                        anchors.verticalCenter: parent.verticalCenter
                        text: qsTr("Exam")
                        color: examChip.containsMouse ? Theme.text : Theme.secondText
                        font.pixelSize: Theme.sizeSecond
                    }
                }
            }

            Text {
                visible: composer.blocked !== ""
                anchors.verticalCenter: parent.verticalCenter
                text: composer.blocked
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Button {
                visible: composer.blocked !== "" && !composer.busy
                anchors.verticalCenter: parent.verticalCenter
                kind: "second"
                small: true
                label: composer.fixLabel
                onClicked: composer.fixed()
            }
        }

        SendButton {
            id: sendButton

            anchors.right: parent.right
            anchors.rightMargin: 14
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 10
            stopping: composer.busy && !composer.typed
            path: !composer.busy ? "M208.49,120.49a12,12,0,0,1-17,0L140,69V216a12,12,0,0,1-24,0V69L64.49,120.49a12,12,0,0,1-17-17l72-72a12,12,0,0,1,17,0l72,72A12,12,0,0,1,208.49,120.49Z" : composer.queueing ? composer.queueIcon : composer.steerIcon
            enabled: composer.busy || !composer.blocked
            Accessible.name: stopping ? qsTr("Stop") : !composer.busy ? composer.blocked || qsTr("Send") : composer.queueing ? qsTr("Queue") : qsTr("Steer")
            onClicked: mouse => stopping ? composer.stopped() : composer.submit((mouse.modifiers & Qt.ControlModifier) !== 0)
        }

        Pressable {
            id: stopButton

            visible: composer.busy && composer.typed
            anchors.right: sendButton.left
            anchors.rightMargin: 8
            anchors.verticalCenter: sendButton.verticalCenter
            width: 32
            height: 32
            pressScale: 0.94
            Accessible.role: Accessible.Button
            Accessible.name: qsTr("Stop")
            onClicked: composer.stopped()

            Rectangle {
                anchors.fill: parent
                radius: width / 2
                color: stopButton.containsMouse ? Theme.selected : Theme.raised
                border.color: Theme.surfaceInputLine
            }

            Rectangle {
                anchors.centerIn: parent
                width: 10
                height: 10
                radius: 2
                color: Theme.text
            }
        }
    }
}
