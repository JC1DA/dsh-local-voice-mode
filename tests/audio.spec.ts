/** Browser recording bytes conform to the Host's fixed PCM format. */
import { describe, expect, it } from 'vitest'
import { audioBase64, encodeWave, resamplePcm, SAMPLE_RATE, WAV_HEADER_BYTES } from '../src/client/audio.ts'

describe('encodeWave', () => {
  it('writes the canonical RIFF header and little-endian PCM16 samples', () => {
    const bytes = encodeWave(new Float32Array([-2, -0.5, 0, 0.5, 2]))
    const view = new DataView(bytes.buffer)
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('RIFF')
    expect(view.getUint32(4, true)).toBe(bytes.length - 8)
    expect(new TextDecoder().decode(bytes.slice(8, 12))).toBe('WAVE')
    expect(new TextDecoder().decode(bytes.slice(12, 16))).toBe('fmt ')
    expect(view.getUint32(16, true)).toBe(16)
    expect(view.getUint16(20, true)).toBe(1)
    expect(view.getUint16(22, true)).toBe(1)
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE)
    expect(view.getUint32(28, true)).toBe(SAMPLE_RATE * 2)
    expect(view.getUint16(32, true)).toBe(2)
    expect(view.getUint16(34, true)).toBe(16)
    expect(new TextDecoder().decode(bytes.slice(36, 40))).toBe('data')
    expect(view.getUint32(40, true)).toBe(10)
    expect(bytes.length).toBe(WAV_HEADER_BYTES + 10)
    expect([0, 1, 2, 3, 4].map((index) => view.getInt16(WAV_HEADER_BYTES + index * 2, true))).toEqual([-32768, -16384, 0, 16384, 32767])
  })

  it('encodes base64 across chunk boundaries', () => {
    const bytes = encodeWave(new Float32Array(17000))
    expect(Buffer.from(audioBase64(bytes), 'base64')).toEqual(Buffer.from(bytes))
  })

  it('resamples native-rate mono audio to the Host sample rate', () => {
    const samples = resamplePcm(new Float32Array([0, 1]), 8000)
    expect(Array.from(samples)).toEqual([0, 0.5, 1, 1])
  })
})
