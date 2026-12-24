import { expect, test } from "bun:test"
import type { Database } from "../../src/data/database"
import { startServer } from "../../../server/test/devices.ts"
import { card, expectHonest, openAccount, review, reviewsOf } from "./account"
import { bunDatabase } from "./bun"

function mortal(lives: number) {
  let steps = 0
  const step = () => {
    if (++steps > lives) throw new Error("killed")
  }
  const over = (db: Database): Database => ({
    run: (sql, values) => (step(), db.run(sql, values)),
    all: (sql, values) => (step(), db.all(sql, values)),
    transaction: work => {
      const result = db.transaction(() => {
        const done = work()
        step()
        return done
      })
      step()
      return result
    },
  })
  const through = (async (url: string, init: RequestInit) => {
    step()
    const response = await fetch(url, init)
    step()
    return response
  }) as typeof fetch
  return { over, through, dead: () => steps > lives }
}

test("the app killed between any two steps keeps every answer it took", async () => {
  const server = startServer()
  let finished = false
  let lives = 0
  for (; !finished; lives++) {
    const { clock, post, phone, token } = await openAccount(`${lives}@b.co`, server)
    await post({ since: 0, changes: [card("k1", clock.at), card("k2", clock.at), review("r0", "k1", clock.at - 5)] })
    const db = bunDatabase()
    const life = mortal(lives)
    const kept: string[] = []
    const undone: string[] = []
    try {
      const { store, sync } = await phone({ db: life.over(db), token, fetch: life.through })
      kept.push(store.grade("k2", 3, 4))
      await sync.now()
      clock.at += 86_400_000
      kept.push(store.grade("k1", 1, 1))
      const mistake = store.grade("k2", 1, 1)
      store.ungrade(mistake)
      undone.push(mistake)
      store.change("k1", { front: "Edited" })
      store.cards()
      await sync.now()
    } catch (error) {
      expect(String(error)).toContain("killed")
    }
    finished = !life.dead()

    const { store, sync } = await phone({ db, token })
    await sync.now()
    expect(sync.state.phase).toBe("idle")
    expect(store.remote.outgoing()).toEqual([])
    const ids = store.answers().map(answer => answer.id)
    expect(ids).toEqual(expect.arrayContaining(["r0", ...kept]))
    for (const id of undone) expect(ids).not.toContain(id)
    expectHonest(store)
    const other = await phone()
    await other.sync.now()
    expect(reviewsOf(other.store)).toEqual(reviewsOf(store))
  }
  server.server.stop(true)
  console.log(`killed after each of ${lives - 1} steps`)
  expect(lives).toBeGreaterThan(100)
}, 60_000)
