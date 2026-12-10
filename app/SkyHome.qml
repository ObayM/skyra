pragma ComponentBehavior: Bound

import QtQuick
import "sample.mjs" as Sample

Item {
    id: home

    required property Library library
    property int version: 1
    property bool sample
    property real covered
    property var sky: ({ groups: [], last: "" })
    readonly property var lessons: [].concat(...sky.groups.map(group => group.lessons))
    readonly property var lastLesson: lessons.find(lesson => lesson.id === sky.last) ?? null
    readonly property int lit: lastLesson ? lastLesson.stars.filter(star => !star.planned).length : 0
    readonly property int total: lastLesson ? lastLesson.stars.length : 0
    property string sampleFocus

    function lessonOf(chat) {
        return {
            id: chat.chatId,
            title: chat.title,
            started: chat.created || chat.updated,
            stars: Sky.stars.filter(star => star.skill !== Sky.landing && Sky.lessonOf(star) === chat.chatId).map(star => ({ skill: star.skill, planned: false }))
        }
    }

    function realSky() {
        const lit = new Set(Sky.stars.map(star => Sky.lessonOf(star)))
        const chats = ChatStore.list().filter(chat => !chat.archived || lit.has(chat.chatId))
        const byStart = (a, b) => a.started.localeCompare(b.started)
        const groups = library.subjectOrder.map(subject => ({
            id: subject.id,
            name: library.subjectOf(subject.id)?.name ?? subject.name,
            lessons: chats.filter(chat => chat.subject === subject.id).map(lessonOf).sort(byStart),
            extras: []
        }))
        const free = chats.filter(chat => !library.subjectOf(chat.subject))
        if (free.length)
            groups.push({ id: "", name: "Free study", lessons: free.map(lessonOf).sort(byStart), extras: [] })
        return { groups, last: library.latest?.chatId ?? "" }
    }

    function rebuild() {
        if (visible)
            sky = sample ? Sample.sampleSky() : realSky()
    }

    function open(id) {
        if (!sample)
            library.openChat(id)
    }

    function pick(id) {
        if (sample) {
            sampleFocus = id
            return
        }
        library.next?.useSubject(id)
        library.lastSubject = id
    }

    onVisibleChanged: rebuild()
    onSampleChanged: rebuild()
    Component.onCompleted: rebuild()

    Connections {
        target: Sky

        function onStarsChanged() {
            Qt.callLater(home.rebuild)
        }
        function onLandingChanged() {
            Qt.callLater(home.rebuild)
        }
    }

    Connections {
        target: home.library.recent

        function onRowsInserted() {
            Qt.callLater(home.rebuild)
        }
        function onDataChanged() {
            Qt.callLater(home.rebuild)
        }
    }

    Text {
        anchors.right: parent.right
        anchors.rightMargin: Theme.sideGutter
        y: -(Theme.topBarHeight + height) / 2
        text: `Sky ${home.version}, ${home.sample ? "sample data" : "your data"}`
        color: Theme.faintText
        font.pixelSize: Theme.sizeHint
    }

    Item {
        id: lead

        visible: home.lastLesson !== null
        x: Theme.sideGutter
        y: 12
        width: home.width - 2 * Theme.sideGutter
        height: go.height

        Text {
            id: title

            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(implicitWidth, parent.width - count.width - go.width - 36)
            elide: Text.ElideRight
            horizontalAlignment: Text.AlignLeft
            text: Prose.isolated(home.lastLesson?.title ?? "")
            color: Theme.text
            font.pixelSize: Theme.sizeBody
            font.weight: Font.Medium
            font.letterSpacing: Theme.tracking
        }

        Text {
            id: count

            visible: home.total > 0
            anchors.left: title.right
            anchors.leftMargin: 10
            anchors.verticalCenter: parent.verticalCenter
            text: home.lit < home.total ? `${home.lit} of ${home.total} ★` : `${home.lit} ★`
            color: Theme.gold
            font.pixelSize: Theme.sizeSecond
            font.features: Theme.numbers
        }

        Button {
            id: go

            anchors.left: count.visible ? count.right : title.right
            anchors.leftMargin: 16
            small: true
            label: "Continue"
            onClicked: home.open(home.lastLesson.id)
        }
    }

    Loader {
        x: Theme.sideGutter
        y: lead.y + lead.height + 20
        width: home.width - 2 * Theme.sideGutter
        height: home.height - home.covered - y - 16
        sourceComponent: [openSky, bandSky, routeSky][home.version - 1] ?? openSky
    }

    Component {
        id: openSky

        OpenSky {
            groups: home.sky.groups
            last: home.sky.last
            onOpened: id => home.open(id)
        }
    }

    Component {
        id: bandSky

        BandSky {
            groups: home.sky.groups
            last: home.sky.last
            onOpened: id => home.open(id)
        }
    }

    Component {
        id: routeSky

        RouteSky {
            groups: home.sky.groups
            last: home.sky.last
            chosen: home.sample ? home.sampleFocus || home.sky.groups.find(group => group.lessons.some(lesson => lesson.id === home.sky.last))?.id || ""
                               : home.library.next?.subject ?? ""
            onOpened: id => home.open(id)
            onPicked: id => home.pick(id)
        }
    }
}
