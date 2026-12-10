pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: root

    required property var groups
    required property string last

    signal opened(string id)

    readonly property real band: 120
    readonly property real nameWidth: 148
    readonly property real gap: 28

    contentHeight: groups.length * band
    clip: true
    boundsBehavior: Flickable.StopAtBounds

    Controls.ScrollBar.vertical: ScrollThumb {}

    Repeater {
        model: root.groups

        delegate: Item {
            id: row

            required property var modelData
            required property int index
            readonly property var widths: modelData.lessons.map(lesson => Math.max(56, Math.min(140, 40 + lesson.stars.length * 11)))
            readonly property var starts: widths.reduce((xs, w, i) => xs.concat([i ? Math.max(xs[i - 1] + widths[i - 1] * 0.55 + 14, i > 1 ? xs[i - 2] + widths[i - 2] + root.gap : 0) : 0]), [])
            readonly property real extrasWidth: modelData.extras.length ? 64 : 0
            readonly property real natural: (widths.length ? starts[widths.length - 1] + widths[widths.length - 1] : 0) + extrasWidth
            readonly property real squeeze: Math.max(0.75, Math.min(1, lane.width / Math.max(1, natural)))

            y: index * root.band
            width: root.width
            height: root.band

            Text {
                anchors.verticalCenter: parent.verticalCenter
                anchors.verticalCenterOffset: -8
                width: root.nameWidth - 20
                elide: Text.ElideRight
                horizontalAlignment: Text.AlignLeft
                text: row.modelData.name
                color: Theme.secondText
                font.pixelSize: Theme.sizeSmall
            }

            Flickable {
                id: lane

                x: root.nameWidth
                width: parent.width - x
                height: parent.height
                contentWidth: row.natural * row.squeeze
                contentX: Math.max(0, contentWidth - width)
                interactive: contentWidth > width
                clip: interactive
                flickableDirection: Flickable.HorizontalFlick
                boundsBehavior: Flickable.StopAtBounds

                Text {
                    visible: !row.modelData.lessons.length
                    y: (parent.height - height) / 2 - 8
                    text: "No lessons yet"
                    color: Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                }

                Repeater {
                    model: row.modelData.lessons

                    delegate: SkyLesson {
                        required property var modelData
                        required property int index

                        x: row.starts[index] * row.squeeze
                        y: root.band / 2 - 10 + (index % 2 ? 20 : -24) - height / 2 + Sky.hash(modelData.id) % 9 - 4
                        width: row.widths[index] * row.squeeze
                        height: 46
                        lesson: modelData
                        bright: modelData.id === root.last
                        onClicked: root.opened(modelData.id)
                    }
                }

                Repeater {
                    model: row.modelData.extras

                    delegate: Rectangle {
                        required property var modelData

                        readonly property var spot: {
                            const roll = Sky.random(Sky.hash(modelData.skill))
                            return { size: 2.2 + Math.floor(roll() * 2) * 0.8, u: roll(), v: roll() }
                        }

                        x: row.natural * row.squeeze - row.extrasWidth + 8 + spot.u * (row.extrasWidth - 16)
                        y: root.band / 2 - 10 + (spot.v - 0.5) * 44
                        width: spot.size
                        height: spot.size
                        radius: spot.size / 2
                        color: "white"
                        opacity: 0.6
                        antialiasing: true
                    }
                }
            }
        }
    }
}
