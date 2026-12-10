pragma ComponentBehavior: Bound

import QtQuick

Row {
    id: thinking

    property string label: qsTr("Skyra is thinking")

    spacing: 6

    Repeater {
        model: 3

        delegate: Star {
            id: star

            required property int index

            anchors.verticalCenter: parent.verticalCenter
            size: 12
            color: Theme.secondText
            opacity: 0.3
            scale: Theme.motion ? 0.88 : 1

            SequentialAnimation {
                running: thinking.visible
                PauseAnimation { duration: star.index * 200 }
                SequentialAnimation {
                    loops: Animation.Infinite
                    ParallelAnimation {
                        NumberAnimation { target: star; property: "opacity"; to: 1; duration: 500; easing.type: Easing.InOutSine }
                        NumberAnimation { target: star; property: "scale"; to: 1; duration: 500; easing.type: Easing.InOutSine }
                    }
                    ParallelAnimation {
                        NumberAnimation { target: star; property: "opacity"; to: 0.3; duration: 900; easing.type: Easing.InOutSine }
                        NumberAnimation { target: star; property: "scale"; to: Theme.motion ? 0.88 : 1; duration: 900; easing.type: Easing.InOutSine }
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
