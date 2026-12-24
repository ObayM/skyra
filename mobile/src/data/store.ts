import { dayOf, made, replayed } from "../../../app/reviews.mjs"
import type { Database } from "./database"
import { changeOf, ownerOf, understood } from "./records"
import type { Answer, Card, Change, Chat, Draft, Fields, Grade, Message, Picture, SavedCard, Schedule, Star, Subject } from "./records"
import { sha1 } from "./sha1"

export type Topic = "card" | "review" | "subject" | "chat" | "star" | "setting" | "memory" | "picture" | "outbox"
export type Removed = SavedCard
export type Store = ReturnType<typeof openStore>
export type Synced = { changes: unknown[]; cursor: number; more: boolean }
export type Written = { fields?: Fields; messages?: Message[]; gone?: string[]; stars?: Star[]; cards?: Draft[]; local?: Fields & { turn: unknown } }

type Photo = { sha: string; size: number; url: string }
type Known = { at: number; deleted: number; owner: string | null; data: string | null; pending: number }
type Row = { id: string; data: string }

const pushSize = 500
const alwaysKept = new Set(["chat", "memory", "setting"])
const tables = [
  "create table if not exists records (kind text not null, id text not null, at integer not null, deleted integer not null, owner text, data text, primary key (kind, id))",
  "create index if not exists records_owner on records (kind, owner)",
  "create table if not exists outbox (kind text not null, id text not null, at integer not null, primary key (kind, id))",
  "create table if not exists schedules (card text primary key, data text not null)",
  "create table if not exists pictures (sha text primary key, url text not null)",
  "create table if not exists uploads (sha text primary key)",
  "create table if not exists live (chat text primary key, busy integer not null, data text not null)",
  "create table if not exists state (key text primary key, value text not null)",
]

const byText = (a = "", b = "") => (a < b ? -1 : a > b ? 1 : 0)

const starId = ({ chat, sky = "", skill }: Star) => sha1(`${chat || sky.replace(/^free:/, "")}\n${skill.trim().replace(/\s+/g, " ").toLowerCase()}`).slice(0, 20)

function scheduleOf(card: SavedCard, answers: Answer[]): Schedule {
  const { id, start, ...schedule } = replayed({ id: card.id, start: card.start }, answers)
  return schedule
}

function rulesInUse() {
  const start = { last: "2026-01-01", due: "2026-01-04", stability: 3, difficulty: 5, reps: 0, lapses: 0 }
  const probe = { id: "probe", start } as SavedCard
  const answer = (day: string, grade: number, days: number) => ({ card: "probe", at: day, day, grade, days }) as Answer
  return JSON.stringify([1, 2, 3, 4].map(grade => scheduleOf(probe, [answer("2026-01-04", grade, 3), answer("2026-01-09", 3, 9)])))
}

function collection<Item>(load: (ids?: string[]) => Map<string, Item>, order: (a: Item, b: Item) => number) {
  let known: Map<string, Item> | null = null
  let list: Item[] | null = null
  const stale = new Set<string>()

  function current() {
    if (!known) known = load()
    else if (stale.size) {
      const fresh = load([...stale])
      for (const id of stale) known.delete(id)
      for (const [id, item] of fresh) known.set(id, item)
    }
    stale.clear()
    return known
  }

  return {
    touch(id: string) {
      stale.add(id)
      list = null
    },
    get: (id: string) => current().get(id) ?? null,
    list: () => (list ??= [...current().values()].sort(order)),
  }
}

