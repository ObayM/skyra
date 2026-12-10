import QtQuick

QtObject {
    id: library

    property Chat current: null
    property Chat next: null
    property string lastChat
    property var live: ({})
    property ListModel recent: ListModel {}

    readonly property Component chatComponent: Component {
        Chat {}
    }

    property Connections agent: Connections {
        target: Agent

        function onReady(chat, session) {
            const target = library.live[chat]
            if (target && session)
                target.session = session
        }
        function onDelta(chat, text) {
            library.live[chat]?.receive(text)
        }
        function onDone(chat, session) {
            library.live[chat]?.finish(session)
        }
        function onFailed(chat, kind, resetsAt) {
            const target = chat ? library.live[chat] : library.current
            target?.fail(kind, resetsAt)
        }
    }

    function start() {
        if (lastChat && ChatStore.load(lastChat).id)
            openChat(lastChat)
        else
            goHome()
        refresh()
    }

    function refresh() {
        recent.clear()
        for (const chat of ChatStore.list())
            recent.append(chat)
    }

    function chat(id) {
        if (!live[id]) {
            const created = chatComponent.createObject(library) as Chat
            created.load(ChatStore.load(id))
            created.open()
            live[id] = created
        }
        return live[id]
    }

    function openChat(id) {
        const target = chat(id)
        target.settled = target.messages.count
        target.save()
        current = target
        lastChat = id
        for (let i = 0; i < recent.count; i++) {
            if (recent.get(i).chatId === id)
                recent.setProperty(i, "updated", target.updated)
        }
    }

    function goHome() {
        current = null
        lastChat = ""
        if (!next)
            next = fresh()
    }

    function fresh() {
        const now = new Date().toISOString()
        const created = chatComponent.createObject(library, {
            chatId: ChatStore.newId(),
            cwd: ChatStore.freeDir,
            created: now,
            updated: now
        }) as Chat
        created.open()
        live[created.chatId] = created
        return created
    }

    function send(text) {
        if (!current) {
            current = next ?? fresh()
            next = null
            lastChat = current.chatId
        }
        current.send(text)
        refresh()
    }

    function ago(iso) {
        const then = new Date(iso)
        const now = new Date()
        const day = date => new Date(date.getFullYear(), date.getMonth(), date.getDate())
        const days = Math.round((day(now) - day(then)) / 86400000)
        if (days <= 0)
            return "Today"
        if (days === 1)
            return "Yesterday"
        if (days < 7)
            return days + " days ago"
        if (days < 14)
            return "Last week"
        if (days < 60)
            return Math.floor(days / 7) + " weeks ago"
        return Math.floor(days / 30) + " months ago"
    }
}
