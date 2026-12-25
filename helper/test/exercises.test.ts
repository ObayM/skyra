import { expect, test } from "bun:test"
import { compileExercise } from "../src/exercise.ts"
import { describePlacement, emptyPlacement, layoutPlaced, markGroups, misplaced, movesSceneSet, placedRight, placedWhys, placementDone, reachValues, sceneValues, solution, toggledUnit, trayOrder, wrongPicks } from "../../app/answers.mjs"

async function compiled(block: string, guess = false) {
  const result = await compileExercise(block, guess)
  if ("error" in result) throw new Error(result.error)
  return result.exercise
}

const match = `match {
  ask "Match each drug to its class."
  pair "Metoprolol" -> "Beta blocker"
  pair "Atenolol" -> "Beta blocker"
  pair "Lisinopril" -> "ACE inhibitor"
  decoy "Diuretic"
  miss "Lisinopril" -> "Beta blocker" "Lisinopril ends in -pril."
  skill: "Drug classes"
}`

test("skyra takes the new kinds and still refuses the rest", async () => {
  for (const block of [
    match,
    `order {\n  ask "Order"\n  item "A"\n  item "B"\n  skill: "x"\n}`,
    `sort {\n  ask "Sort"\n  bin "One": ["a"]\n  bin "Two": ["b"]\n  skill: "x"\n}`,
    `table {\n  ask "Fill"\n  row: 1, blank(2)\n  skill: "x"\n}`,
    `build {\n  ask "Build"\n  template: "a ___ c"\n  bank: ["b", "d"]\n  answer: ["b"]\n  skill: "x"\n}`,
  ])
    expect(await compileExercise(block, false)).toHaveProperty("exercise")
  const hotspot = await compileExercise(`hotspot {\n  ask "Tap"\n  target circle (0, 0) { r: 1 }\n  skill: "x"\n}`, false)
  expect(hotspot).toEqual({ error: "A hotspot is tapped on a scene, and this one has none. Send the figure or graph as scene with it." })
  const sketch = await compileExercise(`sketch points {\n  ask "Tap"\n  near (1, 1)\n  skill: "x"\n}`, false, `scene plane {\n  x: [0, 4]\n  y: [0, 4]\n}`)
  expect(sketch).toEqual({ error: "Skyra shows quiz, numeric, match, order, sort, table, build, hotspot, mark, moves, place and reach exercises, not sketch." })
  expect(await compileExercise(match, true)).toEqual({ error: "A guess is a quiz. Rewrite it as quiz { ... }." })
  expect(await compileExercise(match.replace(`  skill: "Drug classes"\n`, ""), false)).toHaveProperty("error")
})

test("match pairs by text, so two drugs can share a class", async () => {
  const ex = await compiled(match)
  expect(emptyPlacement(ex)).toEqual([null, null, null])
  expect(placementDone(ex, [0, null, 2])).toBe(false)
  expect(placedRight(ex, [1, 0, 2])).toBe(true)
  expect(placedRight(ex, solution(ex))).toBe(true)
  expect(misplaced(ex, [0, 2, 1])).toEqual([false, true, true])
  expect(placedWhys(ex, [0, 2, 1])).toEqual(["Lisinopril ends in -pril."])
  expect(describePlacement(ex, [0, 3, 1])).toBe("Metoprolol → Beta blocker; Atenolol → Diuretic ✗; Lisinopril → Beta blocker ✗")
  expect(trayOrder(ex).toSorted()).toEqual([0, 1, 2, 3])
})

test("order checks the sequence and never starts in order", async () => {
  const ex = await compiled(`order {\n  ask "Hand hygiene"\n  item "Wet hands"\n  item "Apply soap"\n  item "Rub 20 seconds"\n  decoy "Dry with a shared towel"\n  skill: "Hand washing"\n}`)
  expect(placementDone(ex, [0, 1])).toBe(false)
  expect(placedRight(ex, [0, 1, 2])).toBe(true)
  expect(placedRight(ex, [0, 3, 2])).toBe(false)
  expect(misplaced(ex, [1, 0, 2])).toEqual([true, true, false])
  expect(describePlacement(ex, [0, 3, 2])).toBe("1. Wet hands; 2. Dry with a shared towel ✗; 3. Rub 20 seconds")
  expect(trayOrder(ex)).not.toEqual([0, 1, 2, 3])
})

