// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { InputActions } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteResult, RemoteStreamHandle } from '@deepseek-ai/dsh-typert-protocol'
import { VoiceInput, type VoiceActions, type VoiceInputProps } from '../../src/client/VoiceInput.tsx'
import { Recording } from '../../src/client/audio.ts'
import { en, zh } from '../../src/client/locales.ts'
import type { VoiceCatalog, VoiceLiveAudioChunk, VoiceLiveTranscript, VoiceLiveTranscriptionRequest, VoiceTranscript } from '../../src/shared/types.ts'

function makeTranslate(...dicts: readonly Record<string, string>[]): (key: string, params?: Record<string, unknown>) => string {
  return (key, params) => {
    for (const dict of dicts) {
      const value = dict[key]
      if (value !== undefined) {
        return params === undefined ? value : value.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
      }
    }
    return key
  }
}

const t = makeTranslate(en, zh) as TranslateNS<'voice-mode'>
const sessionId = 'one' as SessionId
const transcript: VoiceTranscript = { text: '检查 TypeScript 类型', audioSeconds: 2, inferenceSeconds: 0.4 }
const catalog: VoiceCatalog = {
  provider: { id: 'tinyasr', name: 'TinyASR', location: 'host-local', languages: ['en', 'zh'] },
  preparation: { phase: 'ready' },
  language: 'en',
  autoSend: false,
  silenceSeconds: 1.5,
  maxAudioBytes: 100,
  maxDurationSeconds: 120,
}

function fakeRecording(): Recording {
  const recording = Object.assign(new Recording(() => {}), {
    start: vi.fn(async () => {}),
    stop: vi.fn(async () => new Float32Array(1600)),
    stopLive: vi.fn(async () => {}),
    amplitude: () => 0,
    dispose: vi.fn(async () => {}),
  })
  return recording
}

function fakeInputActions(insertTextResult = true): InputActions {
  return {
    insertQuote: vi.fn(() => false),
    captureInsertion: vi.fn(() => ({ start: 3, end: 3, draftRev: 1 })),
    insertText: vi.fn(() => insertTextResult),
    setDraft: vi.fn(),
    persistDraft: vi.fn(),
    addAttachments: vi.fn(() => true),
    removeAttachment: vi.fn(),
    pruneAttachments: vi.fn(),
    submit: vi.fn(),
  }
}

const legacyUpdates: readonly VoiceLiveTranscript[] = [
  { text: '检查', final: false, audioSeconds: 0.5, language: 'zh' },
  { text: ' TypeScript 类型', final: true, audioSeconds: 1, language: 'zh', inferenceSeconds: 0.1 },
]

function fakeVoice(catalogValue: VoiceCatalog, updates = legacyUpdates) {
  const stream = {
    [Symbol.asyncIterator]: async function* () { yield catalogValue },
    dispose: vi.fn(),
  }
  let resolveEnd: (() => void) | undefined
  const ended = new Promise<void>((resolve) => { resolveEnd = resolve })
  const liveStream = {
    [Symbol.asyncIterator]: async function* () {
      for (const update of updates) {
        if (update.final) await ended
        yield update
      }
    },
    send: vi.fn(),
    end: vi.fn(() => resolveEnd?.()),
    dispose: vi.fn(() => resolveEnd?.()),
  }
  return {
    stream,
    liveStream,
    actions: {
      catalog: vi.fn(async () => ({ ok: true, value: catalogValue }) as RemoteResult<VoiceCatalog>),
      follow: vi.fn(() => stream as unknown as RemoteStreamHandle<VoiceCatalog, never>),
      transcribe: vi.fn(async () => ({ ok: true, value: transcript }) as RemoteResult<VoiceTranscript>),
      transcribeLive: vi.fn((_request: VoiceLiveTranscriptionRequest, _signal: AbortSignal) => liveStream as unknown as RemoteStreamHandle<VoiceLiveTranscript, VoiceLiveAudioChunk>),
      prepare: vi.fn(async () => ({ ok: true, value: undefined }) as RemoteResult<void>),
      cancelPreparation: vi.fn(async () => ({ ok: true, value: undefined }) as RemoteResult<void>),
      configure: vi.fn(async () => ({ ok: true, value: undefined }) as RemoteResult<void>),
    } satisfies VoiceActions,
  }
}

