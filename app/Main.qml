import QtCore
import QtQuick
import QtQuick.Effects
import QtQuick.Dialogs
import Limn
import Pad

Window {
    id: window

    property alias library: library
    property string autoSend
    property bool stylus
    property string padSide
    property bool introduced
    property bool padOpen: false
    property bool settled
    property string language: "follow"
    property string interfaceLanguage: "en"
    property string padEdge
    property bool guessFirst: true
    property string pronouns
    property int dailyReviews: 20
    property bool signInOfferClosed
    property string coursesLanguage
    property bool motion: true
    property string appearance: "system"
    readonly property bool light: appearance === "light" || appearance === "system" && Application.styleHints.colorScheme === Qt.ColorScheme.Light
    property bool sidebarOpen: true
    readonly property bool reviewing: introduced && library.reviewing !== ""
    readonly property bool studying: introduced && !!library.current && !library.settingsOpen && !library.browsing
    readonly property bool homeShown: introduced && !reviewing && !library.current && !library.settingsOpen && !library.browsing && !library.mapOpen && !library.subjectPage
    readonly property bool subjectShown: introduced && !reviewing && !library.current && !library.settingsOpen && !library.browsing && !library.mapOpen && !!library.subjectPage
    property real sidebarShown: sidebarOpen ? 1 : 0
    property int zoom: 125
    readonly property var zoomSteps: [100, 110, 125, 150]
    readonly property bool padShown: padOpen && introduced && library.current !== null && !library.settingsOpen && !library.browsing
    readonly property string notesFile: ChatStore.notesFile("")
    readonly property Chat composing: library.current ?? library.next
    readonly property string agentStatus: library.statusOf(composing?.provider ?? library.defaultProvider)
    readonly property bool onApi: (composing?.provider ?? library.defaultProvider) === "api"
    readonly property string agentBlock: agentStatus === "stopped" ? qsTr("Your agents stopped") : agentStatus !== "signed_out" && agentStatus !== "missing" ? "" : onApi ? qsTr("Add an API key first") : agentStatus === "missing" ? qsTr("Install an agent first") : qsTr("Sign in to an agent first")
    readonly property real sidebarSpace: sidebar.width * sidebarShown
    readonly property real room: width - sidebarSpace
    readonly property bool padWide: PenArea.shape > 0 || pad.inkRight > PadTheme.padWidth
    readonly property real padBeside: room - Theme.mainMinimum - Theme.padGap
    readonly property real padWidth: !padWide ? PadTheme.padWidth : Math.floor(Math.min(PadTheme.wideWidth, (height - 2 * Theme.padGap) * (PenArea.shape || 1.6), padBeside < PadTheme.wideMinimum ? room - 2 * Theme.padGap : padBeside))
    readonly property real padSpace: padWidth + Theme.padGap
    readonly property rect penArea: active && padShown && pad.slide === 1 && !pad.typing && PenArea.shape > 0 ? Qt.rect(pad.x, pad.y + pad.height - pad.penHeight, pad.width, pad.penHeight) : Qt.rect(0, 0, 0, 0)
    readonly property bool padOverlays: room - padSpace < Theme.mainMinimum
    readonly property bool padOnRight: (padEdge || (Language.rightToLeft ? "left" : "right")) === "right"
    readonly property bool padBySidebar: padOnRight === Language.rightToLeft
    readonly property real areaLeft: Language.rightToLeft ? 0 : sidebarSpace
    readonly property real padShift: padOverlays || !Theme.motion ? 0 : (padOnRight ? 1 : -1) * (padShown ? 1 - pad.slide : -pad.slide) * padSpace / 2

    width: 1280
    height: 800
    minimumWidth: 880
    minimumHeight: 560
    visible: true
    color: Theme.night
    title: "Skyra"
    LayoutMirroring.enabled: Language.rightToLeft
    LayoutMirroring.childrenInherit: true
    onPadOpenChanged: {
        if (!settled)
            return
        if (padOpen)
            pad.focusBox()
        else
            composer.focusInput()
    }
    onActiveChanged: if (active) PenArea.findTablet()
    onPenAreaChanged: PenArea.keepIn(penArea, width)
    onReviewingChanged: if (!reviewing) composer.focusInput()
    onPadShownChanged: if (!padShown && pad.activeFocus) composer.focusInput()
    onSidebarOpenChanged: {
        if (sidebarOpen)
            return
        for (let item = activeFocusItem; item; item = item.parent)
            if (item === sidebar)
                return sidebar.searchLeft()
    }

    Behavior on sidebarShown {
        enabled: window.settled && Theme.motion

        NumberAnimation {
            duration: Theme.arriveDuration * (window.sidebarOpen ? 1 : Theme.leaveFactor)
            easing.type: Easing.Bezier
            easing.bezierCurve: Theme.ease
        }
    }

    function setZoom(next) {
        if (next === zoom)
            return
        zoom = next
        App.zoomTo(next)
    }

    function stepZoom(by) {
        const next = zoomSteps[zoomSteps.indexOf(zoom) + by]
        if (next)
            setZoom(next)
    }

    Library {
        id: library

        teaching: window.language
        onWritingChanged: if (writing) composer.focusInput()
        onSubjectWanted: subjectDialog.ask("", false)
        onExamWanted: (subject, scope) => examDialog.ask(subject, scope)
    }

    Binding {
        target: Agent
        property: "profile"
        value: ({ guess: window.guessFirst, pronouns: window.pronouns })
    }

    Binding {
        target: Reviews
        property: "dailyLimit"
        value: window.dailyReviews
    }

    Binding {
        target: Reviews
        property: "subjects"
        value: library.subjectMap
    }

    Binding {
        target: Language
        property: "current"
        value: window.interfaceLanguage
    }

    Binding {
        target: Theme
        property: "motion"
        value: window.motion
    }

    Binding {
        target: PadTheme
        property: "motion"
        value: window.motion
    }

    Binding {
        target: SceneTheme
        property: "motion"
        value: window.motion
    }

    Binding {
        target: Theme
        property: "light"
        value: window.light
    }

    Binding {
        target: PadTheme
        property: "light"
        value: window.light
    }

    Binding {
        target: SceneTheme
        property: "light"
        value: window.light
    }

    Settings {
        location: ChatStore.settingsFile
        property alias x: window.x
        property alias y: window.y
        property alias width: window.width
        property alias height: window.height
        property alias lastChat: library.lastChat
        property alias learner: personalize.learner
        property alias landscape: personalize.paletteIndex
        property alias draft: composer.text
        property alias introduced: window.introduced
        property alias padOpen: window.padOpen
        property alias padSide: window.padSide
        property alias language: window.language
        property alias guessFirst: window.guessFirst
        property alias pronouns: window.pronouns
        property alias dailyReviews: window.dailyReviews
        property alias signInOfferClosed: window.signInOfferClosed
        property alias motion: window.motion
        property alias appearance: window.appearance
        property alias sidebarOpen: window.sidebarOpen
        property alias zoom: window.zoom
        property alias defaultProvider: library.defaultProvider
        property alias defaultModel: library.defaultModel
        property alias defaultEffort: library.defaultEffort
        property alias lastSubject: library.lastSubject
        property alias foldedGroups: library.foldedGroups
        property alias interfaceLanguage: window.interfaceLanguage
        property alias padEdge: window.padEdge
        property alias coursesLanguage: window.coursesLanguage
    }

    Connections {
        target: ChatStore

        function onSettingArrived(key, value) {
            if (key in window)
                window[key] = typeof window[key] === "boolean" ? value === true || value === "true" : typeof window[key] === "number" ? Number(value) : value
        }
    }

    SubjectDialog {
        id: subjectDialog

        x: (window.width - width) / 2
        y: (window.height - height) / 2
        library: library
        onFolderWanted: (name, notation) => {
            folderDialog.name = name
            folderDialog.notation = notation
            folderDialog.open()
        }
    }

    ExamDialog {
        id: examDialog

        x: (window.width - width) / 2
        y: (window.height - height) / 2
        library: library
    }

    FolderDialog {
        id: folderDialog

        property string name
        property string notation

        title: qsTr("Choose folder")
        currentFolder: StandardPaths.writableLocation(StandardPaths.HomeLocation)
        onAccepted: {
            const folder = ChatStore.localPath(selectedFolder)
            if (ChatStore.holdsHome(folder))
                subjectDialog.ask(name, true, notation)
            else
                library.addSubject(name, folder, notation)
        }
    }

    FolderDialog {
        id: relocateDialog

        title: qsTr("Choose folder")
        currentFolder: StandardPaths.writableLocation(StandardPaths.HomeLocation)
        onAccepted: {
            const folder = ChatStore.localPath(selectedFolder)
            if (ChatStore.holdsHome(folder) || !library.current)
                return
            library.moveSubject(library.current.subject, folder)
            library.current.retry()
        }
    }

    Personalize {
        id: personalize

        x: (window.width - width) / 2
        y: (window.height - height) / 2
    }

    function newChat() {
        library.goHome()
        library.writing = true
        composer.focusInput()
    }

    Sidebar {
        id: sidebar

        z: 4
        visible: window.introduced && !window.reviewing && (window.sidebarOpen || window.sidebarShown > 0)
        anchors.left: parent.left
        anchors.leftMargin: window.sidebarSpace - width
        height: parent.height
        library: library
        learner: personalize.learner
        onPersonalize: personalize.open()
        onSearchLeft: library.settingsOpen ? settingsView.item.forceActiveFocus() : composer.focusInput()
        onNewChat: window.newChat()
    }

    LessonPath {
        id: path

        z: 1
        visible: window.studying && !chat?.exam && names.length > 0 && window.room - (window.padShown ? window.padSpace : 0) - 2 * (width + Theme.sideGutter) >= 600
        chat: library.current
        width: Math.min(248, window.room * 0.23)
        anchors.left: parent.left
        anchors.leftMargin: window.sidebarSpace + (window.padBySidebar && window.padShown ? window.padSpace : 0)
        y: Theme.topBarHeight
        height: parent.height - y
    }

    Item {
        id: body

        function pointOf(skill) {
            const target = path.visible ? path.pointOf(skill) : null
            if (target)
                return path.mapToItem(body, target.x, target.y)
            return progress.pointOf(skill)
        }

        visible: window.introduced && !window.reviewing
        anchors.left: parent.left
        anchors.leftMargin: window.sidebarSpace + (window.padBySidebar && window.padShown && !window.padOverlays ? window.padSpace : 0)
        width: window.room - (window.padShown && !window.padOverlays ? window.padSpace : 0)
        anchors.top: parent.top
        anchors.bottom: parent.bottom

        Home {
            visible: window.homeShown
            sidebarOpen: window.sidebarOpen
            anchors.fill: parent
            anchors.bottomMargin: composer.visible ? composer.height : 0
            library: library
            prefs: personalize
            composing: composer.visible
            arabic: window.language === "ar" || window.language === "follow" && Language.rightToLeft
        }

        TopBar {
            id: topBar

            width: parent.width
            chat: library.settingsOpen || library.browsing ? null : library.current
            padOpen: window.padOpen
            sidebarOpen: window.sidebarOpen
            scrolled: chatView.visible && !chatView.atYBeginning && !examBar.visible
            onPadToggled: window.padOpen = !window.padOpen
            onSidebarToggled: window.sidebarOpen = !window.sidebarOpen
            onPinToggled: library.pin(library.current.chatId, !library.current.pinned)
            onExamAsked: library.askExam(library.current.subject, library.current.started ? library.current.title : "")
        }

        SkyHome {
            visible: library.current === null && !library.settingsOpen && !library.browsing && library.mapOpen
            anchors.top: topBar.bottom
            anchors.bottom: parent.bottom
            anchors.bottomMargin: composer.height - composer.boxHeight
            width: parent.width
            covered: composer.boxHeight
            library: library
            offerClosed: window.signInOfferClosed
            onOfferDismissed: window.signInOfferClosed = true
        }

        SubjectPage {
            visible: window.subjectShown || library.browsing && library.coursePage !== ""
            anchors.top: topBar.bottom
            anchors.bottom: parent.bottom
            anchors.bottomMargin: composer.visible ? composer.height - composer.boxHeight : 0
            width: parent.width
            covered: composer.visible ? composer.boxHeight : 64
            library: library
        }

        AtlasBar {
            id: progress

            chat: topBar.chat
            names: path.names
            anchors.top: topBar.bottom
            anchors.left: parent.left
            anchors.leftMargin: (parent.width - chatView.columnWidth) / 2
        }

        ExamBar {
            id: examBar

            anchors.top: progress.bottom
            width: parent.width
            chat: chatView.visible ? library.current : null
            scrolled: !chatView.atYBeginning

            transform: Translate {
                x: window.padShift
            }
        }

        ChatView {
            id: chatView

            visible: library.current !== null && !library.settingsOpen && !library.browsing
            anchors.top: examBar.bottom
            anchors.bottom: parent.bottom
            anchors.bottomMargin: composer.height - composer.boxHeight
            bottomMargin: composer.boxHeight + 32
            width: parent.width
            margin: path.visible ? path.width + Theme.sideGutter : Theme.sideGutter
            chat: library.current
            onExerciseFinished: composer.focusInput()
            onPadWanted: window.padOpen = true
            onSettingsWanted: library.openSettings("agents")
            onFolderWanted: relocateDialog.open()
            onNextWanted: index => library.startNext(index)
            onWeakWanted: index => library.learnWeak(index)
            onAgainWanted: index => library.anotherExam(index)

            transform: Translate {
                x: window.padShift
            }
        }

        Loader {
            id: settingsView

            active: library.settingsOpen
            anchors.top: topBar.bottom
            anchors.bottom: parent.bottom
            width: parent.width
            onLoaded: item.forceActiveFocus()

            sourceComponent: SettingsView {
                library: window.library
                prefs: window
            }
        }

        Loader {
            active: library.browsing && !library.reviewsOpen && !library.coursePage
            anchors.top: topBar.bottom
            anchors.bottom: parent.bottom
            width: parent.width
            onLoaded: item.forceActiveFocus()

            sourceComponent: CoursesPage {
                library: window.library
                chosen: window.coursesLanguage
                onLanguagePicked: language => window.coursesLanguage = language
            }
        }

        Loader {
            id: reviewsPage

            active: library.reviewsOpen
            anchors.top: topBar.bottom
            anchors.bottom: parent.bottom
            width: parent.width
            onLoaded: item.forceActiveFocus()

            sourceComponent: ReviewsPage {
                library: window.library
            }
        }

        Pressable {
            id: jump

            visible: opacity > 0
            opacity: chatView.visible && !chatView.atEnd ? 1 : 0
            anchors.bottom: composer.top
            anchors.bottomMargin: 12
            anchors.horizontalCenter: composer.horizontalCenter
            width: 32
            height: 32
            layer.enabled: false
            Accessible.role: Accessible.Button
            Accessible.name: qsTr("Scroll to bottom")
            onClicked: chatView.toEnd()

            Behavior on opacity {
                NumberAnimation {
                    duration: Theme.fadeDuration
                }
            }

            RectangularShadow {
                anchors.fill: parent
                offset.y: 4
                blur: 16
                radius: width / 2
                color: Qt.rgba(0, 0, 0, 0.8)
            }

            Rectangle {
                anchors.fill: parent
                radius: width / 2
                color: Theme.raised
                border.color: jump.containsMouse ? Theme.surfaceInputLineHover : Theme.surfaceInputLine

                EdgeLight {
                    inset: parent.radius
                }
            }

            Icon {
                anchors.centerIn: parent
                size: 16
                color: jump.containsMouse ? Theme.text : Theme.secondText
                path: "M205.66,149.66l-72,72a8,8,0,0,1-11.32,0l-72-72a8,8,0,0,1,11.32-11.32L120,196.69V40a8,8,0,0,1,16,0V196.69l58.34-58.35a8,8,0,0,1,11.32,11.32Z"
            }

            transform: Translate {
                x: window.padShift
            }
        }

        Composer {
            id: composer

            visible: !library.settingsOpen && !library.browsing && (!window.homeShown || !library.latest || library.writing)
            enabled: visible
            anchors.bottom: parent.bottom
            anchors.horizontalCenter: parent.horizontalCenter
            width: chatView.columnWidth + 2 * Theme.sideGutter
            placeholder: library.current?.busy ? (library.current.canSteer ? qsTr("Steer this reply, or press Ctrl+Enter to queue") : qsTr("Queue a message. This agent finishes its reply first."))
                       : library.current?.exam && !library.current.examEnd ? qsTr("Answer here, or work it out on the pad")
                       : library.current ? qsTr("Ask anything, or work it out on the pad") : qsTr("What do you want to learn today?")
            library: window.library
            chat: window.composing
            busy: library.current?.busy ?? false
            blocked: window.agentBlock
            fixLabel: window.agentStatus === "stopped" ? qsTr("Try again") : window.agentStatus === "missing" ? qsTr("Check again") : window.onApi ? qsTr("Open settings") : qsTr("Sign in")
            onSubmitted: text => library.send(text)
            onSteered: text => library.current.steer(text)
            onQueued: text => library.current.queue(text)
            onStopped: library.current.stop()
            onFixed: {
                if (window.agentStatus === "stopped")
                    Agent.check()
                else if (window.agentStatus === "missing")
                    Agent.check(window.composing.provider)
                else if (window.onApi)
                    library.openSettings("agents")
                else
                    Agent.signIn(window.composing.provider)
            }

            transform: Translate {
                x: window.padShift
            }
        }
    }

    Rectangle {
        anchors.left: parent.left
        anchors.leftMargin: window.sidebarSpace
        width: window.room
        height: window.height
        color: Theme.night
        opacity: window.padShown && window.padOverlays ? 0.5 : 0
        visible: opacity > 0

        Behavior on opacity {
            NumberAnimation {
                duration: Theme.fadeDuration
            }
        }

        MouseArea {
            anchors.fill: parent
            onClicked: mouse => {
                if (!pad.contains(mapToItem(pad, mouse.x, mouse.y)))
                    window.padOpen = false
            }
        }
    }

    PadPanel {
        id: pad

        property real slide: window.padShown ? 1 : 0
        readonly property real shown: Theme.motion || slide === 0 ? slide : 1

        x: window.padOnRight ? window.areaLeft + window.room - shown * window.padSpace : window.areaLeft + Theme.padGap - (1 - shown) * window.padSpace
        y: Theme.padGap
        width: window.padWidth
        height: window.height - 2 * Theme.padGap
        wide: window.padWide
        penHeight: PenArea.shape > 0 ? width / PenArea.shape : 0
        opacity: Theme.motion ? 1 : slide
        visible: slide > 0
        chat: library.current
        side: window.padSide || (window.stylus ? "pen" : "type")
        checkBlocked: library.current?.busy ? qsTr("Wait for Skyra to finish") : window.agentBlock
        onChecked: (lines, typed) => library.check(composer.take(), lines, typed)
        onSideChosen: picked => window.padSide = picked
        onBoxLeft: composer.focusInput()

        Behavior on slide {
            enabled: window.settled

            NumberAnimation {
                duration: (Theme.motion ? Theme.panelDuration : Theme.fadeDuration) * (window.padShown ? 1 : Theme.leaveFactor)
                easing.type: Easing.Bezier
                easing.bezierCurve: Theme.ease
            }
        }
    }

    DropArea {
        anchors.fill: parent
        enabled: window.introduced && !library.settingsOpen && !library.browsing && !!window.composing?.folder
        onEntered: drag => drag.accepted = drag.hasUrls
        onDropped: drop => {
            library.addFiles(drop.urls)
            drop.accept(Qt.CopyAction)
        }
    }

    StarFlight {
        z: 2
        anchors.fill: parent
        strip: body
    }

    Loader {
        z: 2
        active: window.settled && !window.introduced
        anchors.fill: parent

        sourceComponent: FirstRun {
            library: window.library
            onFinished: {
                window.introduced = true
                composer.focusInput()
            }
            onFolderWanted: {
                folderDialog.name = ""
                folderDialog.notation = ""
                folderDialog.open()
            }
        }
    }

    Loader {
        z: 5
        active: window.reviewing
        anchors.fill: parent
        onLoaded: item.forceActiveFocus()

        sourceComponent: ReviewSession {
            library: window.library
        }
    }

    Shortcut {
        enabled: !window.reviewing
        sequence: "Ctrl+N"
        onActivated: window.newChat()
    }

    Shortcut {
        sequences: [StandardKey.ZoomIn, "Ctrl+="]
        onActivated: window.stepZoom(1)
    }

    Shortcut {
        sequences: [StandardKey.ZoomOut]
        onActivated: window.stepZoom(-1)
    }

    Shortcut {
        sequence: "Esc"
        enabled: !personalize.opened && !sidebar.editing && !composer.picking && (window.homeShown && library.writing || window.subjectShown || !library.current && library.mapOpen && !library.settingsOpen && !library.browsing)
        onActivated: library.goHome()
    }

    Shortcut {
        sequence: "P"
        enabled: window.introduced && library.current !== null && !library.settingsOpen && !library.browsing
        onActivated: window.padOpen = !window.padOpen
    }

    Shortcut {
        sequence: "/"
        enabled: window.introduced && !window.reviewing
        onActivated: {
            window.sidebarOpen = true
            sidebar.focusSearch()
        }
    }

    Shortcut {
        sequence: "Ctrl+B"
        enabled: window.introduced && !window.reviewing
        onActivated: window.sidebarOpen = !window.sidebarOpen
    }

    Shortcut {
        sequence: "Esc"
        enabled: library.settingsOpen && !settingsView.item?.menuOpen
        onActivated: {
            library.closeSettings()
            composer.focusInput()
        }
    }

    Shortcut {
        sequence: "Esc"
        enabled: library.browsing && !window.reviewing
        onActivated: {
            if (reviewsPage.item?.goBack())
                return
            if (library.coursePage)
                return library.openCourses()
            library.browsing = false
            composer.focusInput()
        }
    }

    Shortcut {
        sequences: [StandardKey.Undo]
        enabled: window.padShown
        onActivated: pad.undo()
    }

    Shortcut {
        sequence: "Esc"
        enabled: composer.busy && !library.settingsOpen && !library.browsing && !composer.picking && !sidebar.editing
        onActivated: library.current.stop()
    }

    onClosing: library.flushAll()

    Component.onCompleted: {
        library.start()
        if (!library.current && composer.typed)
            library.writing = true
        composer.focusInput()
        if (autoSend)
            library.send(autoSend)
        settled = true
    }
}
