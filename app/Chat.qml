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
    property string folder
    property int page
    property string topic
    property int reading
    property string created
    property string updated
    property bool waiting
    property bool streaming
    property int settled
    property string pending
    readonly property bool busy: waiting || streaming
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
        folder = data.folder ?? ""
        page = data.page ?? 0
        topic = data.topic ?? ""
        created = data.created
        updated = data.updated
        for (const message of data.messages ?? [])
            messages.append(entry(message.role, message.text))
    }

    function entry(role, text, kind, resetsAt) {
        return { role, text: text ?? "", kind: kind ?? "", resetsAt: resetsAt ?? "" }
    }

    function open() {
        Agent.open(chatId, cwd, session, book ? { path: book, pages, folder } : {})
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
        Agent.send(chatId, text)
    }

    function stop() {
        Agent.stop(chatId)
    }

    function retry() {
        for (let i = messages.count - 1; i >= 0; i--) {
            if (messages.get(i).role === "learner") {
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
        if (waiting) {
            waiting = false
            streaming = true
            messages.append(entry("agent", ""))
        }
        pending += delta
        if (!flusher.running)
            flusher.start()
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
    }

    function fail(kind, resetsAt) {
        flush()
        reading = 0
        waiting = false
        streaming = false
        messages.append(entry("error", "", kind, resetsAt))
        save()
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
            if (message.role !== "error")
                saved.push({ role: message.role, text: message.text })
        }
        ChatStore.save({ id: chatId, title, session, cwd, book, bookTitle, pages, folder, page, topic, created, updated, messages: saved })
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
