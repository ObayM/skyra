export type Value = string | number | null

export interface Database {
  run(sql: string, values?: Value[]): void
  all<Row>(sql: string, values?: Value[]): Row[]
  transaction<Result>(work: () => Result): Result
}
