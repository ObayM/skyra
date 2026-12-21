import QtQuick

Pressable {
    id: toggle

    property bool on
    property string name

    signal toggled

    width: 42
    height: 24
    activeFocusOnTab: true
    Accessible.role: Accessible.CheckBox
    Accessible.name: name
    Accessible.checkable: true
    Accessible.checked: on
    onClicked: toggled()
    Keys.onSpacePressed: toggled()

    Rectangle {
        anchors.fill: parent
        radius: height / 2
        color: toggle.on ? Theme.blue : Qt.alpha(Theme.contrast, Theme.light ? 0.18 : 0.14)

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Rectangle {
        visible: toggle.activeFocus
        anchors.fill: parent
        anchors.margins: -4
        radius: height / 2
        color: "transparent"
        border.width: 2
        border.color: Theme.blueLight
    }

    Rectangle {
        x: toggle.on !== toggle.LayoutMirroring.enabled ? toggle.width - width - 3 : 3
        y: 3
        width: 18
        height: 18
        radius: 9
        color: "white"

        Behavior on x {
            enabled: Theme.motion

            NumberAnimation {
                duration: 250
                easing.type: Easing.Bezier
                easing.bezierCurve: Theme.spring
            }
        }
    }
}
