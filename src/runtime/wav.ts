/** Host-side validation and decoding of canonical PCM16 WAV. */

/** Accepted sample rate. */
export const WAV_SAMPLE_RATE = 16000
/** Accepted channel count. */
export const WAV_CHANNEL_COUNT = 1
/** Accepted bits per sample. */
export const WAV_BITS_PER_SAMPLE = 16
/** WAV header size in bytes. */
export const WAV_HEADER_BYTES = 44

/** One decoded WAV recording. */
export interface DecodedWav {
  /** Sample rate in Hz. */
  readonly sampleRate: number
  /** Channel count. */
  readonly channels: number
  /** Bits per sample. */
  readonly bitsPerSample: number
  /** Sample count. */
  readonly sampleCount: number
  /** Audio duration in seconds. */
  readonly audioSeconds: number
  /** Mono float32 samples. */
  readonly samples: Float32Array
}

/** A WAV that fails the canonical format or a configured limit. */
export class WavError extends Error {
  constructor(readonly reason: string) {
    super(reason)
    this.name = 'WavError'
  }
}

function readUint16(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8)
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0
}

function readText(bytes: Uint8Array, offset: number, length: number): string {
  let text = ''
  for (let index = 0; index < length; index++) text += String.fromCharCode(bytes[offset + index]!)
  return text
}

/**
 * Validate and decode one canonical PCM16 WAV recording.
 * @param bytes - complete WAV bytes.
 * @param maxDurationSeconds - recording duration above this limit fails.
 * @returns decoded samples and measured duration.
 */
export function decodeWav(bytes: Uint8Array, maxDurationSeconds: number): DecodedWav {
  if (bytes.length < WAV_HEADER_BYTES) throw new WavError('WAV is shorter than its header')
  if (readText(bytes, 0, 4) !== 'RIFF') throw new WavError('WAV does not start with RIFF')
  if (readText(bytes, 8, 4) !== 'WAVE') throw new WavError('WAV does not name WAVE')
  if (readText(bytes, 12, 4) !== 'fmt ') throw new WavError('WAV has no fmt chunk')
  if (readUint32(bytes, 16) !== 16) throw new WavError('WAV fmt chunk is not 16 bytes')
  if (readUint16(bytes, 20) !== 1) throw new WavError('WAV is not PCM')
  if (readUint16(bytes, 22) !== WAV_CHANNEL_COUNT) throw new WavError('WAV is not mono')
  if (readUint32(bytes, 24) !== WAV_SAMPLE_RATE) throw new WavError('WAV is not 16 kHz')
  if (readUint32(bytes, 28) !== WAV_SAMPLE_RATE * WAV_CHANNEL_COUNT * (WAV_BITS_PER_SAMPLE / 8)) throw new WavError('WAV byte rate is wrong')
  if (readUint16(bytes, 32) !== WAV_CHANNEL_COUNT * (WAV_BITS_PER_SAMPLE / 8)) throw new WavError('WAV block align is wrong')
  if (readUint16(bytes, 34) !== WAV_BITS_PER_SAMPLE) throw new WavError('WAV is not 16-bit')
  if (readText(bytes, 36, 4) !== 'data') throw new WavError('WAV has no data chunk')
  const dataBytes = readUint32(bytes, 40)
  if (dataBytes > bytes.length - WAV_HEADER_BYTES) throw new WavError('WAV data is shorter than its header declares')
  if (dataBytes % 2 !== 0) throw new WavError('WAV data is not a whole number of samples')
  const sampleCount = dataBytes / 2
  const audioSeconds = sampleCount / WAV_SAMPLE_RATE
  if (audioSeconds > maxDurationSeconds) throw new WavError('WAV exceeds the configured duration limit')
  const samples = new Float32Array(sampleCount)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let index = 0; index < sampleCount; index++) {
    samples[index] = view.getInt16(WAV_HEADER_BYTES + index * 2, true) / 32768
  }
  return {
    sampleRate: WAV_SAMPLE_RATE,
    channels: WAV_CHANNEL_COUNT,
    bitsPerSample: WAV_BITS_PER_SAMPLE,
    sampleCount,
    audioSeconds,
    samples,
  }
}
