pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes

Item {
    id: root

    property string sky
    property real margin: 22
    property real topMargin: margin
    property real lineOpacity: 0.38
    property real drawn: 1

    readonly property var placed: Sky.layout(sky).map(star => ({
        skill: star.skill,
        kind: star.kind,
        x: margin + star.u * (width - 2 * margin),
        y: topMargin + star.v * (height - topMargin - margin)
    }))
    readonly property var shown: placed.filter(star => star.skill !== Sky.landing)
    readonly property bool empty: shown.length === 0

    function pointOf(skill) {
        const star = placed.find(star => star.skill === skill)
        return star ? Qt.point(star.x, star.y) : null
    }

    function edgeTo(index) {
        const from = shown[index - 1]
        const to = shown[index]
        const reach = to.skill === Sky.fresh ? drawn : 1
        return [Qt.point(from.x, from.y), Qt.point(from.x + (to.x - from.x) * reach, from.y + (to.y - from.y) * reach)]
    }

    Connections {
        target: Sky

        function onLanded(skill) {
            if (Theme.motion && root.shown.some(star => star.skill === skill))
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
            strokeColor: Qt.rgba(0.725, 0.784, 1, root.lineOpacity)
            strokeWidth: 0.8
            fillColor: "transparent"

            PathMultiline {
                paths: root.shown.slice(1).map((_, i) => root.edgeTo(i + 1))
            }
        }
    }

    Repeater {
        model: root.shown

        delegate: Item {
            id: star

            required property var modelData
            required property int index
            readonly property bool fresh: modelData.skill === Sky.fresh
            readonly property bool sparkle: fresh || modelData.kind === 3 || root.shown.length < 3 || index === root.shown.length - 1
            readonly property real radius: 1.1 + modelData.kind * 0.55
            readonly property real sparkleSize: fresh ? 14 : 12

            x: modelData.x
            y: modelData.y

            Rectangle {
                visible: !star.sparkle
                x: -star.radius
                y: -star.radius
                width: 2 * star.radius
                height: width
                radius: star.radius
                color: "white"
                antialiasing: true
            }

            Star {
                visible: star.sparkle
                x: -star.sparkleSize / 2
                y: -star.sparkleSize / 2
                size: star.sparkleSize
                viewBox: 12
                color: star.fresh ? Theme.gold : "white"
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
