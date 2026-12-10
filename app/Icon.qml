import QtQuick
import QtQuick.Shapes

Shape {
    id: root

    property string path
    property color color: Theme.secondText
    property real size: Theme.iconSize
    property real stroke: Theme.iconStroke

    width: size
    height: size
    preferredRendererType: Shape.CurveRenderer

    ShapePath {
        scale: Qt.size(root.size / 24, root.size / 24)
        strokeColor: root.color
        strokeWidth: root.stroke * root.size / 24
        fillColor: "transparent"
        capStyle: ShapePath.RoundCap
        joinStyle: ShapePath.RoundJoin

        PathSvg {
            path: root.path
        }
    }
}
