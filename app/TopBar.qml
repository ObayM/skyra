import QtQuick

Item {
    id: bar

    property Chat chat
    property bool padOpen
    property bool scrolled
    property bool mathlyShown
    property bool sidebarOpen

    signal padToggled
    signal sidebarToggled
    signal examAsked

    readonly property string group: chat ? chat.subjectName || (mathlyShown && chat.mathly ? "Mathly" : qsTr("Free study")) : ""
    readonly property real room: width - 2 * Theme.sideGutter - sidebarToggle.width - (padToggle.visible ? padToggle.width + 10 : 0) - (examButton.visible ? examButton.width + 8 : 0)

    height: Theme.topBarHeight

    Pressable {
        id: sidebarToggle

        width: 36
        height: 36
        anchors.left: parent.left
        anchors.leftMargin: Theme.sideGutter / 2
        anchors.verticalCenter: parent.verticalCenter
        cursorShape: Qt.ArrowCursor
        Accessible.role: Accessible.Button
        Accessible.name: bar.sidebarOpen ? qsTr("Hide sidebar") : qsTr("Show sidebar")
        onClicked: bar.sidebarToggled()

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusRow
            color: sidebarToggle.containsMouse ? Theme.hover : "transparent"

            Behavior on color {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }
        }

        Icon {
            anchors.centerIn: parent
            color: sidebarToggle.containsMouse ? Theme.text : Theme.secondText
            path: "M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM40,56H80V200H40ZM216,200H96V56H216V200Z"
            directional: true
        }
    }

    Row {
        visible: bar.group !== ""
        anchors.left: sidebarToggle.right
        anchors.leftMargin: 6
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

    Pressable {
        id: examButton

        visible: !!bar.chat && !bar.chat.exam
        anchors.right: padToggle.left
        anchors.rightMargin: 8
        anchors.verticalCenter: parent.verticalCenter
        width: examRow.width + 20
        height: 36
        cursorShape: Qt.ArrowCursor
        Accessible.role: Accessible.Button
        Accessible.name: qsTr("Start exam")
        onClicked: bar.examAsked()

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusRow
            color: examButton.containsMouse ? Theme.hover : "transparent"

            Behavior on color {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }
        }

        Row {
            id: examRow

            anchors.centerIn: parent
            spacing: 7

            Icon {
                anchors.verticalCenter: parent.verticalCenter
                size: 16
                color: examButton.containsMouse ? Theme.text : Theme.secondText
                path: Exam.icon
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: qsTr("Exam")
                color: examButton.containsMouse ? Theme.text : Theme.secondText
                font.pixelSize: Theme.sizeSecond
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
