pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: home

    required property Library library
    property bool arabic
    property real covered
    readonly property var latest: library.latest
    readonly property var starters: arabic ? ["لماذا لا يمكن القسمة على صفر؟", "لماذا يطفو رواد الفضاء في المدار؟", "لماذا يزيل الصابون الدهون؟", "لماذا تعكس المرآة اليمين واليسار؟"]
                                           : ["Why can you never divide by zero?", "Why do astronauts float in orbit?", "Why does soap clean grease?", "Why do mirrors flip left and right?"]

    contentHeight: column.height + 40 + covered
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    Controls.ScrollBar.vertical: ScrollThumb {}

    Column {
        id: column

        visible: home.latest !== null
        x: (home.width - width) / 2
        y: 8
        width: Math.min(Theme.columnWidth, home.width - 2 * Theme.sideGutter)
        spacing: Theme.messageGap

        Text {
            anchors.left: parent.left
            topPadding: 28
            text: qsTr("Pick up where you stopped")
            color: Theme.text
            font.pixelSize: Theme.sizeTitle
            font.weight: Font.DemiBold
            font.letterSpacing: Theme.trackingTitle
        }

        ContinueCard {
            width: parent.width
            heading: Prose.isolated(home.latest?.title ?? "")
            detail: home.latest ? home.library.whereText(home.latest) : ""
            stars: home.latest ? Sky.count(star => Sky.lessonOf(star) === home.latest.chatId) : 0
            sky: home.library.constellation
            onContinued: home.library.openChat(home.latest.chatId)
        }
    }

    Column {
        visible: !column.visible
        x: (home.width - width) / 2
        y: home.height - home.covered - height - 24
        width: Math.min(Theme.columnWidth, home.width - 2 * Theme.sideGutter)
        spacing: 14

        Item {
            width: parent.width
            height: Math.max(intro.height, subjectButton.height)

            Text {
                id: intro

                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                width: parent.width - subjectButton.width - 16
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: qsTr("Ask about anything, or make a subject for a course whenever you want.")
                color: Theme.secondText
                font.pixelSize: Theme.sizeBody
            }

            Button {
                id: subjectButton

                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                kind: "second"
                small: true
                label: qsTr("New subject")
                onClicked: home.library.newSubject()
            }
        }

        Flow {
            id: starterList

            width: parent.width
            spacing: Theme.chipGap

            Repeater {
                model: home.starters

                delegate: Chip {
                    required property string modelData

                    tone: "quiet"
                    text: modelData
                    maxWidth: starterList.width
                    onClicked: home.library.send(modelData)
                }
            }
        }
    }
}
