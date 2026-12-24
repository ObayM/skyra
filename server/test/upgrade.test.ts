import { Database } from "bun:sqlite"
import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { startServer } from "./devices.ts"

const schema = [
  "create table accounts (id text primary key, email text unique not null, created integer not null)",
  "create table codes (email text primary key, hash text not null, expires integer not null, tries integer not null)",
  "create table tokens (hash text primary key, account text not null, device text not null, created integer not null, used integer not null)",
  "create table sends (key text not null, at integer not null)",
  "create table records (account text not null, kind text not null, id text not null, seq integer not null, at integer not null, device text not null, deleted integer not null, data text, primary key (account, kind, id))",
  "create index records_seq on records (account, seq)",
  "create table blobs (account text not null, sha text not null, size integer not null, primary key (account, sha))",
  "create index blobs_sha on blobs (sha)",
  "create table profiles (account text primary key, name text unique not null, public integer not null)",
]

test("a database from before the phone keeps its account and records, and can pair", async () => {
  const folder = mkdtempSync(join(tmpdir(), "skyra-db-"))
  const path = join(folder, "skyra.db")
  const hash = createHash("sha256").update("old-token").digest("hex")
  const old = new Database(path, { create: true })
  for (const statement of schema) old.run(statement)
  old.run("insert into accounts values ('one', 'a@b.co', 1)")
  old.run("insert into tokens values (?, 'one', 'laptop', 1, 1)", [hash])
  old.run("insert into records values ('one', 'star', 's1', 1, 10, ?, 0, '{\"skill\":\"limits\"}')", [hash.slice(0, 16)])
  old.close()

  for (const run of [1, 2]) {
    const { server, call } = startServer({ db: path })
    const review = { kind: "review", id: `r${run}`, at: 20, data: { grade: 3 } }
    await call("POST", "/v1/sync", { since: 0, changes: [review] }, "old-token")
    const { body } = await call("POST", "/v1/sync", { since: 0, changes: [] }, "old-token")
    expect(body.changes.map((change: { id: string }) => change.id)).toEqual(["s1", "r1", "r2"].slice(0, run + 1))
    const { code, device } = (await call("POST", "/v1/pair", undefined, "old-token")).body
    expect(device).toBe(hash.slice(0, 16))
    expect((await call("POST", "/v1/pair/claim", { code, key: "k".repeat(43), proof: "p".repeat(43) })).body.email).toBe("a@b.co")
    server.stop(true)
  }
  rmSync(folder, { recursive: true, force: true })
})
