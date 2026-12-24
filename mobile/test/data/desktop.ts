import { adopted, made, replayed } from "../../../app/reviews.mjs"

type Post = (body: object) => Promise<any>

const scheduleKeys = ["last", "due", "stability", "difficulty", "reps", "lapses", "reviewed"]
const unscheduled = (card: any) => Object.fromEntries(Object.entries(card).filter(([key]) => !scheduleKeys.includes(key)))

export function openDesktop(post: Post, now: () => number) {
  let cards: any[] = []
  let lines: any[] = []
  let cardsAt = 0
  let linesAt = 0
  let cursor = 0
  let fresh = true
  const records = new Map<string, string>()

  function answers() {
    const undone = new Set(lines.filter(line => line.undo).map(line => line.undo))
    const seen = new Set<string>()
    return lines.filter(line => !line.undo && !undone.has(line.id) && !seen.has(line.id) && seen.add(line.id))
  }

  function scan() {
    const out: any[] = []
    const offered = new Set<string>()
    const offer = (kind: string, id: string, data: any, at: number) => {
      offered.add(`${kind}/${id}`)
      if (records.get(`${kind}/${id}`) !== JSON.stringify(data)) out.push({ kind, id, at, deleted: false, data })
    }
    for (const card of cards) offer("card", card.id, unscheduled(card), cardsAt)
    for (const answer of answers()) offer("review", answer.id, answer, Date.parse(answer.at))
    for (const [key, hash] of records) {
      const [kind, id] = key.split("/")
      if (hash !== "-" && !offered.has(key)) out.push({ kind, id, at: kind === "card" ? cardsAt : linesAt, deleted: true })
    }
    return out
  }

  function apply(changes: any[]) {
    for (const { kind, id, deleted, data } of changes) {
      const hash = deleted ? "-" : JSON.stringify(data)
      if (!["card", "review"].includes(kind) || records.get(`${kind}/${id}`) === hash) continue
      records.set(`${kind}/${id}`, hash)
      if (kind === "review") lines.push(deleted ? { undo: id } : data)
      else {
        const at = cards.findIndex(card => card.id === id)
        if (at >= 0) cards.splice(at, 1, ...(deleted ? [] : [data]))
        else if (!deleted) cards.push(data)
      }
    }
  }

  return {
    async sync() {
      for (let more = true; more; ) {
        const changes = fresh ? [] : scan()
        const answer = await post({ since: cursor, changes })
        for (const change of changes) records.set(`${change.kind}/${change.id}`, change.deleted ? "-" : JSON.stringify(change.data))
        apply(answer.changes)
        cursor = answer.cursor
        more = answer.more || fresh
        fresh = answer.more && fresh
      }
    },
    cards: () => cards.map(card => replayed(adopted(card), answers())),
    answers,
    add(front: string) {
      const card = made({ front, back: "Back", subject: "s1", chat: "c1", concept: "Limits" }, crypto.randomUUID().replaceAll("-", ""), new Date(now()))
      cards.push(unscheduled(card))
      cardsAt = now()
      return card.id as string
    },
    grade(card: string, grade: number, days: number) {
      const at = new Date(now()).toISOString()
      const answer = { id: crypto.randomUUID().replaceAll("-", ""), card, at, day: at.slice(0, 10), grade, days }
      lines.push(answer)
      linesAt = now()
      return answer.id
    },
    ungrade(id: string) {
      lines.push({ undo: id })
      linesAt = now()
    },
    change(id: string, fields: object) {
      cards = cards.map(card => (card.id === id ? { ...card, ...fields } : card))
      cardsAt = now()
    },
    remove(id: string) {
      cards = cards.filter(card => card.id !== id)
      cardsAt = now()
    },
  }
}