function fixture(options: {
  readonly recording?: Recording
  readonly catalog?: VoiceCatalog
  readonly insertTextResult?: boolean
  readonly updates?: readonly VoiceLiveTranscript[]
  readonly inputActions?: InputActions
} = {}) {
  const recording = options.recording ?? fakeRecording()
  const inputActions = options.inputActions ?? fakeInputActions(options.insertTextResult)
  const voice = fakeVoice(options.catalog ?? catalog, options.updates)
  const onActiveChange = vi.fn()
  const props: VoiceInputProps = {
    sessionId,
    inputActions,
    locked: false,
    onActiveChange,
    t,
    voice: voice.actions,
    createRecording: () => recording,
  }
  const view = render(<VoiceInput {...props} />)
  return { props, recording, inputActions, voice, onActiveChange, view }
}

function delayedSelectionInputActions(): {
  readonly inputActions: InputActions
  readonly capturedSpans: ReturnType<InputActions['captureInsertion']>[]
} {
  const inputActions = fakeInputActions()
  const capturedSpans: ReturnType<InputActions['captureInsertion']>[] = []
  let selectionStart = 3
  let draftRevision = 1
  vi.mocked(inputActions.captureInsertion).mockImplementation(() => ({
    start: selectionStart,
    end: selectionStart,
    draftRev: draftRevision,
  }))
  vi.mocked(inputActions.insertText).mockImplementation((text, span) => {
    capturedSpans.push(span)
    const nextSelectionStart = selectionStart + text.length
    const nextDraftRevision = draftRevision + 1
    queueMicrotask(() => {
      selectionStart = nextSelectionStart
      draftRevision = nextDraftRevision
    })
    return true
  })
  return { inputActions, capturedSpans }
}

function preview(value: string, final = false, text = ''): VoiceLiveTranscript {
  return { text, preview: value, final, audioSeconds: 1, language: 'en' }
}

function editableDraft() {
  const inputActions = fakeInputActions()
  let draft = 'Before [selection] after'
  let selection = { start: 7, end: 18, draftRev: 1 }
  vi.mocked(inputActions.captureInsertion).mockImplementation(() => selection)
  vi.mocked(inputActions.insertText).mockImplementation((text, { start, end, draftRev }) => {
    if (selection.draftRev !== draftRev) return false
    draft = draft.slice(0, start) + text + draft.slice(end)
    const caret = start + text.length
    selection = { start: caret, end: caret, draftRev: draftRev + 1 }
    return true
  })
  return {
    inputActions,
    read: () => draft,
    moveCaret: () => { selection = { ...selection, start: 0, end: 0 } },
    edit: () => {
      draft += ' edited'
      selection = { start: draft.length, end: draft.length, draftRev: selection.draftRev + 1 }
    },
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('renders the language picker, auto-send checkbox, and microphone button', async () => {
  fixture()
  expect(screen.getByLabelText('Language')).toBeTruthy()
  expect(screen.getByLabelText('Send automatically')).toBeTruthy()
  expect(screen.getByLabelText('Dictate')).toBeTruthy()
  await waitFor(() => expect(screen.getByText('Ready')).toBeTruthy())
})

it('streams transcript pieces into the composer without sending', async () => {
  const { recording, inputActions, voice, onActiveChange } = fixture()
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByLabelText('Stop')).toBeTruthy())
  expect(onActiveChange).toHaveBeenCalledWith(true)
  await waitFor(() => expect(inputActions.insertText).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByLabelText('Stop'))
  await waitFor(() => expect(inputActions.insertText).toHaveBeenCalledTimes(2))
  expect(voice.actions.transcribeLive).toHaveBeenCalledTimes(1)
  expect(inputActions.insertText).toHaveBeenNthCalledWith(1, '检查', { start: 3, end: 3, draftRev: 1 })
  expect(inputActions.insertText).toHaveBeenNthCalledWith(2, ' TypeScript 类型', { start: 5, end: 5, draftRev: 1 })
  expect(inputActions.submit).not.toHaveBeenCalled()
  expect(recording.stopLive).toHaveBeenCalledTimes(1)
  expect(recording.dispose).toHaveBeenCalledTimes(1)
  expect(onActiveChange).toHaveBeenCalledWith(false)
})

