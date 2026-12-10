import QtQuick
import QtQuick.Window

Window {
    id: win
    width: 1100
    height: 720
    visible: true
    title: "pen test"
    color: "#faf9f6"

    property real startupMs: -1
    property int frames: 0
    property int fps: 0
    property int penEvents: 0
    property int penRate: 0
    property real pressure: 0
    property string device: "nothing yet"

    readonly property string arabicFont: "IBM Plex Sans Arabic"
    readonly property string lri: "⁦"
    readonly property string pdi: "⁩"

    onFrameSwapped: {
        frames++
        if (startupMs < 0) {
            const args = Qt.application.arguments
            const t0 = Number(args[args.length - 1])
            startupMs = t0 > 0 ? Date.now() - t0 : 0
        }
    }

    Timer {
        interval: 1000
        running: true
        repeat: true
        onTriggered: {
            win.fps = win.frames
            win.frames = 0
            win.penRate = win.penEvents
            win.penEvents = 0
        }
    }

    Column {
        id: header
        anchors { top: parent.top; left: parent.left; right: parent.right; margins: 24 }
        spacing: 6

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignRight
            font { family: win.arabicFont; pixelSize: 26 }
            color: "#1a1a1a"
            text: "إذا كان " + win.lri + "x² + 3x − 4 = 0" + win.pdi + " فإن " + win.lri + "x = 1" + win.pdi + " أو " + win.lri + "x = −4" + win.pdi + "."
        }
        Text {
            width: parent.width
            horizontalAlignment: Text.AlignRight
            font { family: win.arabicFont; pixelSize: 26 }
            color: "#9a9a9a"
            text: "إذا كان x² + 3x − 4 = 0 فإن x = 1 أو x = −4."
        }
        Text {
            width: parent.width
            horizontalAlignment: Text.AlignRight
            font.pixelSize: 12
            color: "#9a9a9a"
            text: "top line: equations isolated. grey line: same text left to Qt."
        }
    }

    Row {
        anchors { top: header.bottom; bottom: status.top; left: parent.left; right: parent.right; margins: 24 }
        spacing: 24

        Rectangle {
            id: plane
            width: (parent.width - parent.spacing) * 0.4
            height: parent.height
            radius: 12
            color: "white"
            border.color: "#e4e2dc"
            clip: true

            Rectangle { width: parent.width; height: 1; y: parent.height / 2; color: "#d0cec8" }
            Rectangle { height: parent.height; width: 1; x: parent.width / 2; color: "#d0cec8" }

            Rectangle {
                id: dot
                width: 28
                height: 28
                radius: 14
                color: drag.active ? "#c2410c" : "#ea580c"
                x: plane.width * 0.65
                y: plane.height * 0.3
                scale: drag.active ? 1.25 : 1
                Behavior on scale { SpringAnimation { spring: 5; damping: 0.4 } }

                DragHandler {
                    id: drag
                    xAxis { minimum: 0; maximum: plane.width - dot.width }
                    yAxis { minimum: 0; maximum: plane.height - dot.height }
                }
            }

            Text {
                anchors { left: parent.left; bottom: parent.bottom; margins: 12 }
                font.pixelSize: 14
                color: "#555"
                text: {
                    const px = (dot.x + 14 - plane.width / 2) / 40
                    const py = (plane.height / 2 - dot.y - 14) / 40
                    return "(" + px.toFixed(2) + ", " + py.toFixed(2) + ")"
                }
            }
        }

        Rectangle {
            id: pad
            width: (parent.width - parent.spacing) * 0.6
            height: parent.height
            radius: 12
            color: "white"
            border.color: "#e4e2dc"
            clip: true

            Canvas {
                id: ink
                anchors.fill: parent
                property var segs: []
                property bool wipe: false
                onPaint: {
                    const ctx = getContext("2d")
                    if (wipe) {
                        ctx.clearRect(0, 0, width, height)
                        wipe = false
                    }
                    ctx.lineCap = "round"
                    ctx.strokeStyle = "#1a1a1a"
                    for (const s of segs) {
                        ctx.lineWidth = s.w
                        ctx.beginPath()
                        ctx.moveTo(s.x0, s.y0)
                        ctx.lineTo(s.x1, s.y1)
                        ctx.stroke()
                    }
                    segs = []
                }
            }

            PointHandler {
                id: pen
                property bool down: false
                property real lastX
                property real lastY
                onPointChanged: {
                    if (!active) {
                        down = false
                        return
                    }
                    const p = point.position
                    win.penEvents++
                    win.pressure = point.pressure
                    if (point.device)
                        win.device = point.device.name + (point.device.pointerType === PointerDevice.Pen ? " (pen)" : " (not a pen)")
                    if (down) {
                        const pr = point.pressure > 0 ? point.pressure : 0.5
                        ink.segs.push({ x0: lastX, y0: lastY, x1: p.x, y1: p.y, w: 1 + pr * 7 })
                        ink.requestPaint()
                    }
                    down = true
                    lastX = p.x
                    lastY = p.y
                }
            }

            Rectangle {
                anchors { left: parent.left; bottom: parent.bottom; margins: 12 }
                width: 160
                height: 8
                radius: 4
                color: "#eeece6"
                Rectangle {
                    width: parent.width * win.pressure
                    height: parent.height
                    radius: 4
                    color: "#ea580c"
                }
            }

            Text {
                anchors { right: parent.right; top: parent.top; margins: 12 }
                font.pixelSize: 14
                color: "#555"
                text: "clear"
                TapHandler {
                    onTapped: {
                        ink.wipe = true
                        ink.requestPaint()
                    }
                }
            }
        }
    }

    Text {
        id: status
        anchors { bottom: parent.bottom; left: parent.left; right: parent.right; margins: 24 }
        font { family: "monospace"; pixelSize: 13 }
        color: "#555"
        text: "startup " + (win.startupMs > 0 ? Math.round(win.startupMs) + " ms" : "n/a")
            + "   frames/s " + win.fps
            + "   pen events/s " + win.penRate
            + "   pressure " + win.pressure.toFixed(2)
            + "   device: " + win.device
    }
}
