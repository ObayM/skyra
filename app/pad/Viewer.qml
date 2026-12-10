import QtQuick
import Pad

Window {
    id: window

    property int frames
    property int events
    property string rates
    property string pointer: "nothing yet"
    property string note: "1 to 9 marks a line, 0 marks all right, Esc clears marks, Ctrl+Z undoes, E exports"

    width: PadTheme.padWidth + 24
    height: 820
    visible: true
    color: PadTheme.night
    title: "padview"
    onFrameSwapped: frames++

    Timer {
        interval: 1000
        running: true
        repeat: true
        onTriggered: {
            window.rates = window.frames + " frames/s, " + window.events + " pen events/s"
            window.frames = 0
            window.events = 0
        }
    }

    Item {
        x: 12
        y: 12
        width: PadTheme.padWidth
        height: window.height - 24 - status.height - 10
        focus: true

        Keys.onPressed: event => {
            if (event.key >= Qt.Key_1 && event.key <= Qt.Key_9)
                window.note = pad.markWrong(event.key - Qt.Key_0) ? "line " + (event.key - Qt.Key_0) + " marked" : "no line " + (event.key - Qt.Key_0)
            else if (event.key === Qt.Key_0)
                window.note = pad.markRight() ? "all lines marked right" : "no lines"
            else if (event.key === Qt.Key_Escape)
                pad.clearMarks()
            else if (event.key === Qt.Key_Z && (event.modifiers & Qt.ControlModifier))
                pad.undo()
            else if (event.key === Qt.Key_E)
                window.note = "exported " + JSON.stringify(pad.exportImage("/tmp/padview-export.png"))
        }

        Pad {
            id: pad

            objectName: "pad"
            anchors.fill: parent
            onCheckRequested: window.note = "check my work pressed, " + pad.lines.length + " lines"
        }

        PointHandler {
            onPointChanged: {
                if (!active)
                    return
                window.events++
                const device = point.device
                window.pointer = device.name + (device.pointerType === PointerDevice.Pen ? ", pen, pressure " + point.pressure.toFixed(2) : "")
            }
        }
    }

    Text {
        id: status

        x: 12
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 10
        width: parent.width - 24
        wrapMode: Text.Wrap
        text: window.rates + "\n" + window.pointer + "\n" + window.note
        color: PadTheme.faintText
        font.pixelSize: 12
    }
}
