import QtQuick

QtObject {
    id: chat

    property string chatId
    property string title
    property string session
    property string cwd
    property string book
    property string bookTitle
    property int pages
    property int page
    property string topic
    property int reading
    property string created
    property string updated
    property bool waiting
    property bool streaming
    property int settled
    property int turnStart
    property string pending
    property string owed
    readonly property bool busy: waiting || streaming
    readonly property string constellation: Sky.constellationOf(book, chatId)
    readonly property bool started: messages.count > 0

    property ListModel messages: ListModel {}
    property Timer flusher: Timer {
        interval: 50
        onTriggered: chat.flush()
    }

    function load(data) {
        chatId = data.id
        title = data.title ?? ""
        session = data.session ?? ""
        cwd = data.cwd
        book = data.book ?? ""
        bookTitle = data.bookTitle ?? ""
        pages = data.pages ?? 0
        page = data.page ?? 0
        topic = data.topic ?? ""
        created = data.created
        updated = data.updated
        for (const message of data.messages ?? []) {
            if (message.role === "scene")
                messages.append(entry("scene", JSON.stringify(message.scene), "", "", message.title))
            else if (message.role === "exercise")
                messages.append(entry("exercise", JSON.stringify(message.pose), "", "", "", JSON.stringify(message.progress ?? {})))
            else
                messages.append(entry(message.role, message.text))
        }
    }

    function entry(role, text, kind, resetsAt, title, progress) {
        return { role, text: text ?? "", kind: kind ?? "", resetsAt: resetsAt ?? "", title: title ?? "", progress: progress ?? "" }
    }

    function open() {
        Agent.open(chatId, cwd, session, book ? { path: book, pages } : {})
    }

    function send(text) {
        if (!title)
            title = titleFrom(text)
        messages.append(entry("learner", text))
        ask(text)
        save()
    }

    function ask(text) {
        waiting = true
        turnStart = messages.count
        Agent.send(chatId, text)
    }

    function stop() {
        Agent.stop(chatId)
    }

    function retry() {
        for (let i = messages.count - 1; i >= 0; i--) {
            if (messages.get(i).role === "learner" || messages.get(i).role === "result") {
                if (messages.get(messages.count - 1).role === "error")
                    messages.remove(messages.count - 1)
                ask(messages.get(i).text)
                return
            }
        }
    }

    function read(at) {
        if (busy)
            reading = at
    }

    function place(newPage, newTopic) {
        if (newPage)
            page = newPage
        topic = newTopic
        save()
    }

    function receive(delta) {
        reading = 0
        waiting = false
        streaming = true
        const last = messages.count - 1
        if (last < turnStart || messages.get(last).role !== "agent")
            messages.append(entry("agent", ""))
        pending += delta
        if (!flusher.running)
            flusher.start()
    }

    function draw() {
        flush()
        if (busy)
            waiting = true
    }

    function show(scene, sceneTitle) {
        flush()
        reading = 0
        waiting = false
        streaming = true
        messages.append(entry("scene", scene, "", "", sceneTitle))
    }

    function pose(posed) {
        flush()
        reading = 0
        waiting = false
        streaming = true
        messages.append(entry("exercise", posed, "", "", "", "{}"))
    }

    function record(index, progress) {
        messages.setProperty(index, "progress", JSON.stringify(progress))
        save()
    }

    function report(result) {
        if (busy) {
            owed = result
            return
        }
        messages.append(entry("result", result))
        ask(result)
        save()
    }

    function flush() {
        if (!pending)
            return
        const last = messages.count - 1
        messages.setProperty(last, "text", messages.get(last).text + pending)
        pending = ""
    }

    function finish(newSession) {
        flush()
        reading = 0
        waiting = false
        streaming = false
        if (newSession)
            session = newSession
        save()
        payOwed()
    }

    function payOwed() {
        const result = owed
        owed = ""
        if (result)
            report(result)
    }

    function fail(kind, resetsAt) {
        flush()
        reading = 0
        waiting = false
        streaming = false
        messages.append(entry("error", "", kind, resetsAt))
        save()
        payOwed()
    }

    function touch() {
        updated = new Date().toISOString()
    }

    function save() {
        if (!started)
            return
        touch()
        const saved = []
        for (let i = 0; i < messages.count; i++) {
            const message = messages.get(i)
            if (message.role === "scene")
                saved.push({ role: "scene", scene: JSON.parse(message.text), title: message.title })
            else if (message.role === "exercise")
                saved.push({ role: "exercise", pose: JSON.parse(message.text), progress: JSON.parse(message.progress) })
            else if (message.role !== "error")
                saved.push({ role: message.role, text: message.text })
        }
        ChatStore.save({ id: chatId, title, session, cwd, book, bookTitle, pages, page, topic, created, updated, messages: saved })
    }

    function titleFrom(text) {
        let phrase = ""
        for (const word of text.trim().split(/\s+/)) {
            if (phrase && phrase.length + word.length >= 48)
                break
            phrase = phrase ? phrase + " " + word : word
        }
        phrase = phrase.replace(/[\s.,;:!?؟،]+$/, "")
        return phrase.charAt(0).toUpperCase() + phrase.slice(1)
    }
}
