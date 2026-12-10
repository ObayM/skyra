import QtQuick
import QtQuick.Shapes
import Limn

Item {
    id: dot

    required property var model
    required property int index
    required property LimnScene scene
    readonly property bool held: scene.grabbed === index
    readonly property real cx: model.at.x
    readonly property real cy: model.at.y

    anchors.fill: parent
    z: model.layer
    visible: model.shown
    opacity: model.alpha

    Shape {
        anchors.fill: parent
        preferredRendererType: Shape.CurveRenderer

        ShapePath {
            strokeColor: SceneTheme.guide
            strokeWidth: 1
            fillColor: "transparent"
            strokeStyle: ShapePath.DashLine
            dashPattern: [3, 6]
            capStyle: ShapePath.FlatCap

            PathMultiline {
                paths: dot.model.guides
            }
        }
    }

    Rectangle {
        visible: dot.model.draggable
        width: 32
        height: 32
        radius: 16
        x: dot.cx - 16
        y: dot.cy - 16
        color: dot.model.halo
        scale: dot.held ? 1.2 : 1

        Behavior on scale {
            enabled: SceneTheme.motion

            NumberAnimation {
                duration: 260
                easing.type: Easing.BezierSpline
                easing.bezierCurve: SceneTheme.spring
            }
        }
    }

    Rectangle {
        width: dot.model.radius * 2
        height: width
        radius: width / 2
        x: dot.cx - width / 2
        y: dot.cy - height / 2
        color: dot.model.draggable ? "white" : dot.model.open ? SceneTheme.card : dot.model.ink
        border.width: dot.model.open && !dot.model.draggable ? 2 : 0
        border.color: dot.model.ink
    }

    Text {
        visible: text !== ""
        x: (dot.model.anchor === 1 ? dot.cx - implicitWidth / 2 : dot.cx + dot.model.radius + 6) + dot.model.labelShift.x
        y: (dot.model.anchor === 1 ? dot.cy - 18 : dot.cy - dot.model.radius - 4) + dot.model.labelShift.y - baselineOffset
        text: dot.model.label
        color: SceneTheme.secondText
        font.family: SceneTheme.font
        font.pixelSize: 13
        font.features: SceneTheme.numbers
    }
}
