import QtCore
import QtQuick
import QtQuick.Dialogs
import Pad

Window {
    id: window

    property string autoSend
    property string autoBook
    property bool introduced
    property bool padOpen: true
    property bool settled
    readonly property bool padShown: padOpen && introduced && library.current !== null
    readonly property real room: width - sidebar.width
    readonly property real padSpace: PadTheme.padWidth + Theme.padGap

    width: 1280
    height: 800
    minimumWidth: 880
    minimumHeight: 560
    visible: true
    color: Theme.night
    title: "Skyra"

    Library {
        id: library

        onFolderWanted: folderDialog.open()
    }

    Binding {
        target: Books
        property: "folder"
        value: library.folder
    }

    Settings {
        location: ChatStore.settingsFile
        property alias x: window.x
        property alias y: window.y
        property alias width: window.width
        property alias height: window.height
        property alias lastChat: library.lastChat
        property alias folder: library.folder
        property alias introduced: window.introduced
        property alias padOpen: window.padOpen
    }

    FolderDialog {
        id: folderDialog

        title: "Choose folder"
        currentFolder: library.folder ? "file://" + library.folder : StandardPaths.writableLocation(StandardPaths.HomeLocation)
        onAccepted: library.folder = Books.localPath(selectedFolder)
    }

    Sidebar {
        id: sidebar

        visible: window.introduced
        height: parent.height
        library: library
    }

    Item {
        visible: window.introduced
        anchors.left: sidebar.right
        width: window.padShown ? Math.max(window.room - window.padSpace, Math.min(window.room, Theme.mainMinimum)) : window.room
        height: parent.height

        TopBar {
            id: topBar

            width: window.padShown ? Math.min(parent.width, window.room - window.padSpace) : parent.width
            chat: library.current
            folder: Books.folder ? Books.label(Books.folder) : ""
            padOpen: window.padOpen
            onPadToggled: window.padOpen = !window.padOpen
        }

        Home {
            visible: library.current === null
            anchors.top: topBar.bottom
            anchors.bottom: composer.top
            width: parent.width
            library: library
        }

        ChatView {
            visible: library.current !== null
            anchors.top: topBar.bottom
            anchors.bottom: composer.top
            width: parent.width
            chat: library.current
            onExerciseFinished: composer.focusInput()
            onPadWanted: window.padOpen = true
        }

        Composer {
            id: composer

            anchors.bottom: parent.bottom
            anchors.horizontalCenter: parent.horizontalCenter
            width: Math.min(parent.width, Theme.columnWidth + 2 * Theme.sideGutter)
            placeholder: library.current ? "Ask anything, or work it out on the pad" : "What do you want to learn today?"
            busy: library.current?.busy ?? false
            onSubmitted: text => library.send(text)
            onStopped: library.current.stop()
        }
    }

    PadPanel {
        id: pad

        property real slide: window.padShown ? 1 : 0

        x: window.width - slide * window.padSpace
        y: Theme.padGap
        height: window.height - 2 * Theme.padGap
        visible: slide > 0
        chat: library.current
        checkBlocked: library.current?.busy ? "Wait for Skyra to finish" : ""
        onCheckRequested: {
            const shot = snapshot()
            if (shot.path)
                library.check(composer.take(), shot.lines.length)
        }

        Behavior on slide {
            enabled: window.settled

            NumberAnimation {
                duration: window.padShown ? Theme.panelDuration : Theme.panelDuration * Theme.leaveFactor
                easing.type: Easing.Bezier
                easing.bezierCurve: Theme.ease
            }
        }
    }

    StarFlight {
        anchors.fill: parent
        strip: sidebar.strip
    }

    FirstRun {
        visible: !window.introduced
        anchors.fill: parent
        library: library
        onFinished: {
            window.introduced = true
            composer.focusInput()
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
        sequence: "P"
        enabled: window.introduced && library.current !== null
        onActivated: window.padOpen = !window.padOpen
    }

    Shortcut {
        sequences: [StandardKey.Undo]
        enabled: window.padShown
        onActivated: pad.undo()
    }

    Shortcut {
        sequence: "Esc"
        enabled: composer.busy
        onActivated: library.current.stop()
    }

    Component.onCompleted: {
        library.start()
        composer.focusInput()
        if (autoBook)
            library.openBook(Books.book(autoBook))
        if (autoSend)
            library.send(autoSend)
        settled = true
    }
}
