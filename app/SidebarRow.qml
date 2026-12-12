import QtQuick

Pressable {
    id: row

    property string heading
    property string name
    property string detail
    property bool selected
    property int stars
    property int planned
    property string agent
    property bool working
    property bool unread
    property bool editing
    property bool exam
    required property bool pinned
    required property bool archived

    signal opened
    signal menuWanted(real x, real y)
    signal renamed(string text)
    signal editEnded
    signal pinToggled
    signal archiveToggled

    component RowAction: Pressable {
        id: action

        property string label
        property string path

        width: label ? word.implicitWidth + 33 : 24
        height: 24
        Accessible.role: Accessible.Button

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusRow - 2
            color: action.containsMouse ? Theme.selected : "transparent"
        }

        Icon {
            id: glyph

            anchors.left: parent.left
            anchors.leftMargin: action.label ? 6 : 5
            anchors.verticalCenter: parent.verticalCenter
            size: 14
            color: action.containsMouse ? Theme.text : Theme.secondText
            path: action.path
        }

        Text {
            id: word

            visible: !!action.label
            anchors.left: glyph.right
            anchors.leftMargin: 5
            anchors.verticalCenter: parent.verticalCenter
            text: action.label
            color: action.containsMouse ? Theme.text : Theme.secondText
            font.pixelSize: Theme.sizeSmall
        }
    }

    height: 62
    pressScale: Theme.rowPressScale
    acceptedButtons: Qt.LeftButton | Qt.RightButton
    onClicked: mouse => mouse.button === Qt.RightButton ? row.menuWanted(mouse.x, mouse.y) : row.opened()

    onEditingChanged: {
        if (!editing)
            return
        field.text = name
        field.forceActiveFocus()
        field.selectAll()
    }

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusRow
        color: row.selected ? Theme.selected : row.containsMouse ? Theme.hover : "transparent"

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Text {
        visible: !row.editing
        anchors.left: parent.left
        anchors.leftMargin: 10
        y: 10
        width: parent.width - 20 - (actions.visible ? actions.width : mark.visible ? 24 : 0)
        text: row.heading
        elide: Text.ElideRight
        horizontalAlignment: Text.AlignLeft
        color: Theme.text
        font.pixelSize: Theme.sizeBody
        font.weight: Font.Medium
        font.letterSpacing: Theme.tracking
    }

    Rectangle {
        visible: row.editing
        x: 4
        y: 5
        width: parent.width - 8
        height: 30
        radius: Theme.radiusRow
        color: Theme.surface
        border.color: Theme.surfaceInputLineHover

        TextInput {
            id: field

            property bool cancelled

            x: 6
            width: parent.width - 12
            anchors.verticalCenter: parent.verticalCenter
            clip: true
            color: Theme.text
            selectionColor: Theme.selection
            selectedTextColor: Theme.text
            font.pixelSize: Theme.sizeBody
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
            Keys.onEscapePressed: {
                cancelled = true
                focus = false
            }
            onAccepted: focus = false
            onActiveFocusChanged: {
                if (activeFocus || !row.editing)
                    return
                if (!cancelled && text.trim() && text !== row.name)
                    row.renamed(text)
                cancelled = false
                row.editEnded()
            }
        }
    }

    Rectangle {
        id: mark

        visible: !actions.visible && !row.editing && (row.working || row.unread)
        anchors.right: parent.right
        anchors.rightMargin: 14
        y: 19
        width: 7
        height: 7
        radius: 3.5
        color: Theme.blueLight

        SequentialAnimation on opacity {
            running: row.working && Theme.motion
            loops: Animation.Infinite
            onStopped: mark.opacity = 1

            NumberAnimation {
                to: 0.3
                duration: 700
                easing.type: Easing.InOutSine
            }
            NumberAnimation {
                to: 1
                duration: 700
                easing.type: Easing.InOutSine
            }
        }
    }

    Row {
        id: actions

        visible: (row.containsMouse || pin.containsMouse || stow.containsMouse) && !row.editing
        anchors.right: parent.right
        anchors.rightMargin: 6
        y: 9
        spacing: 2

        RowAction {
            id: pin

            visible: !row.archived
            path: row.pinned ? "M12 17v5M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89M2 2l20 20M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11" : "M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
            Accessible.name: row.pinned ? qsTr("Unpin chat") : qsTr("Pin chat")
            onClicked: row.pinToggled()
        }

        RowAction {
            id: stow

            label: row.archived ? qsTr("Unarchive") : qsTr("Archive")
            path: row.archived ? "M3 3h18a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM4 8v11a2 2 0 0 0 2 2h2M20 8v11a2 2 0 0 1-2 2h-2M9 15l3-3 3 3M12 12v9" : "M3 3h18a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"
            Accessible.name: row.archived ? qsTr("Unarchive chat") : qsTr("Archive chat")
            onClicked: row.archiveToggled()
        }
    }

    Icon {
        visible: row.exam
        anchors.left: parent.left
        anchors.leftMargin: 10
        y: 35
        size: 14
        path: Exam.icon
    }

    Text {
        anchors.left: parent.left
        anchors.leftMargin: row.exam ? 30 : 10
        y: 34
        width: parent.width - (row.exam ? 40 : 20) - (count.visible ? count.width + 8 : 0) - (logo.visible ? logo.width + 8 : 0)
        text: row.detail
        elide: Text.ElideRight
        horizontalAlignment: Text.AlignLeft
        color: Theme.secondText
        font.pixelSize: Theme.sizeSmall
    }

    Text {
        id: count

        visible: row.stars > 0 || row.planned > 0
        anchors.right: logo.visible ? logo.left : parent.right
        anchors.rightMargin: logo.visible ? 8 : 10
        y: 34
        text: row.stars < row.planned ? qsTr("%1 of %2 ★").arg(row.stars).arg(row.planned) : `${row.stars} ★`
        color: Theme.gold
        font.pixelSize: Theme.sizeSmall
        font.features: Theme.numbers
    }

    AgentLogo {
        id: logo

        visible: !!row.agent
        anchors.right: parent.right
        anchors.rightMargin: 10
        y: 35
        size: 14
        provider: row.agent
        opacity: 0.85
    }
}
