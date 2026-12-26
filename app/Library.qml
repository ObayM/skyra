import QtQuick
import "lesson.mjs" as Lesson
import "recall.mjs" as Recall
import "trail.mjs" as Trail

QtObject {
    id: library

    property Chat current: null
    property Chat next: null
    property bool mapOpen
    property bool writing
    property string lastChat
    property string query
    property bool settingsOpen
    property string settingsTab: "general"
    property bool browsing
    property string reviewing
    property bool reviewsOpen
    property string coursePage
    property var courses: []
    property string coursesProblem
    property string defaultProvider: "claude"
    property string defaultModel: "sonnet"
    property string defaultEffort: "low"
    property var latest: null
    property var subjects: ChatStore.loadSubjects()
    readonly property var subjectMap: {
        const map = {}
        for (const subject of subjects)
            map[subject.id] = subject
        return map
    }
    property var subjectOrder: []
    property string lastSubject
    property string subjectPage
    property var splits: ({})
    property string foldedGroups
    readonly property var folded: foldedGroups ? foldedGroups.split(",") : []
    property string teaching
    property var live: ({})
    property var plans: ({})
    property string plansKey
    property string kept
    property var naming: ({})
    property var unnamed: []
    property ListModel recent: ListModel {}
    property ListModel archived: ListModel {}
    readonly property string constellation: current ? current.constellation : latest ? Sky.constellationOf(latest.chatId) : ""
    readonly property var agentIds: ["claude", "codex", "agy", "api"]
    readonly property var installPages: ({
        claude: "https://code.claude.com/docs/en/quickstart",
        codex: "https://learn.chatgpt.com/docs/codex/cli",
        agy: "https://github.com/google-antigravity/antigravity-cli#installation"
    })
    readonly property var efforts: ["none", "minimal", "low", "medium", "high", "xhigh", "max"]

    signal subjectWanted
    signal examWanted(string subject, string scope)

    readonly property Component chatComponent: Component {
        Chat {
            subjects: library.subjects
            teaching: library.teaching
        }
    }

    property Connections interfaceLanguage: Connections {
        target: Language

        function onCurrentChanged() {
            library.refresh()
        }
    }

    property Connections store: Connections {
        target: ChatStore

        function onArrived(what) {
            if (what.subjects)
                library.subjects = ChatStore.loadSubjects()
            for (const id of what.chats ?? []) {
                const target = library.live[id]
                if (target?.busy)
                    target.stale = true
                else
                    target?.catchUp()
            }
            library.refresh()
        }
    }

    property Connections agent: Connections {
        target: Agent

        function onReady(chat, session) {
            const target = library.live[chat]
            if (target && session)
                target.keepSession(session)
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
        function onFieldGuessed(chat, field) {
            const id = library.live[chat]?.subject
            if (!id || library.subjectOf(id)?.field === field)
                return
            library.subjects = library.subjects.map(subject => subject.id === id ? Object.assign({}, subject, { field }) : subject)
            ChatStore.saveSubjects(library.subjects)
        }
        function onPhotoMarked(chat, box) {
            library.live[chat]?.boxPhoto(box)
        }
        function onPadMarked(chat, wrong) {
            library.live[chat]?.mark(wrong)
        }
        function onPlanned(chat, plan) {
            const target = library.live[chat]
            if (!target)
                return
            if (!target.plan)
                library.rename(chat, plan.title)
            target.planned(plan)
            const nextPlans = Object.assign({}, library.plans, { [chat]: plan })
            library.plansKey = JSON.stringify(nextPlans)
            library.plans = nextPlans
        }
        function onExamMarked(chat, mark) {
            const target = library.live[chat]
            if (!target)
                return
            target.examMark(mark)
            library.updateRow(chat, { examDetail: library.examDetailOf(target) })
        }
        function onExamDone(chat, result) {
            const target = library.live[chat]
            if (!target)
                return
            target.examDone(result)
            library.updateRow(chat, { examDetail: library.examDetailOf(target) })
        }
        function onCardsProposed(chat, cards) {
            library.live[chat]?.propose(cards)
        }
        function onCardRewritten(chat, cards) {
            library.live[chat]?.offer(cards)
        }
        function onSuggested(chat, title, bound) {
            library.live[chat]?.suggest(title, bound)
        }
        function onReading(chat, page) {
            library.live[chat]?.read(page)
        }
        function onLanguageSet(chat, language) {
            library.live[chat]?.setLanguage(language)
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
            if (target.review)
                return target.finish(session)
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
            library.fallBack()
        }
        function onSyllabusAnswered(answer) {
            library.keepLessons(answer)
        }
        function onCoursesAnswered(answer) {
            library.coursesProblem = answer.problem ?? ""
            if (answer.courses)
                library.keepCourses(answer.courses)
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
        return { provider, model: known.id, effort: effortFor(known.efforts, effort || known.defaultEffort) }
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

    function fallBack() {
        if (!current || current.busy || statusOf(current.provider) !== "missing")
            return
        const choice = starting()
        if (statusOf(choice.provider) === "ready")
            current.choose(choice, false, modelName(choice.provider, choice.model))
    }

    function setDefault(choice) {
        defaultProvider = choice.provider
        defaultModel = choice.model
        defaultEffort = choice.effort
    }

    function start() {
        adoptCourses()
        if (subjects.some(subject => subject.mathly))
            Agent.listCourses()
        refresh()
        unnamed = ChatStore.list().filter(chat => !chat.named).map(chat => chat.chatId)
        nameNext()
        if (lastChat && ChatStore.list().some(chat => chat.chatId === lastChat))
            openChat(lastChat)
        else
            goHome()
    }

    onQueryChanged: refresh()
    onBrowsingChanged: {
        if (browsing)
            return
        reviewsOpen = false
        coursePage = ""
    }
    onCurrentChanged: {
        if (current)
            subjectPage = ""
        current?.open()
        rest()
        const left = ChatStore.list().find(chat => chat.chatId === kept)
        kept = current?.chatId ?? ""
        if (left && !inSidebar(left))
            refresh()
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
        browsing = false
        subjectPage = ""
    }

    function openCourses() {
        goHome()
        browsing = true
    }

    function openCourse(id) {
        const subject = subjects.find(known => known.mathly?.course === id)
        if (subject)
            return openSubject(subject.id)
        openCourses()
        coursePage = id
    }

    function courseSubject({ id: course, name, subject: field, lessons }) {
        const known = subjects.find(subject => subject.mathly?.course === course)
        if (known)
            return known
        const folder = freeFolder(name)
        ChatStore.makeFolder(folder)
        const subject = Object.assign({ id: ChatStore.newId(), name, folder, created: new Date().toISOString(), mathly: { course, title: name, subject: field ?? "" } }, lessons ? { lessons: Lesson.courseLessons({ lessons }) } : {})
        subjects = subjects.concat([subject])
        ChatStore.saveSubjects(subjects)
        return subject
    }

    function freeFolder(name) {
        let folder = ChatStore.subjectFolder(name)
        for (let i = 2; subjects.some(known => known.folder === folder); i++)
            folder = ChatStore.subjectFolder(`${name} ${i}`)
        return folder
    }

    function startCourse(id, lessonId) {
        startLesson(courseSubject(courses.find(course => course.id === id)).id, lessonId)
    }

    function lessonRows(lessons, subjectId) {
        const chats = subjectId ? ChatStore.list().filter(chat => chat.subject === subjectId) : []
        const finished = subjectOf(subjectId)?.finished ?? {}
        return lessons.map(lesson => {
            const chat = chats.find(known => known.lesson === lesson.id && (known.plan || !known.archived)) ?? null
            const { lit, total } = chat ? Sky.progress(chat.chatId, chat.plan ?? null) : { lit: 0, total: 0 }
            return { lesson, chat, lit, total, done: !!finished[lesson.id] || (total > 0 && lit === total) }
        })
    }

    function courseSize(steps) {
        const done = steps.filter(step => step.done).length
        if (done)
            return qsTr("%1 of %2 lessons done").arg(done).arg(steps.length)
        return qsTr("%1 in %2").arg(qsTr("%n lessons", "", steps.length)).arg(qsTr("%n chapters", "", Trail.chaptersOf(steps).length))
    }

    function courseSteps(course) {
        const subject = subjects.find(known => known.mathly?.course === course.id)
        return lessonRows(Lesson.courseLessons(course), subject?.id ?? "").map(({ lesson, chat, done }) => Object.assign({ done, begun: !!chat }, lesson))
    }

    function adoptCourses() {
        for (const row of ChatStore.list().filter(chat => chat.mathly && !chat.subject)) {
            const bound = ChatStore.load(row.chatId).mathly
            if (!bound?.course)
                continue
            const subject = courseSubject({ id: bound.course, name: bound.kind === "course" ? bound.title : bound.courseTitle || bound.title, subject: bound.subject })
            change(row.chatId, Object.assign({ subject: subject.id }, bound.kind === "lesson" ? { lesson: bound.key } : {}))
        }
    }

    function keepCourses(listed) {
        courses = listed
        const updated = subjects.map(subject => {
            const course = subject.mathly && listed.find(({ id }) => id === subject.mathly.course)
            const lessons = course && Lesson.courseLessons(course)
            return !lessons || Lesson.sameLessons(subject.lessons, lessons) ? subject : Object.assign({}, subject, { lessons })
        })
        if (updated.every((subject, at) => subject === subjects[at]))
            return
        subjects = updated
        ChatStore.saveSubjects(subjects)
    }

    function openReviewsPage() {
        goHome()
        reviewsOpen = true
        browsing = true
    }

    function openReviews(deck) {
        reviewing = deck
    }

    function closeReviews() {
        reviewing = ""
    }

    function cardNotation(card) {
        return Lesson.mathNotation(cardLanguage(card, ""), subjectOf(card.subject))
    }

    function cardLanguage(card, taught) {
        if (/[؀-ۿ]/.test(card.concept + card.front))
            return "ar"
        return taught && taught !== "ar" ? taught : "en"
    }

    function cardChat(card) {
        const id = `card-${card.id}`
        if (!live[id]) {
            const created = besideCards(id, "card", card.subject, card.chat)
            created.language = cardLanguage(card, created.language)
            const saved = ChatStore.open(id)
            if (saved.id)
                created.load(saved)
            created.settled = created.messages.count
        }
        live[id].open()
        return live[id]
    }

    function draftChat(subject) {
        const created = besideCards(`card-${ChatStore.newId()}`, "draft", subject, "")
        created.open()
        return created
    }

    function besideCards(id, review, subjectId, lessonId) {
        const now = new Date().toISOString()
        const subject = subjectOf(subjectId)
        const lesson = lessonId ? ChatStore.load(lessonId) : {}
        const choice = lesson.provider && statusOf(lesson.provider) === "ready" ? choiceFor(lesson.provider, lesson.model, lesson.effort) : starting()
        const created = chatComponent.createObject(library, Object.assign({
            chatId: id,
            review,
            subject: subject?.id ?? "",
            cwd: subject?.folder ?? ChatStore.freeDir,
            language: lesson.language ?? "",
            title: "card",
            named: true,
            created: now,
            updated: now
        }, choice)) as Chat
        live[id] = created
        liveChanged()
        return created
    }

    function dropDraft(chat) {
        delete live[chat.chatId]
        Agent.close(chat.chatId)
        chat.destroy()
    }

    function cardNote(card, face, grade) {
        const lesson = ChatStore.list().find(chat => chat.chatId === card.chat)
        const said = grade ? `\nThey just graded it: ${["again", "hard", "good", "easy"][grade - 1]}.` : ""
        const from = lesson ? `\nFrom ${lessonDigest(lesson)}` : ""
        const versions = card.versions?.length ? `\nOther versions: ${JSON.stringify(card.versions)}` : ""
        return `<review_card>\nConcept: ${card.concept}\nQuestion: ${face.front}\nAnswer: ${face.back}${versions}${said}${from}\n</review_card>`
    }

    function replaceCard(id, cards) {
        const old = Reviews.cardOf(id)
        const [first, ...more] = cards
        Reviews.change(id, Object.assign({ versions: [], frontScene: null, backScene: null, frontPicture: "", backPicture: "" }, first))
        for (const card of more)
            Reviews.add(Object.assign({}, card, { subject: old.subject, chat: old.chat }))
    }

    function pastLessons(subjectId) {
        return ChatStore.list().filter(chat => chat.subject === subjectId && !chat.exam?.difficulty && Sky.hasStars(chat.chatId) && !Reviews.carded(chat.chatId))
    }

    function lessonDigest(header) {
        const saved = ChatStore.load(header.chatId)
        const concepts = saved.plan ? Sky.concepts(saved.plan) : Sky.stars.filter(star => Sky.lessonOf(star) === header.chatId).map(star => star.skill)
        const results = (saved.messages ?? []).map(message => message.role === "result" ? /^<exercise_result>(\{.*\})<\/exercise_result>$/.exec(message.text)?.[1] : null)
                                              .filter(Boolean).map(body => JSON.parse(body))
        const hard = [...new Set(results.filter(result => result.skill && (result.result !== "right" || result.hints_seen > 0)).map(result => result.skill))]
        return `Lesson "${header.title}" (id ${header.chatId}). Concepts: ${concepts.join(", ") || "none named"}.` + (hard.length ? ` Struggled with: ${hard.join(", ")}.` : "")
    }

    function cardPastLessons(subjectId) {
        const subject = subjectOf(subjectId)
        const lessons = pastLessons(subjectId).sort((a, b) => a.created.localeCompare(b.created)).slice(0, 5)
        if (!subject || !lessons.length)
            return
        const started = fresh({ subject: subject.id, cwd: subject.folder, title: qsTr("Review cards for past lessons"), named: true })
        Reviews.asked(started.chatId, lessons.map(lesson => lesson.chatId))
        settingsOpen = false
        browsing = false
        subjectPage = ""
        current = started
        lastChat = started.chatId
        started.send(qsTr("Make review cards for my past lessons."), `<past_lessons>\n${lessons.map(lessonDigest).join("\n")}\n</past_lessons>`)
        refresh()
    }

    function closeSettings() {
        settingsOpen = false
    }

    function flushAll() {
        for (const id in live)
            live[id]?.flushSave()
    }

    function inSidebar(chat) {
        if (chat.pinned || chat.unseen || chat.chatId === current?.chatId || live[chat.chatId]?.busy)
            return true
        const progress = Sky.progress(chat.chatId, chat.plan ?? null)
        const done = progress.total > 0 && progress.lit === progress.total
        return !done && Date.parse(chat.updated) > Date.now() - 14 * 24 * 3600 * 1000
    }

    function subjectOf(id) {
        return subjectMap[id] ?? null
    }

    function refresh() {
        const chats = ChatStore.list()
        const newest = chats.find(chat => !chat.archived) ?? null
        const lastUsed = {}
        const nextPlans = {}
        for (const chat of chats) {
            if (!chat.archived && chat.subject && !(chat.subject in lastUsed))
                lastUsed[chat.subject] = chat.updated
            if (chat.plan)
                nextPlans[chat.chatId] = chat.plan
        }
        const usedAt = subject => lastUsed[subject.id] ?? subject.created
        subjectOrder = subjects.slice().sort((a, b) => usedAt(b).localeCompare(usedAt(a)))
        const wanted = query.trim().toLowerCase()
        const nextPlansKey = JSON.stringify(nextPlans)
        if (nextPlansKey !== plansKey) {
            plansKey = nextPlansKey
            plans = nextPlans
        }
        const pinned = []
        const bySubject = new Map()
        const free = []
        const archivedList = []
        for (const chat of chats) {
            if (wanted && ![chat.title, subjectOf(chat.subject)?.name, chat.topic].some(text => text && text.toLowerCase().includes(wanted)))
                continue
            if (chat.archived) {
                archivedList.push(chat)
                continue
            }
            if (!wanted && !inSidebar(chat))
                continue
            if (chat.pinned) {
                pinned.push(chat)
            } else if (subjectOf(chat.subject)) {
                let bucket = bySubject.get(chat.subject)
                if (!bucket) {
                    bucket = []
                    bySubject.set(chat.subject, bucket)
                }
                bucket.push(chat)
            } else {
                free.push(chat)
            }
        }
        recent.clear()
        archived.clear()
        addGroup(qsTr("Pinned"), "pinned", "", pinned)
        for (const subject of subjectOrder)
            addGroup(subject.name, subject.id, subject.id, bySubject.get(subject.id) ?? [], !wanted)
        addGroup(qsTr("Free study"), "free", "", free)
        for (const chat of archivedList)
            archived.append(rowOf(chat))
        latest = newest ? updateRow(newest.chatId, {}) ?? newest : null
    }

    function addGroup(label, key, subject, chats, always) {
        if (!chats.length && !always)
            return
        const isFolded = folded.includes(key) && !query.trim()
        // The sidebar only learns the roles of the first rows it gets, and an empty group can come before any chat.
        recent.append({ kind: "group", group: label, key, folded: isFolded, subject, chatId: "", title: "", created: "", updated: "", page: 0, topic: "", provider: "", unseen: false, pinned: false, archived: false, named: false, language: "", difficulty: "", examDetail: "" })
        if (isFolded)
            return
        for (const chat of chats)
            recent.append(Object.assign({ kind: "chat" }, rowOf(chat)))
    }

    function fold(key) {
        foldedGroups = (folded.includes(key) ? folded.filter(known => known !== key) : folded.concat(key)).join(",")
        refresh()
    }

    function rowOf(chat) {
        const row = Object.assign({}, chat, { difficulty: chat.exam?.difficulty ?? "", examDetail: chat.exam?.difficulty ? Exam.detail(chat.exam, chat.exam.marked) : "" })
        delete row.plan
        return row
    }

    function examDetailOf(chat) {
        return Exam.detail(Object.assign({}, chat.exam, chat.examEnd ? { done: chat.examEnd } : {}), chat.marks.length)
    }

    function askExam(subject, scope) {
        examWanted(subject ?? "", scope ?? "")
    }

    function lastLanguage(subject) {
        return teaching === "follow" && subject ? ChatStore.list().find(chat => chat.subject === subject && chat.language)?.language ?? "" : ""
    }

    function startExam(settings, from) {
        const subject = subjectOf(settings.subject)
        const exam = { difficulty: settings.difficulty, scope: settings.scope.trim(), count: settings.count }
        const copied = from ? { picked: true, provider: from.provider, model: from.model, effort: from.effort, language: from.language } : { language: lastLanguage(subject?.id) }
        const lesson = fresh(Object.assign({ subject: subject?.id ?? "", cwd: subject?.folder ?? ChatStore.freeDir, named: true, exam }, copied))
        lesson.title = Exam.title(exam.difficulty, exam.scope ? lesson.titleFrom(exam.scope) : subject?.name ?? qsTr("Free study"))
        settingsOpen = false
        browsing = false
        current = lesson
        lastChat = lesson.chatId
        if (subject)
            lastSubject = subject.id
        lesson.fixLanguage(exam.scope || (ChatStore.list().find(chat => chat.subject === lesson.subject)?.title ?? ""))
        lesson.report("<start_exam>The learner started the exam.</start_exam>")
        refresh()
        return lesson.chatId
    }

    function keepExamLink(from, index, link) {
        const card = from.messages.get(index)
        from.messages.setProperty(index, "text", JSON.stringify(Object.assign(JSON.parse(card.text), link)))
        from.save(true)
    }

    function learnWeak(index) {
        const from = current
        const result = JSON.parse(from.messages.get(index).text)
        if (result.lesson && ChatStore.load(result.lesson).id)
            return openChat(result.lesson)
        const lesson = fresh({ subject: from.subject, cwd: from.cwd, named: true, picked: true, provider: from.provider, model: from.model, effort: from.effort, language: from.language })
        lesson.title = lesson.titleFrom(result.weak.join(", "))
        keepExamLink(from, index, { lesson: lesson.chatId })
        current = lesson
        lastChat = lesson.chatId
        lesson.report(`<from_exam>The learner just finished an exam and got these wrong: ${result.weak.join(", ")}. Teach them one at a time from the book, then check each with a card.</from_exam>`)
        refresh()
    }

    function anotherExam(index) {
        const from = current
        const result = JSON.parse(from.messages.get(index).text)
        if (result.again && ChatStore.load(result.again).id)
            return openChat(result.again)
        keepExamLink(from, index, { again: startExam(Object.assign({ subject: from.subject }, from.exam), from) })
    }

    function addSubject(name, folder, notation) {
        let subject = subjects.find(known => known.folder === folder)
        if (subject?.mathly && name) {
            subject = null
            folder = freeFolder(name)
            ChatStore.makeFolder(folder)
        }
        if (!subject) {
            subject = Object.assign({ id: ChatStore.newId(), name: name || folder.split("/").filter(Boolean).pop() || folder, folder, created: new Date().toISOString() }, notation ? { notation } : {})
            subjects = subjects.concat([subject])
            ChatStore.saveSubjects(subjects)
        }
        newLesson(subject.id)
        refresh()
    }

    function addFiles(urls) {
        const chat = current ?? next
        const names = ChatStore.copyInto(urls, chat.folder)
        if (names.length)
            chat.addFiles(names)
    }

    function newLesson(subject) {
        openSubject(subject)
        writing = true
    }

    function openSubject(id) {
        goHome()
        subjectPage = id
        lastSubject = id
        next.useSubject(id)
        const subject = subjectOf(id)
        if (subject.mathly)
            Agent.listCourses()
        else if (!subject.lessons && !splits[id])
            split(id)
    }

    function split(id) {
        const subject = subjectOf(id)
        if (splits[id] === "running")
            return
        splits = Object.assign({}, splits, { [id]: "running" })
        Agent.syllabus(id, subject.folder, starting())
    }

    function splitAgain(id) {
        openSubject(id)
        split(id)
    }

    function keepLessons(answer) {
        const subject = subjectOf(answer.subject)
        if (!subject)
            return
        splits = Object.assign({}, splits, { [subject.id]: answer.problem ? "problem" : "" })
        if (answer.problem)
            return
        const old = subject.lessons ?? []
        const lessons = answer.lessons.map(lesson => Object.assign({ id: old.find(known => known.file === lesson.file && known.title === lesson.title)?.id ?? ChatStore.newId() }, lesson))
        subjects = subjects.map(entry => entry.id === subject.id ? Object.assign({}, entry, { lessons }) : entry)
        ChatStore.saveSubjects(subjects)
    }

    function lessonChat(subjectId, id) {
        return ChatStore.list().find(chat => chat.subject === subjectId && chat.lesson === id && (chat.plan || !chat.archived)) ?? null
    }

    function startLesson(subjectId, lessonId, from) {
        const known = lessonChat(subjectId, lessonId)
        if (known) {
            openChat(known.chatId)
            return known.chatId
        }
        const subject = subjectOf(subjectId)
        const at = subject.lessons.findIndex(lesson => lesson.id === lessonId)
        const lesson = subject.lessons[at]
        const copied = from ? { picked: true, provider: from.provider, model: from.model, effort: from.effort, language: from.language } : { language: lastLanguage(subject.id) }
        const bound = subject.mathly ? { mathly: { kind: "lesson", key: lesson.id, course: subject.mathly.course, title: lesson.title, courseTitle: subject.mathly.title, subject: subject.mathly.subject } } : {}
        const started = fresh(Object.assign({ subject: subject.id, cwd: subject.folder, title: lesson.title, named: true, lesson: lesson.id }, copied, bound))
        settingsOpen = false
        browsing = false
        current = started
        lastChat = started.chatId
        lastSubject = subject.id
        started.fixLanguage(lesson.title)
        started.report((subject.mathly ? Lesson.courseOpening(lesson, subject) : lessonOpening(lesson, subject.lessons[at - 1], subject.lessons[at + 1])) + recallNote(subject.id))
        refresh()
        return started.chatId
    }

    function lessonOpening(lesson, before, after) {
        return `<lesson_start>The learner pressed Start on "${lesson.title}". It is in ${lesson.file}, pages ${lesson.from} to ${lesson.to}.`
            + (before ? ` The lesson before it is "${before.title}".` : "")
            + (after ? ` The lesson after it is "${after.title}".` : "")
            + "</lesson_start>"
    }

    function recallNote(subjectId) {
        const lessons = ChatStore.list().filter(chat => subjectId && chat.subject === subjectId).map(chat => ({ id: chat.chatId, title: chat.title }))
        return Recall.recallNote(Sky.stars, lessons, new Date())
    }

    function followingLesson(chat, card) {
        return Lesson.lessonAfter(subjectOf(chat.subject) ?? {}, chat.lesson, card)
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

    function moveSubject(id, folder) {
        subjects = subjects.map(subject => subject.id === id ? Object.assign({}, subject, { folder }) : subject)
        ChatStore.saveSubjects(subjects)
        for (const chat of ChatStore.list().filter(chat => chat.subject === id))
            change(chat.chatId, Object.assign({ cwd: folder, sessions: {}, seen: {}, behind: {} }, live[chat.chatId] ? {} : { session: "" }))
    }

    function removeSubject(id) {
        subjects = subjects.filter(subject => subject.id !== id)
        ChatStore.saveSubjects(subjects)
        for (const chat of ChatStore.list().filter(chat => chat.subject === id && !chat.archived))
            change(chat.chatId, { archived: true, pinned: false })
        if (lastSubject === id)
            lastSubject = ""
        if (next?.subject === id)
            next.useSubject("")
        foldedGroups = folded.filter(key => key !== id).join(",")
        if (current?.subject === id || subjectPage === id)
            goHome()
        refresh()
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
            created.load(ChatStore.open(id))
            created.open()
            live[id] = created
            liveChanged()
        }
        return live[id]
    }

    function openChat(id) {
        settingsOpen = false
        browsing = false
        subjectPage = ""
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
        fallBack()
    }

    function startNext(index) {
        const from = current
        const card = from.messages.get(index)
        if (card.text && ChatStore.load(card.text).id)
            return openChat(card.text)
        const offered = card.bound ? JSON.parse(card.bound) : null
        const following = followingLesson(from, { title: card.title, key: offered?.key })
        if (following) {
            from.messages.setProperty(index, "text", startLesson(from.subject, following.id, from))
            return from.save(true)
        }
        const bound = offered ? offered : from.mathly?.kind === "lesson" ? null : from.mathly
        const key = bound?.kind === "lesson" ? bound.key : ""
        const known = key ? lessonChat(from.subject, key) : null
        if (known) {
            from.messages.setProperty(index, "text", known.chatId)
            from.save(true)
            return openChat(known.chatId)
        }
        const lesson = fresh({ subject: from.subject, cwd: from.cwd, title: card.title, named: true, picked: true, provider: from.provider, model: from.model, effort: from.effort, language: from.language, mathly: bound, lesson: key })
        from.messages.setProperty(index, "text", lesson.chatId)
        from.save(true)
        current = lesson
        lastChat = lesson.chatId
        lesson.report(nextOpening(from, card.title) + recallNote(from.subject))
        refresh()
    }

    function nextOpening(from, title) {
        const covered = Sky.concepts(from.plan).join(", ")
        const place = from.page ? `page ${from.page}` + (from.topic ? `, ${from.topic}` : "") : from.topic
        return `<next_lesson>The learner pressed Start on the next lesson you suggested, "${title}". The last lesson, "${from.title}", covered ${covered}.` + (place ? ` It stopped at ${place}.` : "") + "</next_lesson>"
    }

    function goHome() {
        mapOpen = false
        writing = false
        settingsOpen = false
        browsing = false
        subjectPage = ""
        current = null
        lastChat = ""
        if (!next)
            next = fresh({})
    }

    function openSky() {
        goHome()
        mapOpen = true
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
            return qsTr("Just started")
        return topic ? qsTr("Page %1, %2").arg(page).arg(topic) : qsTr("Page %1").arg(page)
    }

    function whereText(chat) {
        const where = qsTr("%1 in %2").arg(ago(chat.updated)).arg(subjectOf(chat.subject)?.name ?? qsTr("Free study"))
        return chat.topic ? qsTr("%1, on %2").arg(where).arg(chat.topic) : where
    }

    function ago(iso) {
        const then = new Date(iso)
        const now = new Date()
        const day = date => new Date(date.getFullYear(), date.getMonth(), date.getDate())
        const days = Math.round((day(now) - day(then)) / 86400000)
        if (days <= 0)
            return qsTr("Today")
        if (days === 1)
            return qsTr("Yesterday")
        if (days < 7)
            return qsTr("%n days ago", "", days)
        if (days < 14)
            return qsTr("Last week")
        if (days < 60)
            return qsTr("%n weeks ago", "", Math.floor(days / 7))
        return qsTr("%n months ago", "", Math.floor(days / 30))
    }
}
