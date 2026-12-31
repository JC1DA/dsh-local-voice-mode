/** Pinned asset verification rejects wrong sizes and wrong hashes. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { assetUrl, DOWNLOAD_ASSETS, MODEL_ORIGIN, PACK_ASSETS, SHARED_ASSETS, WASM_ASSET } from '../src/runtime/manifest.ts'
import { AssetVerificationError, verifyAssetBytes, verifyGunzippedBytes } from '../src/runtime/verify.ts'

const wasmPath = fileURLToPath(new URL('../runtime/tinyasr.wasm', import.meta.url))
const wasmBytes = new Uint8Array(readFileSync(wasmPath))

describe('manifest', () => {
  it('pins 37 packs, 3 shared assets, and the shipped WASM', () => {
    expect(Object.keys(PACK_ASSETS).length).toBe(37)
    expect(SHARED_ASSETS.length).toBe(3)
    expect(WASM_ASSET.name).toBe('tinyasr.wasm')
    expect(DOWNLOAD_ASSETS.length).toBe(40)
  })

  it('verifies the shipped WASM against its pinned size and hash', () => {
    expect(() => verifyAssetBytes(wasmBytes, WASM_ASSET)).not.toThrow()
    expect(() => verifyAssetBytes(wasmBytes.subarray(0, wasmBytes.length - 1), WASM_ASSET)).toThrow(AssetVerificationError)
  })

  it('rejects a wrong size before hashing', () => {
    const asset = SHARED_ASSETS[0]!
    expect(() => verifyAssetBytes(new Uint8Array(asset.bytes + 1), asset)).toThrow(/has .* bytes; the manifest pins/)
  })

  it('rejects a wrong hash with the right size', () => {
    const asset = SHARED_ASSETS[0]!
    const bytes = new Uint8Array(asset.bytes)
    expect(() => verifyAssetBytes(bytes, asset)).toThrow(/SHA-256/)
  })

  it('verifies gunzipped sizes', () => {
    const asset = SHARED_ASSETS[0]!
    expect(() => verifyGunzippedBytes(new Uint8Array(asset.uncompressedBytes), asset)).not.toThrow()
    expect(() => verifyGunzippedBytes(new Uint8Array(asset.uncompressedBytes - 1), asset)).toThrow(AssetVerificationError)
  })

  it('builds one download URL per asset at the pinned origin', () => {
    const asset = PACK_ASSETS['en-ru-uk']!
    expect(assetUrl(MODEL_ORIGIN, asset)).toBe('https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-ru-uk.tzf.gz')
  })
})
