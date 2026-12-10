import QtQuick

Pressable {
    id: row

    property string heading
    property string detail
    property bool selected

    height: 67

    Rectangle {
        anchors.fill: parent
        radius: Theme.radiusRow
        color: row.selected ? Theme.selected : row.containsMouse ? Theme.hover : "transparent"

        Behavior on color {
            ColorAnimation {
                duration: Theme.hoverDuration
            }
        }
    }

    Text {
        x: 10
        y: 10
        width: parent.width - 20
        text: row.heading
        elide: Text.ElideRight
        horizontalAlignment: Text.AlignLeft
        color: Theme.text
        font.pixelSize: Theme.sizeBody
        font.weight: Font.DemiBold
    }

    Text {
        x: 10
        y: 38
        width: parent.width - 20
        text: row.detail
        elide: Text.ElideRight
        color: Theme.secondText
        font.pixelSize: Theme.sizeSmall
    }
}
