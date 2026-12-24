import { afterEach, expect, test } from "bun:test"
import { cleanUp, openHome, records, until } from "./home"
import { beside, expectSame, lastOf, quiet, roles } from "./pair"

afterEach(cleanUp)

async function lesson({ language = "en", subject = true } = {}) {
  const home = await openHome({ speed: 40 })
  home.wake()
  const phone = await home.phone({ language })
  await until("the computer", () => phone.link.state.phase === "ready")
  const chat = phone.live.start(subject ? { subject: "s1" } : {})
  return { home, phone, chat, both: beside(phone, chat, { subject: subject ? home.subject : null, language }) }
}

test("a whole lesson on the phone is saved exactly as the desktop saves it", async () => {
  const { home, phone, chat, both } = await lesson()
  await both.send("Teach me orbits")
  const scene = lastOf(chat, "scene").id
  chat.moveScene(scene, { r: 2.00049, "#step": 1 })
  both.desktop.chat.keepScene(chat.view().messages.findIndex(message => message.id === scene), { r: 2.00049, "#step": 1 })
  await both.send("Make me a plan")
  expect(chat.view().title).toBe("Kepler's laws")
  await both.send("guess")
  await both.answer("Less than twice")
  await both.send("a number exercise")
  await both.answer("eight")
  await both.answer("64")
  both.hint()
  await both.answer("٨")
  expect(lastOf(chat, "exercise").progress).toMatchObject({ tries: ["64", "٨"], outcome: "right", star: true, hints: 1 })
  await both.send("ask off")
  await both.reveal()
  for (const concept of [1, 2, 4, 5, 6]) {
    await both.send(`ask ${concept}`)
    if (concept === 1) await both.answer("Something else")
    if (!chat.view().busy && concept === 1) await both.send("ask 1")
    await both.answer("The one from the lesson")
  }
  expect(roles(chat).slice(-4)).toEqual(["agent", "cards", "agent", "next"])
  expect(phone.said()).toEqual(both.desktop.said)
  expect(phone.said().some(text => text.includes('"plan_complete":true'))).toBe(true)
  expect(phone.said().some(text => text.startsWith('<scene_state>\n"Distance from the sun and length of the year": {"r":2,"step":2}'))).toBe(true)
  await expectSame(home, phone, chat, both)

  const cards = lastOf(chat, "cards")
  const at = chat.view().messages.indexOf(cards)
  chat.dropCard(cards.id, 1)
  chat.dropCard(cards.id, 2)
  chat.dropCard(cards.id, 2)
  chat.editCard(cards.id, 0, { front: "Why is the year longer?" })
  chat.keepCards(cards.id)
  chat.keepCards(cards.id)
  const { front, ...rest } = (cards.cards as any[])[0]
  both.desktop.chat.editCard(at, 0, { ...rest, front: "Why is the year longer?" })
  both.desktop.chat.keepCards(at, { dropped: [1], saved: 3 })
  await expectSame(home, phone, chat, both)
  const kept = (await records(home)).of("card").map(({ data: { id, created, start, ...card } }) => card)
  expect(kept.sort((a, b) => (a.front < b.front ? -1 : 1))).toEqual(JSON.parse(JSON.stringify(both.desktop.kept)).sort((a: any, b: any) => (a.front < b.front ? -1 : 1)))

  const next = phone.live.startNext(chat.id, lastOf(chat, "next").id)!
  expect(next.view().messages[0].text).toBe(`<next_lesson>The learner pressed Start on the next lesson you suggested, "Kepler's laws in practice". The last lesson, "Kepler's laws", covered Kepler's first law, Kepler's second law, Kepler's third law, Orbital period, Orbital speed, Escape velocity. It stopped at page 2, Kepler's laws.</next_lesson>`)
  expect(next.view()).toMatchObject({ title: "Kepler's laws in practice", subject: "s1", busy: true, language: "en" })
  await quiet(next)
  expect(roles(next)).toEqual(["result", "agent", "plan", "agent"])
  both.desktop.chat.messages.setProperty(chat.view().messages.findLastIndex(message => message.role === "next"), "text", next.id)
  await expectSame(home, phone, chat, both)
  expect(phone.live.startNext(chat.id, lastOf(chat, "next").id)).toBe(next)
}, 60_000)

test("every kind of exercise gives the agent the desktop's words", async () => {
  const { home, phone, chat, both } = await lesson({ subject: false })
  await both.send("match")
  await both.place([1, 0, 2, 3])
  await both.check()
  await both.place([0, 1, 2, null])
  await both.check()
  await both.place([0, 1, 2, 3])
  await both.check()
  await both.send("case")
  await both.place([[1]])
  await both.place([[1, 0], []])
  await both.place([[1, 0], [0]])
  expect(lastOf(chat, "exercise").progress).toMatchObject({ outcome: "with_misses" })
  await both.send("reach")
  await both.answer({ r: 2 })
  await both.answer({ r: 4 })
  await both.send("path")
  await both.place([[0, 0]])
  expect(lastOf(chat, "exercise").progress).toMatchObject({ note: { tone: "wrong", miss: true } })
  await both.send("quiz")
  await both.answer("Hooke's law")
  await both.answer("Newton's first law")
  expect(lastOf(chat, "exercise").progress).toMatchObject({ outcome: "out_of_tries" })
  expect(phone.said()).toEqual(both.desktop.said)
  await expectSame(home, phone, chat, both)
  await both.send("order")
  chat.showAnswer(lastOf(chat, "exercise").id)
  await quiet(chat)
  expect(phone.said().at(-1)).toBe('<exercise_result>{"skill":"Hand washing","result":"asked_for_answer","answers":[],"hints_seen":0}</exercise_result>')
}, 60_000)

