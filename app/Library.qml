import QtQuick

QtObject {
    id: library

    property Chat current: null
    property Chat next: null
    property string lastChat
    property string folder
    property string query
    property string failedBook
    property bool settingsOpen
    property string settingsTab: "general"
    property string defaultProvider: "claude"
    property string defaultModel: "sonnet"
    property string defaultEffort: "low"
    property var latest: null
    property var bookChats: ({})
    property var live: ({})
    property var naming: ({})
    property var unnamed: []
    property ListModel recent: ListModel {}
    readonly property string constellation: current ? current.constellation : latest ? Sky.constellationOf(latest.book, latest.chatId) : ""
    readonly property var agentIds: ["claude", "codex", "agy"]
    readonly property var efforts: ["none", "minimal", "low", "medium", "high", "xhigh", "max"]

    signal folderWanted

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
        function onDrawing(chat) {
            library.live[chat]?.draw()
        }
        function onSceneShown(chat, scene, title) {
            library.live[chat]?.show(scene, title)
        }
        function onExercisePosed(chat, pose) {
            library.live[chat]?.pose(pose)
        }
        function onPadMarked(chat, wrong) {
            library.live[chat]?.mark(wrong)
        }
        function onReading(chat, page) {
            library.live[chat]?.read(page)
        }
        function onPlaced(chat, page, topic) {
            const target = library.live[chat]
            if (!target)
                return
            target.place(page, topic)
            const row = library.updateRow(chat, { page: target.page, topic: target.topic, updated: target.updated })
            if (row && library.latest?.chatId === chat)
                library.latest = row
        }
        function onDone(chat, session) {
            library.live[chat]?.finish(session)
            library.nameChat(chat)
        }
        function onFailed(chat, kind, resetsAt) {
            library.live[chat]?.fail(kind, resetsAt)
        }
        function onAgentReady(provider) {
            for (const chat of [library.current, library.next]) {
                if (chat?.provider === provider)
                    chat.resumeAfterSignIn()
            }
        }
        function onAgentsChanged() {
            library.followDefault()
        }
        function onTitled(chat, title) {
            delete library.naming[chat]
            if (title)
                library.rename(chat, title)
            library.nameNext()
        }
    }

    onDefaultProviderChanged: followDefault()
    onDefaultModelChanged: followDefault()
    onDefaultEffortChanged: followDefault()

    function statusOf(id) {
        return Agent.agents[id]?.status ?? "checking"
    }

    function nameOf(id) {
        return Agent.agents[id]?.name ?? ""
    }

    function modelsOf(id) {
        return Agent.agents[id]?.models ?? []
    }

    function modelName(id, model) {
        const known = modelsOf(id).find(m => m.id === model)
        if (known)
            return known.name
        return model ? model.charAt(0).toUpperCase() + model.slice(1) : nameOf(id)
    }

    function effortFor(levels, wanted) {
        if (!levels.length)
            return ""
        if (levels.includes(wanted))
            return wanted
        const at = efforts.indexOf(wanted || "low")
        const distance = level => Math.abs(efforts.indexOf(level) - at)
        return levels.reduce((best, level) => distance(level) < distance(best) ? level : best)
    }

    function choiceFor(provider, model, effort) {
        const models = modelsOf(provider)
        const known = models.find(m => m.id === model) ?? (provider === "claude" ? models.find(m => m.id === "sonnet") : null) ?? models[0]
        if (!known)
            return { provider, model: model ?? "", effort: effort || "low" }
        return { provider, model: known.id, effort: effortFor(known.efforts, effort) }
    }

    function starting() {
        const ready = agentIds.filter(id => statusOf(id) === "ready")
        if (ready.includes(defaultProvider) || !ready.length)
            return choiceFor(defaultProvider, defaultModel, defaultEffort)
        return choiceFor(ready[0], "", "low")
    }

    function followDefault() {
        if (!next || next.started || next.picked)
            return
        const choice = starting()
        if (choice.provider !== next.provider || choice.model !== next.model || choice.effort !== next.effort)
            next.choose(choice, false)
    }

    function setDefault(choice) {
        defaultProvider = choice.provider
        defaultModel = choice.model
        defaultEffort = choice.effort
    }

    function start() {
        refresh()
        unnamed = ChatStore.list().map(chat => chat.chatId)
        nameNext()
        if (lastChat && updateRow(lastChat, {}))
            openChat(lastChat)
        else
            goHome()
    }

    onQueryChanged: refresh()
    onCurrentChanged: {
        current?.open()
        rest()
    }
    onNextChanged: rest()

    function rest() {
        for (const id in live) {
            if (live[id] !== current && live[id] !== next)
                Agent.close(id)
        }
    }

    function chooseFolder() {
        folderWanted()
    }

    function openSettings(tab) {
        settingsTab = tab ?? "general"
        settingsOpen = true
    }

    function closeSettings() {
        settingsOpen = false
    }

    function matches(chat) {
        const wanted = query.trim().toLowerCase()
        return !wanted || [chat.title, chat.bookTitle, chat.topic].some(text => text && text.toLowerCase().includes(wanted))
    }

    function groupOf(book) {
        return book ? Books.label(book.substring(0, book.lastIndexOf("/"))) : "Free study"
    }

    function refresh() {
        const chats = ChatStore.list()
        const counts = {}
        for (const chat of chats) {
            chat.group = groupOf(chat.book)
            if (chat.book)
                counts[chat.book] = (counts[chat.book] ?? 0) + 1
        }
        const newest = chats[0] ?? null
        chats.sort((a, b) => (a.book ? 0 : 1) - (b.book ? 0 : 1) || a.group.localeCompare(b.group) || (a.updated < b.updated) - (a.updated > b.updated))
        recent.clear()
        for (const chat of chats.filter(matches))
            recent.append(chat)
        bookChats = counts
        latest = newest ? updateRow(newest.chatId, {}) ?? newest : null
    }

    function updateRow(chatId, fields) {
        for (let i = 0; i < recent.count; i++) {
            if (recent.get(i).chatId !== chatId)
                continue
            for (const key in fields)
                recent.setProperty(i, key, fields[key])
            return recent.get(i)
        }
        return null
    }

    function excerptOf(messages) {
        const said = { learner: "Learner", check: "Learner", agent: "Teacher" }
        const lines = []
        let room = 1500
        for (const message of messages) {
            if (room <= 0)
                break
            if (!said[message.role] || !message.text)
                continue
            lines.push(`${said[message.role]}: ${message.text.slice(0, room)}`)
            room -= message.text.length
        }
        return lines.some(line => line.startsWith("Learner")) ? lines.join("\n\n") : ""
    }

    function nameChat(id) {
        const data = ChatStore.load(id)
        const text = excerptOf(data.messages ?? [])
        if (data.named || naming[id] || !text)
            return false
        naming[id] = true
        Agent.title(id, text, choiceFor(data.provider ?? "claude", data.model, "none"))
        return true
    }

    function nameNext() {
        while (!Object.keys(naming).length && unnamed.length && !nameChat(unnamed.shift())) {}
    }

    function rename(id, title) {
        if (live[id]) {
            live[id].rename(title)
        } else {
            const data = ChatStore.load(id)
            data.title = title
            data.named = true
            ChatStore.save(data)
        }
        const row = updateRow(id, { title })
        if (row && latest?.chatId === id)
            latest = row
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
        settingsOpen = false
        const target = chat(id)
        target.settled = target.messages.count
        target.touch()
        ChatStore.touch(id, target.updated)
        current = target
        lastChat = id
        latest = updateRow(id, { updated: target.updated }) ?? latest
    }

    function openBook(book) {
        settingsOpen = false
        if (!Books.book(book.path).pages) {
            failedBook = book.path
            return
        }
        failedBook = ""
        let target = Object.values(live).find(chat => chat.book === book.path && !chat.started)
        if (!target)
            target = fresh({ book: book.path, bookTitle: book.title, pages: book.pages })
        current = target
        lastChat = target.chatId
    }

    function startBook(book) {
        openBook(book)
        if (current?.book !== book.path || current.started)
            return
        current.report("<open_book>The learner pressed Open book to start this book.</open_book>")
        refresh()
    }

    function goHome() {
        settingsOpen = false
        current = null
        lastChat = ""
        if (!next)
            next = fresh({})
    }

    function fresh(extra) {
        const now = new Date().toISOString()
        const created = chatComponent.createObject(library, Object.assign({
            chatId: ChatStore.newId(),
            cwd: ChatStore.freeDir,
            created: now,
            updated: now
        }, starting(), extra)) as Chat
        created.open()
        live[created.chatId] = created
        return created
    }

    function send(text) {
        if (!current) {
            current = next ?? fresh({})
            next = null
            lastChat = current.chatId
        }
        current.send(text)
        refresh()
    }

    function check(text, lines, typed) {
        current.check(text, lines, typed)
        refresh()
    }

    function placeText(page, topic) {
        if (!page)
            return "Just started"
        return topic ? `Page ${page}, ${topic}` : `Page ${page}`
    }

    function whereText(chat) {
        if (chat.book) {
            if (!chat.page)
                return chat.bookTitle
            return `${chat.bookTitle}, page ${chat.page}.` + (chat.topic ? ` You were on ${chat.topic}.` : "")
        }
        return `${ago(chat.updated)} in Free study.` + (chat.topic ? ` You were on ${chat.topic}.` : "")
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
