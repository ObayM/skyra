import type { Plan } from "../../../helper/src/wire.ts"
import type { Star } from "../data/records"
import { keyOf } from "../sky/shape"

export const conceptsOf = (plan: Plan | null | undefined) => plan?.concepts.filter(concept => !concept.dropped).map(concept => concept.name) ?? []
export const inPlan = (plan: Plan | null | undefined, skill: string) => conceptsOf(plan).find(name => keyOf(name) === keyOf(skill)) ?? ""

export function skyOf(stars: Star[], chat: string) {
  const all = new Set(stars.map(star => keyOf(star.skill)))
  const own = new Set(stars.filter(star => (star.chat || (star.sky ?? "").replace(/^free:/, "")) === chat).map(star => keyOf(star.skill)))
  return {
    has: (skill: string) => all.has(keyOf(skill)),
    earned: (skill: string) => own.has(keyOf(skill)),
    completes: (plan: Plan | null | undefined) => conceptsOf(plan).every(name => own.has(keyOf(name))),
  }
}
