import { expect, test } from "bun:test"
import { fieldIn, fieldOf, fields, limnLines, teacher } from "../src/teacher.ts"

test("every field's prompt stays under the old one's size and names what it leaves out", () => {
  for (const field of fields) {
    const prompt = teacher({ guess: true, field, figures: true })
    expect(prompt.length).toBeLessThan(18300)
    expect(prompt).toContain("Pick the kind that fits the idea")
  }
  const biology = teacher({ guess: true, field: "biology and health", figures: true })
  expect(biology).toContain("scene flow {")
  expect(biology).toContain("mark {")
  expect(biology).not.toContain("scene plane {\n  x: [-1, 3]")
  expect(biology).toContain("moves {")
  expect(biology).toContain("place {")
  expect(biology).toContain("scenes plane (graphs, shapes, points to drag, sliders)")
  expect(biology).not.toContain("circuit")
  expect(teacher({ guess: true, field: "physics", figures: true })).toContain("circuits (current: bulbs, switches, meters)")
  expect(teacher({ guess: true, field: "other", figures: false })).not.toContain("figures (")
})

test("limn_lines gives a piece with what it needs, and nothing already written out", () => {
  const marks = limnLines(["Marks"], "biology and health", true)
  expect("text" in marks && marks.text).toStartWith("scene plane {")
  expect("text" in marks && marks.text).toContain("angle a = [(4, 0), (0, 0), (4, 3)]")
  const plane = limnLines(["marks"], "physics", true)
  expect("text" in plane && plane.text).toStartWith("- Marks in plane scenes")
  const steps = limnLines(["steps"], "computing", true)
  expect("text" in steps && steps.text).toContain("Steps work in flow and timeline scenes too")
  expect(limnLines(["flow"], "physics", true)).toEqual({ text: "flow is already written out in your instructions." })
  expect(limnLines(["sketch"], "maths", false)).toHaveProperty("error")
  expect(limnLines(["place"], "other", false)).toEqual({ text: "place is already written out in your instructions." })
  expect("text" in limnLines(["place"], "maths", false) && limnLines(["place"], "maths", false).text).toContain('pin "Left atrium" -> (6.2, 7.1)')
  expect("text" in limnLines(["moves"], "maths", false) && limnLines(["moves"], "maths", false).text).toContain("then: what happens")
  expect(limnLines([], "maths", false)).toHaveProperty("error")
  expect(limnLines(["figures"], "other", false)).toHaveProperty("error")
  const circuits = limnLines(["circuits"], "physics", true)
  expect("text" in circuits && circuits.text).toStartWith("scene circuit {")
  expect(limnLines(["circuits"], "biology and health", true)).toHaveProperty("error")
})

test("a field is read from the namer's reply only when it is one of the list", () => {
  expect(fieldOf(" Biology and health")).toBe("biology and health")
  expect(fieldOf("biology")).toBeNull()
  expect(fieldOf(undefined)).toBeNull()
})

test("a subject's name or a loose reply names its field", () => {
  expect(fieldIn("Nursing - Areas")).toBe("biology and health")
  expect(fieldIn("Medicine")).toBe("biology and health")
  expect(fieldIn("chem")).toBe("chemistry")
  expect(fieldIn("Solid geometry")).toBe("maths")
  expect(fieldIn("الكيمياء")).toBe("chemistry")
  expect(fieldIn("Maternal care")).toBeNull()
  expect(fieldIn("Cooking")).toBeNull()
})
