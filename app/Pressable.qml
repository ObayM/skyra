import QtQuick

MouseArea {
    property real pressScale: Theme.pressScale

    hoverEnabled: true
    cursorShape: Qt.PointingHandCursor
    scale: pressed && Theme.motion ? pressScale : 1
    layer.enabled: scale !== 1
    layer.smooth: true

    Behavior on scale {
        NumberAnimation {
            duration: Theme.pressDuration
            easing.type: Easing.Bezier
            easing.bezierCurve: Theme.spring
        }
    }
}
