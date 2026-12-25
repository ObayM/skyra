pragma ComponentBehavior: Bound

import QtQuick

Item {
    id: home

    required property Library library
    property real covered
    property bool offerClosed
    readonly property bool offering: Account.available && Account.state === "signed_out" && !offerClosed && Sky.count(() => true) >= 3

    signal offerDismissed
    property var sky: ({ groups: [], last: "" })
    property var fading: ({})
    readonly property var lessons: [].concat(...sky.groups.map(group => group.lessons))
    readonly property var lastLesson: lessons.find(lesson => lesson.id === sky.last) ?? null
    readonly property var lastStars: lastLesson ? lastLesson.stars.filter(star => !star.dropped) : []
    readonly property int lit: lastStars.filter(star => !star.planned).length
    readonly property int total: lastStars.length
    readonly property real columnWidth: Math.min(width, Theme.columnWidth + 2 * Theme.sideGutter) - 2 * Theme.sideGutter
    readonly property real columnX: (width - columnWidth) / 2
    readonly property real dock: height - covered - 14

    function fades(chat, skill) {
        return !!fading[`${chat}\n${Sky.key(skill)}`]
    }

    function earnedIn(chat) {
        const list = Sky.starsFor(chat.chatId)
        return Sky.landing ? list.filter(star => star.skill !== Sky.landing) : list
    }

    function lessonOf(chat) {
        return {
            id: chat.chatId,
            title: chat.title,
            started: chat.created || chat.updated,
            stars: chat.plan ? chat.plan.concepts.map(concept => ({ skill: concept.name, planned: !Sky.lit(chat.chatId, concept.name), dropped: !!concept.dropped, faded: home.fades(chat.chatId, concept.name), held: Sky.held(chat.chatId, concept.name) }))
                             : earnedIn(chat).map(star => ({ skill: star.skill, planned: false, faded: home.fades(chat.chatId, star.skill), held: !!star.held }))
        }
    }

    function extrasOf(chats) {
        const out = []
        for (const chat of chats) {
            if (!chat.plan)
                continue
            const planned = new Set()
            for (const concept of chat.plan.concepts)
                if (!concept.dropped)
                    planned.add(Sky.key(concept.name))
            for (const star of earnedIn(chat))
                if (!planned.has(Sky.key(star.skill)))
                    out.push({ skill: star.skill, held: !!star.held })
        }
        return out
    }

    function realSky() {
        const chats = ChatStore.list().filter(chat => !chat.archived || Sky.hasStars(chat.chatId))
        const bySubject = new Map()
        const free = []
        for (const chat of chats) {
            if (library.subjectOf(chat.subject)) {
                let bucket = bySubject.get(chat.subject)
                if (!bucket) {
                    bucket = []
                    bySubject.set(chat.subject, bucket)
                }
                bucket.push(chat)
            } else {
                free.push(chat)
            }
        }
        const byStart = (a, b) => a.started.localeCompare(b.started)
        const groups = library.subjectOrder.map(subject => {
            const list = bySubject.get(subject.id) ?? []
            return {
                id: subject.id,
                name: library.subjectOf(subject.id)?.name ?? subject.name,
                lessons: list.map(lessonOf).sort(byStart),
                extras: extrasOf(list)
            }
        })
        if (free.length)
            groups.push({ id: "", name: qsTr("Free study"), lessons: free.map(lessonOf).sort(byStart), extras: [] })
        return { groups, last: library.latest?.chatId ?? "" }
    }

    function rebuild() {
        if (!visible)
            return
        fading = Reviews.fadingStars()
        sky = realSky()
    }

    onVisibleChanged: rebuild()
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

    Item {
        id: lead

        visible: home.lastLesson !== null
        x: home.columnX
        y: home.dock - height
        width: home.columnWidth
        height: go.height

        Text {
            id: title

            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(implicitWidth, parent.width - count.width - go.width - examButton.width - 44)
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
            text: home.lit < home.total ? qsTr("%1 of %2 ★").arg(home.lit).arg(home.total) : `${home.lit} ★`
            color: Theme.gold
            font.pixelSize: Theme.sizeSecond
            font.features: Theme.numbers
        }

        Button {
            id: go

            anchors.left: count.visible ? count.right : title.right
            anchors.leftMargin: 16
            small: true
            label: qsTr("Continue")
            onClicked: home.library.openChat(home.lastLesson.id)
        }

        Button {
            id: examButton

            anchors.left: go.right
            anchors.leftMargin: Theme.chipGap
            kind: "second"
            small: true
            label: qsTr("Start exam")
            onClicked: home.library.askExam(home.library.latest?.subject ?? home.library.lastSubject, "")
        }
    }

    OpenSky {
        x: Theme.sideGutter
        y: 12
        width: home.width - 2 * Theme.sideGutter
        height: (offer.visible ? offer.y : lead.visible ? lead.y : home.dock) - 20 - y
        groups: home.sky.groups
        last: home.sky.last
        onOpened: id => home.library.openChat(id)
    }

    Row {
        id: offer

        visible: home.offering
        x: home.columnX
        y: (lead.visible ? lead.y - 8 : home.dock) - height
        spacing: 4

        Text {
            anchors.verticalCenter: parent.verticalCenter
            rightPadding: 8
            text: qsTr("Keep your sky on every computer.")
            color: Theme.secondText
            font.pixelSize: Theme.sizeSecond
        }

        Button {
            anchors.verticalCenter: parent.verticalCenter
            kind: "second"
            small: true
            label: qsTr("Sign in")
            onClicked: home.library.openSettings("account")
        }

        Button {
            anchors.verticalCenter: parent.verticalCenter
            kind: "ghost"
            small: true
            label: qsTr("Not now")
            onClicked: home.offerDismissed()
        }
    }
}
