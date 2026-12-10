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
    property bool padOpen: true
    property bool settled
    property string language: "follow"
    property bool guessFirst: true
    property bool motion: true
    property int zoom: 125
    property int skyVersion: 1
    property bool skySample
    readonly property var zoomSteps: [100, 110, 125, 150]
    readonly property bool padShown: padOpen && introduced && library.current !== null && !library.settingsOpen
    readonly property string notesFile: ChatStore.notesFile("")
    readonly property Chat composing: library.current ?? library.next
    readonly property string agentStatus: library.statusOf(composing?.provider ?? library.defaultProvider)
    readonly property string agentBlock: agentStatus === "signed_out" || agentStatus === "missing" ? "Sign in to an agent first" : ""
    readonly property real room: width - sidebar.width
    readonly property real padSpace: PadTheme.padWidth + Theme.padGap
    readonly property bool padOverlays: room - padSpace < Theme.mainMinimum
    readonly property bool skyShown: skySample || library.latest !== null
    readonly property real padShift: padOverlays || !Theme.motion ? 0 : (padShown ? 1 - pad.slide : -pad.slide) * padSpace / 2

    width: 1280
    height: 800
    minimumWidth: 880
    minimumHeight: 560
    visible: true
    color: Theme.night
    title: "Skyra"
    onPadOpenChanged: {
        if (!settled)
            return
        if (padOpen)
            pad.focusBox()
        else
            composer.focusInput()
    }
    onPadShownChanged: if (!padShown && pad.activeFocus) composer.focusInput()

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

        onSubjectWanted: subjectDialog.ask("", false)
    }

    Binding {
        target: Agent
        property: "profile"
        value: ({ language: window.language, guess: window.guessFirst })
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

    Settings {
        location: ChatStore.settingsFile
        property alias x: window.x
        property alias y: window.y
        property alias width: window.width
        property alias height: window.height
        property alias lastChat: library.lastChat
        property alias introduced: window.introduced
        property alias padOpen: window.padOpen
        property alias padSide: window.padSide
        property alias language: window.language
        property alias guessFirst: window.guessFirst
        property alias motion: window.motion
        property alias zoom: window.zoom
        property alias defaultProvider: library.defaultProvider
        property alias defaultModel: library.defaultModel
        property alias defaultEffort: library.defaultEffort
        property alias lastSubject: library.lastSubject
        property alias skyVersion: window.skyVersion
        property alias skySample: window.skySample
    }

    SubjectDialog {
        id: subjectDialog

        x: (window.width - width) / 2
        y: (window.height - height) / 2
        library: library
        onFolderWanted: name => {
            folderDialog.name = name
            folderDialog.open()
        }
    }

    FolderDialog {
        id: folderDialog

        property string name

        title: "Choose folder"
        currentFolder: StandardPaths.writableLocation(StandardPaths.HomeLocation)
        onAccepted: {
            const folder = ChatStore.localPath(selectedFolder)
            if (ChatStore.holdsHome(folder))
                subjectDialog.ask(name, true)
            else
                library.addSubject(name, folder)
        }
    }

    Sidebar {
        id: sidebar

        visible: window.introduced
        height: parent.height
        library: library
        onSearchLeft: library.settingsOpen ? settingsView.item.forceActiveFocus() : composer.focusInput()
    }

    Item {
        visible: window.introduced
        anchors.left: sidebar.right
        width: window.padShown && !window.padOverlays ? window.room - window.padSpace : window.room
        height: parent.height

        TopBar {
            id: topBar

            width: parent.width
            chat: library.settingsOpen ? null : library.current
            padOpen: window.padOpen
            scrolled: chatView.visible && !chatView.atYBeginning
            onPadToggled: window.padOpen = !window.padOpen
        }

        Home {
            visible: library.current === null && !library.settingsOpen && !window.skyShown
            anchors.top: topBar.bottom
            anchors.bottom: parent.bottom
            anchors.bottomMargin: composer.height - composer.boxHeight
            width: parent.width
            covered: composer.boxHeight
            library: library
            arabic: window.language === "ar"
        }

        SkyHome {
            visible: library.current === null && !library.settingsOpen && window.skyShown
            anchors.top: topBar.bottom
            anchors.bottom: parent.bottom
            anchors.bottomMargin: composer.height - composer.boxHeight
            width: parent.width
            covered: composer.boxHeight
            library: library
            version: window.skyVersion
            sample: window.skySample
        }

        ChatView {
            id: chatView

            visible: library.current !== null && !library.settingsOpen
            anchors.top: topBar.bottom
            anchors.bottom: parent.bottom
            anchors.bottomMargin: composer.height - composer.boxHeight
            bottomMargin: composer.boxHeight + 32
            width: parent.width
            chat: library.current
            onExerciseFinished: composer.focusInput()
            onPadWanted: window.padOpen = true
            onSettingsWanted: library.openSettings("agents")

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
            Accessible.name: "Scroll to bottom"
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
                path: "M12 5v14M6 13l6 6 6-6"
            }

            transform: Translate {
                x: window.padShift
            }
        }

        Composer {
            id: composer

            visible: !library.settingsOpen
            anchors.bottom: parent.bottom
            anchors.horizontalCenter: parent.horizontalCenter
            width: Math.min(parent.width, Theme.columnWidth + 2 * Theme.sideGutter)
            placeholder: library.current?.busy ? (library.current.canSteer ? "Steer this reply, or press Ctrl+Enter to queue" : "Queue a message. This agent finishes its reply first")
                       : library.current ? "Ask anything, or work it out on the pad" : "What do you want to learn today?"
            library: window.library
            chat: window.composing
            busy: library.current?.busy ?? false
            blocked: window.agentBlock
            fixLabel: window.agentStatus === "missing" ? "Check again" : "Sign in"
            onSubmitted: text => library.send(text)
            onSteered: text => library.current.steer(text)
            onQueued: text => library.current.queue(text)
            onStopped: library.current.stop()
            onFixed: window.agentStatus === "missing" ? Agent.check(window.composing.provider) : Agent.signIn(window.composing.provider)

            transform: Translate {
                x: window.padShift
            }
        }
    }

    Rectangle {
        x: sidebar.width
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
            onClicked: window.padOpen = false
        }
    }

    PadPanel {
        id: pad

        property real slide: window.padShown ? 1 : 0

        x: window.width - (Theme.motion || slide === 0 ? slide : 1) * window.padSpace
        y: Theme.padGap
        height: window.height - 2 * Theme.padGap
        opacity: Theme.motion ? 1 : slide
        visible: slide > 0
        chat: library.current
        side: window.padSide || (window.stylus ? "pen" : "type")
        checkBlocked: library.current?.busy ? "Wait for Skyra to finish" : window.agentBlock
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
        enabled: window.introduced && !library.settingsOpen && !!window.composing?.folder
        onEntered: drag => drag.accepted = drag.hasUrls
        onDropped: drop => {
            library.addFiles(drop.urls)
            drop.accept(Qt.CopyAction)
        }
    }

    StarFlight {
        anchors.fill: parent
        strip: sidebar.strip
    }

    Loader {
        active: window.settled && !window.introduced
        anchors.fill: parent

        sourceComponent: FirstRun {
            library: window.library
            onFinished: {
                window.introduced = true
                composer.focusInput()
            }
        }
    }

    Shortcut {
        sequence: "Ctrl+N"
        onActivated: {
            library.goHome()
            composer.focusInput()
        }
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
        sequence: "Ctrl+Alt+1"
        onActivated: window.skyVersion = 1
    }

    Shortcut {
        sequence: "Ctrl+Alt+2"
        onActivated: window.skyVersion = 2
    }

    Shortcut {
        sequence: "Ctrl+Alt+3"
        onActivated: window.skyVersion = 3
    }

    Shortcut {
        sequence: "Ctrl+Alt+0"
        onActivated: window.skySample = !window.skySample
    }

    Shortcut {
        sequence: "P"
        enabled: window.introduced && library.current !== null && !library.settingsOpen
        onActivated: window.padOpen = !window.padOpen
    }

    Shortcut {
        sequence: "/"
        enabled: window.introduced
        onActivated: sidebar.focusSearch()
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
        sequences: [StandardKey.Undo]
        enabled: window.padShown
        onActivated: pad.undo()
    }

    Shortcut {
        sequence: "Esc"
        enabled: composer.busy && !library.settingsOpen && !composer.picking && !sidebar.editing
        onActivated: library.current.stop()
    }

    Component.onCompleted: {
        library.start()
        composer.focusInput()
        if (autoSend)
            library.send(autoSend)
        settled = true
    }
}
