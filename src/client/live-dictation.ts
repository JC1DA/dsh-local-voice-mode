import type { InputActions } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { RemoteStreamHandle } from '@deepseek-ai/dsh-typert-protocol'
import { MAX_OVERLAP_SECONDS, type VoiceCatalog, type VoiceLiveAudioChunk, type VoiceLiveTranscript } from '../shared/types.ts'
import { LIVE_CHUNK_SECONDS, SAMPLE_RATE, WAV_HEADER_BYTES, audioBase64, encodeWave } from './audio.ts'
import { findOverlap, joinSegment, mergeOverlap } from './overlap.ts'
import { DEFAULT_SILENCE_OPTIONS } from './silence.ts'

type Insertion = ReturnType<InputActions['captureInsertion']>
type LiveStream = RemoteStreamHandle<VoiceLiveTranscript, VoiceLiveAudioChunk>
type Boundary = 'limit' | 'pause' | 'stop'

const MAX_PENDING_STREAMS = 8
// Two half-second WAV frames occupy about 43 KiB of the default 256 KiB DSH inbox.
const MAX_UNCONFIRMED_CHUNKS = 2
const OVERLAP_CHUNKS = MAX_OVERLAP_SECONDS / LIVE_CHUNK_SECONDS
const QUIET_SAMPLES = SAMPLE_RATE * DEFAULT_SILENCE_OPTIONS.windowMilliseconds / 1000

function quiet(samples: Float32Array): boolean {
  if (samples.length < QUIET_SAMPLES) return false
  let energy = 0
  for (const sample of samples) energy += sample * sample
  return energy < samples.length * DEFAULT_SILENCE_OPTIONS.silenceThreshold ** 2
}

interface WaitingChunk {
  readonly wave: Uint8Array<ArrayBuffer>
  readonly endSample: number
}

/** The gateway frees space when the Host reads a frame. Progress covers silent frames too. */
class Segment {
  private readonly waiting: WaitingChunk[] = []
  private readonly unconfirmed: number[] = []
  private sampleCount = 0
  private ended = false
  boundary?: Boundary
  supportsTimings = false
  overlapSeconds = 0

  constructor(readonly stream: LiveStream, private readonly paced: boolean) {}

  send(wave: Uint8Array<ArrayBuffer>, samples: number): void {
    this.sampleCount += samples
    this.waiting.push({ wave, endSample: this.sampleCount })
    this.drain()
  }

  acknowledge(audioSeconds: number): void {
    if (!this.paced) return
    const processedSamples = Math.round(audioSeconds * SAMPLE_RATE)
    while (this.unconfirmed.length && this.unconfirmed[0]! <= processedSamples) this.unconfirmed.shift()
    this.drain()
  }

  finish(boundary: Boundary): void {
    this.boundary = boundary
    this.drain()
  }

  private drain(): void {
    if (this.ended) return
    while (this.waiting.length && this.unconfirmed.length < MAX_UNCONFIRMED_CHUNKS) {
      const chunk = this.waiting.shift()!
      this.stream.send({ audioBase64: audioBase64(chunk.wave) })
      if (this.paced) this.unconfirmed.push(chunk.endSample)
    }
    if (this.boundary && !this.waiting.length) {
      this.ended = true
      this.stream.end()
    }
  }

  get hasEnded(): boolean {
    return this.ended
  }

  dispose(): void {
    this.ended = true
    this.waiting.length = 0
    this.stream.dispose()
  }
}

/** One microphone can feed the next stream while the previous one finishes. */
export class LiveDictation {
  private readonly pending: Segment[] = []
  private current: Segment
  private readonly maxChunkSamples: number
  private audioBytes = 0
  private audioSeconds = 0
  private chunkCount = 0
  private readonly recent: Float32Array[] = []

  constructor(
    private readonly openStream: () => LiveStream,
    private readonly limits: Pick<VoiceCatalog, 'maxAudioBytes' | 'maxDurationSeconds' | 'liveChunkAcknowledgements'>,
    private readonly maxChunks: number,
  ) {
    this.maxChunkSamples = Math.min(
      LIVE_CHUNK_SECONDS * SAMPLE_RATE,
      Math.floor((limits.maxAudioBytes - WAV_HEADER_BYTES) / Int16Array.BYTES_PER_ELEMENT),
      Math.floor(limits.maxDurationSeconds * SAMPLE_RATE),
    )
    if (this.maxChunkSamples < 1) throw new Error('invalidAudio')
    this.current = new Segment(openStream(), limits.liveChunkAcknowledgements === true)
    this.pending.push(this.current)
  }

  send(samples: Float32Array): void {
    let remaining = samples
    while (remaining.length) {
      const chunk = remaining.subarray(0, this.maxChunkSamples)
      remaining = remaining.subarray(chunk.length)
      if (this.chunkCount >= this.maxChunks
        || this.audioBytes + WAV_HEADER_BYTES + chunk.length * Int16Array.BYTES_PER_ELEMENT > this.limits.maxAudioBytes
        || this.audioSeconds + chunk.length / SAMPLE_RATE > this.limits.maxDurationSeconds) {
        const context = this.contextFor(chunk)
        this.finish('limit')
        for (const frame of context) this.sendChunk(frame)
        this.current.overlapSeconds = this.audioSeconds
      }
      this.sendChunk(chunk)
      if (this.recent.length === OVERLAP_CHUNKS) this.recent.shift()
      this.recent.push(chunk)
    }
  }