it('captures the next live segment after the composer publishes the previous insertion', async () => {
  const delayed = delayedSelectionInputActions()
  const { recording, voice } = fixture({ inputActions: delayed.inputActions })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByLabelText('Stop')).toBeTruthy())
  await waitFor(() => expect(delayed.inputActions.insertText).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByLabelText('Stop'))
  await waitFor(() => expect(delayed.inputActions.insertText).toHaveBeenCalledTimes(2))
  expect(voice.actions.transcribeLive).toHaveBeenCalledTimes(1)
  expect(delayed.capturedSpans).toEqual([
    { start: 3, end: 3, draftRev: 1 },
    { start: 5, end: 5, draftRev: 2 },
  ])
  expect(recording.stopLive).toHaveBeenCalledTimes(1)
})

it('sends automatically when auto-send is on', async () => {
  const autoSendCatalog = { ...catalog, autoSend: true }
  const { inputActions } = fixture({ catalog: autoSendCatalog })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByLabelText('Stop')).toBeTruthy())
  await waitFor(() => expect(inputActions.insertText).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByLabelText('Stop'))
  await waitFor(() => expect(inputActions.submit).toHaveBeenCalledTimes(1))
  expect(inputActions.insertText).toHaveBeenCalledTimes(2)
  expect(screen.queryByLabelText('Insert')).toBeNull()
})

it('keeps the transcript when insertion is rejected', async () => {
  const { inputActions } = fixture({ insertTextResult: false })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByText('The draft changed while recording')).toBeTruthy())
  expect(inputActions.submit).not.toHaveBeenCalled()
})

it('cancels recording and disposes the recorder', async () => {
  const { recording, onActiveChange } = fixture()
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByLabelText('Stop')).toBeTruthy())
  fireEvent.click(screen.getByLabelText('Cancel'))
  await waitFor(() => expect(recording.dispose).toHaveBeenCalledTimes(1))
  expect(onActiveChange).toHaveBeenCalledWith(false)
  expect(screen.getByLabelText('Dictate')).toBeTruthy()
})

it('changes the language and auto-send preference', async () => {
  const { voice } = fixture()
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'zh' } })
  await waitFor(() => expect(voice.actions.configure).toHaveBeenCalledWith({ language: 'zh' }))
  fireEvent.click(screen.getByLabelText('Send automatically'))
  await waitFor(() => expect(voice.actions.configure).toHaveBeenCalledWith({ autoSend: true }))
})

it('prepares the model when the preparation is unprepared', async () => {
  const unpreparedCatalog = { ...catalog, preparation: { phase: 'unprepared' } } as VoiceCatalog
  const { voice } = fixture({ catalog: unpreparedCatalog })
  await waitFor(() => expect(screen.getByText('Prepare')).toBeTruthy())
  fireEvent.click(screen.getByText('Prepare'))
  await waitFor(() => expect(voice.actions.prepare).toHaveBeenCalledTimes(1))
})

it('releases the stream and recorder on unmount', async () => {
  const { recording, voice, view } = fixture()
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByLabelText('Stop')).toBeTruthy())
  view.unmount()
  expect(voice.stream.dispose).toHaveBeenCalledTimes(1)
  expect(recording.dispose).toHaveBeenCalledTimes(1)
})

