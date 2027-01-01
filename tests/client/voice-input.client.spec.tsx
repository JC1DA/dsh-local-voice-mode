// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPortal } from 'react-dom'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { InputActions, InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteResult, RemoteStreamHandle } from '@deepseek-ai/dsh-typert-protocol'
import { VoiceInput, type VoiceActions, type VoiceInputProps } from '../../src/client/VoiceInput.tsx'
import { Recording, SAMPLE_RATE, WAV_HEADER_BYTES } from '../../src/client/audio.ts'
import { CHUNK_LIMIT_KEY } from '../../src/client/chunk-limit.ts'
import { en, zh } from '../../src/client/locales.ts'
import { LANGUAGES } from '../../src/shared/languages.ts'
import { voiceCatalogSchema, voiceCatalogStrictSchema } from '../../src/typert.schemas.ts'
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
  maxAudioBytes: 4 * 1024 * 1024,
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

const TestPortal: ReturnType<VoiceInputProps['useDocumentPortal']> = ({ children }) => createPortal(children, document.body)

function fixture(options: {
  readonly recording?: Recording
  readonly createRecording?: VoiceInputProps['createRecording']
  readonly useInput?: VoiceInputProps['useInput']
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
    useInput: options.useInput ?? (select => select({ draft: '', draftRev: 1, phase: 'plain', attachmentIds: [], occurrences: [], queue: [] })),
    useDocumentPortal: () => TestPortal,
    locked: false,
    onActiveChange,
    t,
    voice: voice.actions,
    createRecording: options.createRecording ?? (() => recording),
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

beforeEach(() => {
  const preferences = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => preferences.get(key) ?? null,
    setItem: (key: string, value: string) => { preferences.set(key, value) },
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function openChunkSlider(): HTMLInputElement {
  fireEvent.click(screen.getByRole('button', { name: /^Voice settings,/ }))
  return screen.getByRole<HTMLInputElement>('slider', { name: 'Max chunks' })
}

it('remembers the slider in this browser without changing Host settings or starting dictation', async () => {
  const { voice, view, recording } = fixture()
  const slider = openChunkSlider()
  expect([slider.min, slider.max, slider.step, slider.value]).toEqual(['50', '240', '10', '100'])
  expect(slider.getAttribute('aria-valuetext')).toBe('100 chunks, about 50 seconds')
  fireEvent.change(slider, { target: { value: '50' } })
  await screen.findByText('Ready')
  expect(slider.value).toBe('50')
  expect(slider.getAttribute('aria-valuetext')).toBe('50 chunks, about 25 seconds')
  expect(voice.actions.configure).not.toHaveBeenCalled()
  expect(recording.start).not.toHaveBeenCalled()
  view.unmount()
  fixture()
  await screen.findByText('Ready')
  expect(openChunkSlider().value).toBe('50')
})

it.each(['40', '250', '55', '100.5', 'invalid'])('uses the default for invalid saved limit %s', async value => {
  window.localStorage.setItem(CHUNK_LIMIT_KEY, value)
  fixture()
  await screen.findByText('Ready')
  expect(openChunkSlider().value).toBe('100')
})

it('keeps the selected count in memory if browser storage is blocked', async () => {
  const blocked = () => { throw new DOMException('Blocked', 'SecurityError') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  const { voice } = fixture()
  await screen.findByText('Ready')
  const slider = openChunkSlider()
  expect(slider.value).toBe('100')
  fireEvent.change(slider, { target: { value: '130' } })
  expect(screen.getByRole('status').textContent).toBe(en.chunkLimitUnsaved)
  fireEvent.keyDown(slider, { key: 'Escape' })
  expect(openChunkSlider().value).toBe('130')
  expect(voice.actions.configure).not.toHaveBeenCalled()
})

it('groups saved preferences beside a separate microphone and shows when Auto send is on', async () => {
  const { recording, voice, inputActions } = fixture({ catalog: { ...catalog, language: 'vi', autoSend: true } })
  await screen.findByText('Ready')
  const trigger = screen.getByRole('button', { name: 'Voice settings, Vietnamese, Auto send on' })
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('switch')).toBeNull()
  fireEvent.click(trigger)
  expect(screen.getByRole('dialog', { name: 'Voice settings' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Language Vietnamese' })).toBe(document.activeElement)
  expect(screen.getByRole('switch', { name: 'Auto send', checked: true })).toBeTruthy()
  expect(screen.getByLabelText('Dictate')).toBeTruthy()
  expect(voice.actions.configure).not.toHaveBeenCalled()
  expect(recording.start).not.toHaveBeenCalled()
  expect(inputActions.submit).not.toHaveBeenCalled()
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

it('lists every language, filters by name, and saves only the preference that changed', async () => {
  const { voice, recording, inputActions } = fixture()
  await screen.findByText('Ready')
  fireEvent.click(screen.getByRole('button', { name: 'Voice settings, English' }))
  fireEvent.click(screen.getByRole('button', { name: 'Language English' }))
  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(LANGUAGES.map(entry => entry.name))
  expect(screen.getByRole('option', { selected: true }).textContent).toBe('English')
  const search = screen.getByRole('combobox', { name: 'Search languages' })
  expect(document.activeElement).toBe(search)
  fireEvent.change(search, { target: { value: 'nonexistent' } })
  expect(screen.getByRole('status').textContent).toBe('No languages found')
  fireEvent.keyDown(search, { key: 'Enter' })
  expect(voice.actions.configure).not.toHaveBeenCalled()
  fireEvent.change(search, { target: { value: 'VieT' } })
  fireEvent.click(screen.getByRole('option', { name: 'Vietnamese' }))
  const toggle = screen.getByRole('switch', { name: 'Auto send', checked: false })
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-checked')).toBe('true')
  expect(screen.getByRole('button', { name: 'Voice settings, Vietnamese, Auto send on' })).toBeTruthy()
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  expect(voice.actions.configure.mock.calls).toEqual([[{ language: 'vi' }], [{ autoSend: true }], [{ autoSend: false }]])
  expect(inputActions.submit).not.toHaveBeenCalled()
  expect(recording.start).not.toHaveBeenCalled()
})

it('backs out with Escape and dismisses on an outside press without changing settings', async () => {
  const { voice } = fixture()
  await screen.findByText('Ready')
  const trigger = screen.getByRole('button', { name: 'Voice settings, English' })
  fireEvent.keyDown(trigger, { key: 'ArrowDown' })
  const language = screen.getByRole('button', { name: 'Language English' })
  fireEvent.keyDown(language, { key: 'ArrowDown' })
  expect(document.activeElement).toBe(screen.getByRole('switch'))
  fireEvent.keyDown(screen.getByRole('switch'), { key: 'ArrowUp' })
  fireEvent.keyDown(language, { key: 'ArrowRight' })
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Language English' }))
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  expect(document.activeElement).toBe(trigger)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(trigger)
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(voice.actions.configure).not.toHaveBeenCalled()
})

it('uses the keyboard selection on the next recording and closes the menu', async () => {
  const { voice } = fixture()
  await screen.findByText('Ready')
  fireEvent.click(screen.getByRole('button', { name: 'Voice settings, English' }))
  fireEvent.click(screen.getByRole('button', { name: 'Language English' }))
  const search = screen.getByRole('combobox')
  fireEvent.change(search, { target: { value: 'Norwegian' } })
  fireEvent.keyDown(search, { key: 'ArrowDown' })
  fireEvent.keyDown(search, { key: 'Enter' })
  expect(voice.actions.configure).toHaveBeenCalledWith({ language: 'nn' })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await screen.findByLabelText('Stop')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(voice.actions.transcribeLive).toHaveBeenCalledWith({ language: 'nn' }, expect.any(AbortSignal))
})

it('prioritizes an exact language code and discards the open picker on a session change', async () => {
  const { voice, props, view } = fixture()
  await screen.findByText('Ready')
  fireEvent.click(screen.getByRole('button', { name: 'Voice settings, English' }))
  fireEvent.click(screen.getByRole('button', { name: 'Language English' }))
  const search = screen.getByRole('combobox')
  fireEvent.change(search, { target: { value: 'VI' } })
  fireEvent.keyDown(search, { key: 'Enter' })
  expect(voice.actions.configure).toHaveBeenCalledWith({ language: 'vi' })
  fireEvent.click(screen.getByRole('button', { name: 'Language Vietnamese' }))
  view.rerender(<VoiceInput {...props} sessionId={'two' as SessionId} />)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(voice.actions.configure).toHaveBeenCalledTimes(1)
})

it('returns from search with Tab without selecting the highlighted language', async () => {
  const { voice } = fixture()
  await screen.findByText('Ready')
  fireEvent.click(screen.getByRole('button', { name: 'Voice settings, English' }))
  fireEvent.click(screen.getByRole('button', { name: 'Language English' }))
  const search = screen.getByRole('combobox')
  fireEvent.change(search, { target: { value: 'Chinese' } })
  fireEvent.keyDown(search, { key: 'Tab' })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Language English' }))
  const toggle = screen.getByRole('switch')
  expect(fireEvent.keyDown(toggle, { key: 'Tab' })).toBe(true)
  fireEvent.keyDown(toggle, { key: 'ArrowDown' })
  const slider = screen.getByRole('slider')
  expect(document.activeElement).toBe(slider)
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']) {
    expect(fireEvent.keyDown(slider, { key })).toBe(true)
    expect(document.activeElement).toBe(slider)
  }
  fireEvent.keyDown(slider, { key: 'Tab' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(voice.actions.configure).not.toHaveBeenCalled()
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

function liveSegment() {
  const changes: VoiceLiveTranscript[] = []
  let ready = Promise.withResolvers<void>()
  let finalText = ''
  let timedFinal: VoiceLiveTranscript | undefined
  const send = vi.fn(({ audioBase64 }: VoiceLiveAudioChunk) => {
    sampleCounts.push((atob(audioBase64).length - WAV_HEADER_BYTES) / Int16Array.BYTES_PER_ELEMENT)
  })
  const sampleCounts: number[] = []
  return {
    async *[Symbol.asyncIterator]() {
      while (true) {
        if (!changes.length) {
          ready = Promise.withResolvers<void>()
          await ready.promise
        }
        const update = changes.shift()
        if (!update) return
        yield update
        if (update.final) return
      }
    },
    show(text: string, correction = text) {
      changes.push(preview(text))
      finalText = correction
      ready.resolve()
    },
    timed(update: VoiceLiveTranscript) {
      changes.push(update)
      timedFinal = { ...update, final: true }
      ready.resolve()
    },
    confirm(audioSeconds: number) {
      changes.push({ audioSeconds, language: 'en', text: '', final: false })
      ready.resolve()
    },
    sampleCounts,
    send,
    end: vi.fn(() => {
      changes.push(timedFinal ?? preview(finalText, true))
      ready.resolve()
    }),
    dispose: vi.fn(() => ready.resolve()),
  }
}

async function continuousRecording(settings: Partial<VoiceCatalog> = {}, maxChunks?: number) {
  let onLevel!: (rms: number) => void
  let onSamples!: (samples: Float32Array) => void
  let draft = ''
  let revision = 0
  let phase: InputState['phase'] = 'plain'
  const inputActions = fakeInputActions()
  vi.mocked(inputActions.captureInsertion).mockImplementation(() => ({ start: draft.length, end: draft.length, draftRev: revision }))
  vi.mocked(inputActions.insertText).mockImplementation((text, span) => {
    if (span.draftRev !== revision || phase !== 'plain') return false
    draft = draft.slice(0, span.start) + text + draft.slice(span.end)
    revision++
    return true
  })
  const submitted: string[] = []
  vi.mocked(inputActions.submit).mockImplementation(() => {
    submitted.push(draft)
    phase = 'sending'
  })
  const recording = fakeRecording()
  const segments: ReturnType<typeof liveSegment>[] = []
  const { voice, view, props } = fixture({
    recording, inputActions, catalog: { ...catalog, ...settings },
    useInput: select => select({ draft, draftRev: revision, phase, attachmentIds: [], occurrences: [], queue: [] }),
    createRecording(level, samples) {
      onLevel = level
      onSamples = samples!
      return recording
    },
  })
  voice.actions.transcribeLive.mockImplementation(() => {
    const segment = liveSegment()
    segments.push(segment)
    return segment
  })
  await screen.findByText('Ready')
  if (maxChunks !== undefined) fireEvent.change(openChunkSlider(), { target: { value: String(maxChunks) } })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await screen.findByLabelText('Stop')
  return {
    recording, inputActions, segments, submitted, voice,
    draft: () => draft,
    async show(text: string, finalText = text) {
      await act(async () => { segments.at(-1)!.show(text, finalText) })
    },
    async timed(audioSeconds: number, words: readonly [string, number, number][]) {
      let value = ''
      const wordTimings = words.map(([text, startSeconds, endSeconds]) => {
        const startOffset = value.length
        value += text
        return { startSeconds, endSeconds, startOffset: startOffset + text.length - text.trimStart().length, endOffset: value.length }
      })
      await act(async () => { segments.at(-1)!.timed({ ...preview(value), audioSeconds, wordTimings }) })
    },
    pause(silenceWindows = 15) {
      act(() => {
        onLevel(0.04)
        for (let index = 0; index < silenceWindows; index++) onLevel(0)
      })
    },
    silence() {
      act(() => {
        for (let index = 0; index < 50; index++) onLevel(0)
      })
    },
    frames(count: number, samplesPerFrame = SAMPLE_RATE / 2, amplitude = 0) {
      const samples = new Float32Array(samplesPerFrame).fill(amplitude)
      act(() => {
        for (let index = 0; index < count; index++) onSamples(samples)
      })
    },
    settle(accepted: boolean) {
      if (accepted) {
        draft = ''
        revision++
      }
      phase = 'plain'
      view.rerender(<VoiceInput {...props} />)
    },
    changeSession() {
      view.rerender(<VoiceInput {...props} sessionId={'two' as SessionId} />)
    },
    stop() { fireEvent.click(screen.getByLabelText('Stop')) },
  }
}

it('keeps the same live draft and microphone through five seconds of silence in manual mode', async () => {
  const session = await continuousRecording()
  await session.show('First')
  session.pause(50)
  expect(session.segments).toHaveLength(1)
  expect(session.recording.stopLive).not.toHaveBeenCalled()
  await session.show('First second', 'First second.')
  expect(session.draft()).toBe('First second')
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.draft()).toBe('First second.')
  expect(session.submitted).toEqual([])
  expect(session.recording.stopLive).toHaveBeenCalledTimes(1)
  expect(session.recording.dispose).toHaveBeenCalledTimes(1)
})

it('counts short silent frames and opens the next stream only on frame 101 by default', async () => {
  const session = await continuousRecording()
  await session.show('First')
  session.frames(100, 80)
  expect(session.segments).toHaveLength(1)
  session.frames(101, 80)
  expect(session.segments.map(segment => segment.sampleCounts.length)).toEqual([100, 100, 1])
  await session.show('second')
  expect(session.draft()).toBe('First second')
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toEqual([])
})

it('uses the slider limit across a pause and submits only at the pause and Stop', async () => {
  const session = await continuousRecording({ autoSend: true }, 50)
  session.frames(50, 320)
  await session.show('One')
  expect(session.segments).toHaveLength(1)
  session.frames(1, 320)
  await session.show('two')
  expect(session.draft()).toBe('One two')
  expect(session.submitted).toEqual([])
  expect(session.recording.stopLive).not.toHaveBeenCalled()
  session.pause()
  await waitFor(() => expect(session.submitted).toEqual(['One two']))
  session.settle(true)
  session.frames(50, 320)
  expect(session.segments.map(segment => segment.sampleCounts.length)).toEqual([50, 1, 50])
  await session.show('Three')
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toEqual(['One two', 'Three'])
  expect(session.recording.start).toHaveBeenCalledOnce()
})

it('keeps corrected words in order over 121 seconds and never sends at a stream limit', async () => {
  const session = await continuousRecording({ language: 'vi', autoSend: true }, 240)
  await session.show('Xin chào', 'Xin chào.')
  session.frames(240)
  expect(session.segments).toHaveLength(1)
  session.frames(2)
  expect(session.segments.map(segment => segment.sampleCounts.length)).toEqual([240, 2])
  await session.show('Cảm ơn', 'Cảm ơn.')
  expect(session.draft()).toBe('Xin chào. Cảm ơn')
  expect(session.voice.actions.transcribeLive).toHaveBeenLastCalledWith({ language: 'vi' }, expect.any(AbortSignal))
  expect(session.submitted).toEqual([])
  expect(session.recording.start).toHaveBeenCalledTimes(1)
  expect(session.recording.stopLive).not.toHaveBeenCalled()
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toEqual(['Xin chào. Cảm ơn.'])
})

it('replays two seconds within the cap, corrects a clipped word and keeps a spoken repeat', async () => {
  const session = await continuousRecording({ autoSend: true }, 50)
  session.frames(46)
  for (const level of [0.1, 0.2, 0.3, 0.4]) session.frames(1, 8000, level)
  await session.timed(25, [['A', 21, 22], [' very', 23.4, 23.7], [' very', 24, 24.4], [' beau', 24.6, 25]])
  session.frames(1, 8000, 0.5)
  const [first, second] = session.segments
  expect(second!.send.mock.calls.slice(0, 4)).toEqual(first!.send.mock.calls.slice(-4))
  expect(second!.sampleCounts).toHaveLength(5)
  await session.timed(2, [['Very', 0.4, 0.7], [' very', 1, 1.4]])
  expect(session.draft()).toBe('A very very beau')
  await session.timed(2.5, [['Very', 0.4, 0.7], [' very', 1.04, 1.4], [' beautiful', 1.6, 2.4]])
  expect(session.draft()).toBe('A very very beautiful')
  session.frames(45)
  expect(session.segments).toHaveLength(2)
  session.frames(1)
  expect(session.segments.map(segment => segment.sampleCounts.length)).toEqual([50, 50, 1])
  await session.show('day')
  expect(session.submitted).toEqual([])
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toEqual(['A very very beautiful day'])
})

it('uses timing when the only word at the cutoff changes spelling and never replays across messages', async () => {
  const session = await continuousRecording({ maxDurationSeconds: 4, autoSend: true })
  session.frames(8, 8000, 0.1)
  await session.timed(4, [['Check', 1, 1.4], [' Mike', 3.6, 4]])
  session.frames(1, 8000, 0.1)
  await session.timed(2.5, [['microphone', 1.56, 2.4]])
  expect(session.draft()).toBe('Check microphone')
  session.pause()
  await waitFor(() => expect(session.submitted).toEqual(['Check microphone']))
  session.settle(true)
  session.frames(1, 8000, 0.1)
  expect(session.segments.map(segment => segment.sampleCounts.length)).toEqual([8, 5, 1])
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toHaveLength(1)
})

it('keeps joined characters and releases replayed chunks through the paced upload queue', async () => {
  const session = await continuousRecording({ maxDurationSeconds: 4, language: 'zh', liveChunkAcknowledgements: true })
  const first = session.segments[0]!
  session.frames(8, 8000, 0.1)
  await act(async () => { for (let index = 1; index <= 6; index++) first.confirm(index / 2) })
  await session.timed(4, [['你', 2.4, 2.6], ['好', 3, 3.4], ['世', 3.8, 4]])
  session.frames(1, 8000, 0.1)
  const second = session.segments[1]!
  expect(second.sampleCounts).toHaveLength(2)
  await act(async () => { second.confirm(1) })
  expect(second.sampleCounts).toHaveLength(4)
  await act(async () => { second.confirm(2) })
  expect(second.sampleCounts).toHaveLength(5)
  await session.timed(2.5, [['你', 0.4, 0.6], ['好', 1, 1.4], ['世', 1.8, 2.1], ['界', 2.1, 2.4]])
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.draft()).toBe('你好世界')
})

it('skips replay for an older Host and preserves intentional repeats between sessions', async () => {
  const session = await continuousRecording({ maxDurationSeconds: 4 })
  session.frames(8, 8000, 0.1)
  await session.show('Go')
  session.frames(1, 8000, 0.1)
  await session.show('go')
  expect(session.segments.map(segment => segment.sampleCounts.length)).toEqual([8, 1])
  expect(session.draft()).toBe('Go go')
  session.stop()
  await screen.findByLabelText('Dictate')
})

it('counts WAV headers, splits oversized frames and keeps joined characters at a byte boundary', async () => {
  const session = await continuousRecording({ maxAudioBytes: WAV_HEADER_BYTES + 8, language: 'zh' })
  await session.show('你')
  session.frames(1, 4)
  session.frames(1, 5)
  expect(session.segments.map(segment => segment.sampleCounts)).toEqual([[4], [4], [1]])
  await session.show('好')
  expect(session.draft()).toBe('你好')
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.draft()).toBe('你好')
})

it('sends two messages across pauses and waits for a cleared draft while listening', async () => {
  const session = await continuousRecording({ autoSend: true })
  await session.show('First', 'First.')
  session.pause()
  await waitFor(() => expect(session.submitted).toEqual(['First.']))
  session.silence()
  expect(session.segments).toHaveLength(2)
  session.frames(1)
  await session.show('Second', 'Second.')
  expect(session.draft()).toBe('First.')
  expect(session.segments[1]!.send).toHaveBeenCalledOnce()
  session.settle(true)
  await waitFor(() => expect(session.draft()).toBe('Second'))
  session.pause()
  await waitFor(() => expect(session.submitted).toEqual(['First.', 'Second.']))
  session.settle(true)
  session.silence()
  expect(session.recording.stopLive).not.toHaveBeenCalled()
  expect(session.recording.dispose).not.toHaveBeenCalled()
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toEqual(['First.', 'Second.'])
  expect(session.recording.start).toHaveBeenCalledTimes(1)
  expect(session.recording.stopLive).toHaveBeenCalledTimes(1)
  expect(session.recording.dispose).toHaveBeenCalledTimes(1)
})

it('flushes the last message once when Stop arrives during a pending send', async () => {
  const session = await continuousRecording({ autoSend: true })
  await session.show('First')
  session.pause()
  await waitFor(() => expect(session.submitted).toEqual(['First']))
  await session.show('Next', 'Next.')
  session.stop()
  expect(session.recording.stopLive).toHaveBeenCalledOnce()
  session.settle(true)
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toEqual(['First', 'Next.'])
})

it('skips an empty result and uses the configured silence window for the next message', async () => {
  const session = await continuousRecording({ autoSend: true, silenceSeconds: 2 })
  session.silence()
  session.pause(19)
  expect(session.segments).toHaveLength(1)
  session.silence()
  await session.show('Next')
  expect(session.submitted).toEqual([])
  expect(session.draft()).toBe('Next')
  session.pause(20)
  await waitFor(() => expect(session.submitted).toEqual(['Next']))
  session.settle(true)
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toEqual(['Next'])
})

it('keeps a rejected draft without mixing in later words or retrying the send', async () => {
  const session = await continuousRecording({ autoSend: true })
  await session.show('Unsent')
  session.pause()
  await waitFor(() => expect(session.submitted).toHaveLength(1))
  await session.show('Another')
  session.settle(false)
  await screen.findByText('Dictation stopped. Check the unsent draft.')
  expect(session.draft()).toBe('Unsent')
  expect(session.submitted).toEqual(['Unsent'])
  expect(session.recording.dispose).toHaveBeenCalledOnce()
})

it('cancels both streams and ignores late words at a pause', async () => {
  const session = await continuousRecording({ autoSend: true })
  await session.show('Tentative', 'Final')
  session.pause()
  fireEvent.click(screen.getByLabelText('Cancel'))
  await screen.findByLabelText('Dictate')
  expect(session.segments).toHaveLength(2)
  for (const segment of session.segments) expect(segment.dispose).toHaveBeenCalledOnce()
  expect(session.draft()).toBe('Tentative')
  expect(session.submitted).toEqual([])
  expect(session.recording.dispose).toHaveBeenCalledOnce()
})

it('discards the next phrase on a session change during submission', async () => {
  const session = await continuousRecording({ autoSend: true })
  await session.show('First')
  session.pause()
  await waitFor(() => expect(session.submitted).toEqual(['First']))
  await session.show('Next')
  session.changeSession()
  await screen.findByLabelText('Dictate')
  expect(session.recording.dispose).toHaveBeenCalledOnce()
  expect(session.segments[1]!.dispose).toHaveBeenCalledOnce()
  expect(session.draft()).toBe('First')
  expect(session.submitted).toHaveLength(1)
})

it.each(['Escape', 'pagehide'])('releases the microphone without submitting on %s', async (event) => {
  const session = await continuousRecording({ autoSend: true })
  await session.show('Draft', 'Correction')
  if (event === 'Escape') fireEvent.keyDown(window, { key: 'Escape' })
  else fireEvent(window, new Event('pagehide'))
  await screen.findByLabelText('Dictate')
  expect(session.recording.dispose).toHaveBeenCalledOnce()
  expect(session.submitted).toHaveLength(0)
  expect(session.draft()).toBe('Draft')
})

it('keeps chunk acknowledgement support optional in both catalog codecs', () => {
  const current = { ...catalog, liveChunkAcknowledgements: true }
  for (const schema of [voiceCatalogSchema, voiceCatalogStrictSchema]) {
    expect(schema.parse(current)).toEqual(current)
    expect(schema.parse(catalog)).toEqual(catalog)
  }
})

it('paces 30 seconds of captured audio and drains a short tail on Stop', async () => {
  const session = await continuousRecording({ liveChunkAcknowledgements: true })
  const stream = session.segments[0]!
  session.frames(60)
  session.frames(1, 321)
  expect(stream.sampleCounts).toEqual([8000, 8000])
  await session.show('First', 'Final')
  expect(session.draft()).toBe('First')
  expect(stream.sampleCounts).toHaveLength(4)
  session.stop()
  expect(session.recording.stopLive).toHaveBeenCalledOnce()
  expect(stream.end).not.toHaveBeenCalled()
  await act(async () => {
    stream.confirm(1)
    stream.confirm(0.5)
  })
  expect(stream.sampleCounts).toHaveLength(4)
  await act(async () => {
    for (let frame = 3; frame <= 58; frame++) stream.confirm(frame / 2)
  })
  expect(stream.sampleCounts).toHaveLength(60)
  expect(stream.end).not.toHaveBeenCalled()
  expect(session.draft()).toBe('First')
  expect(session.inputActions.insertText).toHaveBeenCalledOnce()
  await act(async () => { stream.confirm(29.5) })
  await screen.findByLabelText('Dictate')
  expect(stream.sampleCounts).toEqual([...Array(60).fill(8000), 321])
  expect(stream.end).toHaveBeenCalledOnce()
  expect(session.draft()).toBe('Final')
  expect(session.submitted).toHaveLength(0)
})

it('keeps upload progress independent across stream limits and drains frames in order', async () => {
  const session = await continuousRecording({ maxDurationSeconds: 2, liveChunkAcknowledgements: true })
  session.frames(4)
  session.frames(1, 1000)
  session.frames(1, 2000)
  session.frames(1, 3000)
  const [first, second] = session.segments
  expect(first!.sampleCounts).toEqual([8000, 8000])
  expect(second!.sampleCounts).toEqual([1000, 2000])
  expect(first!.end).not.toHaveBeenCalled()
  await act(async () => {
    first!.show('One')
    first!.confirm(2)
  })
  expect(first!.sampleCounts).toHaveLength(4)
  expect(first!.end).toHaveBeenCalledOnce()
  expect(second!.sampleCounts).toHaveLength(2)
  await act(async () => { second!.confirm(1000 / SAMPLE_RATE) })
  expect(second!.sampleCounts).toEqual([1000, 2000, 3000])
  await session.show('two')
  expect(session.draft()).toBe('One two')
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.draft()).toBe('One two')
})

it('waits for queued speech before auto-send and keeps listening for the next message', async () => {
  const session = await continuousRecording({ autoSend: true, liveChunkAcknowledgements: true })
  const first = session.segments[0]!
  session.frames(6)
  await session.show('One', 'One.')
  session.pause()
  expect(first.end).not.toHaveBeenCalled()
  expect(session.submitted).toEqual([])
  session.frames(1)
  await session.show('Two', 'Two.')
  await act(async () => { first.confirm(2) })
  expect(first.sampleCounts).toHaveLength(6)
  expect(session.submitted).toEqual(['One.'])
  session.settle(true)
  await waitFor(() => expect(session.draft()).toBe('Two'))
  session.stop()
  await screen.findByLabelText('Dictate')
  expect(session.submitted).toEqual(['One.', 'Two.'])
})

it('discards buffered audio on Cancel even if the Host confirms a frame later', async () => {
  const session = await continuousRecording({ liveChunkAcknowledgements: true })
  const first = session.segments[0]!
  session.frames(40)
  fireEvent.click(screen.getByLabelText('Cancel'))
  await act(async () => { first.confirm(1) })
  expect(first.sampleCounts).toHaveLength(2)
  expect(first.end).not.toHaveBeenCalled()
  expect(first.dispose).toHaveBeenCalledOnce()
  expect(session.submitted).toHaveLength(0)
  expect(session.draft()).toBe('')
})