test("sort wants every item in its own bin", async () => {
  const ex = await compiled(`sort {\n  ask "Sort the signs"\n  bin "Hypoglycemia": ["Sweating", "Shaking"]\n  bin "Hyperglycemia": ["Thirst"]\n  skill: "Blood sugar signs"\n}`)
  expect(placementDone(ex, [0, null, 1])).toBe(false)
  expect(placedRight(ex, [0, 0, 1])).toBe(true)
  expect(misplaced(ex, [0, 1, 1])).toEqual([false, true, false])
  expect(describePlacement(ex, [0, 1, 1])).toBe("Hypoglycemia: Sweating; Hyperglycemia: Shaking ✗, Thirst")
})

test("table blanks read like numeric answers and keep their whys", async () => {
  const ex = await compiled(`table {\n  ask "Fill the doses"\n  header: ["kg", "mg"]\n  rows: ["Child", "Adult"]\n  row: 10, blank(150) { wrong 15 "Multiply by the dose per kg." }\n  row: 60, blank(900)\n  tolerance: 1\n  skill: "Dose by weight"\n}`)
  expect(emptyPlacement(ex)).toEqual(["", ""])
  expect(placementDone(ex, ["150", ""])).toBe(false)
  expect(placedRight(ex, ["١٥٠", "900.5"])).toBe(true)
  expect(misplaced(ex, ["15", "900"])).toEqual([true, false])
  expect(placedWhys(ex, ["15", "900"])).toEqual(["Multiply by the dose per kg."])
  expect(describePlacement(ex, ["15", "900"])).toBe("Child, mg: 15 ✗; Adult, mg: 900")
})

test("build takes any listed answer and marks slots against the closest one", async () => {
  const ex = await compiled(`build {\n  ask "Complete the power rule."\n  template: "$x^3$ gives ___ $\\\\cdot$ ___"\n  bank: ["3", "2", "$x^{2}$", "$x^{3}$"]\n  answer: ["3", "$x^{2}$"]\n  answer: ["$x^{2}$", "3"]\n  miss "$x^{3}$" "The power drops by one."\n  skill: "Power rule"\n}`)
  expect(emptyPlacement(ex)).toEqual([null, null])
  expect(placedRight(ex, ["$x^{2}$", "3"])).toBe(true)
  expect(misplaced(ex, ["3", "$x^{3}$"])).toEqual([false, true])
  expect(placedWhys(ex, ["3", "$x^{3}$"])).toEqual(["The power drops by one."])
  expect(describePlacement(ex, ["3", null])).toBe("$x^3$ gives [3] $\\cdot$ []")
})

const heartScene = `scene plane {
  x: [0, 10]
  y: [0, 11.67]
  aspect: equal
  axes: false
  rect heart = (5.8, 7.2) { w: 2.4, h: 2 }
}`

const hotspot = `hotspot {
  ask "Tap the heart."
  target part heart
  miss "That is the liver. The heart sits higher, between the lungs."
  skill: "Fetal heart"
}`

test("a hotspot comes with its scene and is checked on it", async () => {
  const compiled: any = await compileExercise(hotspot, false, heartScene)
  expect(compiled.scene.objects.find((o: any) => o.id === "heart")).toBeDefined()
  const ex = compiled.exercise
  expect(ex.target).toMatchObject({ kind: "rect", x: 5.8, y: 7.2 })
  expect(ex.target.w).toBeCloseTo(2.4)
  expect(placementDone(ex, [])).toBe(false)
  expect(placedRight(ex, [7, 8])).toBe(true)
  expect(placedRight(ex, [7, 5])).toBe(false)
  expect(misplaced(ex, [7, 5])).toEqual([true])
  expect(placedWhys(ex, [7, 5])).toEqual(["That is the liver. The heart sits higher, between the lungs."])
  expect(placedWhys(ex, [7, 8])).toEqual([])
  expect(describePlacement(ex, [7.004, 5.333])).toBe("tapped (7, 5.33) ✗")
  expect(solution(ex)[0]).toBeCloseTo(7)
  expect(solution(ex)[1]).toBeCloseTo(8.2)
  const circle: any = await compileExercise(`hotspot {\n  ask "Tap"\n  target circle (2, 2) { r: 1 }\n  skill: "x"\n}`, false, heartScene)
  expect(placedRight(circle.exercise, [2.5, 2.5])).toBe(true)
  expect(placedRight(circle.exercise, [3, 3])).toBe(false)
})

