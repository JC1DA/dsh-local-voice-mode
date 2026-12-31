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
import type { VoiceCatalog, VoiceTranscript } from '../../src/shared/types.ts'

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

function fakeVoice(catalogValue: VoiceCatalog, transcribeResult: RemoteResult<VoiceTranscript> = { ok: true, value: transcript }) {
  const stream = {
    [Symbol.asyncIterator]: async function* () { yield catalogValue },
    dispose: vi.fn(),
  }
  return {
    stream,
    actions: {
      catalog: vi.fn(async () => ({ ok: true, value: catalogValue }) as RemoteResult<VoiceCatalog>),
      follow: vi.fn(() => stream as unknown as RemoteStreamHandle<VoiceCatalog, never>),
      transcribe: vi.fn(async () => transcribeResult),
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
  readonly transcribeResult?: RemoteResult<VoiceTranscript>
} = {}) {
  const recording = options.recording ?? fakeRecording()
  const inputActions = fakeInputActions(options.insertTextResult)
  const voice = fakeVoice(options.catalog ?? catalog, options.transcribeResult)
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

it('records, transcribes, and inserts without sending', async () => {
  const { recording, inputActions, voice, onActiveChange } = fixture()
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByLabelText('Stop')).toBeTruthy())
  expect(onActiveChange).toHaveBeenCalledWith(true)
  fireEvent.click(screen.getByLabelText('Stop'))
  await waitFor(() => expect(screen.getByLabelText('Insert')).toBeTruthy())
  expect(voice.actions.transcribe).toHaveBeenCalledTimes(1)
  expect(inputActions.insertText).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText('Insert'))
  await waitFor(() => expect(inputActions.insertText).toHaveBeenCalledTimes(1))
  expect(inputActions.insertText).toHaveBeenCalledWith('检查 TypeScript 类型', { start: 3, end: 3, draftRev: 1 })
  expect(inputActions.submit).not.toHaveBeenCalled()
  expect(recording.dispose).toHaveBeenCalledTimes(1)
  expect(onActiveChange).toHaveBeenCalledWith(false)
})

it('sends automatically when auto-send is on', async () => {
  const autoSendCatalog = { ...catalog, autoSend: true }
  const { inputActions } = fixture({ catalog: autoSendCatalog })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByLabelText('Stop')).toBeTruthy())
  fireEvent.click(screen.getByLabelText('Stop'))
  await waitFor(() => expect(inputActions.submit).toHaveBeenCalledTimes(1))
  expect(inputActions.insertText).toHaveBeenCalledTimes(1)
  expect(screen.queryByLabelText('Insert')).toBeNull()
})

it('keeps the transcript when insertion is rejected', async () => {
  const { inputActions } = fixture({ insertTextResult: false })
  fireEvent.click(screen.getByLabelText('Dictate'))
  await waitFor(() => expect(screen.getByLabelText('Stop')).toBeTruthy())
  fireEvent.click(screen.getByLabelText('Stop'))
  await waitFor(() => expect(screen.getByLabelText('Insert')).toBeTruthy())
  fireEvent.click(screen.getByLabelText('Insert'))
  await waitFor(() => expect(screen.getByText('The draft changed; insert again')).toBeTruthy())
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