export function openStore(db: Database, now: () => number = Date.now) {
  for (const table of tables) db.run(table)

  const watchers = new Map<Topic, Set<(ids: string[]) => void>>()
  const touched = new Map<Topic, Set<string>>()

  const cards = collection(loadCards, (a, b) => byText(a.created, b.created) || byText(a.id, b.id))
  const answers = collection(ids => loadRecords<Answer>("review", ids), (a, b) => byText(a.at, b.at) || byText(a.id, b.id))
  const subjects = collection(ids => loadRecords<Subject>("subject", ids), (a, b) => byText(a.created, b.created) || byText(a.id, b.id))
  const chats = collection(loadChats, (a, b) => byText(b.updated, a.updated) || byText(a.id, b.id))
  const stars = collection(ids => loadRecords<Star>("star", ids), (a, b) => byText(a.at, b.at))
  const collections = new Map<Topic, { touch: (id: string) => void }>([["card", cards], ["review", answers], ["subject", subjects], ["chat", chats], ["star", stars]])

  let pulled: boolean | null = null
  let shown: { all: Chat[]; open: Chat[] } | null = null

  const rules = rulesInUse()
  if (state("rules") !== rules) {
    db.transaction(() => {
      db.run("delete from schedules")
      remember("rules", rules)
    })
  }

  function state(key: string) {
    return db.all<{ value: string }>("select value from state where key = ?", [key])[0]?.value ?? null
  }

  function remember(key: string, value: string | number) {
    db.run("insert or replace into state values (?, ?)", [key, String(value)])
  }

  function filled() {
    return (pulled ??= state("pulled") === "1")
  }

  function newId() {
    return db.all<{ id: string }>("select lower(hex(randomblob(16))) as id")[0].id
  }

  function parsed<Item>(kind: string, rows: Row[]) {
    const items = new Map<string, Item>()
    for (const { id, data } of rows) {
      const fields = JSON.parse(data)
      if (understood(kind, id, fields)) items.set(id, { ...fields, id } as Item)
    }
    return items
  }

  function loadRecords<Item>(kind: string, ids?: string[]) {
    const wanted = ids ? "and id in (select value from json_each(?))" : ""
    return parsed<Item>(kind, db.all<Row>(`select id, data from records where kind = ? and deleted = 0 ${wanted}`, ids ? [kind, JSON.stringify(ids)] : [kind]))
  }

  function loadChats(ids?: string[]) {
    const begun = new Set(db.all<{ owner: string }>("select distinct owner from records where kind = 'message' and deleted = 0").map(({ owner }) => owner))
    return new Map([...loadRecords<Chat>("chat", ids)].filter(([id]) => begun.has(id)))
  }

  function openChats() {
    const all = chats.list()
    if (shown?.all !== all) shown = { all, open: all.filter(chat => !chat.archived) }
    return shown.open
  }

  function loadCards(ids?: string[]) {
    const saved = loadRecords<SavedCard>("card", ids)
    const schedules = schedulesOf([...saved.values()])
    return new Map([...saved].map(([id, card]) => [id, { ...card, ...schedules.get(id)! }] as [string, Card]))
  }

  function schedulesOf(saved: SavedCard[]) {
    const rows = db.all<Row>("select card as id, data from schedules where card in (select value from json_each(?))", [JSON.stringify(saved.map(card => card.id))])
    const schedules = new Map(rows.map(({ id, data }) => [id, JSON.parse(data) as Schedule]))
    const missing = saved.filter(card => !schedules.has(card.id))
    if (missing.length) {
      const given = answersTo(missing)
      db.transaction(() => {
        for (const card of missing) {
          const schedule = scheduleOf(card, given.get(card.id) ?? [])
          schedules.set(card.id, schedule)
          db.run("insert or replace into schedules values (?, ?)", [card.id, JSON.stringify(schedule)])
        }
      })
    }
    return schedules
  }

  function answersTo(saved: SavedCard[]) {
    const rows = db.all<Row>("select id, data from records where kind = 'review' and deleted = 0 and owner in (select value from json_each(?))", [JSON.stringify(saved.map(card => card.id))])
    const given = new Map<string, Answer[]>()
    for (const answer of parsed<Answer>("review", rows).values()) {
      if (given.has(answer.card)) given.get(answer.card)!.push(answer)
      else given.set(answer.card, [answer])
    }
    return given
  }

  function touch(topic: Topic, id: string) {
    collections.get(topic)?.touch(id)
    if (touched.has(topic)) touched.get(topic)!.add(id)
    else touched.set(topic, new Set([id]))
  }

  function touchRecord(kind: string, id: string, owner: string | null) {
    if (kind === "review") {
      touch("review", id)
      if (owner) reschedule(owner)
    } else if (kind === "card") reschedule(id)
    else if (kind === "message" && owner) touch("chat", owner)
    else if (kind === "file" && owner === "figures") touch("picture", id.slice("figures/".length))
    else if (["subject", "chat", "star", "setting", "memory"].includes(kind)) touch(kind as Topic, id)
  }

  function reschedule(card: string) {
    db.run("delete from schedules where card = ?", [card])
    touch("card", card)
  }

  function transact<Result>(work: () => Result) {
    const result = db.transaction(work)
    const changed = [...touched]
    touched.clear()
    for (const [topic, ids] of changed) for (const tell of [...(watchers.get(topic) ?? [])]) tell([...ids])
    return result
  }

  function find(kind: string, id: string) {
    return db.all<Known>("select records.at, deleted, owner, data, outbox.at is not null as pending from records left join outbox using (kind, id) where kind = ? and id = ?", [kind, id])[0]
  }

  function write({ kind, id, at, deleted, data }: Change, known?: Known) {
    const owner = ownerOf(kind, id, data) ?? known?.owner ?? null
    db.run("insert or replace into records values (?, ?, ?, ?, ?, ?)", [kind, id, at, deleted ? 1 : 0, owner, deleted ? null : JSON.stringify(data)])
    touchRecord(kind, id, owner)
  }

  function queue(kind: string, id: string, at: number) {
    db.run("insert or replace into outbox values (?, ?, ?)", [kind, id, at])
    touch("outbox", id)
  }

  function save(kind: string, id: string, data: Fields | null) {
    const known = find(kind, id)
    const at = Math.max(now(), known ? known.at + 1 : 0)
    write({ kind, id, at, deleted: !data, data }, known)
    queue(kind, id, at)
  }

  function accept(change: Change) {
    const { kind, id, at, deleted } = change
    if (deleted && alwaysKept.has(kind)) return
    const known = find(kind, id)
    if (known && known.at === at && !known.pending && known.data === (deleted ? null : JSON.stringify(change.data))) return
    if (known && (kind === "review" ? known.deleted && !deleted : known.pending && known.at >= at)) {
      if (!known.pending) queue(kind, id, known.at)
      return
    }
    write(change, known)
    if (known?.pending) db.run("delete from outbox where kind = ? and id = ?", [kind, id])
  }

  function addCard(draft: Draft) {
    const card = made(draft, newId(), new Date(now()))
    for (const key of Object.keys(card.start)) delete card[key]
    save("card", card.id, card)
    return card.id as string
  }

  function savedCard(id: string) {
    return loadRecords<SavedCard>("card", [id]).get(id) ?? null
  }

  function join(account: string) {
    const previous = state("account")
    if (previous === account) return
    transact(() => {
      remember("account", account)
      if (previous === null) return
      remember("cursor", 0)
      remember("pulled", 0)
      pulled = null
      db.run("delete from outbox")
      db.run("delete from uploads")
      db.run("delete from live")
      for (const { kind, id, at, data } of db.all<Row & { kind: string; at: number }>("select kind, id, at, data from records where deleted = 0 and kind <> 'file'")) {
        if (understood(kind, id, JSON.parse(data))) queue(kind, id, at)
      }
    })
  }

  function outgoing(): Change[] {
    if (!filled()) return []
    const rows = db.all<Row & { kind: string; at: number; deleted: number }>("select kind, id, records.at, deleted, data from outbox join records using (kind, id) where kind <> 'file' or json_extract(data, '$.sha') not in (select sha from uploads) order by records.at limit ?", [pushSize])
    return rows.map(({ kind, id, at, deleted, data }) => (deleted ? { kind, id, at, deleted: true } : { kind, id, at, deleted: false, data: JSON.parse(data) }))
  }

  function receive(sent: Change[], { changes, cursor, more }: Synced) {
    transact(() => {
      for (const { kind, id, at } of sent) db.run("delete from outbox where kind = ? and id = ? and at = ?", [kind, id, at])
      for (const value of changes) {
        const change = changeOf(value)
        if (change) accept(change)
      }
      remember("cursor", cursor)
      if (!more) remember("pulled", 1)
      pulled = null
    })
  }

  function figures(names?: string[]) {
    return [...loadRecords<Picture & { subject: string }>("file", names?.map(name => `figures/${name}`)).values()]
  }

  function wantedPictures() {
    const here = new Set(db.all<{ sha: string }>("select sha from pictures").map(({ sha }) => sha))
    return figures().filter(({ subject, path, sha }) => subject === "figures" && /\.(png|jpe?g|gif|webp)$/i.test(path) && !here.has(sha))
  }

  return {
    cards: cards.list,
    card: cards.get,
    answers: answers.list,
    subjects: subjects.list,
    chats: openChats,
    allChats: chats.list,
    stars: stars.list,
    newId,

    header(id: string) {
      return loadRecords<Chat>("chat", [id]).get(id) ?? null
    },

    saveChat(id: string, { fields, messages = [], gone = [], stars = [], cards = [], local }: Written) {
      transact(() => {
        if (fields) save("chat", id, { ...loadRecords<Chat>("chat", [id]).get(id), ...fields, id })
        for (const { id: message, ...body } of messages) save("message", message, { chat: id, message: body })
        for (const message of gone) save("message", message, null)
        for (const star of stars) save("star", starId(star), star)
        cards.forEach(addCard)
        if (local) db.run("insert or replace into live values (?, ?, ?)", [id, local.turn ? 1 : 0, JSON.stringify(local)])
      })
    },

    local<Local>(id: string): Local | null {
      const row = db.all<{ data: string }>("select data from live where chat = ?", [id])[0]
      return row ? JSON.parse(row.data) : null
    },

    unfinished() {
      return db.all<{ chat: string }>("select chat from live where busy = 1").map(({ chat }) => chat)
    },

    chat(id: string) {
      const rows = db.all<Row>("select id, data from records where kind = 'message' and owner = ? and deleted = 0", [id])
      const messages = [...parsed<{ id: string; message: Fields }>("message", rows).values()].map(({ id, message }) => ({ ...message, id }) as Message)
      return messages.sort((a, b) => a.pos - b.pos || byText(a.id, b.id))
    },

    setting(key: string) {
      return loadRecords<{ value: string }>("setting", [key]).get(key)?.value ?? ""
    },

    set(key: string, value: string) {
      transact(() => save("setting", key, { value }))
    },

    addSubject(fields: Fields) {
      const id = newId()
      transact(() => save("subject", id, { id, created: new Date(now()).toISOString(), ...fields }))
      return id
    },

    changeSubject(id: string, fields: Fields) {
      const known = loadRecords<Subject>("subject", [id]).get(id)
      const next = { ...known, ...fields }
      if (known && JSON.stringify(next) !== JSON.stringify(known)) transact(() => save("subject", id, next))
    },

    notes(subject: string) {
      const id = subject || "free"
      return loadRecords<{ text: string }>("memory", [id]).get(id)?.text.trim() ?? ""
    },

    books(subject: string) {
      const rows = db.all<Row>("select id, data from records where kind = 'file' and owner = ? and deleted = 0", [subject])
      return [...parsed<Picture & { size: number }>("file", rows).values()].filter(({ path }) => /\.(pdf|png|jpe?g|gif|webp|txt|md)$/i.test(path))
    },

    keepNotes(subject: string, text: string) {
      transact(() => save("memory", subject || "free", { text: `${text.trim()}\n` }))
    },

    pictureUrl(name?: string) {
      const sha = name && figures([name])[0]?.sha
      return sha ? db.all<{ url: string }>("select url from pictures where sha = ?", [sha])[0]?.url : undefined
    },

    keepPhoto({ sha, size, url }: Photo) {
      const path = `${sha}.jpg`
      const known = figures([path])[0]
      transact(() => {
        db.run("insert or replace into pictures values (?, ?)", [sha, url])
        if (!known) {
          db.run("insert or replace into uploads values (?)", [sha])
          save("file", `figures/${path}`, { subject: "figures", path, sha, size })
        }
      })
      return path
    },

    grade(card: string, grade: Grade, days: number, repeat = false) {
      const time = new Date(now())
      const answer = { id: newId(), card, at: time.toISOString(), day: dayOf(time), grade, days, ...(repeat ? { repeat } : {}) }
      transact(() => save("review", answer.id, answer))
      return answer.id
    },

    ungrade(answer: string) {
      transact(() => save("review", answer, null))
    },

    add(draft: Draft) {
      return transact(() => addCard(draft))
    },

    change(id: string, fields: Partial<Draft & { skipped: string }>) {
      const card = savedCard(id)
      if (card) transact(() => save("card", id, { ...card, ...fields }))
    },

    remove(id: string): Removed | null {
      const card = savedCard(id)
      if (card) transact(() => save("card", id, null))
      return card
    },

    restore(removed: Removed) {
      transact(() => save("card", removed.id, removed))
    },

    watch(topic: Topic, tell: (ids: string[]) => void) {
      if (!watchers.has(topic)) watchers.set(topic, new Set())
      watchers.get(topic)!.add(tell)
      return () => void watchers.get(topic)!.delete(tell)
    },

    remote: {
      join,
      filled,
      cursor: () => Number(state("cursor") ?? 0),
      outgoing,
      receive,
      wantedPictures,
      unsentPhotos: () => db.all<{ sha: string; url: string }>("select sha, url from uploads join pictures using (sha)"),
      photoSent(sha: string) {
        transact(() => {
          db.run("delete from uploads where sha = ?", [sha])
          touch("outbox", sha)
        })
      },
      savePicture({ sha, path }: Picture, url: string) {
        transact(() => {
          db.run("insert or replace into pictures values (?, ?)", [sha, url])
          touch("picture", path)
        })
      },
    },
  }
}
