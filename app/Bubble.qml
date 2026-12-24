import QtQuick

Item {
    id: root

    property string text
    property var photo: null

    implicitHeight: bubble.y + bubble.height

    PhotoView {
        id: shot

        anchors.right: parent.right
        visible: root.photo !== null
        photo: root.photo
        room: Math.min(320, root.width * 0.8)
    }

    Rectangle {
        id: bubble

        y: shot.visible ? shot.height + 8 : 0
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
