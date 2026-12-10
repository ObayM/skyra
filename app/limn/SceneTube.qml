import QtQuick
import QtQuick.Shapes
import Limn

Item {
    id: tube

    required property var model
    readonly property var parts: model.parts

    anchors.fill: parent
    z: model.layer
    visible: model.shown
    opacity: model.alpha

    Repeater {
        model: tube.parts.length

        Shape {
            id: part

            required property int index
            readonly property var spec: tube.parts[index]
            property real shown: spec.opacity

            anchors.fill: parent
            preferredRendererType: Shape.CurveRenderer
            opacity: shown

            Behavior on shown {
                NumberAnimation {
                    duration: 400
                    easing.type: Easing.InOutQuad
                }
            }

            ShapePath {
                strokeColor: "transparent"
                fillColor: part.spec.fillColor
                fillRule: ShapePath.WindingFill

                PathMultiline {
                    paths: part.spec.fill
                }
            }

            ShapePath {
                strokeColor: part.spec.strokeColor
                strokeWidth: part.spec.width
                fillColor: "transparent"
                joinStyle: ShapePath.RoundJoin
                capStyle: ShapePath.RoundCap

                PathMultiline {
                    paths: part.spec.strokes
                }
            }
        }
    }
}
