import type { Draft } from "../data/records"

export type Part = "front" | "back"
export type Side = { front: string; back: string }
export type Edit = { sides: Side[]; subject: string; bared: Part[] }
export type Shown = Side & Pick<Draft, "frontScene" | "backScene" | "frontPicture" | "backPicture">

export const editOf = (card: Draft | null, subject: string): Edit => ({
  sides: card ? [{ front: card.front, back: card.back }, ...(card.versions ?? [])] : [{ front: "", back: "" }],
  subject,
  bared: [],
})

export const written = (edit: Edit, at: number, part: Part, text: string): Edit => ({
  ...edit,
  sides: edit.sides.map((side, index) => (index === at ? { ...side, [part]: text } : side)),
})

export const withoutVersion = (edit: Edit, at: number): Edit => ({ ...edit, sides: edit.sides.filter((_, index) => index !== at) })

export const bare = (edit: Edit, part: Part): Edit => ({ ...edit, bared: [...edit.bared, part] })

export function lookOn(card: Draft | null, edit: Edit, part: Part) {
  if (!card || edit.bared.includes(part)) return null
  return card[`${part}Scene`] ? "scene" : card[`${part}Picture`] ? "picture" : null
}

const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other)

export const isChanged = (start: Edit, edit: Edit) => !same(start, edit)
export const isReady = (edit: Edit) => edit.sides.every(side => side.front.trim() && side.back.trim())

const withoutLook = (part: Part) => ({ [`${part}Scene`]: null, [`${part}Picture`]: "" })

export function changesIn(start: Edit, edit: Edit): Partial<Draft> {
  const [first, ...versions] = edit.sides.map(side => ({ ...side, front: side.front.trim(), back: side.back.trim() }))
  return {
    ...(same(start.sides, edit.sides) ? {} : { ...first, ...(start.sides.length > 1 ? { versions } : {}) }),
    ...(start.subject === edit.subject ? {} : { subject: edit.subject, chat: "" }),
    ...Object.assign({}, ...edit.bared.map(withoutLook)),
  }
}

export function draftOf({ sides: [{ front, back }], subject }: Edit): Draft {
  return { front: front.trim(), back: back.trim(), subject }
}

export function shownIn(card: Draft | null, edit: Edit, at: number): Shown {
  const looks = card && at === 0 ? { frontScene: card.frontScene, backScene: card.backScene, frontPicture: card.frontPicture, backPicture: card.backPicture } : {}
  return Object.assign({ ...looks, front: edit.sides[at].front, back: edit.sides[at].back }, ...edit.bared.map(withoutLook))
}
