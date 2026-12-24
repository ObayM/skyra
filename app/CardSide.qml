import QtQuick
import Limn

Column {
    id: side

    property string text
    property var scene: null
    property string picture
    property string notation
    property int size: Theme.sizeBody
    property int weight: Font.Normal
    property color color: Theme.text
    property int centredLines

    spacing: 18

    ProseText {
        visible: side.text !== ""
        width: parent.width
        markdown: side.text
        notation: side.notation
        centredLines: side.centredLines
        color: side.color
        font.pixelSize: side.size
        font.weight: side.weight
        font.letterSpacing: -0.011 * side.size
        lineHeight: side.size * 1.5
        paragraphGap: Theme.paragraphGap
    }

    Loader {
        id: stage

        active: !!side.scene
        visible: active
        width: parent.width

        sourceComponent: SceneView {
            imageFolder: ChatStore.figures
            unsupportedText: qsTr("Skyra cannot draw this scene yet.")
            Component.onCompleted: {
                notation = side.notation
                json = JSON.stringify(side.scene)
            }
        }
    }

    Image {
        visible: side.picture !== ""
        anchors.horizontalCenter: parent.horizontalCenter
        width: Math.min(parent.width, implicitWidth, implicitHeight ? 360 * implicitWidth / implicitHeight : parent.width)
        height: implicitWidth ? width * implicitHeight / implicitWidth : 0
        source: side.picture ? `${ChatStore.figures}/${side.picture}` : ""
        mipmap: true
        asynchronous: true
    }
}
