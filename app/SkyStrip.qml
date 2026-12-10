pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes

Item {
    id: root

    property string sky
    property var plan: null

    function pointOf(skill) {
        const point = stars.pointOf(skill)
        return point ? stars.mapToItem(root, point.x, point.y) : null
    }

    readonly property var dust: {
        let seed = 11
        const next = () => (seed = seed * 16807 % 2147483647) / 2147483647
        return Array.from({ length: 46 }, (_, i) => ({
            x: next() * 296,
            y: next() * 190,
            radius: 0.35 + next() * 0.7,
            opacity: 0.12 + next() * 0.5,
            twinkles: i % 6 === 0,
            delay: i * 90
        }))
    }

    property real clock

    function twinkle(base, time) {
        if (time < 0)
            return base
        return base + (0.25 - base) * (1 - Math.cos(2 * Math.PI * time / 5000)) / 2
    }

    clip: true

    Shape {
        id: glow

        readonly property real radius: root.height * 0.95

        x: root.width * 0.72 - radius
        y: -radius
        width: 2 * radius
        height: 2 * radius
        transform: Scale {
            origin.x: glow.radius
            origin.y: glow.radius
            xScale: root.width * 1.2 / glow.radius
        }

        ShapePath {
            strokeColor: "transparent"
            fillGradient: RadialGradient {
                centerX: glow.radius
                centerY: glow.radius
                centerRadius: glow.radius
                focalX: glow.radius
                focalY: glow.radius

                GradientStop { position: 0; color: "#111c52" }
                GradientStop { position: 0.46; color: "#070b22" }
                GradientStop { position: 0.76; color: Qt.rgba(7 / 255, 11 / 255, 34 / 255, 0) }
            }

            PathRectangle {
                width: 2 * glow.radius
                height: 2 * glow.radius
            }
        }
    }

    Repeater {
        model: root.dust

        delegate: Rectangle {
            required property var modelData

            x: modelData.x - modelData.radius
            y: modelData.y - modelData.radius
            width: 2 * modelData.radius
            height: width
            radius: modelData.radius
            color: "white"
            opacity: modelData.twinkles ? root.twinkle(modelData.opacity, root.clock - modelData.delay) : modelData.opacity
            antialiasing: true
        }
    }

    Timer {
        interval: 100
        running: root.visible && Theme.motion && root.Window.active
        repeat: true
        onTriggered: root.clock += interval
    }

    Constellation {
        id: stars

        sky: root.sky
        plan: root.plan
        width: parent.width
        height: 132
        margin: 22
        topMargin: 18
    }

    Rectangle {
        y: parent.height * 0.58
        width: parent.width
        height: parent.height * 0.42
        gradient: Gradient {
            GradientStop { position: 0; color: Qt.rgba(Theme.sidebar.r, Theme.sidebar.g, Theme.sidebar.b, 0) }
            GradientStop { position: 1; color: Theme.sidebar }
        }
    }
}