test("a hotspot outside its scene or with a broken scene says where", async () => {
  const pixels: any = await compileExercise(`hotspot {\n  ask "Tap"\n  target circle (340, 220) { r: 20 }\n  skill: "x"\n}`, false, `scene plane {\n  x: [0, 10]\n  y: [0, 8]\n}`)
  expect(pixels.error).toContain("not pixels")
  const broken: any = await compileExercise(hotspot, false, `scene plane {\n  x: [0, 10]\n  wobble (1, 1)\n}`)
  expect(broken.error).toStartWith("In the scene:")
  const quiz: any = await compileExercise(`quiz {\n  ask "Which?"\n  * "A"\n  - "B"\n  skill: "x"\n}`, false, `scene plane {\n  x: [0, 10]\n  y: [0, 8]\n}`)
  expect(quiz.scene.space.type).toBe("plane")
  const typo: any = await compileExercise(`quiz {\n  ask "Which?"\n  * "A"\n  - "B"\n  skil: "x"\n}`, false, `scene plane {\n  x: [0, 10]\n  y: [0, 8]\n}`)
  expect(typo.error).toContain("line 5")
})

const caseNote = `mark {
  ask "Tap every finding that needs action now."
  > BP [[88/50]], pulse [[124]], temperature 37.2 °C.
  > She feels [[cold and dizzy]]. She asks for her baby.
  miss "37.2 °C" "That is normal on the first day after birth."
  skill: "Postpartum warning signs"
}`

test("mark is right only when the taps are exactly the marked words", async () => {
  const ex = await compiled(caseNote)
  expect(emptyPlacement(ex)).toEqual([])
  expect(placementDone(ex, [])).toBe(false)
  expect(solution(ex)).toEqual([1, 3, 9])
  expect(placedRight(ex, [1, 3, 9])).toBe(true)
  expect(placedRight(ex, [1, 3])).toBe(false)
  expect(placedRight(ex, [1, 3, 5, 9])).toBe(false)
  expect(misplaced(ex, [1, 5])).toEqual([false, false, false, false, false, true, false, false, false, false, false, false, false, false, false])
  expect(placedWhys(ex, [1, 5])).toEqual(["That is normal on the first day after birth."])
  expect(placedWhys(ex, [1, 3])).toEqual([])
  expect(describePlacement(ex, [1, 5, 6])).toBe("tapped: 88/50, 37.2 ✗, °C ✗; not found: 124, cold and dizzy")
  expect(toggledUnit([3, 1], 9)).toEqual([1, 3, 9])
  expect(toggledUnit([1, 3, 9], 3)).toEqual([1, 9])
})

test("mark groups punctuation with the word it touches", async () => {
  const ex = await compiled(caseNote)
  expect(markGroups(ex.lines[0]).map(group => group.map(piece => piece.text).join("|"))).toEqual(["BP", "88/50|,", "pulse", "124|,", "temperature", "37.2", "°C|."])
  expect(markGroups(ex.lines[1]).at(2).map(piece => piece.unit)).toEqual([9, undefined])
})

test("mark by line names the line that was tapped", async () => {
  const ex = await compiled(`mark {\n  ask "Tap the line where the working goes wrong."\n  by: line\n  > $2x + 3 = 11$\n  > [[$2x = 14$]]\n  > $x = 7$\n  skill: "Solving linear equations"\n}`)
  expect(placedRight(ex, [1])).toBe(true)
  expect(describePlacement(ex, [2])).toBe("line 3: $x = 7$ ✗")
})

async function withScene(text: string) {
  const at = text.search(/^(table|hotspot|moves|place)\b/m)
  const result: any = await compileExercise(text.slice(at), false, at > 0 ? text.slice(0, at).trim() : undefined)
  if ("error" in result) throw new Error(result.error)
  return result
}

