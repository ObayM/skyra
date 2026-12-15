import QtQuick
import QtQuick.Shapes

Shape {
    id: root

    property string path
    property color color: Theme.secondText
    property real size: Theme.iconSize
    property real stroke: Theme.iconStroke
    property bool directional
    property bool filled
    readonly property real grid: filled ? 256 : 24

    width: size
    height: size
    preferredRendererType: Shape.CurveRenderer
    transform: Scale {
        origin.x: root.width / 2
        xScale: root.directional && root.LayoutMirroring.enabled ? -1 : 1
    }

    ShapePath {
        scale: Qt.size(root.size / root.grid, root.size / root.grid)
        strokeColor: root.filled ? "transparent" : root.color
        strokeWidth: root.stroke * root.size / 24
        fillColor: root.filled ? root.color : "transparent"
        capStyle: ShapePath.RoundCap
        joinStyle: ShapePath.RoundJoin

        PathSvg {
            path: root.path
        }
    }
}
