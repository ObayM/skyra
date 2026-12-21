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
    signal pinToggled
    signal examAsked

    readonly property string group: chat ? chat.subjectName || (mathlyShown && chat.mathly ? "Mathly" : qsTr("Free study")) : ""
    readonly property real room: width - 2 * Theme.sideGutter - sidebarToggle.width - (pin.visible ? 42 : 0) - (padToggle.visible ? padToggle.width + 10 : 0) - (examButton.visible ? examButton.width + 8 : 0)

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
            radius: Theme.radiusButton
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
            width: Math.max(0, Math.min(implicitWidth, bar.room - group.width - 28))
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
        id: pin

        visible: !!bar.chat?.started && !bar.chat.archived && !bar.chat.exam && bar.width >= 540
        anchors.right: examButton.left
        anchors.rightMargin: 6
        anchors.verticalCenter: parent.verticalCenter
        width: 36
        height: 36
        Accessible.role: Accessible.Button
        Accessible.name: bar.chat?.pinned ? qsTr("Unpin chat") : qsTr("Pin chat")
        onClicked: bar.pinToggled()

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusButton
            color: pin.containsMouse ? Theme.hover : "transparent"
        }

        Icon {
            anchors.centerIn: parent
            path: "M235.32,81.37,174.63,20.69a16,16,0,0,0-22.63,0L98.37,74.49c-10.66-3.34-35-7.37-60.4,13.14a16,16,0,0,0-1.29,23.78L85,159.71,42.34,202.34a8,8,0,0,0,11.32,11.32L96.29,171l48.29,48.29A16,16,0,0,0,155.9,224c.38,0,.75,0,1.13,0a15.93,15.93,0,0,0,11.64-6.33c19.64-26.1,17.75-47.32,13.19-60L235.33,104A16,16,0,0,0,235.32,81.37ZM224,92.69h0l-57.27,57.46a8,8,0,0,0-1.49,9.22c9.46,18.93-1.8,38.59-9.34,48.62L48,100.08c12.08-9.74,23.64-12.31,32.48-12.31A40.13,40.13,0,0,1,96.81,91a8,8,0,0,0,9.25-1.51L163.32,32,224,92.68Z"
            color: bar.chat?.pinned ? Theme.gold : pin.containsMouse ? Theme.text : Theme.secondText
        }
    }

    Button {
        id: examButton

        visible: !!bar.chat && !bar.chat.exam
        anchors.right: padToggle.left
        anchors.rightMargin: 8
        anchors.verticalCenter: parent.verticalCenter
        small: true
        kind: "second"
        icon: Exam.icon
        label: qsTr("Exam")
        Accessible.name: qsTr("Start exam")
        onClicked: bar.examAsked()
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
