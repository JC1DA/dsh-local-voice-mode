/** Size and SHA-256 verification for pinned TinyASR assets. */
import { createHash } from 'node:crypto'
import type { AssetEntry } from './manifest.ts'

/** An asset that fails its pinned size or hash. */
export class AssetVerificationError extends Error {
  constructor(readonly reason: string) {
    super(reason)
    this.name = 'AssetVerificationError'
  }
}

/**
 * Verify one downloaded asset against its pinned size and SHA-256.
 * @param bytes - downloaded bytes.
 * @param asset - pinned manifest entry.
 */
export function verifyAssetBytes(bytes: Uint8Array, asset: AssetEntry): void {
  if (bytes.length !== asset.bytes) {
    throw new AssetVerificationError(`Asset ${asset.name} has ${bytes.length} bytes; the manifest pins ${asset.bytes}`)
  }
  const digest = createHash('sha256').update(bytes).digest('hex')
  if (digest !== asset.sha256) {
    throw new AssetVerificationError(`Asset ${asset.name} has SHA-256 ${digest}; the manifest pins ${asset.sha256}`)
  }
}

/**
 * Verify one gunzipped asset against its pinned uncompressed size.
 * @param bytes - gunzipped bytes.
 * @param asset - pinned manifest entry.
 */
export function verifyGunzippedBytes(bytes: Uint8Array, asset: AssetEntry): void {
  if (bytes.length !== asset.uncompressedBytes) {
    throw new AssetVerificationError(`Asset ${asset.name} gunzips to ${bytes.length} bytes; the manifest pins ${asset.uncompressedBytes}`)
  }
}
