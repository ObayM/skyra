import { Directory, File, Paths } from "expo-file-system"
import type { Shelf } from "./updates"

const folder = new Directory(Paths.document, "update")
const fileOf = (sha256: string) => new File(folder, `${sha256}.apk`)

export const shelf: Shelf = {
  has: sha256 => fileOf(sha256).exists,

  async download(sha256, url, headers) {
    folder.create({ intermediates: true, idempotent: true })
    const part = new File(folder, "part")
    await File.downloadFileAsync(url, part, { headers, idempotent: true })
    if ((await part.digest("SHA-256")) !== sha256) {
      part.delete()
      return false
    }
    part.rename(`${sha256}.apk`)
    return true
  },

  install: sha256 => fileOf(sha256).preview({ mimeType: "application/vnd.android.package-archive" }),

  clear(except) {
    if (!folder.exists) return
    for (const file of folder.list()) if (file.name !== `${except}.apk`) file.delete()
  },
}
