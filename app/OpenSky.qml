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

    function overlaps(x, y, w, h, boxes, gap) {
        const x0 = x - gap, y0 = y - gap, x1 = x + w + gap, y1 = y + h + gap
        for (let i = 0; i < boxes.length; i++) {
            const b = boxes[i]
            if (x0 < b.x + b.w && b.x < x1 && y0 < b.y + b.h && b.y < y1)
                return true
        }
        return false
    }

    function bounds(boxes) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        for (let i = 0; i < boxes.length; i++) {
            const b = boxes[i]
            if (b.x < minX) minX = b.x
            if (b.y < minY) minY = b.y
            if (b.x + b.w > maxX) maxX = b.x + b.w
            if (b.y + b.h > maxY) maxY = b.y + b.h
        }
        return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
    }

    function clusterOf(group, size) {
        const next = Sky.random(Sky.hash(group.id || "free study"))
        const turn = next() * 2 * Math.PI
        const boxes = []
        const gap = size * 0.1
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        for (const lesson of group.lessons) {
            const w = size * Math.min(1, 0.4 + 0.075 * lesson.stars.length), h = Math.max(32, w * 0.42)
            const hw = w / 2, hh = h / 2
            for (let t = 0; t < 3000; t++) {
                const angle = turn + t * 0.45
                const x = Math.cos(angle) * t * 2.4 - hw
                const y = Math.sin(angle) * t - hh
                const outside = boxes.length === 0 || x + w + gap <= minX || x - gap >= maxX || y + h + gap <= minY || y - gap >= maxY
                if (outside || !overlaps(x, y, w, h, boxes, gap)) {
                    boxes.push({ lesson, x, y, w, h })
                    if (x < minX) minX = x
                    if (y < minY) minY = y
                    if (x + w > maxX) maxX = x + w
                    if (y + h > maxY) maxY = y + h
                    break
                }
            }
        }
        const core = boxes.length ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : { x: 0, y: -20, w: 0, h: 14 }
        const mid = core.x + core.w / 2
        const name = { x: mid - group.name.length * 3.6 - 6, y: core.y + core.h + 2, w: group.name.length * 7.2 + 12, h: 20, text: group.name }
        const extras = boxes.length ? [] : [{ x: mid - 3, y: core.y - 3, w: 6, h: 6, kind: 1, hint: true, held: false }]
        const taken = boxes.concat(extras, [name])
        for (const extra of group.extras) {
            const roll = Sky.random(Sky.hash(extra.skill))
            for (let i = 0; i < 40; i++) {
                const angle = roll() * 2 * Math.PI
                const out = 8 + roll() * 16
                const sx = mid + Math.cos(angle) * (core.w / 2 + out) - 3
                const sy = core.y + core.h / 2 + Math.sin(angle) * (core.h / 2 + out * 0.6) - 3
                const kind = Math.floor(roll() * 2)
                if (!overlaps(sx, sy, 6, 6, taken, 6)) {
                    const spot = { x: sx, y: sy, w: 6, h: 6, kind, hint: false, held: !!extra.held }
                    extras.push(spot)
                    taken.push(spot)
                    break
                }
            }
        }
        return { boxes, extras, name, bounds: bounds(taken) }
    }

    function place(clusters, w, seed, width, height) {
        const stretch = Math.max(1, Math.min(2.6, width / height))
        const placed = []
        const rects = []
        const gap = w * 0.35
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        for (const cluster of clusters) {
            const b = cluster.bounds
            const bw = b.w, bh = b.h, hbw = bw / 2, hbh = bh / 2
            const turn = Sky.random(Sky.hash(cluster.id) + seed * 7919)() * 2 * Math.PI
            let spot = null
            for (let t = 0; t < 6000; t++) {
                const angle = turn + t * 0.12
                const rx = Math.cos(angle) * t * 0.4 * stretch - hbw
                const ry = Math.sin(angle) * t * 0.4 - hbh
                const outside = rects.length === 0 || rx + bw + gap <= minX || rx - gap >= maxX || ry + bh + gap <= minY || ry - gap >= maxY
                if (outside || !overlaps(rx, ry, bw, bh, rects, gap)) {
                    spot = { x: rx, y: ry, w: bw, h: bh }
                    break
                }
            }
            if (!spot)
                return null
            placed.push({ cluster, rect: spot })
            rects.push(spot)
            if (spot.x < minX) minX = spot.x
            if (spot.y < minY) minY = spot.y
            if (spot.x + spot.w > maxX) maxX = spot.x + spot.w
            if (spot.y + spot.h > maxY) maxY = spot.y + spot.h
        }
        if (!placed.length)
            return []
        const allW = maxX - minX, allH = maxY - minY
        if (allW > width || allH > height)
            return null
        const ox = (width - allW) / 2 - minX, oy = (height - allH) / 2 - minY
        return placed.map(p => ({ cluster: p.cluster, dx: p.rect.x + ox - p.cluster.bounds.x, dy: p.rect.y + oy - p.cluster.bounds.y }))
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
            color: modelData.held ? Theme.gold : Theme.starInk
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
