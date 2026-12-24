import { expect, test } from "bun:test"
import { withPictures } from "../src/pictures"

const store = { pictureUrl: (name?: string) => (name === "a.png" ? "file:///pictures/1.png" : undefined) }

test("scene pictures point at the downloaded files", () => {
  const step = { messages: [{ role: "scene", scene: { objects: [{ src: "/figures/a.png" }, { src: "/a.png" }, { src: "/b.png" }, { src: "data:image/png;base64,x" }], at: null } }] }
  expect(withPictures(store, step).messages[0]!.scene.objects.map(({ src }) => src)).toEqual(["file:///pictures/1.png", "file:///pictures/1.png", "/b.png", "data:image/png;base64,x"])
})
