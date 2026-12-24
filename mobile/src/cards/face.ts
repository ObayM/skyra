import type { Card, Draft } from "../data/records"
import type { Store } from "../data/store"
import { notationOf } from "../notation"
import { withPictures } from "../pictures"
import type { Face } from "../stage"
import type { Shown } from "./edit"

export function faceOf(store: Store, id: string, { concept = "", subject }: Pick<Draft, "concept" | "subject">, side: Shown): Face {
  return {
    id,
    front: side.front,
    back: side.back,
    frontScene: withPictures(store, side.frontScene) ?? undefined,
    backScene: withPictures(store, side.backScene) ?? undefined,
    frontPicture: store.pictureUrl(side.frontPicture),
    backPicture: store.pictureUrl(side.backPicture),
    notation: notationOf(store, { front: side.front, concept, subject } as Card),
    source: concept,
  }
}
