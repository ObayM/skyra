pragma ComponentBehavior: Bound

import QtQuick
import QtQuick.Controls.Basic as Controls
import "lesson.mjs" as Lesson
import "trail.mjs" as Trail

Flickable {
    id: page

    required property Library library
    property real covered
    readonly property string subjectId: library.subjectPage
    readonly property var subject: library.subjectOf(subjectId)
    readonly property string split: library.splits[subjectId] ?? ""
    readonly property bool splitting: course ? !entry && !lessons.length && !problem && !library.courses.length : split === "running"
    readonly property bool problem: course ? !lessons.length && library.coursesProblem !== "" : split === "problem"
    readonly property bool empty: (!!subject?.lessons || !!entry || course) && !lessons.length && !splitting && !problem
    readonly property string courseId: subject?.mathly?.course ?? library.coursePage
    readonly property bool course: courseId !== ""
    readonly property var entry: library.courses.find(({ id }) => id === courseId) ?? null
    readonly property var lessons: subject?.lessons ?? (entry ? Lesson.courseLessons(entry) : [])
    readonly property var steps: rows.map(({ lesson, chat, done }) => Object.assign({ done, begun: !!chat }, lesson))
    property string pointed
    readonly property string backIcon: "M165.66,202.34a8,8,0,0,1-11.32,11.32l-80-80a8,8,0,0,1,0-11.32l80-80a8,8,0,0,1,11.32,11.32L91.31,128Z"
    readonly property string forwardIcon: "M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"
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
        if (!visible || !subject && !course)
            return
        const chats = subject ? ChatStore.list().filter(chat => chat.subject === subject.id) : []
        const ids = lessons.map(lesson => lesson.id)
        rows = library.lessonRows(lessons, subjectId)
        others = chats.filter(chat => !chat.archived && !ids.includes(chat.lesson))
        stars = Sky.count(star => chats.some(chat => chat.chatId === Sky.lessonOf(star)))
        past = subject ? library.pastLessons(subject.id).length : 0
        if (course) {
            const next = Trail.nextLesson(steps)
            nextUp = rows.find(row => row.lesson.id === next?.id) ?? null
            return
        }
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

    function startLesson(id) {
        if (subject)
            library.startLesson(subjectId, id)
        else
            library.startCourse(courseId, id)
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
    onCourseIdChanged: {
        contentY = 0
        pointed = ""
        refresh()
    }
    onLessonsChanged: refresh()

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
        y: page.course ? 16 : 40
        width: Math.min(Theme.columnWidth, page.width - 2 * Theme.sideGutter)
        spacing: 28

        Column {
            width: parent.width
            spacing: 10

            Button {
                visible: page.course
                x: Language.rightToLeft ? parent.width - width + 12 : -12
                kind: "ghost"
                small: true
                icon: Language.rightToLeft ? page.forwardIcon : page.backIcon
                label: qsTr("Courses")
                onClicked: page.library.openCourses()
            }

            Text {
                width: parent.width
                text: Prose.isolated(page.subject?.name ?? page.entry?.name ?? "")
                textFormat: Text.PlainText
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                color: Theme.text
                font.pixelSize: 36
                font.weight: Font.DemiBold
                font.letterSpacing: -36 * 0.035
            }

            Text {
                visible: text !== ""
                width: parent.width
                text: page.course ? Prose.isolated(page.entry?.summary ?? "") : page.rows.length ? page.summary() : ""
                textFormat: Text.PlainText
                horizontalAlignment: Text.AlignLeft
                wrapMode: Text.Wrap
                color: page.course ? Theme.secondText : Theme.faintText
                font.pixelSize: Theme.sizeBody
                font.features: Theme.numbers
            }
        }

        Rectangle {
            id: sky

            visible: page.course && page.rows.length > 0
            width: parent.width
            height: 236
            radius: Theme.radiusCard
            color: Theme.sidebar
            border.color: Theme.surfaceLine

            Trail {
                id: trail

                x: 24
                y: 22
                width: parent.width - 48
                height: 160
                course: page.courseId
                lessons: page.steps
                starSize: 12
                shown: page.pointed
            }

            MouseArea {
                anchors.fill: trail
                anchors.margins: -12
                hoverEnabled: true
                cursorShape: page.pointed ? Qt.PointingHandCursor : Qt.ArrowCursor
                onPositionChanged: mouse => page.pointed = trail.lessonAt(mouse.x - 12, mouse.y - 12)?.id ?? ""
                onExited: page.pointed = ""
                onClicked: if (page.pointed) page.startLesson(page.pointed)
            }

            Text {
                id: about

                readonly property var lesson: page.lessons.find(({ id }) => id === page.pointed) ?? null

                anchors.left: parent.left
                anchors.leftMargin: 24
                anchors.right: chapter.left
                anchors.rightMargin: 24
                y: 208 - baselineOffset
                text: lesson ? Prose.isolated(lesson.title) : page.library.courseSize(page.steps)
                textFormat: Text.PlainText
                elide: Text.ElideRight
                horizontalAlignment: Text.AlignLeft
                color: lesson ? Theme.text : Theme.secondText
                font.pixelSize: Theme.sizeSecond
                font.weight: lesson ? Font.Medium : Font.Normal
                font.features: Theme.numbers
            }

            Text {
                id: chapter

                anchors.right: parent.right
                anchors.rightMargin: 24
                anchors.baseline: about.baseline
                width: Math.min(implicitWidth, parent.width / 2)
                text: about.lesson ? Prose.isolated(about.lesson.unit) : ""
                textFormat: Text.PlainText
                elide: Text.ElideRight
                color: Theme.secondText
                font.pixelSize: Theme.sizeSecond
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
                    label: page.course ? qsTr("Loading the course") : qsTr("Reading your books to split them into lessons")
                }

                Label {
                    visible: page.splitting && !page.course
                    text: qsTr("This takes about a minute.")
                }

                Text {
                    visible: !page.splitting
                    width: parent.width
                    text: page.course ? page.problem ? qsTr("Skyra could not load this course. Check your connection and try again.") : qsTr("This course has no lessons yet.")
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
                onClicked: {
                    if (!page.course)
                        return page.library.split(page.subjectId)
                    page.library.coursesProblem = ""
                    Agent.listCourses()
                }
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
                    text: page.course && !page.steps.some(step => step.done || step.begun) ? qsTr("Starts with") : qsTr("Next up")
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
                label: page.nextUp?.chat ? qsTr("Continue") : page.course && !page.subject ? qsTr("Start course") : qsTr("Start lesson")
                onClicked: page.startLesson(page.nextUp.lesson.id)
            }
        }

        Column {
            visible: !page.course && page.rows.length > 0 || page.splitting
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
                model: page.course ? [] : page.rows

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

        Repeater {
            model: page.course ? Trail.chaptersOf(page.steps) : []

            Column {
                id: chapterList

                required property var modelData
                readonly property int done: modelData.lessons.filter(step => step.done).length

                width: column.width
                spacing: 2

                Item {
                    width: parent.width
                    height: title.height + 6

                    Text {
                        id: title

                        anchors.left: parent.left
                        anchors.right: tallied.left
                        anchors.rightMargin: 16
                        text: Prose.isolated(chapterList.modelData.name)
                        textFormat: Text.PlainText
                        elide: Text.ElideRight
                        horizontalAlignment: Text.AlignLeft
                        color: Theme.secondText
                        font.pixelSize: Theme.sizeSecond
                        font.weight: Font.Medium
                    }

                    Text {
                        id: tallied

                        anchors.right: parent.right
                        text: chapterList.done ? qsTr("%1 of %2").arg(chapterList.done).arg(chapterList.modelData.lessons.length) : ""
                        color: Theme.faintText
                        font.pixelSize: Theme.sizeSecond
                        font.features: Theme.numbers
                    }
                }

                Repeater {
                    model: chapterList.modelData.lessons

                    Pressable {
                        id: step

                        required property var modelData
                        readonly property bool next: page.nextUp?.lesson.id === modelData.id

                        x: -14
                        width: chapterList.width + 28
                        height: 46
                        pressScale: Theme.rowPressScale
                        Accessible.role: Accessible.Button
                        Accessible.name: modelData.title
                        onEntered: page.pointed = modelData.id
                        onExited: if (page.pointed === modelData.id) page.pointed = ""
                        onClicked: page.startLesson(modelData.id)

                        Rectangle {
                            anchors.fill: parent
                            radius: Theme.radiusRow
                            color: step.containsMouse || page.pointed === step.modelData.id ? Theme.raised : "transparent"

                            Behavior on color {
                                ColorAnimation {
                                    duration: Theme.hoverDuration
                                }
                            }
                        }

                        Star {
                            id: mark

                            anchors.left: parent.left
                            anchors.leftMargin: 14
                            anchors.verticalCenter: parent.verticalCenter
                            size: 13
                            color: step.modelData.done ? Theme.text : Theme.faintText
                            opacity: step.modelData.done || step.next ? 1 : 0.5
                        }

                        Text {
                            anchors.left: mark.right
                            anchors.leftMargin: 14
                            anchors.right: parent.right
                            anchors.rightMargin: 14
                            anchors.verticalCenter: parent.verticalCenter
                            text: Prose.isolated(step.modelData.title)
                            textFormat: Text.PlainText
                            elide: Text.ElideRight
                            horizontalAlignment: Text.AlignLeft
                            color: step.modelData.done || step.next || step.containsMouse ? Theme.text : Theme.secondText
                            font.pixelSize: Theme.sizeBody
                            font.weight: step.next ? Font.Medium : Font.Normal
                        }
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
