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

  it('pins the current TinyASR language identification asset served by Hugging Face', () => {
    expect(SHARED_ASSETS[1]).toMatchObject({
      name: 'tinylid.bin',
      bytes: 3877996,
      sha256: '40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876',
      uncompressedBytes: 4443098,
    })
  })

  it('pins the current TinyASR paragraph asset served by Hugging Face', () => {
    expect(SHARED_ASSETS[2]).toMatchObject({
      name: 'tinypar.tpar',
      bytes: 714826,
      sha256: 'cc84c450dd4e4fd84932e09f1e4154cced22ce2026a2e949d26ceeca072a4d50',
      uncompressedBytes: 809036,
    })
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