test("a word table fills cells from the bank and mixes with number blanks", async () => {
  const { exercise: ex } = await withScene(`table {
  ask "Tell engorgement from mastitis."
  header: ["", "Engorgement", "Mastitis"]
  bank: ["Day 3-4", "Week 2-3", "Both breasts", "One breast", "Only at night"]
  row: "When", blank("Day 3-4"), blank("Week 2-3")
  row: "Where", blank("Both breasts"), blank("One breast") { wrong "Only at night" "Mastitis does not keep hours." }
  row: "Fever", "None or low", blank(38.5)
  miss "Both breasts" "Mastitis is one red area."
  skill: "Breast problems after birth"
}`)
  expect(emptyPlacement(ex)).toEqual(["", "", "", "", ""])
  expect(placementDone(ex, ["Day 3-4", "Week 2-3", "Both breasts", "One breast", ""])).toBe(false)
  expect(placedRight(ex, ["Day 3-4", "Week 2-3", "Both breasts", "One breast", "38.5"])).toBe(true)
  expect(placedRight(ex, solution(ex))).toBe(true)
  const swapped = ["Day 3-4", "Week 2-3", "One breast", "Both breasts", "38"]
  expect(misplaced(ex, swapped)).toEqual([false, false, true, true, true])
  expect(placedWhys(ex, swapped)).toEqual(["Mastitis is one red area."])
  expect(placedWhys(ex, ["Day 3-4", "Week 2-3", "Both breasts", "Only at night", "38.5"])).toEqual(["Mastitis does not keep hours."])
  expect(describePlacement(ex, swapped)).toBe("When, Engorgement: Day 3-4; When, Mastitis: Week 2-3; Where, Engorgement: One breast ✗; Where, Mastitis: Both breasts ✗; Fever, Mastitis: 38 ✗")
})

test("moves keep the wrong pick's set until the next pick and finish clean or not", async () => {
  const { exercise: ex } = await withScene(await Bun.file(new URL("./fixtures/moves.limn", import.meta.url)).text())
  expect(emptyPlacement(ex)).toEqual([[], []])
  const initial = { hr: 118, firm: false }
  expect(movesSceneSet(ex, [[1], []], initial)).toEqual({ hr: 132, firm: false })
  expect(movesSceneSet(ex, [[1, 0], []], initial)).toEqual({ hr: 110, firm: true })
  expect(movesSceneSet(ex, [[0], [1]], initial)).toEqual({ hr: 110, firm: true })
  expect(placementDone(ex, [[1, 0], [1]])).toBe(false)
  expect(placementDone(ex, [[1, 0], [0]])).toBe(true)
  expect(placedRight(ex, [[1, 0], [0]])).toBe(false)
  expect(placedRight(ex, solution(ex))).toBe(true)
  expect(wrongPicks(ex, [[1, 0], [1]])).toBe(2)
  expect(describePlacement(ex, [[1, 0], [0]])).toBe("1. Recheck vitals in 15 minutes ✗ → Massage the fundus; 2. Help her empty her bladder")
  expect(trayOrder(ex).map((order: number[]) => order.toSorted())).toEqual([[0, 1], [0, 1]])
})

test("a hotspot path is tapped in order and names each tapped box", async () => {
  const { exercise: ex, scene } = await withScene(await Bun.file(new URL("./fixtures/path.limn", import.meta.url)).text())
  const centre = (id: string) => {
    const box = scene.objects.find((o: any) => o.id === `${id}_box`)
    return [box.x + box.w / 2, box.y + box.h / 2]
  }
  const taps = [centre("pain"), centre("nost"), centre("st"), centre("cath")]
  expect(placementDone(ex, taps.slice(0, 3))).toBe(false)
  expect(placementDone(ex, taps)).toBe(true)
  expect(wrongPicks(ex, taps)).toBe(1)
  expect(placedRight(ex, taps)).toBe(false)
  expect(placedRight(ex, solution(ex))).toBe(true)
  expect(describePlacement(ex, taps, scene)).toBe("tapped: Chest pain, No ST rise ✗, ST raised, Cath lab now")
})

test("a tapped bar is named by its category", async () => {
  const { exercise: ex, scene } = await withScene(`scene plane {
  xlabel: "month"
  ylabel: "falls on the ward"
  bars falls { "Jan": 9, "Feb": 7, "Mar": 5, "Apr": 3 }
}
hotspot {
  ask "Tap the first month under 4."
  target part falls_4
  skill: "Reading a bar chart"
}`)
  expect(describePlacement(ex, [3, 2], scene)).toBe("tapped Mar ✗")
  expect(describePlacement(ex, [4, 1], scene)).toBe("tapped Apr")
})

