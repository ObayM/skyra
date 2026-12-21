pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: field

    readonly property var dust: {
        let seed = 3
        const next = () => (seed = seed * 16807 % 2147483647) / 2147483647
        return Array.from({ length: 220 }, () => ({
            x: next() * 1200,
            y: next() * 700,
            radius: 0.35 + next() * 0.7,
            opacity: 0.12 + next() * 0.5
        }))
    }
    readonly property real zoom: Math.max(width / 1200, height / 700)

    Repeater {
        model: field.dust

        delegate: Rectangle {
            required property var modelData

            readonly property real cx: field.width / 2 + (modelData.x - 600) * field.zoom
            readonly property real cy: field.height / 2 + (modelData.y - 350) * field.zoom
            readonly property real fade: Math.max(0, 1 - Math.hypot((cx - field.width * 0.5) / (field.width * 0.7), (cy - field.height * 0.3) / (field.height * 0.7)))

            x: cx - radius
            y: cy - radius
            width: 2 * radius
            height: width
            radius: modelData.radius * field.zoom
            color: Theme.starInk
            opacity: modelData.opacity * fade
            antialiasing: true
        }
    }
}
