pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: path

    property Chat chat
    readonly property var names: Sky.concepts(chat?.plan)
    readonly property int next: names.findIndex(name => !Sky.lit(chat?.chatId ?? "", name))

    function pointOf(skill) {
        const index = names.findIndex(name => Sky.key(name) === Sky.key(skill))
        const row = steps.itemAt(index)
        if (!row)
            return null
        const point = row.marker.mapToItem(path, 9, 9)
        return point.y > 0 && point.y < height ? point : null
    }

    clip: true
    contentHeight: column.height + 60
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton
    Controls.ScrollBar.vertical: ScrollThumb {}

    Column {
        id: column

        x: 30
        y: 26
        width: parent.width - 48

        Text {
            width: parent.width
            bottomPadding: 12
            text: path.chat?.plan?.title || path.chat?.title || qsTr("This lesson")
            textFormat: Text.PlainText
            wrapMode: Text.Wrap
            maximumLineCount: 3
            elide: Text.ElideRight
            font.pixelSize: Theme.sizeBody
            font.weight: Font.DemiBold
            horizontalAlignment: Text.AlignLeft
            color: Theme.text
        }

        Repeater {
            id: steps

            model: path.names

            delegate: Item {
                id: step

                required property string modelData
                required property int index
                readonly property bool lit: Sky.lit(path.chat?.chatId ?? "", modelData)
                readonly property alias marker: star

                width: column.width
                height: Math.max(54, caption.height + 18)

                Rectangle {
                    visible: step.index + 1 < path.names.length
                    anchors.horizontalCenter: star.horizontalCenter
                    y: 39
                    width: 1
                    height: step.height - 24
                    color: Theme.inputLineHover
                }

                Star {
                    id: star

                    anchors.left: parent.left
                    y: 18
                    size: 18
                    color: step.lit ? Theme.gold : step.index === path.next ? Theme.text : Theme.faintText
                }

                Text {
                    id: caption

                    anchors.left: star.right
                    anchors.leftMargin: 13
                    anchors.right: parent.right
                    y: 27 - Math.min(implicitHeight, 21) / 2
                    text: path.chat?.notation === "ar" ? Prose.bookText(step.modelData) : step.modelData
                    textFormat: Text.PlainText
                    wrapMode: Text.Wrap
                    horizontalAlignment: Text.AlignLeft
                    color: step.index === path.next ? Theme.text : Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    font.weight: step.index === path.next ? Font.DemiBold : Font.Normal
                }
            }
        }
    }
}
