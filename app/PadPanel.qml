import QtQuick
import Pad

Pad {
    id: panel

    property Chat chat
    property string loadedId
    property bool dirty

    function store() {
        saver.stop()
        if (dirty && loadedId)
            ChatStore.savePad(loadedId, save())
        dirty = false
    }

    function snapshot() {
        return exportImage(ChatStore.padImage(loadedId))
    }

    onChatChanged: {
        store()
        loadedId = chat?.chatId ?? ""
        load(loadedId ? ChatStore.loadPad(loadedId) : "{}")
    }

    onEdited: {
        dirty = true
        saver.restart()
    }

    Timer {
        id: saver

        interval: 1000
        onTriggered: panel.drawing ? restart() : panel.store()
    }

    Connections {
        target: Agent

        function onPadMarked(chat, wrong) {
            if (chat !== panel.loadedId)
                return
            if (wrong)
                panel.markWrong(wrong)
            else
                panel.markRight()
        }
    }

    Connections {
        target: Qt.application

        function onAboutToQuit() {
            panel.store()
        }
    }
}
