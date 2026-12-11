import QtQuick

Item {
    id: bar

    property Chat chat
    property bool padOpen
    property bool scrolled
    property bool mathlyShown

    signal padToggled

    readonly property string group: chat ? chat.subjectName || (mathlyShown && chat.mathly ? "Mathly" : qsTr("Free study")) : ""
    readonly property real room: width - 2 * Theme.sideGutter - (padToggle.visible ? padToggle.width + 10 : 0)

    height: Theme.topBarHeight

    Row {
        visible: bar.group !== ""
        anchors.left: parent.left
        anchors.leftMargin: Theme.sideGutter
        anchors.verticalCenter: parent.verticalCenter
        spacing: 10

        Text {
            id: group

            width: Math.min(implicitWidth, bar.room / 2)
            text: bar.group
            elide: Text.ElideRight
            horizontalAlignment: Text.AlignLeft
            color: Theme.secondText
            font.pixelSize: Theme.sizeNote
        }

        Text {
            visible: !!bar.chat?.title
            anchors.baseline: group.baseline
            text: "/"
            color: Theme.secondText
            font.pixelSize: Theme.sizeNote
        }

        Text {
            visible: !!bar.chat?.title
            anchors.baseline: group.baseline
            width: Math.min(implicitWidth, bar.room - group.width - 40)
            text: Prose.isolated(bar.chat?.title ?? "")
            elide: Text.ElideRight
            horizontalAlignment: Text.AlignLeft
            color: Theme.text
            font.pixelSize: Theme.sizeNote
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
        }
    }

    Rectangle {
        anchors.bottom: parent.bottom
        width: parent.width
        height: 1
        color: Theme.line
        opacity: bar.scrolled ? 1 : 0

        Behavior on opacity {
            NumberAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    PadToggle {
        id: padToggle

        visible: !!bar.chat
        anchors.right: parent.right
        anchors.rightMargin: Theme.sideGutter
        anchors.verticalCenter: parent.verticalCenter
        on: bar.padOpen
        onClicked: bar.padToggled()
    }
}
