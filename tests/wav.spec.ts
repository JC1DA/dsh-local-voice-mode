/** The Host accepts only canonical 16 kHz mono PCM16 WAV and rejects malformed input. */
import { describe, expect, it } from 'vitest'
import { encodeWave } from '../src/client/audio.ts'
import { decodeWav, WavError } from '../src/runtime/wav.ts'

function validBytes(): Uint8Array {
  return encodeWave(new Float32Array([0.5, -0.5, 0, 0.25]))
}

describe('decodeWav', () => {
  it('decodes a canonical recording and measures its duration', () => {
    const decoded = decodeWav(validBytes(), 120)
    expect(decoded.sampleRate).toBe(16000)
    expect(decoded.channels).toBe(1)
    expect(decoded.bitsPerSample).toBe(16)
    expect(decoded.sampleCount).toBe(4)
    expect(decoded.audioSeconds).toBeCloseTo(4 / 16000, 10)
    expect(Array.from(decoded.samples)).toEqual([0.5, -0.5, 0, 0.25])
  })

  it('rejects input shorter than the header', () => {
    expect(() => decodeWav(new Uint8Array(43), 120)).toThrow(WavError)
  })

  it.each([
    ['RIFF', 0, 'WAVE'],
    ['WAVE', 8, 'XXXX'],
    ['fmt ', 12, 'XXXX'],
    ['data', 36, 'XXXX'],
  ])('rejects a wrong marker', (_marker, offset, replacement) => {
    const bytes = validBytes()
    for (let index = 0; index < replacement.length; index++) bytes[offset + index] = replacement.charCodeAt(index)
    expect(() => decodeWav(bytes, 120)).toThrow(WavError)
  })

  it('rejects a non-PCM, stereo, 8 kHz, or 8-bit WAV', () => {
    const cases: Array<[number, number, number]> = [[20, 3, 0], [22, 2, 0], [24, 8000, 4], [34, 8, 2]]
    for (const [offset, value, width] of cases) {
      const bytes = validBytes()
      const view = new DataView(bytes.buffer)
      if (width === 2) view.setUint16(offset, value, true)
      else view.setUint32(offset, value, true)
      expect(() => decodeWav(bytes, 120)).toThrow(WavError)
    }
  })

  it('rejects a data chunk longer than the file', () => {
    const bytes = validBytes()
    new DataView(bytes.buffer).setUint32(40, bytes.length, true)
    expect(() => decodeWav(bytes, 120)).toThrow(WavError)
  })

  it('rejects an odd data length', () => {
    const original = encodeWave(new Float32Array(3))
    const bytes = new Uint8Array(original.length + 1)
    bytes.set(original)
    new DataView(bytes.buffer).setUint32(40, 7, true)
    expect(() => decodeWav(bytes, 120)).toThrow(WavError)
  })

  it('rejects a recording above the configured duration limit', () => {
    const bytes = encodeWave(new Float32Array(16000 * 3))
    expect(() => decodeWav(bytes, 2)).toThrow(WavError)
    expect(() => decodeWav(bytes, 3)).not.toThrow()
  })
})
