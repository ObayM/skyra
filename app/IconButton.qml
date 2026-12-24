import QtQuick

Pressable {
    id: button

    property string path
    property string name
    property bool directional

    width: 36
    height: 36
    opacity: enabled ? 1 : 0.35
    Accessible.role: Accessible.Button
    Accessible.name: name

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusButton
        color: button.containsMouse && button.enabled ? Theme.hover : "transparent"

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Icon {
        anchors.centerIn: parent
        color: button.containsMouse && button.enabled ? Theme.text : Theme.secondText
        path: button.path
        directional: button.directional
    }
}
