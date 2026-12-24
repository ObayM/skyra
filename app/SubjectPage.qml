pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls

Flickable {
    id: page

    required property Library library
    property real covered
    readonly property string subjectId: library.subjectPage
    readonly property var subject: library.subjectOf(subjectId)
    readonly property string split: library.splits[subjectId] ?? ""
    readonly property bool splitting: split === "running"
    readonly property bool problem: split === "problem"
    readonly property bool empty: !!subject?.lessons && !subject.lessons.length && !splitting
    readonly property bool course: !!subject?.mathly
    property var rows: []
    property var others: []
    property var nextUp: null
    property int stars
    readonly property int due: Reviews.queue(subjectId).length
    property int past

    component Label: Text {
        width: parent.width
        horizontalAlignment: Text.AlignLeft
        color: Theme.faintText
        font.pixelSize: Theme.sizeSmall
    }

    component ListRow: Pressable {
        id: item

        property string heading
        property string detail
        property int lit
        property int total

        x: -14
        width: parent.width + 28
        height: 60
        pressScale: Theme.rowPressScale
        Accessible.role: Accessible.Button
        Accessible.name: heading

        Rectangle {
            anchors.fill: parent
            radius: Theme.radiusRow
            color: item.containsMouse ? Theme.raised : "transparent"

            Behavior on color {
                ColorAnimation {
                    duration: Theme.hoverDuration
                }
            }
        }

        Column {
            anchors.left: parent.left
            anchors.leftMargin: 14
            anchors.right: count.left
            anchors.rightMargin: 16
            anchors.verticalCenter: parent.verticalCenter
            spacing: 4

            Text {
                width: parent.width
                text: Prose.isolated(item.heading)
                textFormat: Text.PlainText
                elide: Text.ElideRight
                horizontalAlignment: Text.AlignLeft
                color: Theme.text
                font.pixelSize: Theme.sizeBody
                font.weight: Font.Medium
                font.letterSpacing: Theme.tracking
            }

            Text {
                visible: text !== ""
                width: parent.width
                text: item.detail
                textFormat: Text.PlainText
                elide: Text.ElideRight
                horizontalAlignment: Text.AlignLeft
                color: Theme.secondText
                font.pixelSize: Theme.sizeSmall
            }
        }

        Text {
            id: count

            anchors.right: parent.right
            anchors.rightMargin: 14
            anchors.verticalCenter: parent.verticalCenter
            text: page.tally(item.lit, item.total)
            color: item.lit > 0 ? Theme.gold : Theme.faintText
            font.pixelSize: Theme.sizeSmall
            font.features: Theme.numbers
        }
    }

    function refresh() {
        if (!visible || !subject)
            return
        const lessons = subject.lessons ?? []
        const chats = ChatStore.list().filter(chat => chat.subject === subject.id)
        const ids = lessons.map(lesson => lesson.id)
        rows = lessons.map(lesson => {
            const chat = chats.find(known => known.lesson === lesson.id && (known.plan || !known.archived)) ?? null
            const progress = chat ? Sky.progress(chat.chatId, chat.plan ?? null) : { lit: 0, total: 0 }
            return { lesson, chat, lit: progress.lit, total: progress.total, done: progress.total > 0 && progress.lit === progress.total }
        })
        others = chats.filter(chat => !chat.archived && !ids.includes(chat.lesson))
        stars = Sky.count(star => chats.some(chat => chat.chatId === Sky.lessonOf(star)))
        past = library.pastLessons(subject.id).length
        const going = rows.filter(row => row.chat && !row.done).sort((a, b) => b.chat.updated.localeCompare(a.chat.updated))
        nextUp = going[0] ?? rows.find(row => !row.chat) ?? null
    }

    function tally(lit, total) {
        if (!lit && !total)
            return ""
        return lit < total ? qsTr("%1 of %2 ★").arg(lit).arg(total) : `${lit} ★`
    }

    function summary() {
        const done = qsTr("%1 of %2 lessons done").arg(rows.filter(row => row.done).length).arg(rows.length)
        if (!stars)
            return done
        return qsTr("%1, %2").arg(done).arg(stars === 1 ? qsTr("1 star") : qsTr("%1 stars").arg(stars))
    }

    function pages(lesson) {
        return lesson.file ? qsTr("Pages %1 to %2").arg(lesson.from).arg(lesson.to) : ""
    }

    function nextDetail(row) {
        const unit = row.lesson.unit ? `\u2068${Prose.isolated(row.lesson.unit)}\u2069` : ""
        const where = row.chat && row.total ? tally(row.lit, row.total) : pages(row.lesson)
        return unit && where ? qsTr("%1, %2").arg(unit).arg(where) : unit || where
    }

    onVisibleChanged: refresh()
    onSubjectChanged: refresh()
    onSubjectIdChanged: contentY = 0

    Connections {
        target: page.library

        function onLatestChanged() {
            Qt.callLater(page.refresh)
        }
    }

    contentHeight: column.y + column.height
    bottomMargin: covered + 32
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    acceptedButtons: Qt.NoButton

    Controls.ScrollBar.vertical: ScrollThumb {}

    Column {
        id: column

        x: (page.width - width) / 2
        y: 40
        width: Math.min(Theme.columnWidth, page.width - 2 * Theme.sideGutter)
        spacing: 28

        Column {
            width: parent.width
            spacing: 10

            Text {
                width: parent.width
                text: Prose.isolated(page.subject?.name ?? "")
                textFormat: Text.PlainText
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                color: Theme.text
                font.pixelSize: 36
                font.weight: Font.DemiBold
                font.letterSpacing: -36 * 0.035
            }

            Text {
                visible: page.rows.length > 0
                width: parent.width
                text: page.summary()
                horizontalAlignment: Text.AlignLeft
                color: Theme.faintText
                font.pixelSize: Theme.sizeBody
                font.features: Theme.numbers
            }
        }

        Rectangle {
            visible: page.splitting || page.problem || page.empty
            width: parent.width
            height: status.height + 2 * Theme.cardPadding
            radius: Theme.radiusCard
            color: Theme.surface
            border.color: Theme.surfaceLine

            Column {
                id: status

                anchors.left: parent.left
                anchors.leftMargin: Theme.cardPadding
                anchors.right: retry.visible ? retry.left : parent.right
                anchors.rightMargin: Theme.cardPadding
                anchors.verticalCenter: parent.verticalCenter
                spacing: 6

                Thinking {
                    visible: page.splitting
                    label: page.course ? qsTr("Loading this course from Mathly") : qsTr("Reading your books to split them into lessons")
                }

                Label {
                    visible: page.splitting && !page.course
                    text: qsTr("This takes about a minute.")
                }

                Text {
                    visible: !page.splitting
                    width: parent.width
                    text: page.course ? page.problem ? qsTr("Skyra could not load this course from Mathly.") : qsTr("This course has no lessons yet.")
                        : page.problem ? qsTr("Skyra could not split this folder into lessons.") : qsTr("No lessons found in %1. Add your books to this folder, then split again.").arg(page.subject?.folder ?? "")
                    horizontalAlignment: Text.AlignLeft
                    wrapMode: Text.Wrap
                    color: Theme.text
                    font.pixelSize: Theme.sizeBody
                    lineHeightMode: Text.FixedHeight
                    lineHeight: Theme.bodyLineHeight
                }
            }

            Button {
                id: retry

                visible: !page.splitting && (page.problem || !page.course)
                anchors.right: parent.right
                anchors.rightMargin: Theme.cardPadding
                anchors.verticalCenter: parent.verticalCenter
                kind: "second"
                small: true
                label: page.problem ? qsTr("Try again") : qsTr("Split again")
                onClicked: page.library.split(page.subjectId)
            }
        }

        Rectangle {
            visible: page.due > 0
            width: parent.width
            height: dueText.height + 2 * Theme.cardPadding
            radius: Theme.radiusCard
            color: Theme.surface
            border.color: Theme.surfaceLine

            Column {
                id: dueText

                anchors.left: parent.left
                anchors.leftMargin: Theme.cardPadding
                anchors.right: review.left
                anchors.rightMargin: Theme.cardPadding
                anchors.verticalCenter: parent.verticalCenter
                spacing: 6

                Label {
                    text: qsTr("Due for review")
                }

                Text {
                    width: parent.width
                    text: qsTr("%n reviews due", "", page.due)
                    horizontalAlignment: Text.AlignLeft
                    color: Theme.text
                    font.pixelSize: Theme.sizeHeading
                    font.weight: Font.DemiBold
                    font.features: Theme.numbers
                }
            }

            Button {
                id: review

                anchors.right: parent.right
                anchors.rightMargin: Theme.cardPadding
                anchors.verticalCenter: parent.verticalCenter
                label: qsTr("Review")
                onClicked: page.library.openReviews(page.subjectId)
            }
        }

        Rectangle {
            visible: !!page.nextUp
            width: parent.width
            height: nextText.height + 2 * Theme.cardPadding
            radius: Theme.radiusCard
            color: Theme.surface
            border.color: Theme.surfaceLine

            Column {
                id: nextText

                anchors.left: parent.left
                anchors.leftMargin: Theme.cardPadding
                anchors.right: start.left
                anchors.rightMargin: Theme.cardPadding
                anchors.verticalCenter: parent.verticalCenter
                spacing: 6

                Label {
                    text: qsTr("Next up")
                }

                Text {
                    width: parent.width
                    text: Prose.isolated(page.nextUp?.lesson.title ?? "")
                    textFormat: Text.PlainText
                    horizontalAlignment: Text.AlignLeft
                    wrapMode: Text.Wrap
                    maximumLineCount: 2
                    elide: Text.ElideRight
                    color: Theme.text
                    font.pixelSize: Theme.sizeHeading
                    font.weight: Font.DemiBold
                }

                Text {
                    width: parent.width
                    text: page.nextUp ? page.nextDetail(page.nextUp) : ""
                    textFormat: Text.PlainText
                    horizontalAlignment: Text.AlignLeft
                    elide: Text.ElideRight
                    color: Theme.secondText
                    font.pixelSize: Theme.sizeSecond
                    font.features: Theme.numbers
                }
            }

            Button {
                id: start

                anchors.right: parent.right
                anchors.rightMargin: Theme.cardPadding
                anchors.verticalCenter: parent.verticalCenter
                label: page.nextUp?.chat ? qsTr("Continue") : qsTr("Start lesson")
                onClicked: page.library.startLesson(page.subjectId, page.nextUp.lesson.id)
            }
        }

        Column {
            visible: page.rows.length > 0 || page.splitting
            width: parent.width
            spacing: 2

            Repeater {
                model: page.splitting && !page.rows.length ? 4 : 0

                Item {
                    width: parent.width
                    height: 60

                    Column {
                        anchors.verticalCenter: parent.verticalCenter
                        spacing: 10

                        Rectangle {
                            width: 240
                            height: 12
                            radius: 6
                            color: Theme.line
                        }

                        Rectangle {
                            width: 120
                            height: 10
                            radius: 5
                            color: Theme.line
                        }
                    }
                }
            }

            Repeater {
                model: page.rows

                Column {
                    id: lessonItem

                    required property var modelData
                    required property int index
                    readonly property string unit: modelData.lesson.unit ?? ""

                    width: parent.width

                    Label {
                        visible: lessonItem.unit !== "" && (lessonItem.index === 0 || page.rows[lessonItem.index - 1].lesson.unit !== lessonItem.unit)
                        topPadding: lessonItem.index === 0 ? 0 : 18
                        bottomPadding: 6
                        text: Prose.isolated(lessonItem.unit)
                        color: Theme.secondText
                        font.pixelSize: Theme.sizeSecond
                        font.weight: Font.Medium
                        elide: Text.ElideRight
                    }

                    ListRow {
                        heading: lessonItem.modelData.lesson.title
                        detail: page.pages(lessonItem.modelData.lesson) || Prose.isolated(lessonItem.modelData.lesson.summary ?? "")
                        lit: lessonItem.modelData.lit
                        total: lessonItem.modelData.total
                        onClicked: page.library.startLesson(page.subjectId, lessonItem.modelData.lesson.id)
                    }
                }
            }
        }

        Item {
            visible: page.past > 0
            width: parent.width
            height: Math.max(pastText.implicitHeight, makeCards.height)

            Text {
                id: pastText

                anchors.left: parent.left
                anchors.right: makeCards.left
                anchors.rightMargin: 16
                anchors.verticalCenter: parent.verticalCenter
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                text: qsTr("%n past lessons have no review cards yet.", "", page.past)
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
            }

            Button {
                id: makeCards

                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                kind: "second"
                small: true
                label: qsTr("Make cards")
                onClicked: page.library.cardPastLessons(page.subjectId)
            }
        }

        Column {
            visible: page.others.length > 0
            width: parent.width
            spacing: 2

            Label {
                bottomPadding: 6
                text: qsTr("Other chats")
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
                font.weight: Font.Medium
            }

            Repeater {
                model: page.others

                ListRow {
                    id: otherRow

                    required property var modelData
                    readonly property var progress: Sky.progress(modelData.chatId, modelData.plan ?? null)
                    readonly property var row: page.library.rowOf(modelData)

                    heading: modelData.title
                    detail: row.examDetail || (row.page ? page.library.placeText(row.page, row.topic) : page.library.ago(row.updated))
                    lit: progress.lit
                    total: progress.total
                    onClicked: page.library.openChat(otherRow.modelData.chatId)
                }
            }
        }
    }
}
