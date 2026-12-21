pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes

Item {
    id: root

    property string sky
    property var plan: null
    property real margin: 22
    property real topMargin: margin
    property real lineOpacity: 0.38
    property real drawn: 1

    readonly property var placed: Sky.layout(sky, plan).map(star => ({
        skill: star.skill,
        kind: star.kind,
        planned: star.planned,
        x: margin + star.u * (width - 2 * margin),
        y: topMargin + star.v * (height - topMargin - margin)
    }))
    readonly property var shown: placed.filter(star => star.planned || star.skill !== Sky.landing)
    readonly property var lit: shown.filter(star => !star.planned)
    readonly property bool empty: shown.length === 0

    function pointOf(skill) {
        const star = placed.find(star => star.skill === skill)
        return star ? Qt.point(star.x, star.y) : null
    }

    function edgeTo(index) {
        const from = lit[index - 1]
        const to = lit[index]
        const reach = to.skill === Sky.fresh ? drawn : 1
        return [Qt.point(from.x, from.y), Qt.point(from.x + (to.x - from.x) * reach, from.y + (to.y - from.y) * reach)]
    }

    Connections {
        target: Sky

        function onLanded(skill) {
            if (Theme.motion && root.lit.some(star => star.skill === skill))
                draw.restart()
        }
    }

    SequentialAnimation {
        id: draw

        PropertyAction {
            target: root
            property: "drawn"
            value: 0
        }
        PauseAnimation {
            duration: 100
        }
        NumberAnimation {
            target: root
            property: "drawn"
            to: 1
            duration: 800
            easing.type: Easing.OutCubic
        }
    }

    Shape {
        anchors.fill: parent
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeColor: Qt.alpha(Theme.starLine, root.lineOpacity)
            strokeWidth: 0.8
            fillColor: "transparent"

            PathMultiline {
                paths: root.lit.slice(1).map((_, i) => root.edgeTo(i + 1))
            }
        }
    }

    Repeater {
        model: root.shown

        delegate: Item {
            id: star

            required property var modelData
            readonly property bool fresh: modelData.skill === Sky.fresh && !modelData.planned
            readonly property bool sparkle: modelData.planned || fresh || modelData.kind === 3 || root.lit.length < 3 || modelData.skill === root.lit[root.lit.length - 1].skill
            readonly property real radius: 1.1 + modelData.kind * 0.55
            readonly property real sparkleSize: modelData.planned ? 9 : fresh ? 14 : 12

            x: modelData.x
            y: modelData.y
            opacity: modelData.planned ? 0.4 : 1

            Rectangle {
                visible: !star.sparkle
                x: -star.radius
                y: -star.radius
                width: 2 * star.radius
                height: width
                radius: star.radius
                color: Theme.starInk
                antialiasing: true
            }

            Star {
                visible: star.sparkle
                x: -star.sparkleSize / 2
                y: -star.sparkleSize / 2
                size: star.sparkleSize
                viewBox: 12
                color: star.fresh ? Theme.gold : Theme.starInk
                path: "M6 0Q6 6 12 6Q6 6 6 12Q6 6 0 6Q6 6 6 0z"
            }

            Connections {
                target: Sky

                function onLanded(skill) {
                    if (skill === star.modelData.skill)
                        pop.restart()
                }
            }

            ParallelAnimation {
                id: pop

                NumberAnimation {
                    target: star
                    property: "scale"
                    from: Theme.motion ? 5 : 1
                    to: 1
                    duration: 800
                    easing.type: Easing.Bezier
                    easing.bezierCurve: Theme.spring
                }
                NumberAnimation {
                    target: star
                    property: "opacity"
                    from: 0
                    to: 1
                    duration: Theme.motion ? 800 : Theme.fadeDuration
                    easing.type: Easing.Bezier
                    easing.bezierCurve: Theme.ease
                }
            }
        }
    }
}
