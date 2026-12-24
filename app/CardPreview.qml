import QtQuick

Column {
    id: preview

    property var face
    property string notation
    property int size: 26

    spacing: 24

    CardSide {
        width: parent.width
        text: preview.face.front || qsTr("Your question shows here")
        scene: preview.face.frontScene ?? null
        picture: preview.face.frontPicture ?? ""
        color: preview.face.front ? Theme.text : Theme.faintText
        notation: preview.notation
        size: preview.size
        weight: Font.Medium
        centredLines: 3
    }

    Rectangle {
        width: parent.width
        height: 1
        color: Theme.line
    }

    CardSide {
        width: parent.width
        text: preview.face.back || qsTr("Your answer shows here")
        scene: preview.face.backScene ?? null
        picture: preview.face.backPicture ?? ""
        color: preview.face.back ? Theme.text : Theme.faintText
        notation: preview.notation
        size: Math.round(preview.size * 0.73)
        centredLines: 3
    }
}
