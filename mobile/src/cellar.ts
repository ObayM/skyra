import { requireNativeModule } from "expo"
import { Directory, File, Paths } from "expo-file-system"
import { server } from "./account"
import type { Cellar, Reader } from "./live/books"

const folder = new Directory(Paths.cache, "books")

export const reader = requireNativeModule<Reader>("SkyraBook")

export const openCellar = (token: string): Cellar => ({
  has(sha) {
    const file = new File(folder, sha)
    return file.exists ? file.uri : null
  },
  async bring(sha) {
    folder.create({ intermediates: true, idempotent: true })
    const part = new File(folder, `${sha}.part`)
    await File.downloadFileAsync(`${server}/v1/blobs/${sha}`, part, { headers: { authorization: `Bearer ${token}` }, idempotent: true }).catch(() => {
      throw new Error("the phone could not download it")
    })
    if ((await part.digest("SHA-256")) !== sha) {
      part.delete()
      throw new Error("the download came out damaged")
    }
    part.rename(sha)
    return new File(folder, sha).uri
  },
  text: url => new File(url).text(),
  base64: url => new File(url).base64(),
})

export const clearBooks = () => void (folder.exists && folder.delete())
