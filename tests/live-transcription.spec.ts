/** The live Remote contract carries canonical audio chunks and ordered text pieces. */
import { describe, expect, it } from 'vitest'
import { LiveTranscript, appendWords, type TimedWord } from '../src/runtime/transcript.ts'
import { name } from '../src/index.ts'
import { TYPERT } from '../src/typert.host.ts'
import { METHODS, hostInvocation } from '../src/typert.methods.ts'
import { TYPERT_REMOTE } from '../src/typert.remote-client.ts'
import { voiceLiveAudioChunkStrictSchema, voiceLiveTranscriptSchema, voiceLiveTranscriptStrictSchema } from '../src/typert.schemas.ts'

describe('live transcription Remote contract', () => {
  it('registers the same voice methods under the new package on the Host and Client', () => {
    expect(name).toBe('dsh-local-voice-mode')
    expect(TYPERT.package).toBe(name)
    expect(TYPERT_REMOTE.package).toBe(name)
    const expected = Object.keys(METHODS).map(endpoint => ({
      id: `${name}#${endpoint}`,
      service: 'voiceMode',
      namespace: 'voice',
      method: endpoint.split('/')[1],
    }))
    expect(TYPERT.invocations).toMatchObject(expected)
    expect(TYPERT_REMOTE.descriptors).toMatchObject(expected)
  })

  it('publishes one stream with a typed audio uplink', () => {
    const method = METHODS['voice/transcribeLive']
    const descriptor = hostInvocation('voice/transcribeLive', method)
    expect(method.mode).toBe('stream')
    expect(method.parameters).toHaveLength(1)
    expect(descriptor.uplink?.codec).toMatchObject({ typeSymbol: 'dsh-local-voice-mode#VoiceLiveAudioChunk' })
    expect(descriptor.result).toMatchObject({ typeSymbol: 'dsh-local-voice-mode#VoiceLiveTranscript' })
  })

  it('accepts canonical chunk and result shapes', () => {
    expect(voiceLiveAudioChunkStrictSchema.parse({ audioBase64: 'UklGRg==' })).toEqual({ audioBase64: 'UklGRg==' })
    expect(voiceLiveTranscriptStrictSchema.parse({
      text: 'hello',
      final: false,
      audioSeconds: 0.5,
      language: 'en',
    })).toEqual({ text: 'hello', final: false, audioSeconds: 0.5, language: 'en' })
  })

  it('carries a complete preview through both codecs, including an empty correction', () => {
    for (const preview of ['Blue card', '']) {
      const update = { text: '', preview, final: false, audioSeconds: 1, language: 'en' }
      expect(voiceLiveTranscriptSchema.parse(update)).toEqual(update)
      expect(voiceLiveTranscriptStrictSchema.parse(update)).toEqual(update)
    }
  })

  it('carries optional word times and rejects negative text offsets', () => {
    const word = { startOffset: 0, endOffset: 4, startSeconds: 0.3, endSeconds: 0.7 }
    const update = { text: '', preview: 'Blue', final: false, audioSeconds: 1, language: 'en', wordTimings: [word] }
    for (const schema of [voiceLiveTranscriptSchema, voiceLiveTranscriptStrictSchema]) {
      expect(schema.parse(update)).toEqual(update)
      expect(schema.safeParse({ ...update, wordTimings: [{ ...word, startOffset: -1 }] }).success).toBe(false)
    }
  })

  it('rejects undeclared live fields', () => {
    expect(() => voiceLiveAudioChunkStrictSchema.parse({ audioBase64: 'UklGRg==', language: 'en' })).toThrow()
    expect(() => voiceLiveTranscriptStrictSchema.parse({
      text: 'hello',
      final: true,
      audioSeconds: 0.5,
      language: 'en',
      extra: true,
    })).toThrow()
  })
})

function words(...texts: string[]): TimedWord[] {
  return texts.map((text, index) => ({ text, start: index, end: index + 1 }))
}

