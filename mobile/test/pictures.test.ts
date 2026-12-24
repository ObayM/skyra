import { expect, test } from "bun:test"
import { openDrawn, withPictures } from "../src/pictures"

const store = { pictureUrl: (name?: string) => (name === "a.png" ? "file:///pictures/1.png" : undefined) }

test("scene pictures point at the downloaded files", () => {
  const step = { messages: [{ role: "scene", scene: { objects: [{ src: "/figures/a.png" }, { src: "/a.png" }, { src: "/b.png" }, { src: "data:image/png;base64,x" }], at: null } }] }
  expect(withPictures(store, step).messages[0]!.scene.objects.map(({ src }) => src)).toEqual(["file:///pictures/1.png", "file:///pictures/1.png", "/b.png", "data:image/png;base64,x"])
})

test("a picture that isn't synced yet comes from the computer, once", async () => {
  const asked: string[] = []
  let found = 0
  const draw = openDrawn(store, async src => (asked.push(src), "data:image/png;base64,y"), () => found++)
  const message = { role: "scene", scene: { src: "/figures/b.png" } }
  expect(draw(message).scene.src).toBe("/figures/b.png")
  draw(message)
  await Bun.sleep(1)
  expect(asked).toEqual(["/b.png"])
  expect(found).toBe(1)
  expect(draw(message).scene.src).toBe("data:image/png;base64,y")
  expect(draw(message)).toBe(draw(message))
})

test("a photo in a message gets its file", () => {
  const draw = openDrawn(store, async () => null, () => {})
  const photo: object = { name: "a.png", box: [0, 0, 1, 1] }
  expect(draw({ role: "learner", text: "Photo", photo }).photo).toEqual({ ...photo, src: "file:///pictures/1.png" })
})
