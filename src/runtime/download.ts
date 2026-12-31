/** Download, verify, and gunzip one pinned TinyASR asset into the model cache. */
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { createGunzip } from 'node:zlib'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { assetUrl, type AssetEntry } from './manifest.ts'
import { AssetVerificationError } from './verify.ts'

/** Stable preparation failure causes the Client can localize. */
export type PreparationFailureReason = 'cancelled' | 'timeout' | 'network' | 'http' | 'integrity' | 'storage' | 'unknown'

/** A preparation or download failure with a stable cause. */
export class PreparationError extends Error {
  constructor(readonly reason: PreparationFailureReason, message: string) {
    super(message)
    this.name = 'PreparationError'
  }
}

/** One download progress report. */
export interface DownloadProgress {
  readonly resource: string
  readonly completedBytes: number
  readonly totalBytes: number
}

function classify(error: unknown): PreparationFailureReason {
  if (error instanceof PreparationError) return error.reason
  if (error instanceof AssetVerificationError) return 'integrity'
  if (error instanceof Error) {
    if (error.name === 'AbortError') return 'cancelled'
    if (error.name === 'TimeoutError') return 'timeout'
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOSPC' || code === 'EACCES' || code === 'EDQUOT') return 'storage'
    if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'network'
  }
  return 'unknown'
}

/**
 * Download one asset, verify its compressed size and SHA-256, gunzip it, and verify the gunzipped size.
 * @param origin - model download origin.
 * @param asset - pinned manifest entry.
 * @param cachePath - final gunzipped file path.
 * @param signal - cancellation signal.
 * @param onProgress - optional progress reporter.
 * @returns the final cache path.
 */
export async function downloadAsset(
  origin: string,
  asset: AssetEntry,
  cachePath: string,
  signal: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<string> {
  if (signal.aborted) throw new PreparationError('cancelled', `Download of ${asset.name} was cancelled`)
  try {
    const info = await stat(cachePath)
    if (info.size === asset.uncompressedBytes) return cachePath
  } catch {}
  await mkdir(dirname(cachePath), { recursive: true })
  const tempPath = `${cachePath}.download`
  const gunzipPath = `${cachePath}.gunzip`
  const response = await fetch(assetUrl(origin, asset), { signal })
  if (!response.ok) throw new PreparationError('http', `HTTP ${response.status} for ${asset.name}`)
  if (response.body === null) throw new PreparationError('network', `No response body for ${asset.name}`)
  const hash = createHash('sha256')
  let completedBytes = 0
  const hasher = new Transform({
    transform(chunk, _encoding, callback) {
      hash.update(chunk)
      completedBytes += chunk.length
      onProgress?.({ resource: asset.name, completedBytes, totalBytes: asset.bytes })
      callback(null, chunk)
    },
  })
  try {
    await pipeline(Readable.from(response.body as unknown as AsyncIterable<Uint8Array>), hasher, createWriteStream(tempPath))
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => {})
    throw new PreparationError(classify(error), `Download of ${asset.name} failed: ${error instanceof Error ? error.message : String(error)}`)
  }
  const digest = hash.digest('hex')
  if (completedBytes !== asset.bytes) {
    await rm(tempPath, { force: true }).catch(() => {})
    throw new AssetVerificationError(`Asset ${asset.name} has ${completedBytes} bytes; the manifest pins ${asset.bytes}`)
  }
  if (digest !== asset.sha256) {
    await rm(tempPath, { force: true }).catch(() => {})
    throw new AssetVerificationError(`Asset ${asset.name} has SHA-256 ${digest}; the manifest pins ${asset.sha256}`)
  }
  try {
    await pipeline(createReadStream(tempPath), createGunzip(), createWriteStream(gunzipPath))
    const info = await stat(gunzipPath)
    if (info.size !== asset.uncompressedBytes) {
      throw new AssetVerificationError(`Asset ${asset.name} gunzips to ${info.size} bytes; the manifest pins ${asset.uncompressedBytes}`)
    }
    await rename(gunzipPath, cachePath)
  } catch (error) {
    await rm(gunzipPath, { force: true }).catch(() => {})
    throw new PreparationError(classify(error), `Gunzip of ${asset.name} failed: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    await rm(tempPath, { force: true }).catch(() => {})
  }
  return cachePath
}