  private sendChunk(chunk: Float32Array): void {
    const wave = encodeWave(chunk)
    this.current.send(wave, chunk.length)
    this.chunkCount++
    this.audioBytes += wave.length
    this.audioSeconds += chunk.length / SAMPLE_RATE
  }

  /** Leave at least half the stream for new audio. Never replay a previous replay. */
  private contextFor(next: Float32Array): Float32Array[] {
    if (!this.current.supportsTimings || this.audioSeconds < 2 * MAX_OVERLAP_SECONDS) return []
    const last = this.recent.at(-1)
    if (!last || quiet(last.subarray(-QUIET_SAMPLES)) || quiet(next.subarray(0, QUIET_SAMPLES))) return []
    return this.recent.slice()
  }

  finish(boundary: Boundary): void {
    this.recent.length = 0
    this.current.finish(boundary)
    if (boundary === 'stop') return
    if (this.pending.length >= MAX_PENDING_STREAMS) throw new Error('interrupted')
    this.current = new Segment(this.openStream(), this.limits.liveChunkAcknowledgements === true)
    this.pending.push(this.current)
    this.chunkCount = 0
    this.audioBytes = 0
    this.audioSeconds = 0
  }

  dispose(): void {
    this.recent.length = 0
    for (const segment of this.pending) segment.dispose()
    this.pending.length = 0
  }

  /** Consume in capture order. Only overlapping words can change across a limit. */
  async writeTo(
    input: InputActions,
    insertion: Insertion,
    signal: AbortSignal,
    submitOnPause: ((revision: number) => Promise<Insertion>) | undefined,
  ): Promise<void> {
    let previousText = ''
    let previousFinal: VoiceLiveTranscript | undefined
    let sentMessage = false
    while (this.pending.length > 0) {
      const segment = this.pending[0]!
      const overlap = findOverlap(previousFinal, previousText, segment.overlapSeconds)
      const result = await writeSegment(segment, input, insertion, previousText, signal, overlap)
      previousFinal = segment.boundary === 'limit' ? result.final : undefined
      signal.throwIfAborted()
      this.pending.shift()
      segment.dispose()
      insertion = result.insertion
      if (input.captureInsertion().draftRev !== insertion.draftRev) throw new Error('stale')
      if (result.text.trim()) {
        previousText = result.text
        insertion = { ...insertion, start: insertion.end }
      }
      if (segment.boundary === 'limit') continue
      if (segment.boundary === 'stop') {
        if (!previousText && !sentMessage) throw new Error('empty')
        if (previousText && submitOnPause) input.submit()
        return
      }
      if (previousText && submitOnPause) {
        insertion = await submitOnPause(insertion.draftRev)
        signal.throwIfAborted()
        previousText = ''
        sentMessage = true
      }
    }
  }
}

async function writeSegment(
  segment: Segment,
  input: InputActions,
  insertion: Insertion,
  previousText: string,
  signal: AbortSignal,
  overlap: ReturnType<typeof findOverlap>,
): Promise<{ insertion: Insertion; text: string; final: VoiceLiveTranscript }> {
  let preview = ''
  let visibleText = overlap?.text ?? ''
  if (overlap) insertion = { ...insertion, start: insertion.end - visibleText.length }
  let final: VoiceLiveTranscript | undefined
  for await (const update of segment.stream) {
    signal.throwIfAborted()
    if (final || (update.final && !segment.hasEnded)) throw new Error('interrupted')
    if (update.wordTimings) segment.supportsTimings = true
    if (update.final) final = update
    else segment.acknowledge(update.audioSeconds)
    if (input.captureInsertion().draftRev !== insertion.draftRev) throw new Error('stale')
    if (update.preview === undefined && !update.text) continue
    preview = update.preview ?? preview + update.text
    if (!update.final && update.audioSeconds <= segment.overlapSeconds && segment.overlapSeconds > 0) continue
    const nextText = overlap ? mergeOverlap(overlap, update) : joinSegment(previousText, preview)
    if (nextText === visibleText) continue
    const extendsPreview = visibleText !== '' && nextText.startsWith(visibleText)
    const span = extendsPreview ? { ...insertion, start: insertion.end } : insertion
    const replacement = extendsPreview ? nextText.slice(visibleText.length) : nextText
    if (!input.insertText(replacement, span)) throw new Error('stale')
    visibleText = nextText
    await Promise.resolve()
    signal.throwIfAborted()
    const { draftRev } = input.captureInsertion()
    insertion = { start: insertion.start, end: insertion.start + visibleText.length, draftRev }
  }
  if (!final) throw new Error('interrupted')
  return { insertion, text: visibleText, final }
}
