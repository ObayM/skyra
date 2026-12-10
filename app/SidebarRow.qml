import QtQuick

Pressable {
    id: row

    property string heading
    property string name
    property string detail
    property bool selected
    property int stars
    property string agent
    property bool working
    property bool unread
    property bool editing

    signal opened
    signal menuWanted(real x, real y)
    signal renamed(string text)
    signal editEnded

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
        x: 10
        y: 10
        width: parent.width - 20 - (mark.visible || more.visible ? 24 : 0)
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

        visible: !more.visible && !row.editing && (row.working || row.unread)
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

    Pressable {
        id: more

        visible: (row.containsMouse || containsMouse) && !row.editing
        anchors.right: parent.right
        anchors.rightMargin: 6
        y: 9
        width: 24
        height: 24
        Accessible.role: Accessible.Button
        Accessible.name: "Chat actions"
        onClicked: row.menuWanted(x, y + height + 4)

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusRow - 2
            color: more.containsMouse ? Theme.selected : "transparent"
        }

        Icon {
            anchors.centerIn: parent
            size: 16
            color: more.containsMouse ? Theme.text : Theme.secondText
            path: "M6 12h.01M12 12h.01M18 12h.01"
            stroke: 3
        }
    }

    Text {
        x: 10
        y: 34
        width: parent.width - 20 - (count.visible ? count.width + 8 : 0) - (logo.visible ? logo.width + 8 : 0)
        text: row.detail
        elide: Text.ElideRight
        color: Theme.secondText
        font.pixelSize: Theme.sizeSmall
    }

    Text {
        id: count

        visible: row.stars > 0
        anchors.right: logo.visible ? logo.left : parent.right
        anchors.rightMargin: logo.visible ? 8 : 10
        y: 34
        text: `${row.stars} ★`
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
