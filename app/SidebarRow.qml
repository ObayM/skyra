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
            path: row.pinned ? "M53.92,34.62A8,8,0,1,0,42.08,45.38L67.37,73.2A69.82,69.82,0,0,0,38,87.63a16,16,0,0,0-1.29,23.78L85,159.71,42.34,202.34a8,8,0,0,0,11.32,11.32L96.29,171l48.29,48.29A16,16,0,0,0,155.9,224c.38,0,.75,0,1.13,0a15.93,15.93,0,0,0,11.64-6.33,89.75,89.75,0,0,0,11.58-20.27l21.84,24a8,8,0,1,0,11.84-10.76ZM155.9,208,48,100.08C58.23,91.83,69.2,87.72,80.66,87.81l87.16,95.88C165.59,193.56,160.24,202.23,155.9,208Zm79.42-104-44.64,44.79a8,8,0,1,1-11.33-11.3L224,92.7,163.32,32,122.1,73.35a8,8,0,0,1-11.33-11.29L152,20.7a16,16,0,0,1,22.63,0l60.69,60.68A16,16,0,0,1,235.32,104Z" : "M235.32,81.37,174.63,20.69a16,16,0,0,0-22.63,0L98.37,74.49c-10.66-3.34-35-7.37-60.4,13.14a16,16,0,0,0-1.29,23.78L85,159.71,42.34,202.34a8,8,0,0,0,11.32,11.32L96.29,171l48.29,48.29A16,16,0,0,0,155.9,224c.38,0,.75,0,1.13,0a15.93,15.93,0,0,0,11.64-6.33c19.64-26.1,17.75-47.32,13.19-60L235.33,104A16,16,0,0,0,235.32,81.37ZM224,92.69h0l-57.27,57.46a8,8,0,0,0-1.49,9.22c9.46,18.93-1.8,38.59-9.34,48.62L48,100.08c12.08-9.74,23.64-12.31,32.48-12.31A40.13,40.13,0,0,1,96.81,91a8,8,0,0,0,9.25-1.51L163.32,32,224,92.68Z"
            Accessible.name: row.pinned ? qsTr("Unpin chat") : qsTr("Pin chat")
            onClicked: row.pinToggled()
        }

        RowAction {
            id: stow

            label: row.archived ? qsTr("Unarchive") : qsTr("Archive")
            path: row.archived ? "M223.16,68.42l-16-32A8,8,0,0,0,200,32H56a8,8,0,0,0-7.16,4.42l-16,32A8.08,8.08,0,0,0,32,72V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V72A8.08,8.08,0,0,0,223.16,68.42ZM60.94,48H195.06l8,16H52.94ZM208,208H48V80H208V208Zm-42.34-77.66a8,8,0,0,1-11.32,11.32L136,123.31V184a8,8,0,0,1-16,0V123.31l-18.34,18.35a8,8,0,0,1-11.32-11.32l32-32a8,8,0,0,1,11.32,0Z" : "M224,48H32A16,16,0,0,0,16,64V88a16,16,0,0,0,16,16v88a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V104a16,16,0,0,0,16-16V64A16,16,0,0,0,224,48ZM208,192H48V104H208ZM224,88H32V64H224V88ZM96,136a8,8,0,0,1,8-8h48a8,8,0,0,1,0,16H104A8,8,0,0,1,96,136Z"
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
        color: row.stars > 0 ? Theme.gold : Theme.faintText
        font.pixelSize: Theme.sizeSmall
        font.features: Theme.numbers
    }

    AgentLogo {
        id: logo

        visible: !!row.agent && (row.selected || row.containsMouse)
        anchors.right: parent.right
        anchors.rightMargin: 10
        y: 35
        size: 14
        provider: row.agent
        opacity: 0.85
    }
}
