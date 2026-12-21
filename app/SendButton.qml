import QtQuick
import QtQuick.Shapes

Pressable {
    id: send

    property bool stopping
    property string path: "M208.49,120.49a12,12,0,0,1-17,0L140,69V216a12,12,0,0,1-24,0V69L64.49,120.49a12,12,0,0,1-17-17l72-72a12,12,0,0,1,17,0l72,72A12,12,0,0,1,208.49,120.49Z"

    readonly property bool lit: enabled && containsMouse

    width: 38
    height: 38
    pressScale: 0.94

    Rectangle {
        anchors.fill: parent
        anchors.margins: 0.5
        radius: width / 2
        color: !send.enabled || send.lit ? Theme.raised : Theme.night

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Shape {
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeColor: !send.enabled ? Theme.surfaceInputLine : send.lit ? Qt.alpha(Theme.contrast, 0.5) : Qt.alpha(Theme.contrast, 0.3)
            strokeWidth: 1
            fillColor: "transparent"
            capStyle: ShapePath.RoundCap

            Behavior on strokeColor {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }

            PathAngleArc {
                centerX: 19
                centerY: 19
                radiusX: 18.5
                radiusY: 18.5
                startAngle: send.enabled ? -23 : 0
                sweepAngle: send.enabled ? 316 : 360
            }
        }
    }

    Star {
        visible: send.enabled
        x: 27
        y: 1
        size: 10
        color: Theme.contrast
        scale: send.lit && Theme.motion ? 1.2 : 1

        Behavior on scale {
            NumberAnimation {
                duration: Theme.pressDuration
                easing.type: Easing.Bezier
                easing.bezierCurve: Theme.spring
            }
        }
    }

    Icon {
        visible: !send.stopping
        anchors.centerIn: parent
        color: send.enabled ? Theme.contrast : Theme.faintText
        path: send.path
        directional: true
    }

    Rectangle {
        visible: send.stopping
        anchors.centerIn: parent
        width: 11
        height: 11
        radius: 2.5
        color: Theme.contrast
    }
}
