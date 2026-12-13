import QtQuick
import QtQuick.Effects
import QtQuick.Controls.Basic as Controls

Controls.Popup {
    id: dialog

    parent: Controls.Overlay.overlay
    anchors.centerIn: parent
    width: 440
    padding: 24
    modal: true
    focus: true
    closePolicy: Controls.Popup.CloseOnEscape | Controls.Popup.CloseOnPressOutside

    Controls.Overlay.modal: Rectangle {
        color: Qt.rgba(0, 0, 0, 0.5)
    }

    background: Item {
        RectangularShadow {
            anchors.fill: parent
            offset.y: 16
            blur: 40
            spread: -12
            radius: Theme.radiusButton
            color: Qt.rgba(0, 0, 0, 0.95)
        }

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusButton
            color: Theme.raised
            border.color: Theme.surfaceInputLine

            EdgeLight {
                inset: Theme.radiusButton
            }
        }
    }

    enter: Transition {
        NumberAnimation {
            property: "opacity"
            from: 0
            to: 1
            duration: Theme.menuInDuration
        }
        NumberAnimation {
            property: "scale"
            from: Theme.motion ? 0.98 : 1
            to: 1
            duration: Theme.menuInDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: Theme.ease
        }
    }

    exit: Transition {
        NumberAnimation {
            property: "opacity"
            to: 0
            duration: Theme.menuOutDuration
        }
    }
}
