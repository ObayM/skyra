pragma ComponentBehavior: Bound

import QtQuick

Rectangle {
    id: pad

    property string tool: "pen"
    property string title: qsTr("Pad")
    property string checkBlocked
    property bool wide
    property real penHeight
    readonly property alias ink: ink
    readonly property bool empty: ink.empty
    readonly property var lines: ink.lines
    readonly property bool drawing: input.active
    readonly property string checkReason: ink.empty ? qsTr("Write on the pad first") : checkBlocked

    readonly property real inkBottom: ink.lines.reduce((bottom, line) => Math.max(bottom, line.y + line.height), 0)
    readonly property real inkRight: ink.lines.reduce((right, line) => Math.max(right, line.x + line.width), 0)
    readonly property real view: penHeight > 0 ? Math.min(sheet.height, penHeight - header.height) : sheet.height
    readonly property real above: sheet.height - view
    readonly property real paperHeight: wide || inkBottom > view ? Math.ceil((inkBottom + view) / PadTheme.paperStep) * PadTheme.paperStep : view
    readonly property real furthest: Math.max(0, paperHeight - view)
    readonly property real scrolled: Math.min(scroll, furthest)
    property real scroll

    signal checkRequested
    signal edited

    function markWrong(line) {
        const found = ink.markWrong(line)
        const box = found ? ink.lines[line - 1] : null
        if (box && (box.y < scrolled - above || box.y + box.height > scrolled + view))
            scrollTo(box.y + box.height / 2 - view / 2)
        return found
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

    function scrollTo(y) {
        if (!drawing)
            scroll = Math.max(0, Math.min(y, furthest))
    }

    function slideUp() {
        const last = lines[lines.length - 1]
        const room = scrolled + view - inkBottom
        if (!last || drawing || above === 0 || room < 0 || room > PadTheme.lineRoom || last.height > view / 3)
            return
        slide.to = Math.max(scrolled, Math.min(last.y - PadTheme.dotSpacing, furthest))
        slide.restart()
    }

    function load(json) {
        slide.stop()
        const loaded = ink.fromJson(json)
        const last = lines[lines.length - 1]
        scroll = above > 0 && last && inkBottom > view - PadTheme.lineRoom ? Math.max(0, Math.min(last.y - PadTheme.dotSpacing, furthest)) : 0
        return loaded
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

    onDrawingChanged: if (drawing) slide.stop()

    NumberAnimation {
        id: slide

        target: pad
        property: "scroll"
        duration: PadTheme.motion ? PadTheme.slideDuration : 0
        easing.type: Easing.Bezier
        easing.bezierCurve: PadTheme.ease
    }

    Timer {
        id: rest

        interval: PadTheme.restBeforeSlide
        onTriggered: pad.slideUp()
    }

    Item {
        id: header

        z: 1
        y: pad.wide ? parent.height - height : 0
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
                tipAbove: pad.wide
                selected: pad.tool === "pen"
                onClicked: pad.tool = "pen"
            }

            PadTool {
                icon: PadTheme.eraserPath
                name: qsTr("Eraser")
                tipAbove: pad.wide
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
                tipAbove: pad.wide
                enabled: ink.canUndo
                onClicked: ink.undo()
            }

            PadTool {
                icon: PadTheme.clearPath
                name: qsTr("Clear pad")
                tipAbove: pad.wide
                enabled: !ink.empty
                onClicked: pad.askClear()
            }

            Item {
                visible: pad.wide
                width: 8
                height: 1
            }

            PadButton {
                visible: pad.wide
                small: true
                anchors.verticalCenter: parent.verticalCenter
                label: qsTr("Check my work")
                enabled: !pad.checkReason
                onClicked: pad.checkRequested()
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

        y: pad.wide ? 1 : header.height
        height: (pad.wide ? header.y : footer.y) - y
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.leftMargin: 1
        anchors.rightMargin: pad.furthest > 0 ? PadTheme.scrollWidth : 1
        clip: true

        PadSheet {
            readonly property real before: Math.ceil(pad.above / PadTheme.dotSpacing) * PadTheme.dotSpacing

            y: paper.y - before
            width: parent.width
            height: paper.height + before
            color: PadTheme.dots
            spacing: PadTheme.dotSpacing
        }

        Item {
            id: paper

            y: pad.above - pad.scrolled
            width: parent.width
            height: pad.paperHeight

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
                onEdited: {
                    pad.edited()
                    rest.restart()
                }

                Behavior on fadedOpacity {
                    NumberAnimation {
                        duration: PadTheme.dialogDuration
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

                onPointChanged: if (rest.running) rest.restart()
                cursorShape: sheet.erasing ? Qt.BlankCursor : Qt.CrossCursor
            }
        }

        Rectangle {
            visible: pad.above > 0
            width: parent.width
            height: pad.above
            topLeftRadius: PadTheme.radiusPad
            color: Qt.alpha(PadTheme.surface, 0.5)
        }

        Column {
            anchors.horizontalCenter: parent.horizontalCenter
            y: pad.above + (pad.view - height) / 2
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

        WheelHandler {
            acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
            onWheel: event => pad.scrollTo(pad.scrolled - (event.pixelDelta.y || event.angleDelta.y / 2))
        }
    }

    Rectangle {
        visible: pad.above > 0
        x: 1
        y: sheet.y + pad.above - 1
        width: parent.width - 2
        height: 1
        color: PadTheme.inputLineHover
    }

    MouseArea {
        id: scroller

        property real grip

        function follow() {
            pad.scrollTo((mouseY - grip) / (height - thumb.height) * pad.furthest)
        }

        y: sheet.y + pad.above
        height: pad.view
        anchors.right: parent.right
        width: PadTheme.scrollWidth
        visible: pad.furthest > 0
        hoverEnabled: true
        onPressed: {
            grip = mouseY >= thumb.y && mouseY <= thumb.y + thumb.height ? mouseY - thumb.y : thumb.height / 2
            follow()
        }
        onPositionChanged: if (pressed) follow()

        Rectangle {
            id: thumb

            anchors.horizontalCenter: parent.horizontalCenter
            y: pad.furthest > 0 ? pad.scrolled / pad.furthest * (parent.height - height) : 0
            width: 6
            height: Math.max(48, parent.height * pad.view / pad.paperHeight)
            radius: 3
            color: scroller.pressed ? PadTheme.secondText : scroller.containsMouse ? PadTheme.faintText : PadTheme.inputLineHover
        }
    }

    Item {
        id: footer

        anchors.bottom: parent.bottom
        width: parent.width
        height: check.height + 24
        visible: !pad.wide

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
        y: pad.wide ? header.y - height + 4 : header.height - 4
        width: Math.max(question.implicitWidth, choices.implicitWidth) + 32
        height: column.implicitHeight + 32
        radius: PadTheme.radiusCard
        color: PadTheme.raised
        border.color: PadTheme.inputLine
        transformOrigin: pad.wide ? Item.Bottom : LayoutMirroring.enabled ? Item.TopLeft : Item.TopRight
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
