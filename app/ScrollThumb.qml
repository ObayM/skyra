import QtQuick
import QtQuick.Controls.Basic

ScrollBar {
    id: bar

    property real thickness: 6

    contentItem: Rectangle {
        implicitWidth: bar.thickness
        radius: bar.thickness / 2
        color: Qt.alpha(Theme.contrast, bar.pressed ? 0.22 : 0.14)
        opacity: bar.size < 1 && (bar.active || bar.hovered) ? 1 : 0

        Behavior on opacity {
            NumberAnimation {
                duration: Theme.hoverDuration
            }
        }
    }
}
