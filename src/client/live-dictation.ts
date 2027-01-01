import type { InputActions } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { RemoteStreamHandle } from '@deepseek-ai/dsh-typert-protocol'
import type { VoiceCatalog, VoiceLiveAudioChunk, VoiceLiveTranscript } from '../shared/types.ts'
import { SAMPLE_RATE, WAV_HEADER_BYTES, audioBase64, encodeWave } from './audio.ts'

type Insertion = ReturnType<InputActions['captureInsertion']>
type LiveStream = RemoteStreamHandle<VoiceLiveTranscript, VoiceLiveAudioChunk>
type Boundary = 'limit' | 'pause' | 'stop'

interface Segment {
  readonly stream: LiveStream
  boundary?: Boundary
}

const MAX_PENDING_STREAMS = 8

/** One microphone can feed the next stream while the previous one finishes. */
export class LiveDictation {
  private readonly pending: Segment[] = []
  private current: Segment
  private readonly maxChunkSamples: number
  private audioBytes = 0
  private audioSeconds = 0

  constructor(
    private readonly openStream: () => LiveStream,
    private readonly limits: Pick<VoiceCatalog, 'maxAudioBytes' | 'maxDurationSeconds'>,
  ) {
    this.maxChunkSamples = Math.min(
      Math.floor((limits.maxAudioBytes - WAV_HEADER_BYTES) / Int16Array.BYTES_PER_ELEMENT),
      Math.floor(limits.maxDurationSeconds * SAMPLE_RATE),
    )
    if (this.maxChunkSamples < 1) throw new Error('invalidAudio')
    this.current = { stream: openStream() }
    this.pending.push(this.current)
  }

  send(samples: Float32Array): void {
    let remaining = samples
    while (remaining.length) {
      const chunk = remaining.subarray(0, this.maxChunkSamples)
      remaining = remaining.subarray(chunk.length)
      const wave = encodeWave(chunk)
      const seconds = chunk.length / SAMPLE_RATE
      if (this.audioBytes + wave.length > this.limits.maxAudioBytes
        || this.audioSeconds + seconds > this.limits.maxDurationSeconds) {
        this.finish('limit')
      }
      this.current.stream.send({ audioBase64: audioBase64(wave) })
      this.audioBytes += wave.length
      this.audioSeconds += seconds
    }
  }

  finish(boundary: Boundary): void {
    this.current.boundary = boundary
    this.current.stream.end()
    if (boundary === 'stop') return
    if (this.pending.length >= MAX_PENDING_STREAMS) throw new Error('interrupted')
    this.current = { stream: this.openStream() }
    this.pending.push(this.current)
    this.audioBytes = 0
    this.audioSeconds = 0
  }

  dispose(): void {
    for (const segment of this.pending) segment.stream.dispose()
    this.pending.length = 0
  }

  /** Consume results in capture order. Only the current segment can revise its text. */
  async writeTo(
    input: InputActions,
    insertion: Insertion,
    signal: AbortSignal,
    submitOnPause: ((revision: number) => Promise<Insertion>) | undefined,
  ): Promise<void> {
    let previousText = ''
    let sentMessage = false
    while (this.pending.length > 0) {
      const segment = this.pending[0]!
      const result = await writeSegment(segment, input, insertion, previousText, signal)
      signal.throwIfAborted()
      this.pending.shift()
      segment.stream.dispose()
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
): Promise<{ insertion: Insertion; text: string }> {
  let preview = ''
  let visibleText = ''
  let finished = false
  for await (const update of segment.stream) {
    signal.throwIfAborted()
    if (finished || (update.final && !segment.boundary)) throw new Error('interrupted')
    finished = update.final
    if (input.captureInsertion().draftRev !== insertion.draftRev) throw new Error('stale')
    preview = update.preview ?? preview + update.text
    const nextText = joinSegment(previousText, preview)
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
  if (!finished) throw new Error('interrupted')
  return { insertion, text: visibleText }
}

const JOINED_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u

function joinSegment(previousText: string, preview: string): string {
  if (!previousText || !preview || /\s$/u.test(previousText) || /^[\s\p{P}]/u.test(preview)) return preview
  const lastCharacter = previousText.match(/.$/u)?.[0] ?? ''
  const firstCharacter = preview.match(/^./u)?.[0] ?? ''
  if (JOINED_SCRIPT.test(lastCharacter) && JOINED_SCRIPT.test(firstCharacter)) return preview
  return ' ' + preview
}
