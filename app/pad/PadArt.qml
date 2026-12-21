import QtQuick
import QtQuick.Shapes

Shape {
    width: 150
    height: 70
    preferredRendererType: Shape.CurveRenderer

    ShapePath {
        strokeColor: Qt.alpha(PadTheme.text, 0.3)
        strokeWidth: 0.8
        fillColor: "transparent"

        PathSvg {
            path: "M18 52L52 30L84 44L118 16"
        }
    }

    ShapePath {
        strokeColor: "transparent"
        fillColor: PadTheme.text

        PathAngleArc {
            centerX: 18
            centerY: 52
            radiusX: 2
            radiusY: 2
            sweepAngle: 360
        }

        PathAngleArc {
            centerX: 52
            centerY: 30
            radiusX: 2.6
            radiusY: 2.6
            sweepAngle: 360
        }

        PathAngleArc {
            centerX: 84
            centerY: 44
            radiusX: 2
            radiusY: 2
            sweepAngle: 360
        }

        PathSvg {
            path: "M118 8Q118 16 126 16Q118 16 118 24Q118 16 110 16Q118 16 118 8z"
        }
    }
}
