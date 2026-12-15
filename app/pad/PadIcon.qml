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
        scale: Qt.size(root.size / 256, root.size / 256)
        strokeColor: "transparent"
        fillColor: root.color

        PathSvg {
            path: root.path
        }
    }
}
