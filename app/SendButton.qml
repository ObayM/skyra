import QtQuick
import QtQuick.Shapes

Pressable {
    id: send

    property bool stopping
    property string path: "M208.49,120.49a12,12,0,0,1-17,0L140,69V216a12,12,0,0,1-24,0V69L64.49,120.49a12,12,0,0,1-17-17l72-72a12,12,0,0,1,17,0l72,72A12,12,0,0,1,208.49,120.49Z"

    width: 38
    height: 38
    pressScale: 0.94

    Shape {
        visible: send.enabled
        anchors.fill: parent
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeColor: "transparent"
            fillGradient: RadialGradient {
                centerX: 9.88
                centerY: 31.16
                centerRadius: 41.97
                focalX: 9.88
                focalY: 31.16

                GradientStop { position: 0; color: "#7785ff" }
                GradientStop { position: 0.36; color: "#2c319e" }
                GradientStop { position: 0.74; color: "#0c0d33" }
            }

            PathSvg {
                path: "M19 0a19 19 0 1 1 0 38a19 19 0 1 1 0-38z"
            }
        }
    }

    Rectangle {
        anchors.fill: parent
        radius: width / 2
        color: !send.enabled ? Theme.raised : Qt.rgba(1, 1, 1, send.containsMouse ? 0.08 : 0)
        border.color: send.enabled ? Qt.rgba(1, 1, 1, 0.14) : Theme.surfaceInputLine

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Icon {
        visible: !send.stopping
        anchors.centerIn: parent
        color: send.enabled ? "white" : Theme.secondText
        path: send.path
        directional: true
    }

    Rectangle {
        visible: send.stopping
        anchors.centerIn: parent
        width: 11
        height: 11
        radius: 2.5
        color: "white"
    }
}
