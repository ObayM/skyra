import { expect } from "bun:test"
import { createHash } from "node:crypto"
import { openDesktopChat } from "./desktop"
import { records, until } from "./home"
import type { openHome } from "./home"

type Home = Awaited<ReturnType<typeof openHome>>
type Phone = Awaited<ReturnType<Home["phone"]>>
type Chat = ReturnType<Phone["live"]["start"]>

const without = (message: any, ...keys: string[]) => Object.fromEntries(Object.entries(message).filter(([key]) => !keys.includes(key)))

export const roles = (chat: Chat) => chat.view().messages.map(message => message.role)
export const lastOf = (chat: Chat, role: string) => chat.view().messages.findLast(message => message.role === role)!
export const quiet = (chat: Chat, what = "the reply to end") => until(what, () => !chat.view().busy)

export function beside(phone: Phone, chat: Chat, options: { subject?: any; language?: string } = {}) {
  const desktop = openDesktopChat({ id: chat.id, subject: options.subject ?? null, choice: chat.view().agent, language: options.language })
  let heard = 0
  phone.link.onHeard(message => {
    if (message.type !== "event" || message.chat !== chat.id || message.seq <= heard) return
    heard = message.seq
    desktop.hear(message.event)
  })
  const card = () => desktop.exercise(chat.view().messages.findLastIndex(message => message.role === "exercise"))

  return {
    desktop,
    async send(text: string) {
      chat.send(text)
      desktop.chat.send(text)
      await quiet(chat, `the reply to ${text}`)
    },
    async answer(given: any) {
      chat.answer(lastOf(chat, "exercise").id, given)
      const beside = Object.assign(card(), { field: { text: given } })
      if (beside.numeric) beside.check()
      else beside.answer(given)
      await quiet(chat, `the reply to ${given}`)
    },
    async place(value: any) {
      chat.draftAnswer(lastOf(chat, "exercise").id, value)
      card().place(value)
      await quiet(chat, "the reply to a placed answer")
    },
    async check() {
      chat.answer(lastOf(chat, "exercise").id, (lastOf(chat, "exercise").progress as any).draft)
      card().check()
      await quiet(chat, "the reply to a check")
    },
    hint() {
      chat.hint(lastOf(chat, "exercise").id)
      card().hint()
    },
    async reveal() {
      chat.showAnswer(lastOf(chat, "exercise").id)
      card().reveal()
      await quiet(chat, "the reply to a shown answer")
    },
  }
}

export const starId = (chat: string, skill: string) => createHash("sha1").update(`${chat}\n${skill.trim().replace(/\s+/g, " ").toLowerCase()}`).digest("hex").slice(0, 20)

export async function expectSame(home: Home, phone: Phone, chat: Chat, { desktop }: ReturnType<typeof beside>) {
  chat.flush()
  desktop.chat.save(true)
  await phone.sync.now()
  const { of, messagesOf } = await records(home)
  expect(messagesOf(chat.id).map(message => without(message, "id", "pos"))).toEqual(desktop.messages().map((message: any) => without(message, "id")))
  const header = of("chat").find(({ id }) => id === chat.id)!.data
  expect(without(header, "created", "updated")).toEqual(without(desktop.header(), "created", "updated"))
  const stars = of("star").filter(({ data }) => data.chat === chat.id)
  expect(stars.map(({ data }) => without(data, "at")).sort((a: any, b: any) => (a.skill < b.skill ? -1 : 1))).toEqual(desktop.stars().map((star: any) => without(star, "at")).sort((a: any, b: any) => (a.skill < b.skill ? -1 : 1)))
  for (const { id, data } of stars) expect(id).toBe(starId(data.chat, data.skill))
}
