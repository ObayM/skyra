import QtCore
import QtQuick
import QtQuick.Dialogs

Window {
    id: window

    property string autoSend
    property string autoBook
    property bool introduced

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
        anchors.right: parent.right
        height: parent.height

        TopBar {
            id: topBar

            width: parent.width
            chat: library.current
            folder: Books.folder ? Books.label(Books.folder) : ""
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
        }

        Composer {
            id: composer

            anchors.bottom: parent.bottom
            anchors.horizontalCenter: parent.horizontalCenter
            width: Math.min(parent.width, Theme.columnWidth + 2 * Theme.sideGutter)
            placeholder: library.current ? "Ask anything" : "What do you want to learn today?"
            busy: library.current?.busy ?? false
            onSubmitted: text => library.send(text)
            onStopped: library.current.stop()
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
    }
}
