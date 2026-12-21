pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: bar

    property Chat chat
    property bool scrolled
    readonly property var exam: chat?.exam ?? null
    readonly property int total: exam?.count ?? 0
    readonly property var marks: chat?.marks ?? []
    readonly property bool finished: !!chat?.examEnd
    readonly property int rightCount: finished ? chat.examEnd.right : marks.filter(mark => mark.result === "right").length
    readonly property int asking: Math.min(marks.length + 1, total)
    readonly property real columnWidth: Math.min(Theme.columnWidth, width - 2 * Theme.sideGutter)
    readonly property real segmentGap: total > 10 ? 3 : 4

    visible: exam !== null
    height: visible ? 46 : 0

    Item {
        x: (bar.width - bar.columnWidth) / 2
        width: bar.columnWidth
        height: parent.height

        Row {
            anchors.left: parent.left
            y: 10
            spacing: 8

            Icon {
                anchors.verticalCenter: parent.verticalCenter
                size: 16
                path: Exam.icon
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: Exam.level(bar.exam?.difficulty ?? "")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: "·"
                color: Theme.faintText
                font.pixelSize: Theme.sizeSecond
            }

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: bar.finished ? qsTr("Finished") : Exam.question(bar.asking, bar.total)
                color: Theme.text
                font.pixelSize: Theme.sizeSecond
                font.weight: Font.Medium
                font.features: Theme.numbers
            }
        }

        Text {
            visible: bar.marks.length > 0 || bar.finished
            anchors.right: parent.right
            y: 10
            text: bar.finished ? Exam.score(bar.rightCount, bar.total) : qsTr("%n right so far", "", bar.rightCount)
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
            font.features: Theme.numbers
        }

        Row {
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 6
            spacing: bar.segmentGap

            Repeater {
                model: bar.total

                delegate: Rectangle {
                    required property int index

                    width: (bar.columnWidth - (bar.total - 1) * bar.segmentGap) / bar.total
                    height: 2
                    radius: 1
                    color: bar.finished || index < bar.marks.length ? Qt.alpha(Theme.contrast, 0.7) : index === bar.marks.length ? Theme.inputLineHover : Theme.line

                    Behavior on color {
                        ColorAnimation {
                            duration: Theme.arriveDuration
                        }
                    }
                }
            }
        }
    }

    Rectangle {
        anchors.bottom: parent.bottom
        width: parent.width
        height: 1
        color: Theme.line
        opacity: bar.scrolled ? 1 : 0

        Behavior on opacity {
            NumberAnimation {
                duration: Theme.hoverDuration
            }
        }
    }
}
