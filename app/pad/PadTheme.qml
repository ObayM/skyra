pragma Singleton

import QtQuick

QtObject {
    property bool motion: true
    property bool light: false

    readonly property color surface: light ? "#ffffff" : "#1a1a1a"
    readonly property color raised: light ? "#f0f0f0" : "#242424"
    readonly property color text: light ? "#1a1a1a" : "#f5f5f5"
    readonly property color secondText: light ? "#5e5e5e" : "#a8a8a8"
    readonly property color faintText: light ? "#8f8f8f" : "#787878"
    readonly property color line: light ? Qt.rgba(0, 0, 0, 0.08) : Qt.rgba(1, 1, 1, 0.08)
    readonly property color surfaceLine: light ? "#e6e6e6" : "#2c2c2c"
    readonly property color inputLine: light ? Qt.rgba(0, 0, 0, 0.13) : Qt.rgba(1, 1, 1, 0.11)
    readonly property color inputLineHover: light ? Qt.rgba(0, 0, 0, 0.26) : Qt.rgba(1, 1, 1, 0.22)
    readonly property color hover: light ? Qt.rgba(0, 0, 0, 0.04) : Qt.rgba(1, 1, 1, 0.04)
    readonly property color selected: light ? Qt.rgba(0, 0, 0, 0.06) : Qt.rgba(1, 1, 1, 0.06)
    readonly property color dots: light ? Qt.rgba(0, 0, 0, 0.12) : Qt.rgba(1, 1, 1, 0.09)
    readonly property color night: light ? "#ffffff" : "#121212"
    readonly property color blue: "#346bf1"
    readonly property color softRed: light ? "#d23f3f" : "#ff8f8f"
    readonly property color lift: light ? "#14000000" : "#55000000"
    readonly property color softRedFill: light ? Qt.rgba(0.824, 0.247, 0.247, 0.07) : Qt.rgba(1, 0.561, 0.561, 0.08)

    readonly property int radiusRow: 6
    readonly property int radiusButton: 6
    readonly property int radiusCard: 8
    readonly property int radiusPad: 16
    readonly property int radiusMark: 4

    readonly property int sizeBody: 16
    readonly property int sizeNote: 15
    readonly property int sizeSecond: 14
    readonly property int sizeSmall: 13

    readonly property int padWidth: 400
    readonly property int wideWidth: 680
    readonly property int wideMinimum: 560
    readonly property int paperStep: 800
    readonly property int scrollWidth: 20
    readonly property int lineRoom: 90
    readonly property int dotSpacing: 22
    readonly property int iconSize: 18
    readonly property real fadedLines: 0.45

    readonly property int pressDuration: 140
    readonly property int hoverDuration: 150
    readonly property int dialogDuration: 260
    readonly property int slideDuration: 420
    readonly property int restBeforeSlide: 900
    readonly property real leaveFactor: 0.7
    readonly property real pressScale: 0.97
    readonly property var spring: [0.2, 1.3, 0.4, 1, 1, 1]
    readonly property var ease: [0.3, 0.9, 0.3, 1, 1, 1]

    readonly property string penPath: "M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z"
    readonly property string eraserPath: "M225,80.4,183.6,39a24,24,0,0,0-33.94,0L31,157.66a24,24,0,0,0,0,33.94l30.06,30.06A8,8,0,0,0,66.74,224H216a8,8,0,0,0,0-16h-84.7L225,114.34A24,24,0,0,0,225,80.4ZM108.68,208H70.05L42.33,180.28a8,8,0,0,1,0-11.31L96,115.31,148.69,168Zm105-105L160,156.69,107.31,104,161,50.34a8,8,0,0,1,11.32,0l41.38,41.38a8,8,0,0,1,0,11.31Z"
    readonly property string undoPath: "M232,144a64.07,64.07,0,0,1-64,64H80a8,8,0,0,1,0-16h88a48,48,0,0,0,0-96H51.31l34.35,34.34a8,8,0,0,1-11.32,11.32l-48-48a8,8,0,0,1,0-11.32l48-48A8,8,0,0,1,85.66,45.66L51.31,80H168A64.07,64.07,0,0,1,232,144Z"
    readonly property string clearPath: "M216,48H176V40a24,24,0,0,0-24-24H104A24,24,0,0,0,80,40v8H40a8,8,0,0,0,0,16h8V208a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64h8a8,8,0,0,0,0-16ZM96,40a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8v8H96Zm96,168H64V64H192ZM112,104v64a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm48,0v64a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Z"
    readonly property string tickPath: "M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"
}
