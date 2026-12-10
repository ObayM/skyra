pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: root

    required property var groups
    required property string last
    property string chosen

    signal opened(string id)
    signal picked(string id)

    readonly property var big: groups.find(group => group.id === chosen) ?? groups[0] ?? null
    readonly property real strip: groups.length > 1 ? 112 : 0
    readonly property real head: 30
    readonly property var route: arrange()

    function arrange() {
        const lessons = big?.lessons ?? []
        const room = height - strip - head
        if (!lessons.length || width <= 0 || room <= 0)
            return { spots: [], end: null }
        const phase = Sky.random(Sky.hash(big.id || "free study"))() * 2 * Math.PI
        const shapeFor = lines => {
            const natural = Math.min(220, width / Math.ceil(lessons.length / lines) / 1.12)
            const lineHeight = natural * 0.4 + 2 * Math.min(28, natural * 0.16) + 44
            return { lines, natural, lineHeight, fit: Math.min(1, room / (lines * lineHeight)) }
        }
        const best = Array.from({ length: lessons.length }, (_, i) => shapeFor(i + 1))
                          .reduce((a, b) => b.natural * b.fit > a.natural * a.fit + 1 ? b : a)
        const { lines, natural, lineHeight, fit } = best
        const perLine = Math.ceil(lessons.length / lines)
        const w = natural * fit, h = w * 0.4, swing = Math.min(28, natural * 0.16) * fit, pitch = w * 1.12
        const top = head + Math.max(0, (room - lines * lineHeight * fit) / 2)
        const spots = lessons.map((lesson, k) => ({
            lesson,
            x: (k % perLine) * pitch,
            y: top + Math.floor(k / perLine) * lineHeight * fit + swing + swing * Math.sin(phase + k * 1.1),
            w,
            h
        }))
        const end = spots[spots.length - 1]
        return { spots, end: { x: Math.min(end.x + w, width - 56), y: end.y + h / 2 } }
    }

    Text {
        visible: root.big !== null
        width: Math.min(implicitWidth, root.width)
        elide: Text.ElideRight
        horizontalAlignment: Text.AlignLeft
        text: root.big?.name ?? ""
        color: Theme.secondText
        font.pixelSize: Theme.sizeSmall
    }

    Text {
        visible: root.big !== null && !root.big.lessons.length
        anchors.horizontalCenter: parent.horizontalCenter
        y: root.head + (root.height - root.strip - root.head - height) / 2
        width: Math.min(implicitWidth, root.width)
        wrapMode: Text.Wrap
        horizontalAlignment: Text.AlignHCenter
        text: `Your lessons in ${Prose.isolated(root.big?.name ?? "")} show up here. Ask something below to start one.`
        color: Theme.secondText
        font.pixelSize: Theme.sizeSecond
    }

    Repeater {
        model: root.route.end ? root.big.extras : []

        delegate: Rectangle {
            required property var modelData

            readonly property var spot: {
                const roll = Sky.random(Sky.hash(modelData.skill))
                return { size: 2.2 + Math.floor(roll() * 2) * 0.8, u: roll(), v: roll() }
            }

            x: root.route.end.x + 12 + spot.u * 44
            y: root.route.end.y + (spot.v - 0.5) * 48
            width: spot.size
            height: spot.size
            radius: spot.size / 2
            color: "white"
            opacity: 0.6
            antialiasing: true
        }
    }

    Repeater {
        model: root.route.spots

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

    Repeater {
        model: root.strip ? root.groups : []

        delegate: Pressable {
            id: cluster

            required property var modelData
            required property int index
            readonly property real slot: Math.min(220, root.width / root.groups.length)
            readonly property bool chosen: modelData.id === root.big?.id
            readonly property real reach: Math.min(1, (slot - 24) / 170)

            x: index * slot
            y: root.height - root.strip
            width: slot
            height: root.strip
            enabled: !chosen
            Accessible.role: Accessible.Button
            Accessible.name: modelData.name
            onClicked: root.picked(modelData.id)

            Repeater {
                model: cluster.modelData.lessons

                delegate: SkyLesson {
                    required property var modelData
                    required property int index
                    readonly property real turn: index * 2.39996 + Sky.hash(cluster.modelData.id || "free study") % 7

                    x: cluster.width / 2 + Math.cos(turn) * Math.sqrt(index) * 27 * cluster.reach - width / 2
                    y: 42 + Math.sin(turn) * Math.sqrt(index) * 11 - height / 2
                    width: 46 * cluster.reach
                    height: 18
                    enabled: false
                    dot: 0.55
                    titled: false
                    lesson: modelData
                    bright: modelData.id === root.last
                    lifted: cluster.containsMouse || cluster.chosen
                    lineOpacity: cluster.containsMouse || cluster.chosen ? 0.6 : 0.12
                }
            }

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                y: parent.height - height
                width: Math.min(implicitWidth, parent.width - 16)
                elide: Text.ElideRight
                text: cluster.modelData.name
                color: cluster.containsMouse || cluster.chosen ? Theme.text : Theme.secondText
                font.pixelSize: Theme.sizeSmall

                Behavior on color {
                    ColorAnimation {
                        duration: Theme.hoverDuration
                    }
                }
            }
        }
    }
}
