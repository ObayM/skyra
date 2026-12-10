pragma Singleton

import QtQuick

QtObject {
    property bool motion: true

    readonly property color surface: "#111111"
    readonly property color raised: "#171717"
    readonly property color text: "#f5f5f5"
    readonly property color secondText: "#a1a1a1"
    readonly property color faintText: "#6b6b6b"
    readonly property color line: Qt.rgba(1, 1, 1, 0.08)
    readonly property color surfaceLine: "#232323"
    readonly property color inputLine: Qt.rgba(1, 1, 1, 0.11)
    readonly property color inputLineHover: Qt.rgba(1, 1, 1, 0.22)
    readonly property color hover: Qt.rgba(1, 1, 1, 0.04)
    readonly property color selected: Qt.rgba(1, 1, 1, 0.06)
    readonly property color dots: Qt.rgba(1, 1, 1, 0.09)
    readonly property color night: "#000000"
    readonly property color blue: "#346bf1"
    readonly property color softRed: "#ff8f8f"
    readonly property color softRedFill: Qt.rgba(1, 0.561, 0.561, 0.08)

    readonly property int radiusRow: 10
    readonly property int radiusButton: 12
    readonly property int radiusCard: 16
    readonly property int radiusPad: 18
    readonly property int radiusMark: 8

    readonly property int sizeBody: 16
    readonly property int sizeNote: 15
    readonly property int sizeSecond: 14
    readonly property int sizeSmall: 13

    readonly property int padWidth: 400
    readonly property int dotSpacing: 22
    readonly property int iconSize: 18
    readonly property real iconStroke: 1.7
    readonly property real fadedLines: 0.45

    readonly property int pressDuration: 140
    readonly property int hoverDuration: 150
    readonly property int dialogDuration: 260
    readonly property real leaveFactor: 0.7
    readonly property real pressScale: 0.97
    readonly property var spring: [0.2, 1.3, 0.4, 1, 1, 1]
    readonly property var ease: [0.3, 0.9, 0.3, 1, 1, 1]

    readonly property string penPath: "M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16z"
    readonly property string eraserPath: "M8.5 20.5L3.7 15.7a1.5 1.5 0 0 1 0-2.1l9.9-9.9a1.5 1.5 0 0 1 2.1 0l4.6 4.6a1.5 1.5 0 0 1 0 2.1L11 20.5M20.5 20.5h-12M8 10l6 6"
    readonly property string undoPath: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"
    readonly property string clearPath: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"
    readonly property string tickPath: "M5 12.5l4.5 4.5L19 7.5"
}
