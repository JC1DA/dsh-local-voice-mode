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

/** TinyASR replaces the full tentative suffix on each partial and only appends commits. */
export class LiveTranscript {
  private confirmed = ''
  private preview = ''

  apply(events: readonly SessionEvent[], final: boolean): { text: string; preview: string } {
    let text = ''
    for (const event of events) {
      if (event.type === 'partial') {
        this.preview = appendWords(appendWords(this.confirmed, event.open), event.tail)
      } else if (event.type === 'commit') {
        const next = appendWords(this.confirmed, event.words)
        text += next.slice(this.confirmed.length)
        this.confirmed = next
        this.preview = next
      } else if (event.type === 'replace') {
        // Paragraph formatting covers the whole recording, including words already sent.
        this.confirmed = appendWords('', event.words)
        this.preview = this.confirmed
      }
    }
    if (final) this.preview = this.confirmed
    return { text, preview: this.preview }
  }
}
