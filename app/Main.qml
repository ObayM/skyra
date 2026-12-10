import QtCore
import QtQuick

Window {
    id: window

    property string autoSend

    width: 1280
    height: 800
    minimumWidth: 880
    minimumHeight: 560
    visible: true
    color: Theme.night
    title: "Skyra"

    Library {
        id: library
    }

    Settings {
        location: ChatStore.settingsFile
        property alias x: window.x
        property alias y: window.y
        property alias width: window.width
        property alias height: window.height
        property alias lastChat: library.lastChat
    }

    Sidebar {
        id: sidebar

        height: parent.height
        library: library
    }

    Item {
        anchors.left: sidebar.right
        anchors.right: parent.right
        height: parent.height

        TopBar {
            id: topBar

            width: parent.width
            chat: library.current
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
        if (autoSend)
            library.send(autoSend)
    }
}
