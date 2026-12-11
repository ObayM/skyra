pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Shapes
import Limn
import "answers.mjs" as Answers

Item {
    id: board

    property var card
    property string picked
    property int over: -1
    property var sizes: []

    readonly property var exercise: card.exercise
    readonly property var value: card.shown
    readonly property var lastTry: card.tries[card.tries.length - 1] ?? []
    readonly property Item figure: card.figure
    readonly property Item plot: figure ? figure.plot : null
    readonly property bool inviting: !card.done && (picked !== "" || ghost.carried)
    readonly property real labelWidth: plot ? Math.min(200, plot.width * 0.5) : 200
    readonly property var spots: {
        if (!plot)
            return []
        figure.scene.height
        return exercise.pins.map(pin => spotOf(pin))
    }
    readonly property var labels: plot ? Answers.layoutPlaced(spots, value.map((held, i) => (held === null ? null : sizes[i] ?? null)), { w: plot.width, h: plot.height }) : []

    implicitHeight: card.done ? 0 : tray.implicitHeight

    function spotOf(pin) {
        const centre = Answers.spotCentre(pin)
        const at = figure.scene.toPixel(centre[0], centre[1])
        if (pin.w === undefined)
            return { x: at.x, y: at.y }
        const low = figure.scene.toPixel(pin.x, pin.y)
        const high = figure.scene.toPixel(pin.x + pin.w, pin.y + pin.h)
        return { x: at.x, y: at.y, region: { x: low.x, y: high.y, w: high.x - low.x, h: low.y - high.y } }
    }

    function spotAt(px, py) {
        let best = -1
        let nearest = 18
        const inside = r => r && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
        spots.forEach((spot, i) => {
            if (inside(spot.region) || inside(labels[i]?.box)) {
                best = i
                nearest = 0
                return
            }
            const away = spot.region ? Infinity : Math.hypot(px - spot.x, py - spot.y)
            if (away <= nearest) {
                best = i
                nearest = away
            }
        })
        return best
    }

    function pointerSpot(source, mouse) {
        const at = source.mapToItem(plot, mouse.x, mouse.y)
        return spotAt(at.x, at.y)
    }

    function measure(index, need) {
        const next = sizes.slice()
        next[index] = need
        sizes = next
    }

    function put(spot, name) {
        const next = value.map(held => (held === name ? null : held))
        next[spot] = name
        picked = ""
        card.place(next)
    }

    function tapName(name) {
        if (!card.done)
            picked = picked === name ? "" : name
    }

    function tapSpot(spot) {
        if (card.done)
            return
        if (picked !== "") {
            put(spot, picked)
            return
        }
        const held = value[spot]
        if (held === null)
            return
        const next = value.slice()
        next[spot] = null
        card.place(next)
        picked = held
    }

    function lift(source, name, from) {
        const at = source.mapToItem(board, 0, 0)
        ghost.x = at.x
        ghost.y = at.y
        ghost.text = name
        ghost.from = from
    }

    function follow(source, mouse) {
        over = ghost.carried ? pointerSpot(source, mouse) : -1
    }

    function land(source, mouse) {
        if (ghost.carried) {
            const spot = pointerSpot(source, mouse)
            if (spot >= 0 && spot !== ghost.from)
                put(spot, ghost.text)
        }
        ghost.carried = false
        over = -1
    }

    function toneOf(index) {
        if (card.marks[index])
            return "wrong"
        return card.revealed ? "answer" : ""
    }

    function ink(tone) {
        return tone === "wrong" ? Theme.softRed : tone === "answer" ? Theme.text : Theme.blueLight
    }

    Item {
        parent: board.plot
        anchors.fill: parent
        visible: !!board.plot
        z: 1e6

        Repeater {
            model: board.exercise.pins

            delegate: Item {
                id: spot

                required property int index

                readonly property var at: board.spots[index] ?? { x: 0, y: 0 }
                readonly property var region: at.region ?? null
                readonly property bool held: board.value[index] !== null
                readonly property string tone: board.toneOf(index)
                readonly property bool armed: board.inviting && (board.over === index || !held)

                x: region ? region.x : at.x - 18
                y: region ? region.y : at.y - 18
                width: region ? region.w : 36
                height: region ? region.h : 36

                Rectangle {
                    visible: !!spot.region
                    anchors.fill: parent
                    anchors.margins: 2
                    radius: 6
                    color: spot.held ? Qt.alpha(board.ink(spot.tone), spot.tone === "answer" ? 0.08 : 0.1)
                         : spot.armed ? Qt.alpha(Theme.blueLight, board.over === spot.index ? 0.16 : 0.08) : "transparent"
                    border.width: spot.armed && !spot.held ? 1.5 : 0
                    border.color: Theme.blueLight
                }

                Shape {
                    visible: !!spot.region && !spot.held && !spot.armed
                    anchors.fill: parent
                    preferredRendererType: Shape.CurveRenderer

                    ShapePath {
                        strokeColor: Theme.blueLight
                        strokeWidth: 1.5
                        fillColor: "transparent"
                        strokeStyle: ShapePath.DashLine
                        dashPattern: [5 / 1.5, 4 / 1.5]

                        PathRectangle {
                            x: 2
                            y: 2
                            width: Math.max(0, spot.width - 4)
                            height: Math.max(0, spot.height - 4)
                            radius: 6
                        }
                    }
                }

                Rectangle {
                    visible: !spot.region && spot.armed && !spot.held
                    anchors.centerIn: parent
                    width: 26
                    height: 26
                    radius: 13
                    color: Qt.alpha(Theme.blueLight, board.over === spot.index ? 0.28 : 0.14)
                }

                Rectangle {
                    visible: !spot.region
                    anchors.centerIn: parent
                    width: 14
                    height: 14
                    radius: 7
                    color: spot.held ? board.ink(spot.tone) : Theme.surface
                    border.width: 2
                    border.color: board.ink(spot.tone)
                }

                Rectangle {
                    visible: hit.activeFocus
                    anchors.fill: parent
                    anchors.margins: spot.region ? -2 : 6
                    radius: spot.region ? 8 : width / 2
                    color: "transparent"
                    border.width: 2
                    border.color: Theme.blueLight
                }

                MouseArea {
                    id: hit

                    anchors.fill: parent
                    enabled: !board.card.done
                    cursorShape: Qt.PointingHandCursor
                    activeFocusOnTab: true
                    Accessible.role: Accessible.Button
                    Accessible.name: [qsTr("Spot %1 of %2").arg(spot.index + 1).arg(board.exercise.pins.length), board.value[spot.index] ?? ""].filter(Boolean).join(", ")
                    onClicked: board.tapSpot(spot.index)
                    Keys.onSpacePressed: board.tapSpot(spot.index)
                    Keys.onReturnPressed: board.tapSpot(spot.index)
                }
            }
        }

        Repeater {
            model: board.exercise.pins

            delegate: Item {
                id: label

                required property int index

                readonly property string name: board.value[index] ?? ""
                readonly property string struck: board.card.revealed && (board.lastTry[index] ?? null) !== null && board.lastTry[index] !== name ? board.lastTry[index] : ""
                readonly property string tone: board.toneOf(index)
                readonly property var place: board.labels[index] ?? null
                readonly property var leader: place?.leader ?? null
                readonly property var need: ({ w: Math.max(nameText.width, struckText.visible ? struckText.width : 0) + 24, h: nameText.implicitHeight + (struckText.visible ? struckText.implicitHeight : 0) + 8 })

                anchors.fill: parent
                visible: name !== "" && !!place
                onNeedChanged: board.measure(index, need)
                Component.onCompleted: board.measure(index, need)

                Rectangle {
                    visible: !!label.leader
                    x: label.leader ? label.leader[0] : 0
                    y: label.leader ? label.leader[1] - height / 2 : 0
                    width: label.leader ? Math.hypot(label.leader[2] - label.leader[0], label.leader[3] - label.leader[1]) : 0
                    height: 1.5
                    transformOrigin: Item.Left
                    rotation: label.leader ? Math.atan2(label.leader[3] - label.leader[1], label.leader[2] - label.leader[0]) * 180 / Math.PI : 0
                    antialiasing: true
                    color: board.ink(label.tone)
                }

                Rectangle {
                    id: pill

                    readonly property var box: label.place?.box ?? { x: 0, y: 0, w: 0, h: 0 }

                    x: box.x + box.w / 2 - width / 2
                    y: box.y + box.h / 2 - height / 2
                    width: label.need.w
                    height: label.need.h
                    scale: label.place?.scale ?? 1
                    radius: Theme.radiusChip
                    opacity: ghost.carried && ghost.from === label.index ? 0.4 : 1
                    color: label.tone === "wrong" ? Qt.tint(Theme.raised, Theme.softRedFill) : Theme.raised
                    border.color: label.tone === "wrong" ? Theme.softRedLine : label.tone === "answer" ? Theme.text : Theme.surfaceInputLineHover

                    Column {
                        anchors.centerIn: parent

                        Text {
                            id: struckText

                            visible: label.struck !== ""
                            anchors.horizontalCenter: parent.horizontalCenter
                            width: Math.min(implicitWidth, board.labelWidth - 24)
                            text: label.struck
                            elide: Text.ElideRight
                            color: Theme.softRed
                            font.pixelSize: Theme.sizeHint
                            font.strikeout: true
                        }

                        LimnMathText {
                            id: nameText

                            anchors.horizontalCenter: parent.horizontalCenter
                            width: Math.min(implicitWidth, board.labelWidth - 24)
                            text: label.name
                            notation: board.card.notation
                            color: label.tone === "wrong" ? Theme.softRed : Theme.text
                            font.pixelSize: Theme.sizeSmall
                            lineHeight: 1.4
                        }
                    }

                    MouseArea {
                        id: grip

                        anchors.fill: parent
                        enabled: !board.card.done
                        cursorShape: Qt.PointingHandCursor
                        preventStealing: true
                        drag.target: enabled ? ghost : null
                        drag.threshold: 6
                        onPressed: board.lift(pill, label.name, label.index)
                        onClicked: board.tapSpot(label.index)
                        onPositionChanged: mouse => board.follow(grip, mouse)
                        onReleased: mouse => board.land(grip, mouse)
                        drag.onActiveChanged: if (drag.active) ghost.carried = true
                    }
                }
            }
        }
    }

    Flow {
        id: tray

        visible: !board.card.done
        width: parent.width
        spacing: Theme.chipGap

        Repeater {
            model: Answers.trayOrder(board.exercise)

            delegate: Chip {
                id: token

                required property string modelData

                text: modelData
                notation: board.card.notation
                maxWidth: board.width
                tone: board.picked === modelData ? "armed" : ""
                opacity: board.value.includes(modelData) || ghost.carried && ghost.from < 0 && ghost.text === modelData ? 0.4 : 1
                preventStealing: true
                drag.target: ghost
                drag.threshold: 6
                onPressed: board.lift(token, modelData, -1)
                onClicked: board.tapName(modelData)
                onPositionChanged: mouse => board.follow(token, mouse)
                onReleased: mouse => board.land(token, mouse)
                drag.onActiveChanged: if (drag.active) ghost.carried = true
            }
        }
    }

    Rectangle {
        id: ghost

        property string text
        property int from: -1
        property bool carried

        visible: carried
        z: 2
        width: ghostLabel.width + 28
        height: Math.max(40, ghostLabel.implicitHeight + 12)
        radius: Theme.radiusChip
        color: Theme.raised
        border.color: Theme.blueLight

        LimnMathText {
            id: ghostLabel

            anchors.centerIn: parent
            width: Math.min(implicitWidth, board.width - 28)
            text: ghost.text
            notation: board.card.notation
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            lineHeight: 1.55
        }
    }
}