test("an Arabic lesson keeps its language and gets the book's notation", async () => {
  const { home, phone, chat, both } = await lesson({ subject: false })
  await both.send("أعطني تمرين عن المدارات")
  expect(chat.view()).toMatchObject({ language: "ar", notation: "ar" })
  await both.answer("٦٤")
  await both.answer("٨")
  expect(phone.store.stars().map(star => star.skill)).toEqual(["قانون كبلر الثالث"])
  expect(phone.said()).toEqual(both.desktop.said)
  await expectSame(home, phone, chat, both)
}, 60_000)

test("an exam marks each question, lights its stars and ends with the weak concepts", async () => {
  const { home, phone, chat, both } = await lesson({ subject: false })
  await both.send("give me an exam")
  await both.answer("At one focus of the ellipse")
  while (!roles(chat).includes("exam_done")) {
    const { messages } = chat.view()
    const open = messages.at(-1)!
    if (open.role === "exercise") await both.reveal()
    else await both.send(/sweep|faster/.test(open.text as string) ? "It sweeps equal area" : "x = 27")
  }
  expect(chat.view().messages.filter(message => message.role === "mark")).toHaveLength(5)
  expect(phone.store.stars().length).toBeGreaterThan(0)
  await expectSame(home, phone, chat, both)
}, 60_000)

test("another agent takes over after the reply and is told what happened", async () => {
  const { home, phone, chat, both } = await lesson({ subject: false })
  const codex = { provider: "codex" as const, model: "gpt-6-luna", effort: "low" }
  chat.send("Teach me orbits")
  both.desktop.chat.send("Teach me orbits")
  await until("text", () => chat.view().streaming)
  chat.choose(codex, true, "GPT-6-Luna")
  both.desktop.choose(codex, phone.link.state.agents)
  expect(chat.view().agent.provider).toBe("codex")
  await quiet(chat)
  expect(roles(chat).at(-1)).toBe("switch")
  await both.send("Go on")
  expect(phone.said().at(-1)).toContain("The learner switched this chat to you from another agent.")
  expect(phone.said()).toEqual(both.desktop.said)
  await expectSame(home, phone, chat, both)
}, 60_000)

test("a question about an earlier part says which part, and stays with it", async () => {
  const { phone, chat, both } = await lesson()
  await both.send("Teach me orbits")
  chat.send("why is that?", { step: "part-1", text: "The  rule\nbehind it." })
  const { id } = lastOf(chat, "learner")
  await quiet(chat)
  expect(phone.said().at(-1)).toBe('<reading>The learner asks while reading this earlier part of the lesson: "The rule behind it."</reading>\n\nwhy is that?')
  expect(chat.view().after[id]).toBe("part-1")
}, 20_000)

test("a photo of working reaches the agent, gets its box, and is sent again on a retry", async () => {
  const { phone, chat } = await lesson({ subject: false })
  const name = await phone.photo("/9j/AAAA")
  chat.send("", undefined, { name, working: true })
  expect(chat.view()).toMatchObject({ title: "Photo of my working", busy: true })
  expect(chat.view().messages[0]).toMatchObject({ role: "learner", text: "Photo of my working", photo: { name, working: true } })
  await quiet(chat)
  expect(phone.photos()).toEqual([{ data: "/9j/AAAA", working: true }])
  expect(chat.view().messages[0]!.photo).toEqual({ name, working: true, box: [0.1, 0.42, 0.72, 0.56] })
  expect(phone.store.chat(chat.id)[0]!.photo).toEqual({ name, working: true, box: [0.1, 0.42, 0.72, 0.56] })
  chat.retry()
  await quiet(chat)
  expect(phone.photos()).toHaveLength(2)
}, 60_000)

test("a photo waits until the computer is on", async () => {
  const home = await openHome({ speed: 40 })
  const phone = await home.phone({ language: "ar" })
  const chat = phone.live.start()
  const name = await phone.photo("/9j/AAAA")
  chat.send("", undefined, { name, working: false })
  expect(chat.view()).toMatchObject({ title: "صورة مسألة", language: "", sent: false })
  home.wake()
  await quiet(chat)
  expect(phone.photos()).toEqual([{ data: "/9j/AAAA", working: false }])
  expect(roles(chat)).toEqual(["learner", "agent"])
}, 60_000)

test("words sent with a photo set the lesson's language and title", async () => {
  const { chat, phone } = await lesson({ subject: false })
  chat.send("ما الخطوة الأولى؟", undefined, { name: await phone.photo("/9j/AAAA"), working: false })
  expect(chat.view()).toMatchObject({ title: "ما الخطوة الأولى", language: "ar" })
  await quiet(chat)
}, 60_000)
