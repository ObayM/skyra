import QtQuick

Rectangle {
    id: step

    property string heading
    property string detail
    property bool loading
    property alias trailing: trail.sourceComponent
    property string question
    property string answer

    signal answered

    implicitHeight: Math.max(info.height, trail.height) + 34 + (other.visible ? other.height : 0)
    radius: Theme.radiusCard
    color: Theme.surface
    border.color: Theme.surfaceLine

    Column {
        id: info

        anchors.left: parent.left
        anchors.leftMargin: 18
        anchors.verticalCenter: parent.verticalCenter
        anchors.verticalCenterOffset: other.visible ? -other.height / 2 : 0
        width: parent.width - 36 - (trail.item ? trail.width + 14 : 0)

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            text: step.heading
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
            lineHeightMode: Text.FixedHeight
            lineHeight: Theme.bodyLineHeight
        }

        Text {
            visible: !step.loading
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: step.detail
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }

        Item {
            visible: step.loading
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
    }

    Loader {
        id: trail

        anchors.right: parent.right
        anchors.rightMargin: 18
        anchors.verticalCenter: info.verticalCenter
    }

    Item {
        id: other

        visible: step.answer !== ""
        anchors.bottom: parent.bottom
        x: 18
        width: parent.width - 36
        height: 46

        Rectangle {
            width: parent.width
            height: 1
            color: Theme.line
        }

        Text {
            id: asking

            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            text: step.question
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Pressable {
            id: link

            anchors.left: asking.right
            anchors.leftMargin: 6
            anchors.verticalCenter: parent.verticalCenter
            width: label.width
            height: Theme.minPressable
            activeFocusOnTab: true
            Accessible.role: Accessible.Button
            Accessible.name: step.answer
            Keys.onSpacePressed: clicked(null)
            Keys.onReturnPressed: clicked(null)
            onClicked: step.answered()

            Text {
                id: label

                anchors.verticalCenter: parent.verticalCenter
                text: step.answer
                color: link.containsMouse ? Theme.textHover : Theme.text
                font.pixelSize: Theme.sizeSecond
                font.underline: true
            }
        }
    }
}
