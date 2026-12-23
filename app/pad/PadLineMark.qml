import QtQuick
import QtQuick.Shapes

Item {
    id: mark

    property var line
    property bool wrong
    property bool correct
    property bool mirrored
    property real sheetWidth

    readonly property real corner: PadTheme.radiusMark
    readonly property real barWidth: 3
    readonly property real barInset: corner - Math.sqrt(corner * corner - (corner - barWidth) * (corner - barWidth))

    x: 10
    y: line.y - 6
    width: sheetWidth - 20
    height: Math.max(line.height + 12, 2 * corner + 4)

    Item {
        anchors.fill: parent
        opacity: mark.wrong ? 1 : 0
        transform: Scale {
            origin.x: mark.width / 2
            xScale: mark.mirrored ? -1 : 1
        }

        Behavior on opacity {
            NumberAnimation {
                duration: mark.wrong ? PadTheme.dialogDuration : PadTheme.dialogDuration * PadTheme.leaveFactor
            }
        }

        Rectangle {
            anchors.fill: parent
            radius: mark.corner
            color: PadTheme.softRedFill
        }

        Shape {
            anchors.fill: parent
            preferredRendererType: Shape.CurveRenderer

            ShapePath {
                strokeColor: "transparent"
                fillColor: PadTheme.softRed

                PathSvg {
                    path: `M${mark.barWidth} ${mark.barInset}A${mark.corner} ${mark.corner} 0 0 0 0 ${mark.corner}L0 ${mark.height - mark.corner}A${mark.corner} ${mark.corner} 0 0 0 ${mark.barWidth} ${mark.height - mark.barInset}Z`
                }
            }
        }
    }

    PadIcon {
        x: (mark.mirrored ? Math.max(mark.line.x - 10 - PadTheme.iconSize, 10) : Math.min(mark.line.x + mark.line.width + 10, mark.sheetWidth - PadTheme.iconSize - 10)) - mark.x
        anchors.verticalCenter: parent.verticalCenter
        path: PadTheme.tickPath
        opacity: mark.correct ? 1 : 0

        Behavior on opacity {
            NumberAnimation {
                duration: mark.correct ? PadTheme.dialogDuration : PadTheme.dialogDuration * PadTheme.leaveFactor
            }
        }
    }
}
