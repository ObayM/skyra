import { openDatabaseSync } from "expo-sqlite"
import type { Database } from "./database"

export function openDatabase(name: string): Database {
  const db = openDatabaseSync(name)
  db.execSync("pragma journal_mode = wal; pragma synchronous = normal")
  return {
    run: (sql, values = []) => void db.runSync(sql, values),
    all: <Row>(sql: string, values: (string | number | null)[] = []) => db.getAllSync<Row>(sql, values),
    transaction<Result>(work: () => Result) {
      let result!: Result
      db.withTransactionSync(() => {
        result = work()
      })
      return result
    },
  }
}
