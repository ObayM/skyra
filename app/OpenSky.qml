pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: root

    required property var groups
    required property string last

    signal opened(string id)

    property size room
    readonly property var plan: arrange(room.width, room.height)

    onWidthChanged: settle.restart()
    onHeightChanged: settle.restart()

    Timer {
        id: settle

        interval: root.room.width ? 150 : 0
        onTriggered: root.room = Qt.size(root.width, root.height)
    }

    function overlaps(box, boxes, gap) {
        return boxes.some(b => box.x - gap < b.x + b.w && b.x - gap < box.x + box.w && box.y - gap < b.y + b.h && b.y - gap < box.y + box.h)
    }

    function bounds(boxes) {
        const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y))
        return { x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y }
    }

    function clusterOf(group, size) {
        const next = Sky.random(Sky.hash(group.id || "free study"))
        const turn = next() * 2 * Math.PI
        const boxes = []
        for (const lesson of group.lessons) {
            const w = size * Math.min(1, 0.4 + 0.075 * lesson.stars.length), h = Math.max(32, w * 0.42)
            for (let t = 0; t < 3000; t++) {
                const angle = turn + t * 0.45
                const box = { x: Math.cos(angle) * t * 2.4 - w / 2, y: Math.sin(angle) * t - h / 2, w, h }
                if (!overlaps(box, boxes, size * 0.1)) {
                    boxes.push(Object.assign({ lesson }, box))
                    break
                }
            }
        }
        const core = bounds(boxes.length ? boxes : [{ x: 0, y: -20, w: 0, h: 14 }])
        const mid = core.x + core.w / 2
        const name = { x: mid - group.name.length * 3.6 - 6, y: core.y + core.h + 2, w: group.name.length * 7.2 + 12, h: 20, text: group.name }
        const extras = boxes.length ? [] : [{ x: mid - 3, y: core.y - 3, w: 6, h: 6, kind: 1, hint: true }]
        for (const extra of group.extras) {
            const roll = Sky.random(Sky.hash(extra.skill))
            for (let i = 0; i < 40; i++) {
                const angle = roll() * 2 * Math.PI
                const out = 8 + roll() * 16
                const spot = { x: mid + Math.cos(angle) * (core.w / 2 + out) - 3, y: core.y + core.h / 2 + Math.sin(angle) * (core.h / 2 + out * 0.6) - 3, w: 6, h: 6, kind: Math.floor(roll() * 2), hint: false }
                if (!overlaps(spot, boxes.concat(extras, [name]), 6)) {
                    extras.push(spot)
                    break
                }
            }
        }
        return { boxes, extras, name, bounds: bounds(boxes.concat(extras, [name])) }
    }

    function place(clusters, w, seed, width, height) {
        const filled = clusters.reduce((sum, cluster) => sum + cluster.bounds.w * cluster.bounds.h, 0) / (width * height)
        const spread = Math.max(0.5, Math.min(1, Math.sqrt(filled) * 1.8))
        const placed = []
        for (const cluster of clusters) {
            const b = cluster.bounds
            const next = Sky.random(Sky.hash(cluster.id) + seed * 7919)
            let wish = null
            for (let i = 0; i < 24; i++) {
                const x = width / 2 + (next() - 0.5) * Math.max(0, width * spread - b.w)
                const y = height / 2 + (next() - 0.5) * Math.max(0, height * spread - b.h)
                const room = placed.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, (p.y - y) * 1.6)), 1e9)
                if (!wish || room > wish.room)
                    wish = { x, y, room }
            }
            let spot = null
            for (let t = 0; t < 2000 && !spot; t++) {
                const x = wish.x + Math.cos(t * 0.5) * t * 1.4, y = wish.y + Math.sin(t * 0.5) * t * 0.8
                const rect = { x: x - b.w / 2, y: y - b.h / 2, w: b.w, h: b.h }
                if (rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= width && rect.y + rect.h <= height && !overlaps(rect, placed.map(p => p.rect), w * 0.5))
                    spot = { x, y, rect }
            }
            if (!spot)
                return null
            placed.push({ cluster, x: spot.x, y: spot.y, rect: spot.rect, dx: spot.rect.x - b.x, dy: spot.rect.y - b.y })
        }
        return placed
    }

    function layout(w, width, height) {
        const clusters = groups.map(group => Object.assign({ id: group.id || "free study" }, clusterOf(group, w)))
                               .sort((a, b) => b.bounds.w * b.bounds.h - a.bounds.w * a.bounds.h)
        for (let seed = 0; seed < 8; seed++) {
            const placed = place(clusters, w, seed, width, height)
            if (!placed)
                continue
            const moved = (p, box) => Object.assign({}, box, { x: box.x + p.dx, y: box.y + p.dy })
            return {
                lessons: [].concat(...placed.map(p => p.cluster.boxes.map(box => moved(p, box)))),
                extras: [].concat(...placed.map(p => p.cluster.extras.map(box => moved(p, box)))),
                names: placed.map(p => moved(p, p.cluster.name))
            }
        }
        return null
    }

    function arrange(width, height) {
        if (width <= 0 || height <= 0)
            return { lessons: [], names: [], extras: [] }
        const count = groups.reduce((n, group) => n + Math.max(1, group.lessons.length), 0)
        let w = Math.max(72, Math.min(190, Math.sqrt(width * height * 0.2 / Math.max(1, count) / 0.42)))
        for (let i = 0; i < 12; i++, w *= 0.92) {
            const plan = layout(w, width, height)
            if (plan)
                return plan
        }
        return { lessons: [], names: [], extras: [] }
    }

    Repeater {
        model: root.plan.extras

        delegate: Rectangle {
            required property var modelData

            readonly property real size: 2.2 + modelData.kind * 0.8

            x: modelData.x + 3 - size / 2
            y: modelData.y + 3 - size / 2
            width: size
            height: size
            radius: size / 2
            color: "white"
            opacity: modelData.hint ? 0.3 : 0.55
            antialiasing: true
        }
    }

    Repeater {
        model: root.plan.names

        delegate: Text {
            required property var modelData

            x: modelData.x + modelData.w / 2 - width / 2
            y: modelData.y
            text: modelData.text
            color: Theme.secondText
            font.pixelSize: Theme.sizeSmall
        }
    }

    Repeater {
        model: root.plan.lessons

        delegate: SkyLesson {
            required property var modelData

            x: modelData.x
            y: modelData.y
            width: modelData.w
            height: modelData.h
            lesson: modelData.lesson
            bright: modelData.lesson.id === root.last
            onClicked: root.opened(modelData.lesson.id)
        }
    }
}
