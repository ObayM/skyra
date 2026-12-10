import QtQuick

Item {
    id: row

    property string label
    property string detail
    property string problem
    property bool loading
    property bool first
    default property alias control: slot.data

    implicitHeight: Math.max(words.height, slot.height) + 32

    Rectangle {
        visible: !row.first
        width: parent.width
        height: 1
        color: Theme.line
    }

    Column {
        id: words

        anchors.left: parent.left
        anchors.leftMargin: 18
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - 36 - (slot.width > 0 ? slot.width + 16 : 0)

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            text: row.label
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
            lineHeightMode: Text.FixedHeight
            lineHeight: Theme.bodyLineHeight
        }

        Text {
            visible: row.detail !== "" && !row.loading
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: row.detail
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }

        Item {
            visible: row.loading
            width: parent.width
            height: 21

            Rectangle {
                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                width: 180
                height: 10
                radius: 5
                color: Theme.line
            }
        }

        Text {
            visible: row.problem !== "" && !row.loading
            width: parent.width
            topPadding: 2
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: row.problem
            color: Theme.text
            font.pixelSize: Theme.sizeSecond
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }
    }

    Item {
        id: slot

        anchors.right: parent.right
        anchors.rightMargin: 18
        anchors.verticalCenter: parent.verticalCenter
        width: childrenRect.width
        height: childrenRect.height
    }
}
