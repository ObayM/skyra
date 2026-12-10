import QtQuick
import QtQuick.Controls.Basic

Item {
    id: composer

    property string placeholder
    property bool busy

    signal submitted(string text)
    signal stopped

    readonly property real lineHeight: input.implicitHeight / Math.max(1, input.lineCount)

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
        if (!input.text.trim() || busy)
            return
        submitted(take())
    }

    Rectangle {
        id: box

        x: Theme.sideGutter
        width: parent.width - 2 * Theme.sideGutter
        height: field.height + 82
        radius: Theme.radiusComposer
        color: Theme.surface
        border.color: input.activeFocus ? Theme.inputLineHover : Theme.inputLine

        Behavior on border.color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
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

            ScrollBar.vertical: ScrollThumb {
                thickness: 4
            }

            TextEdit {
                id: input

                width: field.width - 4
                wrapMode: TextEdit.Wrap
                textFormat: TextEdit.PlainText
                color: Theme.text
                font.pixelSize: Theme.sizeBody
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

        Text {
            x: 29
            anchors.verticalCenter: sendButton.verticalCenter
            text: "Claude"
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        SendButton {
            id: sendButton

            anchors.right: parent.right
            anchors.rightMargin: 14
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 10
            stopping: composer.busy
            onClicked: composer.busy ? composer.stopped() : composer.submit()
        }
    }
}
