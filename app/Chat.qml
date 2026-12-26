import QtQuick
import "lesson.mjs" as Lesson
import "handoff.mjs" as Handoff
import "recall.mjs" as Recall

QtObject {
    id: chat

    property string chatId
    property string review
    property string provider: "claude"
    property string model: "sonnet"
    property string effort: "low"
    property bool picked
    property string title
    property bool named
    property bool unseen
    property bool pinned
    property bool archived
    property var sessions: ({})
    property var seen: ({})
    property var behind: ({})
    readonly property string session: sessions[provider] ?? ""
    property string cwd
    property string subject
    property string lesson
    property string language
    property string teaching
    property var subjects: []
    readonly property var subjectEntry: subjects.find(entry => entry.id === subject) ?? null
    readonly property string folder: subjectEntry?.folder ?? ""
    readonly property string subjectName: subjectEntry?.name ?? ""
    readonly property string notation: Lesson.mathNotation(language, subjectEntry ?? (mathly ? { name: mathly.subject ?? "" } : null))
    property var oldBook: ({})
    property var plan: null
    property var mathly: null
    property var exam: null
    property var marks: []
    property var examEnd: null
    property int page
    property string topic
    property int reading
    property string created
    property string updated
    property string back
    property string aside
    property bool waiting
    property bool streaming
    property bool checking
    property bool typedCheck
    property int settled
    property int turnStart
    property string pending
    property string owed
    property var steering: []
    property var queued: []
    property var added: []
    property var movedScenes: []
    property int steers
    property bool halted
    property var nextAgent: null
    readonly property var agent: nextAgent?.choice ?? ({ provider, model, effort })
    property string draft
    readonly property bool canSteer: provider !== "agy"
    readonly property bool busy: waiting || streaming
    property bool stale
    onBusyChanged: {
        if (!busy && stale)
            catchUp()
    }
    readonly property string constellation: Sky.constellationOf(chatId)
    readonly property bool started: messages.count > 0

    signal rewritten(var cards)

    property ListModel messages: ListModel {}
    property bool dirty
    property Timer flusher: Timer {
        interval: 32
        repeat: true
        onTriggered: chat.drip()
    }
    property Timer saver: Timer {
        interval: 400
        onTriggered: chat.flushSave()
    }

    Component.onDestruction: flushSave()

    function load(data) {
        chatId = data.id
        provider = data.provider ?? "claude"
        model = data.model ?? (provider === "claude" ? "sonnet" : "")
        effort = data.effort ?? "low"
        title = data.title ?? ""
        named = data.named ?? false
        unseen = data.unseen ?? false
        pinned = data.pinned ?? false
        archived = data.archived ?? false
        sessions = Handoff.sessionsOf(data)
        seen = Handoff.seenOf(data)
        cwd = data.cwd
        subject = data.subject ?? ""
        lesson = data.lesson ?? ""
        language = data.language ?? Lesson.firstLanguage(data.messages ?? [])
        const { book, bookTitle, pages } = data
        oldBook = book ? { book, bookTitle, pages } : {}
        plan = data.plan ?? null
        mathly = data.mathly ?? null
        exam = data.exam ?? null
        page = data.page ?? 0
        topic = data.topic ?? ""
        created = data.created
        updated = data.updated
        for (const message of data.messages ?? []) {
            if (message.role === "scene")
                messages.append(entry("scene", JSON.stringify(message.scene), "", "", message.title))
            else if (message.role === "exercise")
                messages.append(entry("exercise", JSON.stringify(message.pose), "", "", "", JSON.stringify(message.progress ?? {})))
            else if (message.role === "check")
                messages.append(entry("check", message.text, "", "", "", "", message.lines, message.typed))
            else if (message.role === "pad")
                messages.append(entry("pad", "", "", "", "", "", message.wrong))
            else if (message.role === "next")
                messages.append(entry("next", message.chat, "", "", message.title, "", 0, "", message.mathly ? JSON.stringify(message.mathly) : ""))
            else if (message.role === "cards")
                messages.append(entry("cards", JSON.stringify(message.cards), "", "", "", JSON.stringify(message.progress ?? {})))
            else if (message.role === "rewrite")
                messages.append(entry("rewrite", JSON.stringify({ old: message.old, cards: message.cards }), "", "", "", JSON.stringify(message.progress ?? {})))
            else if (message.role === "mark")
                addMark(message)
            else if (message.role === "exam_done")
                addExamEnd(message)
            else
                messages.append(entry(message.role, message.text, "", "", "", message.photo ? JSON.stringify(message.photo) : ""))
            if (message.id)
                messages.setProperty(messages.count - 1, "key", message.id)
        }
        behind = Handoff.behindOf(saved(), data.known ?? [], seen, data.behind ?? {})
        if (data.replying)
            messages.append(entry("error", "", "cut"))
    }

    function entry(role, text, kind, resetsAt, title, progress, number, typed, bound) {
        return { role, text: text ?? "", kind: kind ?? "", resetsAt: resetsAt ?? "", title: title ?? "", progress: progress ?? "", number: number ?? 0, typed: typed ?? "", bound: bound ?? "", key: ChatStore.newId() }
    }

    function reload(data) {
        messages.clear()
        movedScenes = []
        marks = []
        examEnd = null
        load(data)
        settled = messages.count
    }

    function catchUp() {
        stale = false
        save(true)
        reload(ChatStore.open(chatId))
    }

    function open() {
        const examSoFar = exam ? Object.assign({}, exam, { marks: marks.map(({ number, result, concept }) => ({ number, result, concept })), finished: examEnd !== null }) : null
        Agent.open(chatId, cwd, session, { folder, name: subjectName, field: subjectEntry?.field ?? "", memory: ChatStore.notesFile(folder), bound: courseBound(), exam: examSoFar, review }, { provider, model, effort })
        tellLesson()
        tellPlan()
    }

    function courseBound() {
        if (review)
            return ""
        const course = subjectEntry?.mathly
        const bound = mathly ?? (course ? { kind: "course", course: course.course, title: course.title, subject: course.subject } : null)
        return bound ? JSON.stringify(Object.assign({}, bound, { done: Object.keys(subjectEntry?.finished ?? {}) })) : ""
    }

    function tellLesson() {
        if (language)
            Agent.lesson(chatId, { language, notation })
    }

    function fixLanguage(text) {
        if (language)
            return
        language = Lesson.languageOf(teaching, text, Language.current)
        tellLesson()
    }

    function setLanguage(chosen) {
        if (!chosen || chosen === language)
            return
        language = chosen
        tellLesson()
        save()
    }

    function starred() {
        return plan ? { title: plan.title, concepts: plan.concepts.map(concept => Object.assign({}, concept, Sky.earned(chatId, concept.name) ? { earned: true } : {})) } : null
    }

    function tellPlan() {
        if (plan)
            Agent.plan(chatId, starred())
    }

    function useSubject(id) {
        if (started || id === subject)
            return
        subject = id
        cwd = folder || ChatStore.freeDir
        added = []
        Agent.close(chatId)
        open()
    }

    function choose(choice, byLearner, name) {
        nextAgent = busy && choice.provider !== provider ? { choice, byLearner, name } : null
        if (nextAgent)
            return
        const switching = started && choice.provider !== provider
        provider = choice.provider
        model = choice.model
        effort = choice.effort
        picked = picked || byLearner
        Agent.choose(chatId, { provider, model, effort }, session)
        if (switching)
            noteSwitch(name)
        save()
    }

    function switchAgent() {
        if (nextAgent)
            choose(nextAgent.choice, nextAgent.byLearner, nextAgent.name)
    }

    function noteSwitch(name) {
        dropNote()
        if (messages.count && messages.get(messages.count - 1).role === "switch")
            messages.remove(messages.count - 1)
        const count = saved().length
        if (count && seen[provider] !== count)
            messages.append(entry("switch", name))
    }

    function keepSession(id) {
        sessions = Object.assign({}, sessions, { [provider]: id })
    }

    function handingOver(text, at) {
        const since = behind[provider]
        const note = Handoff.handoff(Handoff.movedOn(saved(at), since), since ?? seen[provider], starred())
        return [note, text].filter(Boolean).join("\n\n")
    }

    function send(text, context) {
        if (!title)
            title = titleFrom(text)
        fixLanguage(text)
        say(text, context)
    }

    function say(text, context) {
        dropNote()
        messages.append(entry("learner", text))
        ask(text, undefined, context)
        save()
    }

    function steer(text) {
        if (!busy)
            return send(text)
        const id = `${chatId}-${++steers}`
        steering = [...steering, { id, text }]
        Agent.steer(chatId, id, text)
    }

    function steered(id) {
        const taken = steering.find(s => s.id === id)
        if (!taken)
            return
        steering = steering.filter(s => s !== taken)
        flush()
        streaming = false
        waiting = true
        messages.append(entry("learner", taken.text))
        aside = ""
        turnStart = messages.count
        save()
    }

    function queue(text) {
        if (!busy)
            return send(text)
        queued = [...queued, text]
    }

    function unqueue(index) {
        queued = queued.filter((_, i) => i !== index)
    }

    function sendNext() {
        if (busy || !queued.length)
            return
        const [text, ...rest] = queued
        queued = rest
        send(text)
    }

    function ask(text, at, context) {
        waiting = true
        aside = context ?? ""
        turnStart = messages.count
        touch()
        const state = sceneState()
        const said = [exam ? "" : back, added.length ? `<files_added>${added.join("\n")}</files_added>` : "", state ? `<scene_state>\n${state}\n</scene_state>` : "", aside, text].filter(Boolean).join("\n\n")
        const from = at ?? messages.count - 1
        const { role, progress } = messages.get(from)
        if (role === "learner" && progress)
            sendPhoto(handingOver(said, from), JSON.parse(progress))
        else
            Agent.send(chatId, handingOver(said, from))
        added = []
        back = ""
    }

    function sendPhoto(said, photo) {
        Agent.sendPhoto(chatId, said, ChatStore.figures + "/" + photo.name, photo.working ?? false)
    }

    function addFiles(names) {
        added = [...added, ...names]
        if (!started)
            return
        messages.append(entry("added", names.join("\n")))
        save()
    }

    function check(text, lines, typed) {
        if (!title)
            title = text ? titleFrom(text) : qsTr("Check my work")
        fixLanguage(text)
        dropNote()
        messages.append(entry("check", text, "", "", "", "", lines, typed))
        askToCheck(text, lines, typed)
        save()
    }

    function askToCheck(text, lines, typed, at) {
        waiting = true
        checking = true
        typedCheck = typed !== ""
        turnStart = messages.count
        touch()
        back = ""
        const said = handingOver(text, at ?? messages.count - 1)
        if (typedCheck)
            Agent.checkTyped(chatId, said, typed, lines)
        else
            Agent.checkWork(chatId, said, ChatStore.padImage(chatId), lines)
    }

    function stop() {
        halted = busy
        Agent.stop(chatId)
    }

    function retry() {
        if (busy)
            return
        if (failed() && messages.get(messages.count - 1).kind === "folder_gone") {
            Agent.close(chatId)
            open()
        }
        for (let i = messages.count - 1; i >= 0; i--) {
            const message = messages.get(i)
            if (!["learner", "result", "check"].includes(message.role))
                continue
            if (messages.get(messages.count - 1).role === "error")
                messages.remove(messages.count - 1)
            if (message.role === "check")
                askToCheck(message.text, message.number, message.typed, i)
            else
                ask(message.text, i, aside)
            return
        }
    }

    function resumeAfterSignIn() {
        const last = messages.count ? messages.get(messages.count - 1) : null
        if (busy || last?.role !== "error" || !["signed_out", "no_claude", "no_codex", "no_agy"].includes(last.kind))
            return
        messages.remove(messages.count - 1)
        retry()
        save()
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
        checking = false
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
        checking = false
        waiting = false
        streaming = true
        messages.append(entry("scene", scene, "", "", sceneTitle))
    }

    function pose(posed) {
        flush()
        reading = 0
        checking = false
        waiting = false
        streaming = true
        messages.append(entry("exercise", posed, "", "", "", "{}"))
    }

    function mark(wrong) {
        flush()
        reading = 0
        checking = false
        if (!wrong)
            return
        waiting = true
        messages.append(entry("pad", "", "", "", "", "", wrong))
    }

    function boxPhoto(box) {
        flush()
        reading = 0
        if (!box.length)
            return
        for (let i = messages.count - 1; i >= 0; i--) {
            const { role, progress } = messages.get(i)
            if (role === "learner" && progress)
                return messages.setProperty(i, "progress", JSON.stringify(Object.assign(JSON.parse(progress), { box })))
        }
    }

    function planned(newPlan) {
        flush()
        reading = 0
        checking = false
        const first = !plan
        plan = newPlan
        tellPlan()
        if (first) {
            messages.append(entry("plan"))
            waiting = busy
        }
        save()
    }

    function addMark(mark) {
        marks = marks.concat([{ number: mark.number, total: mark.total, result: mark.result, concept: mark.concept }])
        messages.append(entry("mark", mark.concept, mark.result, "", "", JSON.stringify(mark.star ? { total: mark.total, star: true } : { total: mark.total }), mark.number))
    }

    function addExamEnd(result) {
        examEnd = { right: result.right, partly: result.partly, total: result.total, weak: result.weak ?? [] }
        messages.append(entry("exam_done", JSON.stringify(Object.assign({}, examEnd, result.lesson ? { lesson: result.lesson } : {}, result.again ? { again: result.again } : {}))))
    }

    function askedOnCard() {
        for (let i = messages.count - 1; i >= 0; i--) {
            const message = messages.get(i)
            if (message.role === "mark")
                return false
            if (message.role === "exercise" && !JSON.parse(message.text).guess)
                return true
        }
        return false
    }

    function examMark(mark) {
        flush()
        reading = 0
        checking = false
        addMark(Object.assign({}, mark, { star: mark.result === "right" && !!mark.concept && !askedOnCard() && !Sky.has(mark.concept) }))
        waiting = busy
        save()
    }

    function examDone(result) {
        flush()
        reading = 0
        checking = false
        addExamEnd(result)
        waiting = busy
        save()
    }

    function lightMarks() {
        for (let i = turnStart; i < messages.count; i++) {
            const message = messages.get(i)
            if (message.role === "mark" && JSON.parse(message.progress).star && !Sky.has(message.text))
                Sky.light(message.text, chatId, subject, null)
        }
    }

    function suggest(title, bound) {
        flush()
        reading = 0
        checking = false
        messages.append(entry("next", "", "", "", title, "", 0, "", bound))
        save()
    }

    function propose(cards) {
        flush()
        reading = 0
        checking = false
        for (let i = 0; i < messages.count; i++) {
            const message = messages.get(i)
            const progress = message.role === "cards" ? JSON.parse(message.progress || "{}") : null
            if (progress && progress.saved === undefined && !progress.replaced)
                messages.setProperty(i, "progress", JSON.stringify(Object.assign(progress, { replaced: true })))
        }
        messages.append(entry("cards", JSON.stringify(cards), "", "", "", "{}"))
        waiting = busy
        save()
    }

    function offer(cards) {
        flush()
        reading = 0
        checking = false
        waiting = busy
        rewritten(cards)
        if (review !== "card")
            return
        const card = Reviews.cardOf(chatId.slice(5))
        messages.append(entry("rewrite", JSON.stringify({ old: card ? { front: card.front, back: card.back } : null, cards }), "", "", "", "{}"))
        save()
    }

    function editCard(index, at, fields) {
        const cards = JSON.parse(messages.get(index).text)
        const { front, back, versions, concept, frontScene, backScene, frontPicture, backPicture } = fields
        cards[at] = Object.assign({}, cards[at], { front, back, versions, concept, frontScene, backScene, frontPicture, backPicture })
        messages.setProperty(index, "text", JSON.stringify(cards))
        save()
    }

    function keepCards(index, progress) {
        const message = messages.get(index)
        if (progress.saved !== undefined && JSON.parse(message.progress || "{}").saved === undefined) {
            const dropped = progress.dropped ?? []
            Reviews.keep(JSON.parse(message.text).filter((_, i) => !dropped.includes(i)), chatId, subject)
        }
        record(index, progress)
    }

    function record(index, progress) {
        messages.setProperty(index, "progress", JSON.stringify(progress))
        dirty = true
        saver.restart()
    }

    function flushSave() {
        if (!dirty)
            return
        saver.stop()
        dirty = false
        save()
    }

    function keepScene(index, values) {
        messages.setProperty(index, "progress", JSON.stringify(values))
        if (!movedScenes.includes(index))
            movedScenes = [...movedScenes, index]
    }

    function sceneState() {
        const moved = movedScenes.map(index => messages.get(index)).filter(m => m && m.role === "scene" && m.progress)
        movedScenes = []
        return moved.map(m => {
            const values = JSON.parse(m.progress)
            for (const name in values)
                if (typeof values[name] === "number")
                    values[name] = Math.round(values[name] * 1000) / 1000
            if ("#step" in values) {
                values.step = values["#step"] + 1
                delete values["#step"]
            }
            return `${JSON.stringify(m.title || "scene")}: ${JSON.stringify(values)}`
        }).join("\n")
    }

    function report(result) {
        if (busy) {
            owed = result
            return
        }
        tellPlan()
        messages.append(entry("result", result))
        ask(result)
        save()
    }

    function drip() {
        if (!pending)
            return flusher.stop()
        let take = Math.max(2, Math.ceil(pending.length / 5))
        const space = pending.indexOf(" ", take)
        take = take >= pending.length || space < 0 ? pending.length : space + 1
        reveal(pending.slice(0, take))
        pending = pending.slice(take)
    }

    function flush() {
        flusher.stop()
        if (!pending)
            return
        reveal(pending)
        pending = ""
    }

    function reveal(text) {
        const last = messages.count - 1
        messages.setProperty(last, "text", messages.get(last).text + text)
    }

    function finish(newSession) {
        flush()
        reading = 0
        checking = false
        waiting = false
        streaming = false
        if (newSession)
            keepSession(newSession)
        lightMarks()
        if (!failed()) {
            seen = Object.assign({}, seen, { [provider]: saved().length })
            behind = Handoff.caughtUp(behind, provider)
        }
        save()
        const unread = steering.map(s => s.text)
        steering = []
        if (halted || failed()) {
            draft = [...unread, ...queued, draft].filter(Boolean).join("\n\n")
            queued = []
        } else {
            queued = [...unread, ...queued]
        }
        halted = false
        switchAgent()
        if (failed())
            return
        payOwed()
        sendNext()
    }

    function failed() {
        return messages.count > 0 && messages.get(messages.count - 1).role === "error"
    }

    function dropNote() {
        if (failed())
            messages.remove(messages.count - 1)
    }

    function payOwed() {
        const result = owed
        owed = ""
        if (result)
            report(result)
    }

    function fail(kind, resetsAt) {
        if (!started)
            return
        flush()
        messages.append(entry("error", "", kind, resetsAt))
        save()
    }

    function touch() {
        const now = new Date()
        back = Recall.backNote(updated, now) || back
        updated = now.toISOString()
    }

    function saved(end) {
        const kept = []
        for (let i = 0; i < (end ?? messages.count); i++) {
            const message = messages.get(i)
            const stored = storedOf(message)
            if (stored)
                kept.push(Object.assign({ id: message.key }, stored))
        }
        return kept
    }

    function storedOf(message) {
        if (message.role === "scene")
            return { role: "scene", scene: message.text, title: message.title }
        if (message.role === "exercise")
            return { role: "exercise", pose: message.text, progress: message.progress }
        if (message.role === "check")
            return Object.assign({ role: "check", text: message.text, lines: message.number }, message.typed ? { typed: message.typed } : {})
        if (message.role === "pad")
            return { role: "pad", wrong: message.number }
        if (message.role === "next")
            return Object.assign({ role: "next", title: message.title }, message.text ? { chat: message.text } : {}, message.bound ? { mathly: JSON.parse(message.bound) } : {})
        if (message.role === "cards")
            return { role: "cards", cards: JSON.parse(message.text), progress: JSON.parse(message.progress || "{}") }
        if (message.role === "rewrite")
            return Object.assign({ role: "rewrite", progress: JSON.parse(message.progress || "{}") }, JSON.parse(message.text))
        if (message.role === "mark")
            return Object.assign({ role: "mark", number: message.number, result: message.kind, concept: message.text }, JSON.parse(message.progress))
        if (message.role === "exam_done")
            return Object.assign({ role: "exam_done" }, JSON.parse(message.text))
        if (message.role !== "error")
            return Object.assign({ role: message.role, text: message.text }, message.progress ? { photo: JSON.parse(message.progress) } : {})
        return null
    }

    function save(quietly) {
        saver.stop()
        dirty = false
        const kept = saved()
        if (!kept.length && !title || review === "draft")
            return
        if (!quietly)
            touch()
        ChatStore.save(Object.assign({ id: chatId, provider, model, effort, title, named, unseen, pinned, archived, session, sessions, seen, behind, known: kept.map(message => message.id), cwd, subject, page, topic, created, updated, messages: kept }, busy ? { replying: true } : {}, language ? { language } : {}, lesson ? { lesson } : {}, plan ? { plan } : {}, mathly ? { mathly } : {}, exam ? { exam } : {}, oldBook))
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
