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

    signal submitted(string text)
    signal stopped
    signal fixed

    readonly property real lineHeight: input.implicitHeight / Math.max(1, input.lineCount)
    readonly property bool picking: chip.picking
    readonly property real boxHeight: box.height

    implicitHeight: box.height + 20

    function focusInput() {
        input.forceActiveFocus()
    }

    function take() {
        const text = input.text.trim()
        input.clear()
        return text
    }

    function submit() {
        if (!input.text.trim() || busy || blocked)
            return
        submitted(take())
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
        height: field.height + 82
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

        Flickable {
            id: field

            x: 18
            y: 19
            width: box.width - 32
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
                wrapMode: TextEdit.Wrap
                textFormat: TextEdit.PlainText
                color: Theme.text
                font.pixelSize: Theme.sizeBody
                font.letterSpacing: Theme.tracking
                selectionColor: Theme.selection
                selectedTextColor: Theme.text
                onCursorRectangleChanged: field.reveal(cursorRectangle)

                Keys.onPressed: event => {
                    if (event.key !== Qt.Key_Return && event.key !== Qt.Key_Enter)
                        return
                    if (event.modifiers & Qt.ShiftModifier)
                        return
                    event.accepted = true
                    composer.submit()
                }

                Text {
                    visible: !input.text && !input.preeditText
                    text: composer.placeholder
                    color: Theme.faintText
                    font: input.font
                }
            }
        }

        Row {
            id: tools

            x: 8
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
                locked: composer.chat?.started ?? false
                lift: tools.y + y
                onChosen: choice => composer.chat.choose(choice, true)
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
            stopping: composer.busy
            enabled: composer.busy || !composer.blocked
            opacity: enabled ? 1 : 0.4
            Accessible.name: composer.busy ? "Stop" : composer.blocked || "Send"
            onClicked: composer.busy ? composer.stopped() : composer.submit()
        }
    }
}
