pragma ComponentBehavior: Bound

import QtQuick

Row {
    id: thinking

    property string label: "Skyra is thinking"

    spacing: 6

    Repeater {
        model: 3

        delegate: Star {
            id: star

            required property int index

            anchors.verticalCenter: parent.verticalCenter
            size: 12
            color: Theme.secondText
            opacity: 0.2
            scale: 0.7

            SequentialAnimation {
                running: thinking.visible
                PauseAnimation { duration: star.index * 180 }
                SequentialAnimation {
                    loops: Animation.Infinite
                    ParallelAnimation {
                        NumberAnimation { target: star; property: "opacity"; to: 1; duration: 560; easing.type: Easing.InOutQuad }
                        NumberAnimation { target: star; property: "scale"; to: 1.15; duration: 560; easing.type: Easing.InOutQuad }
                    }
                    ParallelAnimation {
                        NumberAnimation { target: star; property: "opacity"; to: 0.2; duration: 840; easing.type: Easing.InOutQuad }
                        NumberAnimation { target: star; property: "scale"; to: 0.7; duration: 840; easing.type: Easing.InOutQuad }
                    }
                }
            }
        }
    }

    Text {
        anchors.verticalCenter: parent.verticalCenter
        text: thinking.label
        color: Theme.secondText
        font.pixelSize: Theme.sizeSecond
    }
}
