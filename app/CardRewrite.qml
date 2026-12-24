pragma ComponentBehavior: Bound

import QtQuick

Rectangle {
    id: rewrite

    property var offer: ({ cards: [] })
    property var progress: ({})
    property string notation
    readonly property string choice: progress.choice ?? ""

    signal chosen(var progress)

    implicitHeight: column.height + 32
    radius: Theme.radiusCard
    color: Theme.surface
    border.color: Theme.surfaceLine

    Column {
        id: column

        x: 16
        y: 16
        width: parent.width - 32
        spacing: 14

        Column {
            visible: !!rewrite.offer.old && rewrite.choice !== "kept"
            width: parent.width
            spacing: 6

            Text {
                anchors.left: parent.left
                text: qsTr("Old card")
                color: Theme.faintText
                font.pixelSize: Theme.sizeSmall
            }

            CardSide {
                width: parent.width
                text: rewrite.offer.old?.front ?? ""
                notation: rewrite.notation
                size: Theme.sizeSecond
                color: Theme.secondText
            }

            CardSide {
                width: parent.width
                text: rewrite.offer.old?.back ?? ""
                notation: rewrite.notation
                size: Theme.sizeSecond
                color: Theme.faintText
            }
        }

        Repeater {
            model: rewrite.offer.cards

            Column {
                id: fresh

                required property var modelData
                required property int index

                width: column.width
                spacing: 8

                Rectangle {
                    width: parent.width
                    height: 1
                    color: Theme.line
                }

                Text {
                    anchors.left: parent.left
                    text: rewrite.offer.cards.length > 1 ? qsTr("New card %1").arg(fresh.index + 1) : qsTr("New card")
                    color: Theme.faintText
                    font.pixelSize: Theme.sizeSmall
                }

                CardSide {
                    width: parent.width
                    text: fresh.modelData.front
                    scene: fresh.modelData.frontScene ?? null
                    picture: fresh.modelData.frontPicture ?? ""
                    notation: rewrite.notation
                    weight: Font.Medium
                }

                CardSide {
                    width: parent.width
                    text: fresh.modelData.back
                    scene: fresh.modelData.backScene ?? null
                    picture: fresh.modelData.backPicture ?? ""
                    notation: rewrite.notation
                    size: Theme.sizeNote
                    color: Theme.secondText
                }
            }
        }

        Row {
            visible: rewrite.choice === ""
            anchors.left: parent.left
            spacing: 10

            Button {
                small: true
                label: qsTr("Replace")
                onClicked: rewrite.chosen({ choice: "replaced" })
            }

            Button {
                small: true
                kind: "second"
                label: qsTr("Keep old card")
                onClicked: rewrite.chosen({ choice: "kept" })
            }
        }

        Text {
            visible: rewrite.choice !== ""
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            wrapMode: Text.Wrap
            text: rewrite.choice === "kept" ? qsTr("You kept the old card.") : qsTr("The new card is saved. It keeps its review dates.")
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }
    }
}
