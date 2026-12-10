pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes

Item {
    id: root

    property int lit: 9
    property real margin: 22
    property real topMargin: margin
    property real lineOpacity: 0.38

    readonly property var stars: [[90, 470, 1], [150, 390, 2], [235, 430, 1], [210, 300, 2], [300, 330, 1], [330, 220, 2], [405, 265, 3], [480, 340, 1], [455, 170, 2], [370, 110, 1], [520, 100, 1], [545, 210, 2], [505, 440, 1], [410, 490, 2]]
    readonly property var edges: [[0, 1], [1, 2], [1, 3], [2, 4], [3, 4], [4, 5], [5, 6], [6, 7], [6, 8], [8, 9], [8, 10], [8, 11], [7, 12], [12, 13]]
    readonly property var placed: stars.map(([x, y, kind]) => ({
        x: margin + (x - 90) / 455 * (width - 2 * margin),
        y: topMargin + (y - 100) / 390 * (height - topMargin - margin),
        kind
    }))

    Shape {
        anchors.fill: parent
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeColor: Qt.rgba(0.725, 0.784, 1, root.lineOpacity)
            strokeWidth: 0.8
            fillColor: "transparent"

            PathMultiline {
                paths: root.edges.filter(([a, b]) => a < root.lit && b < root.lit)
                                 .map(([a, b]) => [Qt.point(root.placed[a].x, root.placed[a].y), Qt.point(root.placed[b].x, root.placed[b].y)])
            }
        }
    }

    Repeater {
        model: root.placed

        delegate: Item {
            id: star

            required property var modelData
            required property int index
            readonly property bool owned: star.index < root.lit
            readonly property real radius: owned ? 0.8 + modelData.kind * 0.55 : 0.9

            x: modelData.x
            y: modelData.y

            Rectangle {
                visible: !(star.owned && star.modelData.kind === 3)
                x: -star.radius
                y: -star.radius
                width: 2 * star.radius
                height: width
                radius: star.radius
                color: "white"
                opacity: star.owned ? 1 : 0.22
                antialiasing: true
            }

            Star {
                visible: star.owned && star.modelData.kind === 3
                x: -6
                y: -6
                size: 12
                viewBox: 12
                color: "white"
                path: "M6 0Q6 6 12 6Q6 6 6 12Q6 6 0 6Q6 6 6 0z"
            }
        }
    }
}
