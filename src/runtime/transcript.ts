import { MAX_OVERLAP_SECONDS, type VoiceWordTiming } from '../shared/types.ts'

/** TinyASR v10 reports word times in seconds and omits join for ordinary word boundaries. */
export interface TimedWord {
  readonly text: string
  readonly start: number
  readonly end: number
  readonly join?: boolean
}

export type SessionEvent =
  | { readonly type: 'partial'; readonly open: readonly TimedWord[]; readonly tail: readonly TimedWord[] }
  | { readonly type: 'commit' | 'replace'; readonly words: readonly TimedWord[] }
  | { readonly type: 'eou'; readonly at: number; readonly p: number }

/** Preserve TinyASR's word boundaries across chunks, including joined units and paragraph breaks. */
export function appendWords(text: string, words: readonly Pick<TimedWord, 'text' | 'join'>[]): string {
  for (const word of words) {
    if (!word.text) continue
    if (text && !word.join && !/\s$/u.test(text) && !/^\s/u.test(word.text)) text += ' '
    text += word.text
  }
  return text
}

function appendTimedWords(text: string, words: readonly TimedWord[], timings: VoiceWordTiming[]): string {
  for (const word of words) {
    text = appendWords(text, [word])
    if (!word.text.trim() || !Number.isFinite(word.start) || !Number.isFinite(word.end)) continue
    timings.push({
      startSeconds: word.start, endSeconds: word.end,
      startOffset: text.length - word.text.length, endOffset: text.length,
    })
  }
  return text
}

/** TinyASR replaces the full tentative suffix on each partial and only appends commits. */
export class LiveTranscript {
  private confirmed = ''
  private preview = ''
  private readonly confirmedTimings: VoiceWordTiming[] = []
  private previewTimings = this.confirmedTimings

  /** Only the edges can overlap. Keep the middle of long streams off the wire. */
  edgeTimings(final: boolean): readonly VoiceWordTiming[] {
    const lastEnd = this.previewTimings.at(-1)?.endSeconds ?? 0
    return this.previewTimings.filter(word => word.startSeconds < MAX_OVERLAP_SECONDS
      || (final && word.endSeconds > lastEnd - MAX_OVERLAP_SECONDS))
  }

  apply(events: readonly SessionEvent[], final: boolean): { text: string; preview: string } {
    let text = ''
    for (const event of events) {
      if (event.type === 'partial') {
        this.previewTimings = this.confirmedTimings.slice()
        this.preview = appendTimedWords(this.confirmed, [...event.open, ...event.tail], this.previewTimings)
      } else if (event.type === 'commit' || event.type === 'replace') {
        if (event.type === 'replace') {
          // Paragraph formatting covers the whole recording, including words already sent.
          this.confirmed = ''
          this.confirmedTimings.length = 0
        }
        const previousLength = this.confirmed.length
        this.confirmed = appendTimedWords(this.confirmed, event.words, this.confirmedTimings)
        if (event.type === 'commit') text += this.confirmed.slice(previousLength)
        this.preview = this.confirmed
        this.previewTimings = this.confirmedTimings
      }
    }
    if (final) {
      this.preview = this.confirmed
      this.previewTimings = this.confirmedTimings
    }
    return { text, preview: this.preview }
  }
}