it('corrects only the dictated range, preserving surrounding text and spoken repetition', async () => {
  const draft = editableDraft()
  const { inputActions } = fixture({
    inputActions: draft.inputActions,
    updates: [
      preview('Blue car'),
      preview('Blue car'),
      preview('A blue card'),
      preview('A blue card is very very bright'),
      preview('A blue card is very very bright', false, 'A blue card'),
      preview('A blue card is very very bright.', true, ' is very very bright.'),
    ],
  })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(draft.read()).toBe('Before A blue card is very very bright after'))
  expect(inputActions.insertText).toHaveBeenCalledTimes(3)
  draft.moveCaret()
  fireEvent.click(screen.getByLabelText('Stop'))
  await waitFor(() => expect(screen.getByLabelText('Dictate')).toBeTruthy())
  expect(draft.read()).toBe('Before A blue card is very very bright. after')
  expect(inputActions.insertText).toHaveBeenCalledTimes(4)
  expect(inputActions.submit).not.toHaveBeenCalled()
})

it('applies a shorter final correction across UTF-16 characters and sends once', async () => {
  const draft = editableDraft()
  const { inputActions } = fixture({
    inputActions: draft.inputActions,
    catalog: { ...catalog, autoSend: true },
    updates: [preview('A 🌱 in soil'), preview('A plant.', true, 'A plant.')],
  })
  await screen.findByText('Ready')
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(draft.read()).toBe('Before A 🌱 in soil after'))
  fireEvent.click(screen.getByLabelText('Stop'))
  await waitFor(() => expect(inputActions.submit).toHaveBeenCalledTimes(1))
  expect(draft.read()).toBe('Before A plant. after')
})

it('skips an unchanged final preview even when it confirms the entire sentence', async () => {
  const draft = editableDraft()
  const { inputActions } = fixture({
    inputActions: draft.inputActions,
    updates: [preview('Two words.'), preview('Two words.', true, 'Two words.')],
  })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(draft.read()).toBe('Before Two words. after'))
  fireEvent.click(screen.getByLabelText('Stop'))
  await screen.findByLabelText('Dictate')
  expect(inputActions.insertText).toHaveBeenCalledTimes(1)
  expect(draft.read()).toBe('Before Two words. after')
})

it('preserves user edits and suppresses auto-send even if the final text is unchanged', async () => {
  const draft = editableDraft()
  const { inputActions } = fixture({
    inputActions: draft.inputActions,
    catalog: { ...catalog, autoSend: true },
    updates: [preview('Green'), preview('Green', true, 'Green')],
  })
  await screen.findByText('Ready')
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(draft.read()).toBe('Before Green after'))
  draft.edit()
  fireEvent.click(screen.getByLabelText('Stop'))
  await screen.findByText('The draft changed while recording')
  expect(draft.read()).toBe('Before Green after edited')
  expect(inputActions.submit).not.toHaveBeenCalled()
})

it('clears a retracted preview without submitting the surrounding draft', async () => {
  const draft = editableDraft()
  const { inputActions } = fixture({
    inputActions: draft.inputActions,
    catalog: { ...catalog, autoSend: true },
    updates: [preview('Tentative'), preview('', true)],
  })
  await screen.findByText('Ready')
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(draft.read()).toBe('Before Tentative after'))
  fireEvent.click(screen.getByLabelText('Stop'))
  await screen.findByText('No speech was recognized')
  expect(draft.read()).toBe('Before  after')
  expect(inputActions.submit).not.toHaveBeenCalled()
})

it('ignores the late final correction released by cancelling a live recording', async () => {
  const draft = editableDraft()
  const { inputActions, voice } = fixture({
    inputActions: draft.inputActions,
    catalog: { ...catalog, autoSend: true },
    updates: [preview('Blue'), preview('Red', true, 'Red')],
  })
  await screen.findByText('Ready')
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(draft.read()).toBe('Before Blue after'))
  fireEvent.click(screen.getByLabelText('Cancel'))
  await screen.findByLabelText('Dictate')
  expect(voice.liveStream.dispose).toHaveBeenCalledTimes(1)
  expect(draft.read()).toBe('Before Blue after')
  expect(inputActions.submit).not.toHaveBeenCalled()
})
