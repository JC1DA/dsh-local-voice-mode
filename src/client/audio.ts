/** Browser-owned microphone capture, native resampling, and PCM16 WAV encoding. */

/** Sample rate the Host accepts. */
export const SAMPLE_RATE = 16000
/** Channel count the Host accepts. */
export const CHANNEL_COUNT = 1
/** Bits per sample the Host accepts. */
export const BITS_PER_SAMPLE = 16
/** WAV header size in bytes. */
export const WAV_HEADER_BYTES = 44
/** Maximum duration per stream under the default Host configuration. */
export const DEFAULT_MAX_DURATION_SECONDS = 120
/** Target duration of one live audio chunk. */
export const LIVE_CHUNK_SECONDS = 0.5
/** Browser audio callback buffer size. */
const AUDIO_PROCESSOR_BUFFER_SIZE = 4096

/** Capture failure whose message the caller localizes. */
export class RecordingError extends Error {
  constructor(readonly kind: 'unavailable' | 'permission' | 'empty' | 'cancelled' | 'interrupted' | 'deviceMissing') {
    super(kind)
    this.name = 'RecordingError'
  }
}

/**
 * Encode mono floating-point samples as the canonical PCM16 WAV accepted by the Host.
 * @param samples - 16 kHz mono samples.
 * @returns complete little-endian WAV bytes.
 */
