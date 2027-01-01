import { PACKAGE_NAME } from '../shared/package.ts'

export const MIN_CHUNKS = 50
export const MAX_CHUNKS = 240
export const CHUNK_STEP = 10
const DEFAULT_CHUNKS = 100
export const CHUNK_LIMIT_KEY = `${PACKAGE_NAME}.maxChunks`

export function isChunkLimit(count: number): boolean {
  return count >= MIN_CHUNKS && count <= MAX_CHUNKS && (count - MIN_CHUNKS) % CHUNK_STEP === 0
}

/** Only the browser stores this preference. Restricted storage must not block recording. */
export function readChunkLimit(): number {
  try {
    const count = Number(window.localStorage.getItem(CHUNK_LIMIT_KEY))
    return isChunkLimit(count) ? count : DEFAULT_CHUNKS
  } catch {
    return DEFAULT_CHUNKS
  }
}

export function saveChunkLimit(count: number): boolean {
  try {
    window.localStorage.setItem(CHUNK_LIMIT_KEY, String(count))
    return true
  } catch {
    return false
  }
}
