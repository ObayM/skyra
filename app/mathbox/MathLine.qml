import QtQuick
import Limn
import Pad

Item {
    id: row

    required property int index
    required property string source
    required property string latex
    required property bool typesets

    property bool current
    property bool alone
    property bool resting
    property bool wrong
    property bool correct
    property bool faded
    property real mathSize: 18
    property string notation
    readonly property bool rightToLeft: notation === "ar"
    readonly property alias input: input
    readonly property bool editing: input.activeFocus && !resting
    readonly property real textX: 44
    readonly property real gap: 10
    readonly property real minLine: 26
    readonly property Item shown: typesets ? math : plain
    readonly property string display: "\\displaystyle " + latex

    signal typed(string text)
    signal split(int at)
    signal merge
    signal step(int by)
    signal checkAsked
    signal picked
    signal woke

    height: body.height + 2 * gap

    HoverHandler {
        id: hover

        cursorShape: Qt.IBeamCursor
    }

    TapHandler {
        enabled: !row.editing
        onTapped: row.picked()
    }

    Rectangle {
        x: 10
        y: row.gap - 6
        width: row.width - 20
        height: body.height + 12
        radius: PadTheme.radiusMark
        color: row.editing ? PadTheme.selected : hover.hovered ? PadTheme.hover : "transparent"

        Behavior on color {
            ColorAnimation {
                duration: PadTheme.hoverDuration
            }
        }
    }

    PadLineMark {
        readonly property real inkWidth: row.editing ? Math.max(input.contentWidth, row.shown.width) : row.shown.width

        line: ({ x: row.rightToLeft ? row.width - row.textX - inkWidth : row.textX, y: row.gap, width: inkWidth, height: body.height })
        sheetWidth: row.width
        mirrored: row.rightToLeft
        wrong: row.wrong
        correct: row.correct
    }

    Text {
        readonly property Item anchor: row.editing ? input : row.shown

        x: row.rightToLeft ? row.width - width - 14 : 14
        y: body.y + anchor.y + anchor.baselineOffset - baselineOffset
        width: 20
        horizontalAlignment: row.rightToLeft ? Text.AlignLeft : Text.AlignRight
        text: row.index + 1
        visible: row.editing || row.source !== "" || !row.alone
        color: row.editing ? PadTheme.secondText : PadTheme.faintText
        font.pixelSize: PadTheme.sizeSmall
        font.features: ({ "tnum": 1 })
        opacity: body.opacity
    }

    Item {
        id: body

        readonly property bool previewing: !row.editing || row.source !== ""
        readonly property real rawHeight: row.editing ? input.height + (previewing ? 6 : 0) : 0

        x: row.rightToLeft ? 20 : row.textX
        y: row.gap
        width: row.width - row.textX - 20
        height: rawHeight + (previewing ? Math.max(row.shown.height, row.source ? row.minLine : 0) : 0)
        clip: true
        opacity: row.faded ? PadTheme.fadedLines : 1

        Behavior on opacity {
            NumberAnimation {
                duration: PadTheme.dialogDuration
            }
        }

        TextInput {
            id: input

            width: parent.width
            height: row.editing ? implicitHeight : 0
            visible: row.current
            focus: row.current
            clip: true
            text: row.source
            color: PadTheme.text
            selectionColor: Qt.rgba(PadTheme.blue.r, PadTheme.blue.g, PadTheme.blue.b, 0.55)
            selectedTextColor: PadTheme.text
            selectByMouse: true
            horizontalAlignment: row.rightToLeft ? TextInput.AlignRight : TextInput.AlignLeft
            font.pixelSize: PadTheme.sizeBody
            onTextEdited: row.typed(text)
            Keys.onShortcutOverride: event => event.accepted = true

            Keys.onPressed: event => {
                const moves = [Qt.Key_Up, Qt.Key_Down, Qt.Key_Left, Qt.Key_Right, Qt.Key_Home, Qt.Key_End].includes(event.key)
                if (row.resting && !(event.modifiers & Qt.ControlModifier) && (event.text !== "" || moves))
                    row.woke()
                const enter = event.key === Qt.Key_Return || event.key === Qt.Key_Enter
                if (enter && (event.modifiers & Qt.ControlModifier))
                    row.checkAsked()
                else if (enter)
                    row.split(cursorPosition)
                else if (event.key === Qt.Key_Up)
                    row.step(-1)
                else if (event.key === Qt.Key_Down)
                    row.step(1)
                else if (event.key === Qt.Key_Backspace && cursorPosition === 0 && !selectedText && row.index > 0)
                    row.merge()
                else
                    return
                event.accepted = true
            }
        }

        LimnMath {
            id: math

            property real fit: 1
            readonly property real room: body.width

            function refit() {
                const natural = implicitWidth * row.mathSize / size
                fit = Math.max(0.7, Math.min(1, Math.floor(room / Math.max(1, natural) * 100) / 100))
            }

            objectName: row.editing ? "preview" : ""
            x: row.rightToLeft ? body.width - width : 0
            y: body.rawHeight + Math.max(0, (row.minLine - height) / 2)
            visible: row.typesets
            tex: row.typesets ? row.display : ""
            size: row.mathSize * fit
            notation: row.notation
            color: PadTheme.text
            onTexChanged: refit()
            onRoomChanged: refit()
        }

        Text {
            id: plain

            x: row.rightToLeft ? body.width - width : 0
            y: body.rawHeight + Math.max(0, (row.minLine - height) / 2)
            width: Math.min(implicitWidth, body.width)
            visible: !row.typesets && !row.editing
            text: row.source
            elide: Text.ElideRight
            horizontalAlignment: Text.AlignLeft
            color: PadTheme.text
            font.pixelSize: PadTheme.sizeBody
        }
    }
}
