import { expect, test } from "bun:test"
import { groupsOf, type Group } from "../../src/sky/groups"
import { arrange, laptop } from "../../src/sky/layout"
import { areaHeight, areaWidth, shape } from "../../src/sky/shape"
import { arrangeOnDesktop, Sky } from "./desktop"
import { sample, today } from "./sample"

const forDesktop = (groups: Group[]) => groups.map(({ id, name, lessons }) => ({ id, name, lessons, extras: id ? lessons.flatMap(lesson => lesson.extras) : [] }))
const place = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => [x, y, w, h].map(value => Math.round(value * 1e6) / 1e6)

test("a lesson has the same shape as on the desktop", () => {
  for (const lesson of groupsOf(sample(4, 40, 14), today, "Free study").flatMap(group => group.lessons)) {
    const skills = lesson.stars.map(star => star.skill)
    expect(shape(skills).map(({ x, y, kind }) => ({ u: x / areaWidth, v: y / areaHeight, kind }))).toEqual(Sky.shape(skills).map(({ u, v, kind }) => ({ u, v, kind })))
  }
})

test("lessons, extra stars and subject names sit where the desktop puts them", () => {
  for (const [subjects, lessons] of [[1, 2], [2, 7], [3, 12], [4, 30], [6, 60]]) {
    const groups = groupsOf(sample(subjects, lessons), today, "Free study")
    const phone = arrange(groups)
    const desktop = arrangeOnDesktop(Sky, forDesktop(groups), laptop.width, laptop.height)
    expect(phone.lessons.map(box => [box.lesson.id, ...place(box)])).toEqual(desktop.lessons.map(box => [box.lesson!.id, ...place(box)]))
    expect(phone.names.map(box => [box.text, ...place(box)])).toEqual(desktop.names.map(box => [box.text!, ...place(box)]))
    const phoneExtras = new Set(phone.extras.map(box => place(box).join()))
    expect(desktop.extras.every(box => phoneExtras.has(place(box).join()))).toBe(true)
  }
})

test("every star has a place, also when the sky is too full for the desktop's window", () => {
  const groups = groupsOf(sample(6, 160, 12), today, "Free study")
  const sky = arrange(groups)
  expect(sky.width).toBeGreaterThan(laptop.width)
  expect(sky.lessons.length).toBe(160)
  expect(sky.extras.filter(extra => extra.star).length).toBe(groups.flatMap(group => group.lessons.flatMap(lesson => lesson.extras)).length)
})
