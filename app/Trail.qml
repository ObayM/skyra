import QtQuick
import QtQuick.Shapes
import "trail.mjs" as Trail

Item {
    id: trail

    property string course
    property var lessons: []
    property real starSize: 8
    property bool bright
    property string shown
    readonly property var points: Trail.placeStars(course, lessons, { width, height, size: starSize, flipped: Language.rightToLeft })
    readonly property var paths: Trail.drawStars(points, starSize)
    readonly property var marked: shown ? points.find(point => point.lesson.id === shown) ?? null : null

    function lessonAt(x, y) {
        return Trail.nearest(points, x, y, starSize * 2)?.lesson ?? null
    }

    Shape {
        anchors.fill: parent
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeColor: Qt.alpha(Theme.text, trail.bright ? 0.24 : 0.13)
            fillColor: "transparent"

            PathSvg {
                path: trail.paths.lines
            }
        }

        ShapePath {
            strokeColor: Qt.alpha(Theme.text, trail.bright ? 0.6 : 0.42)
            fillColor: "transparent"

            PathSvg {
                path: trail.paths.litLines
            }
        }

        ShapePath {
            strokeColor: "transparent"
            fillColor: Theme.faintText

            PathSvg {
                path: trail.paths.stars
            }
        }

        ShapePath {
            strokeColor: "transparent"
            fillColor: Theme.text

            PathSvg {
                path: trail.paths.litStars
            }
        }
    }

    Star {
        visible: !!trail.marked
        x: (trail.marked?.x ?? 0) - size / 2
        y: (trail.marked?.y ?? 0) - size / 2
        size: trail.starSize * 1.8
    }
}
