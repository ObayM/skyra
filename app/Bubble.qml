import QtQuick

Item {
    id: root

    property string text

    implicitHeight: bubble.height

    Rectangle {
        id: bubble

        anchors.right: parent.right
        width: Math.min(words.implicitWidth, root.width * 0.8 - 32) + 32
        height: words.height + 20
        radius: Theme.radiusBubble
        color: Theme.raised
        border.color: Theme.surfaceLine

        EdgeLight {
            inset: bubble.radius
        }

        TextEdit {
            id: words

            x: 16
            y: 10
            width: bubble.width - 32
            readOnly: true
            selectByMouse: true
            wrapMode: TextEdit.Wrap
            textFormat: TextEdit.RichText
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            font.letterSpacing: Theme.tracking
            selectionColor: Theme.selection
            selectedTextColor: Theme.text

            Component.onCompleted: Prose.renderPlain(textDocument, root.text, Theme.bodyLineHeight)
        }
    }
}
