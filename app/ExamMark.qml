import QtQuick
import Limn

Item {
    id: line

    property int number
    property string result
    property string concept
    property bool star
    property bool lights
    property string chatId
    property string subject
    property string notation
    property bool flying

    readonly property real firstLine: clause.font.pixelSize * 1.55

    implicitHeight: Math.max(firstLine, words.implicitHeight)

    function light() {
        if (!star || Sky.has(concept))
            return
        flying = true
        Sky.light(concept, chatId, subject, starMark)
    }

    Component.onCompleted: if (lights) Qt.callLater(light)

    Connections {
        target: Sky

        function onLanded(skill) {
            if (line.flying && Sky.key(skill) === Sky.key(line.concept))
                line.flying = false
        }
    }

    Star {
        id: starMark

        visible: line.star
        opacity: line.flying ? 0 : 1
        anchors.left: parent.left
        y: (line.firstLine - size) / 2
        size: 16
        color: Theme.gold
    }

    Icon {
        visible: !line.star
        anchors.left: parent.left
        y: (line.firstLine - size) / 2
        size: 16
        color: line.result === "partly" ? Theme.secondText : Exam.tone(line.result)
        path: line.result === "right" ? "M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z" : "M229.66,157.66l-48,48a8,8,0,0,1-11.32-11.32L204.69,160H128A104.11,104.11,0,0,1,24,56a8,8,0,0,1,16,0,88.1,88.1,0,0,0,88,88h76.69l-34.35-34.34a8,8,0,0,1,11.32-11.32l48,48A8,8,0,0,1,229.66,157.66Z"
        directional: line.result !== "right"
    }

    Text {
        id: clause

        anchors.left: parent.left
        anchors.leftMargin: 24
        height: line.firstLine
        verticalAlignment: Text.AlignVCenter
        text: Exam.markLine(line.result, line.number)
        color: Exam.tone(line.result)
        font.pixelSize: Theme.sizeSecond
        font.weight: Font.Medium
        font.features: Theme.numbers
    }

    LimnMathText {
        id: words

        anchors.left: clause.right
        anchors.leftMargin: 6
        width: Math.min(implicitWidth, line.width - 30 - clause.width)
        text: line.star ? qsTr("%1 is now in your sky").arg(line.concept) : line.concept
        notation: line.notation
        color: line.star ? Theme.gold : Theme.secondText
        font.pixelSize: Theme.sizeSecond
        lineHeight: 1.55
    }
}
