import QtQuick
import Limn

Item {
    id: label

    required property var model
    readonly property bool math: model.tex && formula.valid

    anchors.fill: parent
    visible: model.shown
    opacity: model.alpha

    Text {
        visible: !label.math
        x: label.model.at.x - implicitWidth * label.model.anchor / 2
        y: label.model.at.y - baselineOffset
        text: label.model.label
        color: label.model.ink
        font.family: SceneTheme.font
        font.pixelSize: label.model.size
        font.weight: Font.Medium
        font.features: SceneTheme.numbers
    }

    LimnMath {
        id: formula

        visible: label.math
        width: implicitWidth
        height: implicitHeight
        x: label.model.at.x - implicitWidth * label.model.anchor / 2
        y: label.model.at.y - baselineOffset
        tex: label.model.tex ? label.model.label : ""
        color: label.model.ink
        size: label.model.size
    }
}
