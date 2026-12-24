export type Look = { side: number; quality: number }

export type Book = {
  count(): Promise<number>
  texts(first: number, last: number): Promise<string[]>
  draw(numbers: number[], look: Look): Promise<string[]>
}

export type Shelf = {
  files: string[]
  book(file: string): Promise<Book>
  bytes(file: string): Promise<{ size: number; text(): Promise<string>; base64(): Promise<string> }>
}
