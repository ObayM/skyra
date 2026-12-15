import QtQuick
import QtQuick.Shapes

Shape {
    id: root

    property string path
    property color color: Theme.secondText
    property real size: Theme.iconSize
    property bool directional

    width: size
    height: size
    preferredRendererType: Shape.CurveRenderer
    transform: Scale {
        origin.x: root.width / 2
        xScale: root.directional && root.LayoutMirroring.enabled ? -1 : 1
    }

    ShapePath {
        scale: Qt.size(root.size / 256, root.size / 256)
        strokeColor: "transparent"
        fillColor: root.color

        PathSvg {
            path: root.path
        }
    }
}
