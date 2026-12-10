import QtQuick
import Pad
import MathBox

Window {
    id: window

    property string note: "Ctrl+1 to Ctrl+9 marks a line wrong, Ctrl+0 marks all right, Esc clears marks"

    width: PadTheme.padWidth + 24
    height: 820
    visible: true
    color: PadTheme.night
    title: "mathview"

    Item {
        x: 12
        y: 12
        width: PadTheme.padWidth
        height: window.height - 24 - status.height - 10

        Keys.onPressed: event => {
            const digit = event.key - Qt.Key_0
            if (digit >= 1 && digit <= 9 && (event.modifiers & Qt.ControlModifier))
                window.note = box.markWrong(digit) ? `line ${digit} marked` : `no line ${digit}`
            else if (digit === 0 && (event.modifiers & Qt.ControlModifier))
                window.note = box.markRight() ? "all lines marked right" : "no lines"
            else if (event.key === Qt.Key_Escape)
                box.clearMarks()
            else
                return
            event.accepted = true
        }

        MathBox {
            id: box

            objectName: "box"
            anchors.fill: parent
            focus: true
            onCheckRequested: window.note = "check my work asked for:\n" + working()
            Component.onCompleted: load(JSON.stringify({ lines: ["T^2 = r^3", "T^2 = 4^3 = 12", "T = sqrt(12)", "T = 3.46 years"] }))
        }
    }

    Text {
        id: status

        x: 12
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 10
        width: parent.width - 24
        wrapMode: Text.Wrap
        text: window.note
        color: PadTheme.faintText
        font.pixelSize: 12
    }
}