test("place checks each spot and says which name sits where", async () => {
  const { exercise: ex } = await withScene(`scene plane {
  x: [0, 10]
  y: [0, 10]
  axes: false
  circle heart = (5, 5) { r: 3 }
}
place {
  ask "Name the parts."
  pin "Left atrium" -> (6.2, 7.1)
  pin "Right ventricle" -> (3.4, 3.0)
  decoy "Pulmonary vein"
  miss "Left atrium" -> "Right ventricle" "The atria sit on top."
  skill: "Heart chambers"
}`)
  expect(await compileExercise(`place {\n  ask "x"\n  pin "A" -> (1, 1)\n  pin "B" -> (2, 2)\n  skill: "x"\n}`, false)).toEqual({ error: "A place puts names on spots of a scene, and this one has none. Send the figure, flow or chart as scene with it." })
  expect(emptyPlacement(ex)).toEqual([null, null])
  expect(placementDone(ex, ["Left atrium", null])).toBe(false)
  expect(placedRight(ex, solution(ex))).toBe(true)
  const swapped = ["Right ventricle", "Left atrium"]
  expect(misplaced(ex, swapped)).toEqual([true, true])
  expect(placedWhys(ex, swapped)).toEqual(["The atria sit on top."])
  expect(describePlacement(ex, ["Pulmonary vein", "Right ventricle"])).toBe("Left atrium ← Pulmonary vein ✗; Right ventricle ← Right ventricle")
  expect(trayOrder(ex).toSorted()).toEqual(["Left atrium", "Pulmonary vein", "Right ventricle"])
})

test("placed names sit inside a roomy spot and beside the scene otherwise", () => {
  const frame = { w: 400, h: 300 }
  const roomy = { x: 100, y: 118, region: { x: 0, y: 100, w: 200, h: 36 } }
  const narrow = { x: 300, y: 210, region: { x: 290, y: 200, w: 20, h: 20 } }
  const left = { x: 60, y: 150 }
  const right = { x: 350, y: 40 }
  const [inBox, above, onLeft, onRight, empty] = layoutPlaced([roomy, narrow, left, right, left], [{ w: 120, h: 26 }, { w: 90, h: 26 }, { w: 80, h: 26 }, { w: 80, h: 26 }, null], frame)
  expect(inBox).toEqual({ box: { x: 40, y: 105, w: 120, h: 26 }, anchor: "center", scale: 1 })
  expect(above.leader.slice(0, 2)).toEqual([300, 200])
  expect(above.box.y + above.box.h).toBe(190)
  expect(onLeft.box.x).toBe(6)
  expect(onLeft.anchor).toBe("start")
  expect(onLeft.leader).toEqual([60, 150, 16, onLeft.box.y + 13])
  expect(onRight.box.x + onRight.box.w).toBe(394)
  expect(empty).toBeNull()
})

const boxes = `scene plane {
  x: [0, 6]
  y: [0, 2]
  param n = 0 { range: [0, 8], step: 1 }
  bool lit = false
  label at (1, 1) = "electrons \${n}"
  stepper n { step: 1 }
  toggle lit { label: "light" }
}`

test("a reach is checked on where the learner left its scene", async () => {
  const block = `reach {\n  ask "Step to five, then light it."\n  goal: { n: 5, lit: true }\n  miss { n: [6, 8] } "Too many."\n  skill: "x"\n}`
  expect(await compileExercise(block, false)).toEqual({ error: "A reach is answered by moving a scene, and this one has none. Send the scene to move as scene with it." })
  const ex = ((await compileExercise(block, false, boxes)) as any).exercise
  expect(placementDone(ex, {})).toBe(true)
  expect(placedRight(ex, { n: 5, lit: true })).toBe(true)
  expect(placedRight(ex, { n: 5.0000001, lit: true })).toBe(true)
  expect(placedRight(ex, { n: 5, lit: false })).toBe(false)
  expect(placedWhys(ex, { n: 7, lit: true })).toEqual(["Too many."])
  expect(placedWhys(ex, { n: 4, lit: true })).toEqual([])
  expect(describePlacement(ex, { n: 7, lit: true })).toBe("n = 7, lit = true ✗")
  expect(solution(ex)).toEqual({ n: 5, lit: true })
  expect(reachValues({ a: 1, "#step": 0 })).toEqual({ a: 1, step: 1 })
  expect(sceneValues({ a: 1, step: 3 })).toEqual({ a: 1, "#step": 2 })
})

test("a quiz's right choice moves around, and the same question always looks the same", async () => {
  const at = [0, 0, 0]
  for (let n = 0; n < 60; n++) {
    const block = `quiz {\n  ask "Case ${n}?"\n  * "yes"\n  - "no"\n  - "maybe"\n  skill: "x"\n}`
    const [first, second] = (await Promise.all([compileExercise(block, false), compileExercise(block, false)])) as any[]
    expect(first).toEqual(second)
    expect(first.exercise.options[first.exercise.correct].text).toBe("yes")
    at[first.exercise.correct]++
  }
  expect(Math.min(...at)).toBeGreaterThan(10)
})
