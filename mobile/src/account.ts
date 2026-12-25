import * as Crypto from "expo-crypto"
import * as SecureStore from "expo-secure-store"
import { fetch as expoFetch } from "expo/fetch"
import { Directory, File, Paths } from "expo-file-system"
import { hmac } from "@noble/hashes/hmac.js"
import { sha256 } from "@noble/hashes/sha2.js"
import nacl from "tweetnacl"
import type { Shelf } from "../../helper/src/courses.ts"
import type { Crypto as PairCrypto, Paired } from "./data/pair"
import type { Files } from "./data/sync"
import type { Vault } from "./live/key"

export const server = process.env.EXPO_PUBLIC_SKYRA_SERVER || "https://skyra.obayy.dev"

export const coursesOrigin = process.env.EXPO_PUBLIC_SKYRA_COURSES || "https://en.skyra.obayy.dev"

export type Account = { token: string; email: string; device: string; host: string; hostKey: string; publicKey: string; secretKey: string }

export const fetch = expoFetch as unknown as typeof globalThis.fetch

const key = "account"
const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("")

nacl.setPRNG((target, length) => target.set(Crypto.getRandomBytes(length)))

export const pairCrypto: PairCrypto = {
  keyPair: () => nacl.box.keyPair(),
  hmacSha256: async (secret, message) => hmac(sha256, secret, message),
}

const courseFile = new File(Paths.document, "courses.json")

export const courseShelf: Shelf = {
  read: () => (courseFile.exists ? courseFile.textSync() : null),
  write: text => courseFile.write(text),
}

export const files: Files = {
  async sha256(bytes) {
    return hex(new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>)))
  },
  async save(name, bytes) {
    const folder = new Directory(Paths.document, "pictures")
    folder.create({ intermediates: true, idempotent: true })
    const file = new File(folder, name)
    await file.write(bytes)
    return file.uri
  },
  read: url => new File(url).bytes(),
}

export const readBase64 = (url: string) => new File(url).base64Sync()

export function savedAccount(): Account | null {
  const saved = SecureStore.getItem(key)
  return saved ? JSON.parse(saved) : null
}

export function keepAccount({ hostKey, publicKey, secretKey, ...rest }: Paired): Account {
  const account = { ...rest, hostKey: hex(hostKey), publicKey: hex(publicKey), secretKey: hex(secretKey) }
  SecureStore.setItem(key, JSON.stringify(account))
  return account
}

export async function forgetAccount() {
  for (const name of [key, "key", "mathly", "mathlyAsked"]) await SecureStore.deleteItemAsync(name)
}

export const vault: Vault = {
  read: name => SecureStore.getItem(name),
  write: (name, value) => void (value === null ? SecureStore.deleteItemAsync(name) : SecureStore.setItem(name, value)),
}