describe('TinyASR word spacing', () => {
  it('separates words across file batches without adding spaces around breaks or joined units', () => {
    const first = appendWords('', words('Red,', 'green', 'and'))
    const second = appendWords(first, words('blue.', '\n\n', 'New', 'line.'))
    expect(second).toBe('Red, green and blue.\n\nNew line.')
    expect(appendWords('你', [{ text: '好', join: true }, { text: '！', join: true }])).toBe('你好！')
    expect(appendWords('One ', [{ text: 'two' }, { text: ' three' }])).toBe('One two three')
  })
})

describe('TinyASR live updates', () => {
  it('maps edge words to UTF-16 offsets after partial corrections, commits and paragraph formatting', () => {
    const transcript = new LiveTranscript()
    transcript.apply([{ type: 'partial', open: [], tail: words('Wrong') }], false)
    transcript.apply([{ type: 'commit', words: words('A😀') }], false)
    transcript.apply([{ type: 'partial', open: [{ text: '好', start: 1, end: 2, join: true }], tail: [] }], false)
    expect(transcript.edgeTimings(false)).toEqual([
      { startOffset: 0, endOffset: 3, startSeconds: 0, endSeconds: 1 },
      { startOffset: 3, endOffset: 4, startSeconds: 1, endSeconds: 2 },
    ])
    const final = transcript.apply([{ type: 'replace', words: words('A😀', 'B', 'C', '\n\n', 'Một', 'hai') }], true)
    const edgeWords = transcript.edgeTimings(true).map(word => final.preview.slice(word.startOffset, word.endOffset))
    expect(edgeWords).toEqual(['A😀', 'B', 'Một', 'hai'])
  })

  it('replaces the open words and tail and emits only the new confirmed text', () => {
    const transcript = new LiveTranscript()
    const partial = { type: 'partial', open: words('Blue'), tail: words('car') } as const
    expect(transcript.apply([partial], false)).toEqual({ text: '', preview: 'Blue car' })
    expect(transcript.apply([partial, partial], false)).toEqual({ text: '', preview: 'Blue car' })
    expect(transcript.apply([{ type: 'partial', open: words('A', 'blue'), tail: words('card.') }], false))
      .toEqual({ text: '', preview: 'A blue card.' })
    expect(transcript.apply([
      { type: 'commit', words: words('A', 'blue', 'card.') },
      { type: 'partial', open: words('Very'), tail: words('very', 'bright') },
    ], false)).toEqual({ text: 'A blue card.', preview: 'A blue card. Very very bright' })
    expect(transcript.apply([{ type: 'commit', words: words('Very', 'very', 'bright!') }], true))
      .toEqual({ text: ' Very very bright!', preview: 'A blue card. Very very bright!' })
  })

  it('keeps joined characters together between confirmed words, open words and the tail', () => {
    const transcript = new LiveTranscript()
    const joined = (text: string) => [{ text, start: 1, end: 2, join: true }]
    expect(transcript.apply([
      { type: 'commit', words: words('你') },
      { type: 'partial', open: joined('好'), tail: joined('。') },
    ], false)).toEqual({ text: '你', preview: '你好。' })
    expect(transcript.apply([{ type: 'commit', words: [...joined('好'), ...joined('。')] }], true))
      .toEqual({ text: '好。', preview: '你好。' })
  })

  it('keeps a partial through metadata or silence and drops an unconfirmed tail on finish', () => {
    const transcript = new LiveTranscript()
    transcript.apply([{ type: 'partial', open: [], tail: words('Uncertain') }], false)
    expect(transcript.apply([], false).preview).toBe('Uncertain')
    expect(transcript.apply([{ type: 'eou', at: 1, p: 0.1 }], false).preview).toBe('Uncertain')
    expect(transcript.apply([], true)).toEqual({ text: '', preview: '' })
  })

  it('applies final paragraph formatting once without repeating confirmed speech', () => {
    const transcript = new LiveTranscript()
    transcript.apply([{ type: 'commit', words: words('First.') }], false)
    expect(transcript.apply([
      { type: 'commit', words: words('Next.') },
      { type: 'commit', words: words('Last.') },
      { type: 'replace', words: words('First.', '\n\n', 'Next.', 'Last.') },
    ], true)).toEqual({ text: ' Next. Last.', preview: 'First.\n\nNext. Last.' })
  })
})
