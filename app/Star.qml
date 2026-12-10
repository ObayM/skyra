import QtQuick
import QtQuick.Shapes

Shape {
    id: root

    property real size: 12
    property color color: Theme.text
    property string path: Theme.starPath
    property real viewBox: 24

    width: size
    height: size
    preferredRendererType: Shape.CurveRenderer

    ShapePath {
        scale: Qt.size(root.size / root.viewBox, root.size / root.viewBox)
        fillColor: root.color
        strokeColor: "transparent"

        PathSvg {
            path: root.path
        }
    }
}
