pragma ComponentBehavior: Bound

import QtQuick

Rectangle {
    id: pad

    property string tool: "pen"
    property string title: qsTr("Pad")
    property string checkBlocked
    readonly property alias ink: ink
    readonly property bool empty: ink.empty
    readonly property var lines: ink.lines
    readonly property bool drawing: input.active
    readonly property string checkReason: ink.empty ? qsTr("Write on the pad first") : checkBlocked

    signal checkRequested
    signal edited

    function markWrong(line) {
        return ink.markWrong(line)
    }

    function markRight() {
        return ink.markRight()
    }

    function clearMarks() {
        ink.clearMarks()
    }

    function undo() {
        ink.undo()
    }

    function save() {
        return ink.toJson()
    }

    function load(json) {
        return ink.fromJson(json)
    }

    function exportImage(path) {
        return ink.exportImage(path)
    }

    function askClear() {
        confirm.shown = !ink.empty
    }

    implicitWidth: PadTheme.padWidth
    color: PadTheme.surface
    radius: PadTheme.radiusPad
    border.color: PadTheme.surfaceLine

    Item {
        id: header

        z: 1
        width: parent.width
        height: 56

        Text {
            anchors.left: parent.left
            anchors.leftMargin: 18
            y: 12 + (36 - height) / 2
            text: pad.title
            color: PadTheme.text
            font.pixelSize: PadTheme.sizeBody
            font.weight: Font.DemiBold
        }

        Row {
            anchors.right: parent.right
            anchors.rightMargin: 12
            y: 12
            spacing: 2

            PadTool {
                icon: PadTheme.penPath
                name: qsTr("Pen")
                selected: pad.tool === "pen"
                onClicked: pad.tool = "pen"
            }

            PadTool {
                icon: PadTheme.eraserPath
                name: qsTr("Eraser")
                selected: pad.tool === "eraser"
                onClicked: pad.tool = "eraser"
            }

            Item {
                width: 8
                height: 1
            }

            PadTool {
                icon: PadTheme.undoPath
                name: qsTr("Undo")
                enabled: ink.canUndo
                onClicked: ink.undo()
            }

            PadTool {
                icon: PadTheme.clearPath
                name: qsTr("Clear pad")
                enabled: !ink.empty
                onClicked: pad.askClear()
            }
        }
    }

    Item {
        id: sheet

        readonly property bool erasing: pad.tool === "eraser" || hover.point.device?.pointerType === PointerDevice.Eraser

        function pressure(point) {
            return point.device.pointerType === PointerDevice.Pen ? point.pressure : -1
        }

        function erases(point) {
            return pad.tool === "eraser" || point.device.pointerType === PointerDevice.Eraser
        }

        anchors.top: header.bottom
        anchors.bottom: footer.top
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.leftMargin: 1
        anchors.rightMargin: 1
        clip: true

        PadSheet {
            anchors.fill: parent
            color: PadTheme.dots
            spacing: PadTheme.dotSpacing
        }

        Repeater {
            model: ink.lines

            delegate: PadLineMark {
                required property var modelData

                line: modelData
                sheetWidth: sheet.width
                wrong: ink.marked && ink.wrongLine === modelData.number
                correct: ink.marked && (ink.wrongLine === 0 || modelData.number < ink.wrongLine)
            }
        }

        PadInk {
            id: ink

            anchors.fill: parent
            color: PadTheme.text
            fadedOpacity: marked && wrongLine > 0 ? PadTheme.fadedLines : 1
            onEdited: pad.edited()

            Behavior on fadedOpacity {
                NumberAnimation {
                    duration: PadTheme.dialogDuration
                }
            }
        }

        Column {
            anchors.centerIn: parent
            width: parent.width - 80
            spacing: 14
            opacity: ink.empty ? 1 : 0
            visible: opacity > 0

            Behavior on opacity {
                NumberAnimation {
                    duration: ink.empty ? PadTheme.dialogDuration : PadTheme.dialogDuration * PadTheme.leaveFactor
                }
            }

            PadArt {
                anchors.horizontalCenter: parent.horizontalCenter
                opacity: 0.8
            }

            Text {
                width: parent.width
                horizontalAlignment: Text.AlignHCenter
                wrapMode: Text.Wrap
                text: qsTr("Work it out here with your pen or mouse")
                color: PadTheme.faintText
                font.pixelSize: PadTheme.sizeBody
            }
        }

        Text {
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 4
            color: PadTheme.secondText
            font.pixelSize: PadTheme.sizeSecond
            opacity: pad.checkReason ? 1 : 0

            Binding on text {
                value: pad.checkReason
                when: pad.checkReason !== ""
                restoreMode: Binding.RestoreNone
            }

            Behavior on opacity {
                NumberAnimation {
                    duration: PadTheme.hoverDuration
                }
            }
        }

        Rectangle {
            readonly property point at: input.active ? input.point.position : hover.point.position

            x: at.x - width / 2
            y: at.y - height / 2
            width: 2 * ink.eraserRadius
            height: width
            radius: width / 2
            color: "transparent"
            border.color: PadTheme.secondText
            visible: sheet.erasing && (hover.hovered || input.active)
        }

        PointHandler {
            id: input

            acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad | PointerDevice.Stylus | PointerDevice.Airbrush
            onActiveChanged: active ? ink.press(point.position, sheet.pressure(point), sheet.erases(point)) : ink.release()
            onPointChanged: if (active) ink.move(point.position, sheet.pressure(point))
        }

        HoverHandler {
            id: hover

            cursorShape: sheet.erasing ? Qt.BlankCursor : Qt.CrossCursor
        }
    }

    Item {
        id: footer

        anchors.bottom: parent.bottom
        width: parent.width
        height: check.height + 24

        PadButton {
            id: check

            x: 12
            y: 12
            width: parent.width - 24
            label: qsTr("Check my work")
            enabled: !pad.checkReason
            onClicked: pad.checkRequested()
        }
    }

    MouseArea {
        z: 2
        anchors.fill: parent
        enabled: confirm.shown
        onPressed: confirm.shown = false
    }

    Rectangle {
        id: confirm

        property bool shown
        property Item returnFocus

        z: 3
        anchors.right: parent.right
        anchors.rightMargin: 12
        y: header.height - 4
        width: Math.max(question.implicitWidth, choices.implicitWidth) + 32
        height: column.implicitHeight + 32
        radius: PadTheme.radiusCard
        color: PadTheme.raised
        border.color: PadTheme.inputLine
        transformOrigin: LayoutMirroring.enabled ? Item.TopLeft : Item.TopRight
        opacity: shown ? 1 : 0
        scale: shown || !PadTheme.motion ? 1 : 0.96
        visible: opacity > 0
        Keys.onEscapePressed: shown = false
        onShownChanged: {
            if (shown) {
                returnFocus = Window.activeFocusItem
                forceActiveFocus()
            } else if (returnFocus) {
                returnFocus.forceActiveFocus()
            }
        }

        Behavior on opacity {
            NumberAnimation {
                duration: confirm.shown ? PadTheme.dialogDuration : PadTheme.dialogDuration * PadTheme.leaveFactor
            }
        }

        Behavior on scale {
            NumberAnimation {
                duration: confirm.shown ? PadTheme.dialogDuration : PadTheme.dialogDuration * PadTheme.leaveFactor
                easing.type: Easing.Bezier
                easing.bezierCurve: PadTheme.ease
            }
        }

        Column {
            id: column

            x: 16
            y: 16
            spacing: 14

            Text {
                id: question

                text: qsTr("Clear everything on the pad?")
                color: PadTheme.text
                font.pixelSize: PadTheme.sizeNote
            }

            Row {
                id: choices

                anchors.right: parent.right
                spacing: 8

                PadButton {
                    small: true
                    kind: "second"
                    label: qsTr("Keep working")
                    onClicked: confirm.shown = false
                }

                PadButton {
                    small: true
                    label: qsTr("Clear pad")
                    onClicked: {
                        confirm.shown = false
                        ink.clear()
                    }
                }
            }
        }
    }
}
