pragma Singleton

import QtQuick

QtObject {
    property bool motion: true

    readonly property color night: "#121212"
    readonly property color sidebar: "#0d0d0d"
    readonly property color surface: "#1b1b1b"
    readonly property color raised: "#242424"
    readonly property color text: "#ececec"
    readonly property color secondText: "#a8a8a8"
    readonly property color faintText: "#787878"
    readonly property color line: Qt.rgba(1, 1, 1, 0.08)
    readonly property color inputLine: Qt.rgba(1, 1, 1, 0.11)
    readonly property color inputLineHover: Qt.rgba(1, 1, 1, 0.22)
    readonly property color surfaceLine: "#2a2a2a"
    readonly property color surfaceInputLine: "#343434"
    readonly property color surfaceInputLineHover: "#4b4b4b"
    readonly property color edgeLight: Qt.rgba(1, 1, 1, 0.05)
    readonly property color hover: Qt.rgba(1, 1, 1, 0.04)
    readonly property color selected: Qt.rgba(1, 1, 1, 0.06)
    readonly property color blue: "#346bf1"
    readonly property color blueLight: "#5a91ff"
    readonly property color selection: Qt.rgba(0.353, 0.569, 1, 0.35)
    readonly property color gold: "#ffd479"
    readonly property color softRed: "#ff8f8f"
    readonly property color softRedFill: Qt.rgba(1, 0.561, 0.561, 0.08)
    readonly property color softRedLine: Qt.rgba(1, 0.561, 0.561, 0.28)

    readonly property int radiusRow: 10
    readonly property int radiusButton: 6
    readonly property int radiusNote: 6
    readonly property int radiusCard: 14
    readonly property int radiusBubble: 10
    readonly property int radiusPad: 8
    readonly property int radiusComposer: 19
    readonly property int radiusChip: 6

    readonly property int sizeWordmarkFirstRun: 44
    readonly property int sizeTitle: 28
    readonly property int sizeHeading: 17
    readonly property int sizeBody: 16
    readonly property int sizeNote: 15
    readonly property int sizeSecond: 14
    readonly property int sizeSmall: 13
    readonly property int sizeHint: 12
    readonly property real bodyLineHeight: sizeBody * 1.55
    readonly property real tracking: -0.011 * sizeBody
    readonly property real trackingTitle: -0.02 * sizeTitle
    readonly property real trackingWordmark: -0.04 * sizeWordmarkFirstRun

    readonly property int sidebarWidth: 250
    readonly property int padGap: 12
    readonly property int mainMinimum: 440
    readonly property int topBarHeight: 54
    readonly property int columnWidth: 720
    readonly property int sideGutter: 24
    readonly property int messageGap: 18
    readonly property int turnGap: 28
    readonly property int paragraphGap: 14
    readonly property int chipGap: 8
    readonly property int rowPadding: 10
    readonly property int cardPadding: 20
    readonly property int iconSize: 18
    readonly property int minPressable: 32

    readonly property int pressDuration: 140
    readonly property int hoverDuration: 150
    readonly property int panelDuration: 320
    readonly property int arriveDuration: 260
    readonly property int fadeDuration: 180
    readonly property int menuInDuration: 120
    readonly property int menuOutDuration: 80
    readonly property real rowPressScale: 0.99
    readonly property real leaveFactor: 0.7
    readonly property real pressScale: 0.97
    readonly property real arriveRise: 8
    readonly property var spring: [0.2, 1.3, 0.4, 1, 1, 1]
    readonly property var ease: [0.3, 0.9, 0.3, 1, 1, 1]
    readonly property var glide: [0.4, 0, 0.2, 1, 1, 1]

    readonly property var numbers: ({ "tnum": 1 })

    readonly property string starPath: "M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11z"
    readonly property string freeIcon: "M128,24A104,104,0,0,0,36.18,176.88L24.83,210.93a16,16,0,0,0,20.24,20.24l34.05-11.35A104,104,0,1,0,128,24Zm0,192a87.87,87.87,0,0,1-44.06-11.81,8,8,0,0,0-6.54-.67L40,216,52.47,178.6a8,8,0,0,0-.66-6.54A88,88,0,1,1,128,216Z"
}
