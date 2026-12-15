pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: card

    property var plan: null
    property string chatId
    property string notation

    readonly property var concepts: Sky.concepts(plan)
    readonly property bool rtl: {
        const words = concepts.join(" ")
        return (words.match(/[؀-ۿ]+/g) ?? []).length > (words.match(/[A-Za-z]+/g) ?? []).length
    }

    implicitHeight: column.implicitHeight

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusCard
        color: Theme.surface
        border.color: Theme.surfaceLine
    }

    Column {
        id: column

        x: 16
        width: parent.width - 32
        topPadding: 12
        bottomPadding: 12
        spacing: 2

        Text {
            anchors.left: parent.left
            height: 30
            text: qsTr("This lesson")
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Repeater {
            model: card.concepts

            delegate: Item {
                id: row

                required property string modelData
                required property int index
                readonly property bool lit: Sky.lit(card.chatId, modelData)

                width: column.width
                height: 30
                LayoutMirroring.enabled: card.rtl
                LayoutMirroring.childrenInherit: true

                Text {
                    id: number

                    width: 26
                    anchors.left: parent.left
                    anchors.verticalCenter: parent.verticalCenter
                    horizontalAlignment: Text.AlignLeft
                    text: row.index + 1
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeBody
                    font.features: Theme.numbers
                }

                Text {
                    anchors.left: number.right
                    anchors.right: tick.left
                    anchors.rightMargin: 12
                    anchors.verticalCenter: parent.verticalCenter
                    horizontalAlignment: Text.AlignLeft
                    elide: Text.ElideRight
                    text: card.notation === "ar" ? Prose.bookText(row.modelData) : row.modelData
                    color: Theme.text
                    font.pixelSize: Theme.sizeBody
                    font.letterSpacing: Theme.tracking
                }

                Icon {
                    id: tick

                    anchors.right: parent.right
                    anchors.verticalCenter: parent.verticalCenter
                    opacity: row.lit ? 1 : 0
                    size: 16
                    color: Theme.gold
                    path: "M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z"

                    Behavior on opacity {
                        NumberAnimation {
                            duration: Theme.fadeDuration
                        }
                    }
                }
            }
        }
    }
}
