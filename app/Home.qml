pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: home

    required property Library library
    required property Personalize prefs
    property bool arabic
    property bool composing
    property bool sidebarOpen
    property int hour: new Date().getHours()
    property var recent: []
    readonly property var latest: recent[0] ?? null
    readonly property string greeting: hour < 12 ? qsTr("Good morning") : hour < 18 ? qsTr("Good afternoon") : qsTr("Good evening")
    readonly property real inset: Math.max(28, width * 0.06)
    readonly property bool compact: height < 480
    readonly property int headlineSize: Math.min(compact ? 42 : 76, width * 0.059)
    readonly property var starters: arabic ? ["لماذا لا يمكن القسمة على صفر؟", "لماذا يطفو رواد الفضاء في المدار؟", "لماذا يزيل الصابون الدهون؟", "لماذا تعكس المرآة اليمين واليسار؟"]
                                           : ["Why can you never divide by zero?", "Why do astronauts float in orbit?", "Why does soap clean grease?", "Why do mirrors flip left and right?"]


    function refresh() {
        if (visible)
            recent = ChatStore.list().filter(chat => !chat.archived).slice(0, 3)
    }

    function cover(chat) {
        const name = library.subjectOf(chat.subject)?.name ?? ""
        if (/phys|astron|فيز|فلك/i.test(name))
            return "art/orbit.png"
        if (/biol|أحياء|احياء/i.test(name))
            return "art/cell.png"
        if (/chem|كيمي/i.test(name))
            return "art/bonds.png"
        return ["art/orbit.png", "art/cell.png", "art/bonds.png"][Sky.hash(name || chat.chatId) % 3]
    }

    onVisibleChanged: refresh()
    Component.onCompleted: refresh()

    Connections {
        target: home.library
        function onLatestChanged() { Qt.callLater(home.refresh) }
    }

    Timer {
        running: home.visible
        repeat: true
        interval: 60000
        triggeredOnStart: true
        onTriggered: home.hour = new Date().getHours()
    }

    Image {
        anchors.fill: parent
        source: home.prefs.skies[home.prefs.paletteIndex]
        asynchronous: true
        retainWhileLoading: true
        mirror: Language.rightToLeft
    }

    Rectangle {
        visible: !home.latest
        width: parent.width
        height: startersColumn.height + 92
        anchors.bottom: parent.bottom
        gradient: Gradient {
            GradientStop { position: 0; color: "transparent" }
            GradientStop { position: 0.42; color: "#d9090f1e" }
            GradientStop { position: 1; color: Theme.night }
        }
    }

    Row {
        anchors.right: parent.right
        anchors.rightMargin: 28
        y: 24
        spacing: 12

        Button {
            visible: !home.sidebarOpen && (home.latest !== null || Sky.stars.length > 0)
            small: true
            kind: "second"
            label: qsTr("My sky")
            onClicked: home.library.openSky()
        }

        Button {
            small: true
            kind: "second"
            label: qsTr("Personalize")
            onClicked: home.prefs.open()
        }
    }

    Column {
        anchors.left: parent.left
        anchors.leftMargin: home.inset
        width: home.width * 0.63
        y: Math.max(70, home.height * 0.19)
        spacing: home.compact ? 10 : 16

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            textFormat: Text.PlainText
            text: home.prefs.learner ? qsTr("%1, %2.").arg(home.greeting).arg(home.prefs.learner) : home.greeting
            font.family: Language.rightToLeft ? "IBM Plex Sans Arabic" : Qt.platform.os === "linux" ? "Liberation Serif" : "Georgia"
            font.pixelSize: home.headlineSize
            font.letterSpacing: Language.rightToLeft ? 0 : -home.headlineSize * 0.045
            fontSizeMode: Text.HorizontalFit
            minimumPixelSize: 26
            elide: Text.ElideRight
            color: Theme.text
        }

        Text {
            visible: !!home.latest && !home.composing
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            textFormat: Text.PlainText
            text: qsTr("You left off at %1.").arg(Prose.isolated(home.latest?.title ?? ""))
            elide: Text.ElideRight
            font.pixelSize: Theme.sizeBody
            color: "#e4e9ff"
        }

        Row {
            visible: !!home.latest && !home.composing
            topPadding: home.compact ? 0 : 8
            spacing: 12

            Button {
                kind: "light"
                label: qsTr("Continue")
                onClicked: home.library.openChat(home.latest.chatId)
            }

            Button {
                kind: "second"
                label: qsTr("New chat")
                onClicked: home.library.writing = true
            }
        }
    }

    Column {
        visible: !!home.latest && !home.composing
        anchors.left: parent.left
        anchors.leftMargin: home.inset
        anchors.bottom: parent.bottom
        anchors.bottomMargin: home.height * 0.06
        width: home.width - home.inset * 2
        spacing: home.compact ? 10 : 18

        Text {
            anchors.left: parent.left
            text: qsTr("Recent lessons")
            font.pixelSize: Theme.sizeHeading
            font.weight: Font.DemiBold
            color: Theme.text
        }

        Row {
            id: shelf

            width: parent.width
            spacing: 18

            Repeater {
                model: home.recent

                delegate: Pressable {
                    id: lesson

                    required property var modelData

                    width: (shelf.width - 2 * shelf.spacing) / 3
                    height: home.compact ? 54 : 72
                    Accessible.role: Accessible.Button
                    Accessible.name: modelData.title
                    onClicked: home.library.openChat(modelData.chatId)

                    Image {
                        id: art

                        anchors.left: parent.left
                        anchors.verticalCenter: parent.verticalCenter
                        width: Math.min(lesson.width * 0.28, lesson.height * 0.89)
                        height: width * 1.12
                        source: home.cover(lesson.modelData)
                    }

                    Column {
                        anchors.left: art.right
                        anchors.leftMargin: 12
                        anchors.right: parent.right
                        anchors.verticalCenter: parent.verticalCenter
                        spacing: 6

                        Text {
                            width: parent.width
                            text: home.library.subjectOf(lesson.modelData.subject)?.name ?? (lesson.modelData.mathly ? "Mathly" : qsTr("Free study"))
                            textFormat: Text.PlainText
                            elide: Text.ElideRight
                            horizontalAlignment: Text.AlignLeft
                            font.pixelSize: Theme.sizeSmall
                            color: Theme.secondText
                        }

                        Text {
                            width: parent.width
                            text: Prose.isolated(lesson.modelData.title)
                            textFormat: Text.PlainText
                            elide: Text.ElideRight
                            horizontalAlignment: Text.AlignLeft
                            maximumLineCount: home.compact ? 1 : 2
                            wrapMode: Text.Wrap
                            font.pixelSize: Theme.sizeNote
                            font.weight: Font.DemiBold
                            color: lesson.containsMouse ? "#bdd6ff" : Theme.text
                        }
                    }
                }
            }
        }
    }

    Column {
        id: startersColumn

        visible: !home.latest
        x: (home.width - width) / 2
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 16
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
                color: Theme.text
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
