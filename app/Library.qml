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
    property var subjects: ChatStore.loadSubjects()
    property var subjectOrder: []
    property string lastSubject
    property var bookChats: ({})
    property var live: ({})
    property var naming: ({})
    property var unnamed: []
    property ListModel recent: ListModel {}
    property ListModel archived: ListModel {}
    readonly property string constellation: current ? current.constellation : latest ? Sky.constellationOf(latest.chatId) : ""
    readonly property var agentIds: ["claude", "codex", "agy"]
    readonly property var efforts: ["none", "minimal", "low", "medium", "high", "xhigh", "max"]

    signal subjectWanted

    readonly property Component chatComponent: Component {
        Chat {
            subjects: library.subjects
        }
    }

    property Connections agent: Connections {
        target: Agent

        function onReady(chat, session) {
            const target = library.live[chat]
            if (target && session)
                target.session = session
        }
        function onSteered(chat, id) {
            library.live[chat]?.steered(id)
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
            const target = library.live[chat]
            if (!target)
                return
            target.unseen = target !== library.current
            target.finish(session)
            library.updateRow(chat, { unseen: target.unseen })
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
            if (title && !(library.live[chat]?.named ?? ChatStore.load(chat).named))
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
        unnamed = ChatStore.list().filter(chat => !chat.named).map(chat => chat.chatId)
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

    function newSubject() {
        subjectWanted()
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
        return !wanted || [chat.title, subjectOf(chat.subject)?.name, chat.topic].some(text => text && text.toLowerCase().includes(wanted))
    }

    function subjectOf(id) {
        return subjects.find(subject => subject.id === id) ?? null
    }

    function usedAt(subject, chats) {
        return chats.find(chat => chat.subject === subject.id && !chat.archived)?.updated ?? subject.created
    }

    function refresh() {
        const chats = ChatStore.list()
        const newest = chats.find(chat => !chat.archived) ?? null
        subjectOrder = subjects.slice().sort((a, b) => usedAt(b, chats).localeCompare(usedAt(a, chats)))
        const shown = chats.filter(matches)
        const open = shown.filter(chat => !chat.archived)
        recent.clear()
        archived.clear()
        addGroup("Pinned", "", open.filter(chat => chat.pinned))
        for (const subject of subjectOrder)
            addGroup(subject.name, subject.id, open.filter(chat => !chat.pinned && chat.subject === subject.id), !query.trim())
        addGroup("Free study", "", open.filter(chat => !chat.pinned && !subjectOf(chat.subject)))
        for (const chat of shown.filter(chat => chat.archived))
            archived.append(chat)
        latest = newest ? updateRow(newest.chatId, {}) ?? newest : null
    }

    function addGroup(label, subject, chats, always) {
        if (!chats.length && !always)
            return
        recent.append({ kind: "group", group: label, subject })
        for (const chat of chats)
            recent.append(Object.assign({ kind: "chat" }, chat))
    }

    function addSubject(name, folder) {
        let subject = subjects.find(known => known.folder === folder)
        if (!subject) {
            subject = { id: ChatStore.newId(), name: name || folder.split("/").filter(Boolean).pop() || folder, folder, created: new Date().toISOString() }
            subjects = subjects.concat([subject])
            ChatStore.saveSubjects(subjects)
        }
        newLesson(subject.id)
        refresh()
    }

    function newLesson(subject) {
        goHome()
        next.useSubject(subject)
        lastSubject = subject
    }

    function renameSubject(id, name) {
        const named = name.trim()
        if (!named)
            return
        subjects = subjects.map(subject => subject.id === id ? Object.assign({}, subject, { name: named }) : subject)
        ChatStore.saveSubjects(subjects)
        for (let i = 0; i < recent.count; i++) {
            if (recent.get(i).kind === "group" && recent.get(i).subject === id)
                recent.setProperty(i, "group", named)
        }
    }

    function openFolder(id) {
        Qt.openUrlExternally(ChatStore.urlOf(subjectOf(id).folder))
    }

    function openNotes(id) {
        const url = ChatStore.ensureFile(ChatStore.notesFile(subjectOf(id).folder))
        if (url.toString())
            Qt.openUrlExternally(url)
    }

    function updateRow(chatId, fields) {
        for (const rows of [recent, archived]) {
            for (let i = 0; i < rows.count; i++) {
                if (rows.get(i).chatId !== chatId)
                    continue
                for (const key in fields)
                    rows.setProperty(i, key, fields[key])
                return rows.get(i)
            }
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
        if (naming[id] || live[id]?.named)
            return false
        const data = ChatStore.load(id)
        const text = excerptOf(data.messages ?? [])
        if (data.named || !text)
            return false
        naming[id] = true
        Agent.title(id, text, choiceFor(data.provider ?? "claude", data.model, "none"))
        return true
    }

    function nameNext() {
        while (!Object.keys(naming).length && unnamed.length && !nameChat(unnamed.shift())) {}
    }

    function change(id, fields) {
        if (live[id]) {
            for (const key in fields)
                live[id][key] = fields[key]
            live[id].save(true)
        } else {
            ChatStore.save(Object.assign(ChatStore.load(id), fields))
        }
    }

    function rename(id, title) {
        const named = title.trim()
        if (!named)
            return
        change(id, { title: named, named: true })
        const row = updateRow(id, { title: named })
        if (row && latest?.chatId === id)
            latest = row
    }

    function pin(id, pinned) {
        change(id, { pinned })
        refresh()
    }

    function archive(id, archived) {
        change(id, { archived, pinned: false })
        refresh()
    }

    function chat(id) {
        if (!live[id]) {
            const created = chatComponent.createObject(library) as Chat
            created.load(ChatStore.load(id))
            created.open()
            live[id] = created
            liveChanged()
        }
        return live[id]
    }

    function openChat(id) {
        settingsOpen = false
        const target = chat(id)
        target.settled = target.messages.count
        if (target.unseen) {
            change(id, { unseen: false })
            updateRow(id, { unseen: false })
        }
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
        const subject = subjectOf(lastSubject)
        const created = chatComponent.createObject(library, Object.assign({
            chatId: ChatStore.newId(),
            subject: subject?.id ?? "",
            cwd: subject?.folder ?? ChatStore.freeDir,
            created: now,
            updated: now
        }, starting(), extra)) as Chat
        created.open()
        live[created.chatId] = created
        liveChanged()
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
