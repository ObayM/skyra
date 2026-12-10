import QtQuick

Pressable {
    id: row

    property string heading
    property string detail
    property int stars

    height: 72
    pressScale: Theme.rowPressScale

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusButton
        color: row.containsMouse ? Theme.hover : "transparent"

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Icon {
        x: 14
        anchors.verticalCenter: parent.verticalCenter
        color: Theme.text
        path: "M5 4h10l4 4v12H5zM15 4v4h4"
    }

    Column {
        x: 46
        anchors.verticalCenter: parent.verticalCenter
        width: parent.width - 60 - count.width - 14

        Text {
            width: parent.width
            text: row.heading
            elide: Text.ElideRight
            horizontalAlignment: Text.AlignLeft
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
            lineHeightMode: Text.FixedHeight
            lineHeight: Theme.bodyLineHeight
        }

        Text {
            width: parent.width
            text: row.detail
            elide: Text.ElideRight
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
            lineHeightMode: Text.FixedHeight
            lineHeight: 21
        }
    }

    Text {
        id: count

        anchors.right: parent.right
        anchors.rightMargin: 14
        anchors.verticalCenter: parent.verticalCenter
        text: `${row.stars} ★`
        color: row.stars > 0 ? Theme.gold : Theme.faintText
        font.pixelSize: Theme.sizeSecond
        font.features: Theme.numbers
    }
}
