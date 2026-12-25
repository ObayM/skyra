pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes

Pressable {
    id: root

    required property var lesson
    property bool bright
    property real dot: 1
    property bool lifted: containsMouse
    property real lineOpacity: lifted ? 0.75 : bright ? 0.55 : 0.2
    property real starOpacity: bright || lifted ? 1 : 0.55
    property bool titled: true

    readonly property var stars: lesson.stars.filter(star => !star.dropped)
    readonly property var shape: Sky.shape(lesson.stars.map(star => star.skill)).filter((_, i) => !lesson.stars[i].dropped)
    readonly property var points: shape.map(star => ({ x: star.u * Sky.areaWidth, y: star.v * Sky.areaHeight }))
    readonly property real minX: Math.min(...points.map(p => p.x))
    readonly property real maxX: Math.max(...points.map(p => p.x))
    readonly property real minY: Math.min(...points.map(p => p.y))
    readonly property real maxY: Math.max(...points.map(p => p.y))
    readonly property real fit: Math.min((width - 8) / Math.max(1, maxX - minX), (height - 8) / Math.max(1, maxY - minY),
                                         1.6 * Math.min(width / Sky.areaWidth, height / Sky.areaHeight))
    readonly property var placed: points.length ? shape.map((star, i) => ({
        skill: star.skill,
        kind: star.kind,
        planned: stars[i].planned,
        faded: !!stars[i].faded,
        held: !!stars[i].held && !stars[i].planned,
        x: width / 2 + (points[i].x - (minX + maxX) / 2) * fit,
        y: height / 2 + (points[i].y - (minY + maxY) / 2) * fit
    })) : [{ skill: "", kind: 1, planned: true, held: false, x: width / 2, y: height / 2 }]
    readonly property bool unlit: !stars.length
    readonly property var lit: placed.filter(star => !star.planned)
    readonly property int newest: bright ? placed.reduce((found, star, i) => star.planned ? found : i, -1) : -1
    readonly property real starsBottom: Math.max(...placed.map(star => star.y))

    z: lifted ? 1 : 0
    layer.enabled: false
    Accessible.role: Accessible.Button
    Accessible.name: lesson.title

    Shape {
        anchors.fill: parent
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeColor: Qt.alpha(Theme.starLine, root.lineOpacity)
            strokeWidth: 0.8
            fillColor: "transparent"

            Behavior on strokeColor {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }

            PathMultiline {
                paths: root.lit.slice(1).map((star, i) => [Qt.point(root.lit[i].x, root.lit[i].y), Qt.point(star.x, star.y)])
            }
        }
    }

    Repeater {
        model: root.placed

        delegate: Item {
            id: star

            required property var modelData
            required property int index
            readonly property bool newest: index === root.newest
            readonly property bool sparkle: modelData.planned ? !root.unlit : newest || modelData.held || modelData.kind === 3 && root.dot >= 1
            readonly property real radius: (root.unlit ? 1.6 : modelData.planned ? 1.1 : 0.9 + modelData.kind * 0.5) * root.dot
            readonly property real sparkleSize: modelData.planned ? 7 : newest ? 12 : 9
            readonly property bool twinkles: !modelData.planned && Sky.hash(modelData.skill) % 13 === 0

            x: modelData.x
            y: modelData.y
            opacity: root.unlit ? (root.bright || root.lifted ? 0.7 : 0.4) : modelData.planned ? 0.35 : modelData.faded ? root.starOpacity * 0.45 : root.starOpacity

            Behavior on opacity {
                NumberAnimation {
                    duration: Theme.hoverDuration
                }
            }

            Item {
                id: glint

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
                    color: star.modelData.held ? Theme.gold : Theme.starInk
                    path: "M6 0Q6 6 12 6Q6 6 6 12Q6 6 0 6Q6 6 6 0z"
                }
            }

            SequentialAnimation {
                running: star.twinkles && Theme.motion && root.visible && root.Window.active
                loops: Animation.Infinite
                onStopped: glint.opacity = 1

                PauseAnimation {
                    duration: Sky.hash(star.modelData.skill) % 4000
                }
                OpacityAnimator {
                    target: glint
                    to: 0.3
                    duration: 2400
                    easing.type: Easing.InOutSine
                }
                OpacityAnimator {
                    target: glint
                    to: 1
                    duration: 2400
                    easing.type: Easing.InOutSine
                }
            }
        }
    }

    Rectangle {
        visible: opacity > 0
        opacity: root.titled && root.lifted ? 1 : 0
        anchors.horizontalCenter: parent.horizontalCenter
        y: root.starsBottom + 6
        width: title.width + 12
        height: title.height + 4
        radius: Theme.radiusRow
        color: Theme.night

        Behavior on opacity {
            NumberAnimation {
                duration: Theme.hoverDuration
            }
        }

        Text {
            id: title

            anchors.centerIn: parent
            width: Math.min(implicitWidth, 260)
            elide: Text.ElideRight
            text: root.lesson.title
            color: Theme.secondText
            font.pixelSize: Theme.sizeSmall
        }
    }
}
