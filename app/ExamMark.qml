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
        stroke: line.result === "right" ? 2 : Theme.iconStroke
        color: line.result === "partly" ? Theme.secondText : Exam.tone(line.result)
        path: line.result === "right" ? "M5 12.5l4.5 4.5L19 7" : "M15 10l5 5-5 5M4 4v7a4 4 0 0 0 4 4h12"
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
