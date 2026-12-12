pragma ComponentBehavior: Bound

import QtQuick
import Limn

Item {
    id: card

    property var result: ({})
    property var marks: []
    property var exam: null
    property string chatId
    property string notation

    signal weakWanted
    signal againWanted

    readonly property var weak: result.weak ?? []
    readonly property int stars: Sky.count(star => Sky.lessonOf(star) === chatId)

    implicitHeight: column.implicitHeight + 2 * Theme.cardPadding

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusCard
        color: Theme.surface
        border.color: Theme.surfaceLine
    }

    Column {
        id: column

        x: Theme.cardPadding
        y: Theme.cardPadding
        width: parent.width - 2 * Theme.cardPadding

        Row {
            anchors.left: parent.left
            spacing: 8

            Icon {
                anchors.verticalCenter: parent.verticalCenter
                size: 16
                path: Exam.icon
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: [Exam.level(card.exam?.difficulty ?? ""), qsTr("%n questions", "", card.result.total ?? 0)].filter(Boolean).join(" · ")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
                font.features: Theme.numbers
            }
        }

        Text {
            anchors.left: parent.left
            topPadding: 14
            text: card.result.partly ? qsTr("%1 of %2 right, %3 partly right").arg(card.result.right).arg(card.result.total).arg(card.result.partly)
                                     : Exam.score(card.result.right ?? 0, card.result.total ?? 0)
            color: Theme.text
            font.pixelSize: Theme.sizeHeading
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
            font.features: Theme.numbers
        }

        Row {
            visible: card.stars > 0
            anchors.left: parent.left
            topPadding: 6
            spacing: 8

            Star {
                anchors.verticalCenter: parent.verticalCenter
                anchors.verticalCenterOffset: parent.topPadding / 2
                size: 14
                color: Theme.gold
            }

            Text {
                text: qsTr("%n new stars in your sky", "", card.stars)
                color: Theme.gold
                font.pixelSize: Theme.sizeSecond
                font.features: Theme.numbers
            }
        }

        Item {
            width: 1
            height: 14
        }

        Repeater {
            model: card.marks

            delegate: Item {
                id: row

                required property var modelData
                required property int index

                width: column.width
                height: Math.max(40, concept.implicitHeight + 16)

                Rectangle {
                    width: parent.width
                    height: 1
                    color: Theme.line
                }

                Text {
                    id: number

                    anchors.left: parent.left
                    width: 28
                    anchors.verticalCenter: parent.verticalCenter
                    horizontalAlignment: Text.AlignLeft
                    text: row.modelData.number
                    color: Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                    font.features: Theme.numbers
                }

                LimnMathText {
                    id: concept

                    anchors.left: number.right
                    anchors.verticalCenter: parent.verticalCenter
                    width: Math.min(implicitWidth, parent.width - number.width - outcome.width - 16)
                    text: row.modelData.concept
                    notation: card.notation
                    color: Theme.text
                    font.pixelSize: Theme.sizeNote
                    lineHeight: 1.45
                }

                Text {
                    id: outcome

                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    text: Exam.result(row.modelData.result)
                    color: row.modelData.result === "partly" ? Theme.secondText : Exam.tone(row.modelData.result)
                    font.pixelSize: Theme.sizeSecond
                    font.weight: Font.Medium
                }
            }
        }

        Rectangle {
            visible: card.marks.length > 0
            width: parent.width
            height: 1
            color: Theme.line
        }

        Item {
            visible: card.weak.length > 0
            width: parent.width
            height: weakText.implicitHeight + 14

            LimnMathText {
                id: weakText

                anchors.left: parent.left
                y: 14
                width: Math.min(implicitWidth, parent.width)
                text: qsTr("To learn again: %1").arg(card.weak.join(", "))
                notation: card.notation
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
                lineHeight: 1.55
            }
        }

        Item {
            width: 1
            height: 18
        }

        Row {
            anchors.left: parent.left
            spacing: Theme.chipGap

            Button {
                visible: card.weak.length > 0
                small: true
                label: qsTr("Learn the weak ones")
                onClicked: card.weakWanted()
            }

            Button {
                small: true
                kind: card.weak.length > 0 ? "second" : "primary"
                label: qsTr("Another exam")
                onClicked: card.againWanted()
            }
        }
    }
}
