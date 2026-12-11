pragma ComponentBehavior: Bound

import QtQuick
import Limn
import "answers.mjs" as Answers

Column {
    id: board

    property var card

    readonly property var exercise: card.exercise
    readonly property var value: card.shown
    readonly property bool byLine: exercise.by === "line"

    spacing: byLine ? 6 : 8

    function toggle(unit) {
        if (!card.done)
            card.place(Answers.toggledUnit(value, unit))
    }

    function toneOf(unit) {
        if (card.marks[unit])
            return "wrong"
        if (!value.includes(unit))
            return ""
        return card.revealed ? "answer" : "tapped"
    }

    function rightToLeft(line) {
        const words = line.map(segment => segment.text).join(" ").replace(/\$[^$]*\$/g, "")
        return (words.match(/[؀-ۿ]+/g) ?? []).length > (words.match(/[A-Za-z]+/g) ?? []).length
    }

    component Unit: Pressable {
        id: unit

        property int index
        property string text
        property real maxWidth
        property real padding

        readonly property string tone: board.toneOf(index)

        implicitWidth: label.width + 2 * padding
        implicitHeight: label.implicitHeight + 4
        enabled: !board.card.done
        pressScale: 1
        activeFocusOnTab: true
        Accessible.role: Accessible.CheckBox
        Accessible.name: text
        Accessible.checked: tone !== ""
        onClicked: board.toggle(index)
        Keys.onSpacePressed: board.toggle(index)
        Keys.onReturnPressed: board.toggle(index)

        Rectangle {
            anchors.fill: parent
            anchors.leftMargin: -3
            anchors.rightMargin: -3
            radius: 6
            color: unit.tone === "tapped" ? Theme.selection : unit.tone === "wrong" ? Theme.softRedFill : unit.containsMouse && unit.enabled ? Theme.hover : "transparent"
            border.color: unit.tone === "wrong" ? Theme.softRedLine : unit.tone === "answer" ? Theme.text : "transparent"

            Behavior on color {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }
        }

        Rectangle {
            visible: unit.activeFocus
            anchors.fill: parent
            anchors.margins: -5
            anchors.leftMargin: -6
            anchors.rightMargin: -6
            radius: 9
            color: "transparent"
            border.width: 2
            border.color: Theme.blueLight
        }

        LimnMathText {
            id: label

            anchors.left: parent.left
            anchors.leftMargin: unit.padding
            y: 2
            width: Math.min(implicitWidth, unit.maxWidth - 2 * unit.padding)
            text: unit.text
            notation: board.card.notation
            color: unit.tone === "wrong" ? Theme.softRed : Theme.text
            font.pixelSize: Theme.sizeBody
            lineHeight: 1.45
        }
    }

    Repeater {
        model: board.exercise.lines

        delegate: Flow {
            id: line

            required property var modelData

            width: board.width
            spacing: board.byLine ? 0 : 6
            LayoutMirroring.enabled: board.rightToLeft(modelData)
            LayoutMirroring.childrenInherit: true

            Repeater {
                model: board.byLine ? [] : Answers.markGroups(line.modelData)

                delegate: Row {
                    id: group

                    required property var modelData

                    Repeater {
                        model: group.modelData

                        delegate: Item {
                            id: piece

                            required property var modelData

                            readonly property bool tappable: modelData.unit !== undefined

                            implicitWidth: tappable ? unit.implicitWidth : glue.implicitWidth
                            implicitHeight: tappable ? unit.implicitHeight : glue.implicitHeight + 4

                            Unit {
                                id: unit

                                visible: piece.tappable
                                index: piece.tappable ? piece.modelData.unit : -1
                                text: piece.tappable ? piece.modelData.text : ""
                                maxWidth: line.width
                            }

                            LimnMathText {
                                id: glue

                                visible: !piece.tappable
                                y: 2
                                text: piece.tappable ? "" : piece.modelData.text
                                notation: board.card.notation
                                color: Theme.text
                                font.pixelSize: Theme.sizeBody
                                lineHeight: 1.45
                            }
                        }
                    }
                }
            }

            Unit {
                readonly property var target: board.byLine ? line.modelData.find(segment => segment.unit !== undefined) : undefined

                visible: !!target
                index: target?.unit ?? -1
                text: target?.text ?? ""
                maxWidth: line.width
                width: line.width
                padding: 10
            }
        }
    }
}
