import type { VoiceLiveTranscript, VoiceWordTiming } from '../shared/types.ts'

const TIMING_TOLERANCE_SECONDS = 0.2

interface Overlap {
  readonly text: string
  readonly words: readonly VoiceWordTiming[]
  readonly seconds: number
}

/** Reopen only the suffix covered by replayed audio, with times relative to the new stream. */
export function findOverlap(previous: VoiceLiveTranscript | undefined, visible: string, seconds: number): Overlap | undefined {
  if (!seconds || !previous?.preview || !previous.wordTimings) return
  const startSeconds = previous.audioSeconds - seconds
  const words = previous.wordTimings.filter(word => word.endSeconds > startSeconds)
  const first = words[0]
  if (!first) return
  const text = previous.preview.slice(first.startOffset)
  if (!visible.endsWith(text)) return
  return {
    text, seconds,
    words: words.map(word => ({
      startSeconds: word.startSeconds - startSeconds,
      endSeconds: word.endSeconds - startSeconds,
      startOffset: word.startOffset - first.startOffset,
      endOffset: word.endOffset - first.startOffset,
    })),
  }
}

function wordKey(text: string, word: VoiceWordTiming): string {
  return text.slice(word.startOffset, word.endOffset).normalize().toLowerCase().replace(/\p{P}/gu, '')
}

/** Align on a shared word near the middle. A later repetition belongs to new speech. */
export function mergeOverlap(previous: Overlap, update: VoiceLiveTranscript): string {
  const preview = update.preview
  if (!preview) return previous.text
  const words = update.wordTimings?.filter(word => word.startSeconds < previous.seconds) ?? []
  const middle = previous.seconds / 2
  let bestDistance = Infinity
  let aligned: string | undefined
  for (const current of words) {
    const key = wordKey(preview, current)
    if (!key) continue
    for (const prior of previous.words) {
      const drift = Math.abs(current.startSeconds - prior.startSeconds)
      if (drift > TIMING_TOLERANCE_SECONDS || wordKey(previous.text, prior) !== key) continue
      const distance = Math.abs(current.startSeconds - middle) + drift
      if (distance >= bestDistance) continue
      bestDistance = distance
      aligned = previous.text.slice(0, prior.startOffset) + preview.slice(current.startOffset)
    }
  }
  if (aligned !== undefined) return aligned

  // A clipped word can have a different spelling in each stream. Prefer the complete one.
  const next = words.find(word => word.endSeconds >= middle) ?? words.at(-1)
  if (!next) return previous.text + joinSegment(previous.text, preview)
  const prior = previous.words.find(word => word.endSeconds > next.startSeconds && word.startSeconds >= next.startSeconds - TIMING_TOLERANCE_SECONDS)
  const prefix = prior ? previous.text.slice(0, prior.startOffset) : previous.text
  return prefix + joinSegment(prefix, preview.slice(next.startOffset))
}

const JOINED_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u

export function joinSegment(previousText: string, preview: string): string {
  if (!previousText || !preview || /\s$/u.test(previousText) || /^[\s\p{P}]/u.test(preview)) return preview
  const lastCharacter = previousText.match(/.$/u)?.[0] ?? ''
  const firstCharacter = preview.match(/^./u)?.[0] ?? ''
  if (JOINED_SCRIPT.test(lastCharacter) && JOINED_SCRIPT.test(firstCharacter)) return preview
  return ' ' + preview
}
