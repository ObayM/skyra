import QtQuick
import QtQuick.Shapes

Shape {
    id: root

    property string path
    property color color: PadTheme.secondText
    property real size: PadTheme.iconSize

    width: size
    height: size
    preferredRendererType: Shape.CurveRenderer

    ShapePath {
        scale: Qt.size(root.size / 24, root.size / 24)
        strokeColor: root.color
        strokeWidth: PadTheme.iconStroke * root.size / 24
        fillColor: "transparent"
        capStyle: ShapePath.RoundCap
        joinStyle: ShapePath.RoundJoin

        PathSvg {
            path: root.path
        }
    }
}