export function encodeWave(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(WAV_HEADER_BYTES + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const writeText = (offset: number, value: string): void => {
    for (let index = 0; index < value.length; index++) bytes[offset + index] = value.charCodeAt(index)
  }
  writeText(0, 'RIFF')
  view.setUint32(4, bytes.length - 8, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, CHANNEL_COUNT, true)
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE * CHANNEL_COUNT * (BITS_PER_SAMPLE / 8), true)
  view.setUint16(32, CHANNEL_COUNT * (BITS_PER_SAMPLE / 8), true)
  view.setUint16(34, BITS_PER_SAMPLE, true)
  writeText(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (const [index, sample] of samples.entries()) {
    const clamped = Math.max(-1, Math.min(1, sample))
    view.setInt16(WAV_HEADER_BYTES + index * 2, Math.round(clamped * (clamped < 0 ? 32768 : 32767)), true)
  }
  return bytes
}

/**
 * Encode the binary recording for the JSON Remote carrier.
 * @param bytes - complete recording.
 * @returns base64 with no data URL prefix.
 */
export function audioBase64(bytes: Uint8Array): string {
  let text = ''
  for (let index = 0; index < bytes.length; index += 8192) text += String.fromCharCode(...bytes.subarray(index, index + 8192))
  return btoa(text)
}

/** Resample one mono PCM frame for the Host's fixed sample rate. */
export function resamplePcm(samples: Float32Array, sourceSampleRate: number, targetSampleRate = SAMPLE_RATE): Float32Array {
  if (samples.length === 0) return new Float32Array()
  if (sourceSampleRate === targetSampleRate) return samples.slice()
  const targetLength = Math.max(1, Math.round(samples.length * targetSampleRate / sourceSampleRate))
  const result = new Float32Array(targetLength)
  const sourceStep = sourceSampleRate / targetSampleRate
  for (let targetIndex = 0; targetIndex < targetLength; targetIndex++) {
    const sourcePosition = targetIndex * sourceStep
    const leftIndex = Math.min(samples.length - 1, Math.floor(sourcePosition))
    const rightIndex = Math.min(samples.length - 1, leftIndex + 1)
    const fraction = sourcePosition - leftIndex
    result[targetIndex] = samples[leftIndex]! + (samples[rightIndex]! - samples[leftIndex]!) * fraction
  }
  return result
}

/** Split native-rate audio into short canonical-rate frames. */
class LivePcmChunker {
  private pending = new Float32Array()
  private readonly nativeChunkSamples: number

  constructor(
    private readonly nativeSampleRate: number,
    private readonly onChunk: (samples: Float32Array) => void,
  ) {
    this.nativeChunkSamples = Math.max(1, Math.round(nativeSampleRate * LIVE_CHUNK_SECONDS))
  }

  append(samples: Float32Array): void {
    const combined = new Float32Array(this.pending.length + samples.length)
    combined.set(this.pending)
    combined.set(samples, this.pending.length)
    this.pending = combined
    while (this.pending.length >= this.nativeChunkSamples) {
      const nativeChunk = this.pending.slice(0, this.nativeChunkSamples)
      this.pending = this.pending.slice(this.nativeChunkSamples)
      this.onChunk(resamplePcm(nativeChunk, this.nativeSampleRate))
    }
  }

  flush(): void {
    if (this.pending.length === 0) return
    const pending = this.pending
    this.pending = new Float32Array()
    this.onChunk(resamplePcm(pending, this.nativeSampleRate))
  }
}

/** One microphone acquisition, including a permission prompt that may settle after cancellation. */
export class Recording {
  private stream: MediaStream | undefined
  private recorder: MediaRecorder | undefined
  private context: AudioContext | undefined
  private analyser: AnalyserNode | undefined
  private processor: ScriptProcessorNode | undefined
  private chunks: Blob[] = []
  private readonly lifetime = new AbortController()
  private disposal: Promise<void> | undefined
  private levelTimer: ReturnType<typeof setTimeout> | undefined
  private lastLevel = 0
  private readonly onSamples: ((samples: Float32Array) => void) | undefined
  private liveChunker: LivePcmChunker | undefined

  constructor(
    private readonly onDispose: () => void,
    private readonly deviceId = '',
    private readonly onLevel: (rms: number) => void = () => {},
    onSamples?: (samples: Float32Array) => void,
  ) {
    this.onSamples = onSamples
  }

  /**
   * Acquire the selected microphone and start recording.
   * @param onError - receives device interruptions before resource release completes.
   * @returns after the recorder starts; cancelled grants release their tracks immediately.
   */
  async start(onError?: (error: RecordingError) => void): Promise<void> {
    const devices = (navigator as Partial<Navigator>).mediaDevices
    if (!devices) throw new RecordingError('unavailable')
    let stream: MediaStream
    try {
      stream = await devices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, ...(this.deviceId === '' ? {} : { deviceId: { exact: this.deviceId } }) },
        video: false,
      })
    } catch (error) {
      if (error instanceof DOMException) {
        if (error.name === 'NotAllowedError') throw new RecordingError('permission')
        if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') throw new RecordingError('deviceMissing')
      }
      throw error
    }
    if (this.lifetime.signal.aborted) {
      stream.getTracks().forEach((track) => { track.stop() })
      throw new RecordingError('cancelled')
    }
    this.stream = stream
    try {
      this.context = new AudioContext()
      this.analyser = this.context.createAnalyser()
      this.analyser.fftSize = 2048
      const source = this.context.createMediaStreamSource(stream)
      source.connect(this.analyser)
      if (this.onSamples !== undefined) {
        if (typeof this.context.createScriptProcessor !== 'function') throw new RecordingError('unavailable')
        const processor = this.context.createScriptProcessor(AUDIO_PROCESSOR_BUFFER_SIZE, 1, 1)
        const mutedOutput = this.context.createGain()
        mutedOutput.gain.value = 0
        source.connect(processor)
        processor.connect(mutedOutput)
        mutedOutput.connect(this.context.destination)
        const chunker = new LivePcmChunker(this.context.sampleRate, this.onSamples)
        processor.onaudioprocess = (event) => {
          if (this.lifetime.signal.aborted) return
          chunker.append(event.inputBuffer.getChannelData(0))
        }
        this.processor = processor
        this.liveChunker = chunker
      }
      const analyser = this.analyser
      const level = new Float32Array(analyser.fftSize)
      const measure = (): void => {
        if (this.lifetime.signal.aborted) return
        analyser.getFloatTimeDomainData(level)
        let sum = 0
        for (const value of level) sum += value * value
        this.lastLevel = Math.sqrt(sum / level.length)
        this.onLevel(this.lastLevel)
        if (this.lifetime.signal.aborted) return
        this.levelTimer = setTimeout(measure, 100)
      }
      this.levelTimer = setTimeout(measure, 100)
      if (this.onSamples === undefined) {
        if (typeof MediaRecorder === 'undefined') throw new RecordingError('unavailable')
        const recorder = new MediaRecorder(stream)
        recorder.onerror = () => onError?.(new RecordingError('interrupted'))
        recorder.ondataavailable = (event) => { if (event.data.size > 0 && !this.lifetime.signal.aborted) this.chunks.push(event.data) }
        this.recorder = recorder
        recorder.start(250)
      }
    } catch (error) {
      await this.release()
      throw error
    }
  }

  /** Latest measured RMS level. */
  amplitude(): number {
    return this.lastLevel
  }

  /**
   * Stop the recorder and decode the complete recording.
   * @param maxDurationSeconds - recording duration above this limit fails.
   * @returns 16 kHz mono float32 samples.
   */
  async stop(maxDurationSeconds: number): Promise<Float32Array> {
    const recorder = this.recorder
    if (recorder === undefined || recorder.state === 'inactive') throw new RecordingError('empty')
    const stopped = Promise.withResolvers<void>()
    recorder.onstop = () => stopped.resolve()
    recorder.stop()
    await Promise.race([stopped.promise, new Promise<void>((_resolve, reject) => { setTimeout(() => reject(new RecordingError('interrupted')), 5000) })])
    const chunks = this.chunks
    this.chunks = []
    if (chunks.length === 0 || this.lifetime.signal.aborted) throw new RecordingError('empty')
    const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
    const context = this.context
    if (context === undefined) throw new RecordingError('empty')
    const buffer = await blob.arrayBuffer()
    const decoded = await context.decodeAudioData(buffer.slice(0))
    if (decoded.numberOfChannels < 1 || decoded.length === 0) throw new RecordingError('empty')
    const durationSeconds = decoded.duration
    if (durationSeconds > maxDurationSeconds) throw new RecordingError('empty')
    const offline = new OfflineAudioContext(CHANNEL_COUNT, Math.ceil(durationSeconds * SAMPLE_RATE), SAMPLE_RATE)
    const source = offline.createBufferSource()
    source.buffer = decoded
    source.connect(offline.destination)
    source.start()
    const rendered = await offline.startRendering()
    return rendered.getChannelData(0)
  }

  /** Send the partial frame before a message boundary without stopping capture. */
  flushLive(): void {
    this.liveChunker?.flush()
  }

  /** Flush live PCM and release the microphone without decoding a complete recording. */
  async stopLive(): Promise<void> {
    if (this.onSamples === undefined || this.context === undefined || this.lifetime.signal.aborted) throw new RecordingError('empty')
    this.flushLive()
    await this.dispose()
  }

  /** Stop the microphone, clear buffers, and close the AudioContext once. */
  dispose(): Promise<void> {
    const existing = this.disposal
    if (existing !== undefined) return existing
    const closing = Promise.withResolvers<void>()
    this.disposal = closing.promise
    void this.release().then(closing.resolve, closing.reject)
    return closing.promise
  }

  private async release(): Promise<void> {
    if (this.levelTimer !== undefined) clearTimeout(this.levelTimer)
    this.levelTimer = undefined
    this.lifetime.abort(new RecordingError('cancelled'))
    if (this.recorder?.state === 'recording') this.recorder.stop()
    if (this.processor !== undefined) {
      this.processor.onaudioprocess = null
      this.processor.disconnect()
    }
    this.processor = undefined
    this.liveChunker = undefined
    this.stream?.getTracks().forEach((track) => { track.stop() })
    this.stream = undefined
    const context = this.context
    this.context = undefined
    this.analyser = undefined
    this.chunks = []
    try { if (context && context.state !== 'closed') await context.close() }
    finally { this.onDispose() }
  }
}
