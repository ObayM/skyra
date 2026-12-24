import { Database as Sqlite } from "bun:sqlite"
import type { Database, Value } from "../../src/data/database"

export function bunDatabase(sqlite = new Sqlite(":memory:")): Database {
  return {
    run: (sql, values: Value[] = []) => void sqlite.query(sql).run(...values),
    all: <Row>(sql: string, values: Value[] = []) => sqlite.query(sql).all(...values) as Row[],
    transaction: work => sqlite.transaction(work)(),
  }
}
