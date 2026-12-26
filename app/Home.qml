pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Effects

Item {
    id: home

    required property Library library
    required property Personalize prefs
    property bool arabic
    property bool composing
    property bool sidebarOpen
    property int hour: new Date().getHours()
    property var recent: []
    readonly property int due: Reviews.dueCount
    readonly property var latest: recent[0] ?? null
    readonly property string greeting: hour < 12 ? qsTr("Good morning") : hour < 18 ? qsTr("Good afternoon") : qsTr("Good evening")
    readonly property real inset: Math.max(28, width * 0.06)
    readonly property bool compact: height < 480
    readonly property int headlineSize: Math.min(compact ? 38 : 60, width * 0.047)
    readonly property var starters: arabic ? ["لماذا لا يمكن القسمة على صفر؟", "لماذا يطفو رواد الفضاء في المدار؟", "لماذا يزيل الصابون الدهون؟", "لماذا تعكس المرآة اليمين واليسار؟"]
                                           : ["Why can you never divide by zero?", "Why do astronauts float in orbit?", "Why does soap clean grease?", "Why do mirrors flip left and right?"]
    readonly property string atomIcon: "M196.12,128c24.65-34.61,37.22-70.38,19.74-87.86S162.61,35.23,128,59.88C93.39,35.23,57.62,22.66,40.14,40.14S35.23,93.39,59.88,128c-24.65,34.61-37.22,70.38-19.74,87.86h0c5.63,5.63,13.15,8.14,21.91,8.14,18.48,0,42.48-11.17,66-27.88C151.47,212.83,175.47,224,194,224c8.76,0,16.29-2.52,21.91-8.14h0C233.34,198.38,220.77,162.61,196.12,128Zm8.43-76.55c7.64,7.64,2.48,32.4-18.52,63.28a300.33,300.33,0,0,0-21.19-23.57A300.33,300.33,0,0,0,141.27,70C172.15,49,196.91,43.8,204.55,51.45ZM176.29,128a289.14,289.14,0,0,1-22.76,25.53A289.14,289.14,0,0,1,128,176.29a289.14,289.14,0,0,1-25.53-22.76A289.14,289.14,0,0,1,79.71,128,298.62,298.62,0,0,1,128,79.71a289.14,289.14,0,0,1,25.53,22.76A289.14,289.14,0,0,1,176.29,128ZM51.45,51.45c2.2-2.21,5.83-3.35,10.62-3.35C73.89,48.1,92.76,55,114.72,70A304,304,0,0,0,91.16,91.16,300.33,300.33,0,0,0,70,114.73C49,83.85,43.81,59.09,51.45,51.45Zm0,153.1C43.81,196.91,49,172.15,70,141.27a300.33,300.33,0,0,0,21.19,23.57A304.18,304.18,0,0,0,114.73,186C83.85,207,59.09,212.2,51.45,204.55Zm153.1,0c-7.64,7.65-32.4,2.48-63.28-18.52a304.18,304.18,0,0,0,23.57-21.19A300.33,300.33,0,0,0,186,141.27C207,172.15,212.19,196.91,204.55,204.55ZM140,128a12,12,0,1,1-12-12A12,12,0,0,1,140,128Z"
    readonly property string dnaIcon: "M200,204.5V232a8,8,0,0,1-16,0V204.5a63.67,63.67,0,0,0-35.38-57.25l-48.4-24.19A79.58,79.58,0,0,1,56,51.5V24a8,8,0,0,1,16,0V51.5a63.67,63.67,0,0,0,35.38,57.25l48.4,24.19A79.58,79.58,0,0,1,200,204.5ZM160,200H72.17a63.59,63.59,0,0,1,3.23-16h72.71a8,8,0,0,0,0-16H83.46a63.71,63.71,0,0,1,14.65-15.08A8,8,0,1,0,88.64,140,80.27,80.27,0,0,0,56,204.5V232a8,8,0,0,0,16,0V216h88a8,8,0,0,0,0-16ZM192,16a8,8,0,0,0-8,8V40H96a8,8,0,0,0,0,16h87.83a63.59,63.59,0,0,1-3.23,16H107.89a8,8,0,1,0,0,16h64.65a63.71,63.71,0,0,1-14.65,15.08,8,8,0,0,0,9.47,12.9A80.27,80.27,0,0,0,200,51.5V24A8,8,0,0,0,192,16Z"
    readonly property string flaskIcon: "M221.69,199.77,160,96.92V40h8a8,8,0,0,0,0-16H88a8,8,0,0,0,0,16h8V96.92L34.31,199.77A16,16,0,0,0,48,224H208a16,16,0,0,0,13.72-24.23ZM110.86,103.25A7.93,7.93,0,0,0,112,99.14V40h32V99.14a7.93,7.93,0,0,0,1.14,4.11L183.36,167c-12,2.37-29.07,1.37-51.75-10.11-15.91-8.05-31.05-12.32-45.22-12.81ZM48,208l28.54-47.58c14.25-1.74,30.31,1.85,47.82,10.72,19,9.61,35,12.88,48,12.88a69.89,69.89,0,0,0,19.55-2.7L208,208Z"
    readonly property string heartbeatIcon: "M72,144H32a8,8,0,0,1,0-16H67.72l13.62-20.44a8,8,0,0,1,13.32,0l25.34,38,9.34-14A8,8,0,0,1,136,128h24a8,8,0,0,1,0,16H140.28l-13.62,20.44a8,8,0,0,1-13.32,0L88,126.42l-9.34,14A8,8,0,0,1,72,144ZM178,40c-20.65,0-38.73,8.88-50,23.89C116.73,48.88,98.65,40,78,40a62.07,62.07,0,0,0-62,62c0,.75,0,1.5,0,2.25a8,8,0,1,0,16-.5c0-.58,0-1.17,0-1.75A46.06,46.06,0,0,1,78,56c19.45,0,35.78,10.36,42.6,27a8,8,0,0,0,14.8,0c6.82-16.67,23.15-27,42.6-27a46.06,46.06,0,0,1,46,46c0,53.61-77.76,102.15-96,112.8-10.83-6.31-42.63-26-66.68-52.21a8,8,0,1,0-11.8,10.82c31.17,34,72.93,56.68,74.69,57.63a8,8,0,0,0,7.58,0C136.21,228.66,240,172,240,102A62.07,62.07,0,0,0,178,40Z"
    readonly property string mathIcon: "M112,72a8,8,0,0,1-8,8H40a8,8,0,0,1,0-16h64A8,8,0,0,1,112,72Zm-8,104H80V152a8,8,0,0,0-16,0v24H40a8,8,0,0,0,0,16H64v24a8,8,0,0,0,16,0V192h24a8,8,0,0,0,0-16Zm48,0h64a8,8,0,0,0,0-16H152a8,8,0,0,0,0,16Zm64,16H152a8,8,0,0,0,0,16h64a8,8,0,0,0,0-16Zm-61.66-90.34a8,8,0,0,0,11.32,0L184,83.31l18.34,18.35a8,8,0,0,0,11.32-11.32L195.31,72l18.35-18.34a8,8,0,0,0-11.32-11.32L184,60.69,165.66,42.34a8,8,0,0,0-11.32,11.32L172.69,72,154.34,90.34A8,8,0,0,0,154.34,101.66Z"
    readonly property string bookIcon: "M232,48H160a40,40,0,0,0-32,16A40,40,0,0,0,96,48H24a8,8,0,0,0-8,8V200a8,8,0,0,0,8,8H96a24,24,0,0,1,24,24,8,8,0,0,0,16,0,24,24,0,0,1,24-24h72a8,8,0,0,0,8-8V56A8,8,0,0,0,232,48ZM96,192H32V64H96a24,24,0,0,1,24,24V200A39.81,39.81,0,0,0,96,192Zm128,0H160a39.81,39.81,0,0,0-24,8V88a24,24,0,0,1,24-24h64Z"


    function refresh() {
        if (!visible)
            return
        recent = ChatStore.list().filter(chat => !chat.archived).slice(0, 3)
    }

    function subjectIcon(chat) {
        const subject = library.subjectOf(chat.subject)
        const name = subject ? `${subject.mathly?.subject ?? ""} ${subject.name}`.trim() : ""
        if (/phys|astron|فيز|فلك/i.test(name))
            return atomIcon
        if (/biol|أحياء|احياء/i.test(name))
            return dnaIcon
        if (/chem|كيمي/i.test(name))
            return flaskIcon
        if (/nurs|health|medic|تمريض|صحة/i.test(name))
            return heartbeatIcon
        if (chat.mathly || /math|geometr|algebra|calcul|رياض|هندس|جبر/i.test(name))
            return mathIcon
        return name ? bookIcon : Theme.freeIcon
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

    Rectangle {
        id: painting

        x: home.inset
        y: 72
        width: home.width - 2 * home.inset
        height: (home.latest ? recentColumn.y : startersColumn.y) - y - 40
        radius: Theme.radiusCard
        color: Theme.surface
        layer.enabled: true
        layer.effect: MultiEffect {
            maskEnabled: true
            maskSource: paintingMask
        }

        Image {
            anchors.fill: parent
            source: home.prefs.skies[home.prefs.paletteIndex]
            fillMode: Image.PreserveAspectCrop
            asynchronous: true
            retainWhileLoading: true
            mirror: Language.rightToLeft
        }
    }

    Rectangle {
        id: paintingMask

        width: painting.width
        height: painting.height
        radius: painting.radius
        visible: false
        layer.enabled: true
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
        anchors.left: painting.left
        anchors.leftMargin: 40
        width: painting.width * 0.6
        y: painting.y + Math.max(32, painting.height * 0.2)
        spacing: home.compact ? 10 : 16

        Text {
            width: parent.width
            horizontalAlignment: Text.AlignLeft
            textFormat: Text.PlainText
            text: home.prefs.learner ? qsTr("%1, %2.").arg(home.greeting).arg(home.prefs.learner) : home.greeting
            font.weight: Font.DemiBold
            font.pixelSize: home.headlineSize
            font.letterSpacing: Language.rightToLeft ? 0 : -home.headlineSize * 0.035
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
            color: Theme.text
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
        id: recentColumn

        visible: !!home.latest && !home.composing
        anchors.left: parent.left
        anchors.leftMargin: home.inset
        anchors.bottom: parent.bottom
        anchors.bottomMargin: home.height * 0.06
        width: home.width - home.inset * 2
        spacing: home.compact ? 10 : 18

        Item {
            width: parent.width
            height: Math.max(recentHeading.height, reviews.height)

            Text {
                id: recentHeading

                anchors.left: parent.left
                anchors.verticalCenter: parent.verticalCenter
                text: qsTr("Recent lessons")
                font.pixelSize: Theme.sizeHeading
                font.weight: Font.DemiBold
                color: Theme.text
            }

            Row {
                id: reviews

                visible: home.due > 0
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                spacing: 12

                Text {
                    anchors.verticalCenter: parent.verticalCenter
                    text: qsTr("%n reviews due", "", home.due)
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    font.features: Theme.numbers
                }

                Button {
                    small: true
                    kind: "second"
                    label: qsTr("Review")
                    onClicked: home.library.openReviews("all")
                }
            }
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

                    Rectangle {
                        id: art

                        anchors.left: parent.left
                        anchors.verticalCenter: parent.verticalCenter
                        width: Math.min(lesson.width * 0.28, lesson.height * 0.89)
                        height: width
                        radius: Theme.radiusRow
                        color: lesson.containsMouse ? Theme.raised : Theme.surface
                        border.color: Theme.line

                        Icon {
                            anchors.centerIn: parent
                            size: Math.round(art.width * 0.42)
                            color: Theme.text
                            path: home.subjectIcon(lesson.modelData)
                        }
                    }

                    Column {
                        anchors.left: art.right
                        anchors.leftMargin: 12
                        anchors.right: parent.right
                        anchors.verticalCenter: parent.verticalCenter
                        spacing: 6

                        Text {
                            width: parent.width
                            text: home.library.subjectOf(lesson.modelData.subject)?.name ?? qsTr("Free study")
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
                            color: lesson.containsMouse ? Theme.textHover : Theme.text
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
