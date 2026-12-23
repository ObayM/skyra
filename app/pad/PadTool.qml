import QtQuick

MouseArea {
    id: root

    property string icon
    property string name
    property bool selected
    property bool tipAbove

    width: 36
    height: 36
    hoverEnabled: true
    cursorShape: Qt.PointingHandCursor
    scale: pressed && PadTheme.motion ? PadTheme.pressScale : 1
    Accessible.role: Accessible.Button
    Accessible.name: name

    onContainsMouseChanged: tip.shown = false
    onPressed: tip.shown = false

    Behavior on scale {
        NumberAnimation {
            duration: PadTheme.pressDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: PadTheme.spring
        }
    }

    Rectangle {
        anchors.fill: parent
        radius: PadTheme.radiusRow
        color: root.selected ? PadTheme.selected : root.containsMouse && root.enabled ? PadTheme.hover : "transparent"

        Behavior on color {
            ColorAnimation {
                duration: PadTheme.hoverDuration
            }
        }
    }

    PadIcon {
        anchors.centerIn: parent
        path: root.icon
        color: !root.enabled ? PadTheme.faintText : root.selected || root.containsMouse ? PadTheme.text : PadTheme.secondText
    }

    Timer {
        interval: 600
        running: root.containsMouse && !root.pressed
        onTriggered: tip.shown = true
    }

    Rectangle {
        id: tip

        property bool shown

        y: root.tipAbove ? -height - 6 : parent.height + 6
        anchors.horizontalCenter: parent.horizontalCenter
        width: label.implicitWidth + 20
        height: label.implicitHeight + 10
        radius: PadTheme.radiusRow
        color: PadTheme.raised
        border.color: PadTheme.inputLine
        opacity: shown ? 1 : 0
        visible: opacity > 0

        Behavior on opacity {
            NumberAnimation {
                duration: PadTheme.hoverDuration
            }
        }

        Text {
            id: label

            anchors.centerIn: parent
            text: root.name
            color: PadTheme.secondText
            font.pixelSize: PadTheme.sizeSmall
        }
    }
}
