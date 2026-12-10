import QtQuick

Item {
    id: flight

    required property SkyStrip strip

    property string skill
    property Item source
    property point start
    property point end
    property real progress

    readonly property point lifted: Qt.point(start.x, start.y - 14)
    readonly property point bend: Qt.point((start.x + end.x) / 2, Math.max(16, Math.min(start.y, end.y) - 90))

    function launch(newSkill, from) {
        const target = strip.visible && from ? strip.pointOf(newSkill) : null
        if (!target || !Theme.motion) {
            Sky.land(newSkill)
            return
        }
        skill = newSkill
        source = from
        start = from.mapToItem(flight, from.width / 2, from.height / 2)
        end = strip.mapToItem(flight, target.x, target.y)
        fly.restart()
    }

    function along(t) {
        if (t < 0.15) {
            const k = t / 0.15
            return Qt.point(start.x, start.y - 14 * k)
        }
        const k = (t - 0.15) / 0.85
        const a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k
        return Qt.point(a * lifted.x + b * bend.x + c * end.x, a * lifted.y + b * bend.y + c * end.y)
    }

    function sizeAt(t) {
        if (t < 0.15)
            return 0.5 + 0.7 * t / 0.15
        if (t < 0.55)
            return 1.2 + 0.1 * (t - 0.15) / 0.4
        return 1.3 - 0.7 * (t - 0.55) / 0.45
    }

    onProgressChanged: if (progress < 0.15) start = source.mapToItem(flight, source.width / 2, source.height / 2)

    Connections {
        target: Sky

        function onFlying(skill, from) {
            flight.launch(skill, from)
        }
    }

    Star {
        readonly property point at: flight.along(flight.progress)

        visible: fly.running
        x: at.x - size / 2
        y: at.y - size / 2
        size: 18
        scale: flight.sizeAt(flight.progress)
        opacity: Math.min(1, flight.progress / 0.15)
        color: Theme.gold
    }

    NumberAnimation {
        id: fly

        target: flight
        property: "progress"
        from: 0
        to: 1
        duration: 800
        easing.type: Easing.Bezier
        easing.bezierCurve: [0.4, 0, 0.2, 1, 1, 1]
        onFinished: Sky.land(flight.skill)
    }
}
