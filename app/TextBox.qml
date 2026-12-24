import QtQuick
import QtQuick.Controls.Basic as Controls

Column {
    id: box

    property alias text: field.text
    property alias input: field
    property string label
    property string hint
    property bool singleLine
    property int minimumHeight: singleLine ? 40 : 84
    property int maximumHeight: singleLine ? 40 : 200

    signal edited
    signal accepted
    signal picturePasted

    spacing: 6

    Text {
        visible: box.label !== ""
        anchors.left: parent.left
        text: box.label
        color: Theme.secondText
        font.pixelSize: Theme.sizeSmall
        font.weight: Font.Medium
    }

    Rectangle {
        width: parent.width
        height: Math.max(box.minimumHeight, Math.min(box.maximumHeight, field.implicitHeight + 18))
        radius: Theme.radiusRow
        color: Theme.surface
        border.color: field.activeFocus ? Theme.blueLight : hover.hovered ? Theme.inputLineHover : Theme.inputLine

        HoverHandler {
            id: hover

            cursorShape: Qt.IBeamCursor
        }

        TapHandler {
            onTapped: field.forceActiveFocus()
        }

        Flickable {
            id: scroll

            anchors.fill: parent
            anchors.margins: 1
            contentHeight: field.height + 16
            clip: true
            boundsBehavior: Flickable.StopAtBounds
            acceptedButtons: Qt.NoButton

            Controls.ScrollBar.vertical: ScrollThumb {}

            TextEdit {
                id: field

                x: 11
                y: 8
                width: scroll.width - 22
                wrapMode: TextEdit.Wrap
                textFormat: TextEdit.PlainText
                color: Theme.text
                selectionColor: Theme.selection
                selectedTextColor: Theme.text
                selectByMouse: true
                font.pixelSize: Theme.sizeNote
                Accessible.name: box.label || box.hint
                onTextChanged: if (activeFocus) box.edited()
                onCursorRectangleChanged: {
                    if (cursorRectangle.y + y < scroll.contentY)
                        scroll.contentY = Math.max(0, cursorRectangle.y)
                    else if (cursorRectangle.y + cursorRectangle.height + 16 > scroll.contentY + scroll.height)
                        scroll.contentY = cursorRectangle.y + cursorRectangle.height + 16 - scroll.height
                }
                Keys.onPressed: event => {
                    if (event.matches(StandardKey.Paste) && ChatStore.pictureCopied()) {
                        box.picturePasted()
                        event.accepted = true
                        return
                    }
                    const enter = event.key === Qt.Key_Return || event.key === Qt.Key_Enter
                    if (enter && (box.singleLine || event.modifiers & Qt.ControlModifier)) {
                        box.accepted()
                        event.accepted = true
                    } else if (event.key === Qt.Key_Tab || event.key === Qt.Key_Backtab) {
                        nextItemInFocusChain(event.key === Qt.Key_Tab).forceActiveFocus()
                        event.accepted = true
                    }
                }

                Text {
                    visible: !field.text && !field.preeditText
                    width: parent.width
                    horizontalAlignment: Text.AlignLeft
                    elide: Text.ElideRight
                    text: box.hint
                    color: Theme.faintText
                    font: field.font
                }
            }
        }
    }
}
