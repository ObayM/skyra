import { File } from "expo-file-system"
import { ImageManipulator, SaveFormat, type ImageManipulatorContext } from "expo-image-manipulator"
import { files } from "../account"
import type { Store } from "../data/store"
import type { Shot } from "../live/shape"
import { shrunk, type Size } from "./frame"

export type Image = Size & { uri: string }
export type Taken = Image & { working: boolean }
type Cut = Size & { originX: number; originY: number }

const most = 3000

async function saved(context: ImageManipulatorContext, compress: number): Promise<Image> {
  const image = await context.renderAsync()
  const { uri, width, height } = await image.saveAsync({ format: SaveFormat.JPEG, compress })
  image.release()
  context.release()
  return { uri, width, height }
}

export const opened = (uri: string) => saved(ImageManipulator.manipulate(uri, { maxWidth: most, maxHeight: most }), 0.95)
export const turned = ({ uri }: Image) => saved(ImageManipulator.manipulate(uri).rotate(90), 0.95)
export const cropped = ({ uri }: Image, cut: Cut) => saved(ImageManipulator.manipulate(uri).crop(cut).resize(shrunk(cut)), 0.8)

export async function keep(store: Store, { uri, working }: Taken): Promise<Shot> {
  const bytes = await new File(uri).bytes()
  const sha = await files.sha256(bytes)
  return { name: store.keepPhoto({ sha, size: bytes.length, url: await files.save(`${sha}.jpg`, bytes) }), working }
}
