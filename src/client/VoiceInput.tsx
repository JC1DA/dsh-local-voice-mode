/** Composer voice input control. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { InputActions } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { GlobalStandardProps, SessionStandardProps, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteResult, RemoteStreamHandle } from '@deepseek-ai/dsh-typert-protocol'
import type {
  VoiceCatalog,
  VoiceLiveAudioChunk,
  VoiceLiveTranscript,
  VoiceLiveTranscriptionRequest,
  VoiceSelectionPatch,
  VoiceTranscript,
  VoiceTranscriptionRequest,
} from '../shared/types.ts'
import { VoiceSettings } from './VoiceSettings.tsx'
import { voiceStyles } from './voice-styles.ts'
import { Recording, RecordingError } from './audio.ts'
import { isChunkLimit, readChunkLimit, saveChunkLimit } from './chunk-limit.ts'
import { LiveDictation } from './live-dictation.ts'
import { SilenceDetector, DEFAULT_SILENCE_OPTIONS } from './silence.ts'
import { NS, type VoiceModeKey } from './locales.ts'

/** The Remote actions the slot injects. */
export interface VoiceActions {
  catalog(): Promise<RemoteResult<VoiceCatalog>>
  follow(signal: AbortSignal): RemoteStreamHandle<VoiceCatalog, never>
  transcribe(request: VoiceTranscriptionRequest, signal: AbortSignal): Promise<RemoteResult<VoiceTranscript>>
  transcribeLive(request: VoiceLiveTranscriptionRequest, signal: AbortSignal): RemoteStreamHandle<VoiceLiveTranscript, VoiceLiveAudioChunk>
  prepare(): Promise<RemoteResult<void>>
  cancelPreparation(): Promise<RemoteResult<void>>
  configure(patch: VoiceSelectionPatch): Promise<RemoteResult<void>>
}

/** Component props composed by the slot runtime. */
export interface VoiceInputProps {
  readonly sessionId: SessionId
  readonly inputActions: InputActions
  readonly useInput: SessionStandardProps['useInput']
  readonly useDocumentPortal: GlobalStandardProps['useDocumentPortal']
  readonly locked: boolean
  readonly onActiveChange: (active: boolean) => void
  readonly t: TranslateNS<typeof NS>
  readonly voice: VoiceActions
  readonly createRecording?: (onLevel: (rms: number) => void, onSamples?: (samples: Float32Array) => void) => Recording
}

/** Recording state machine phases. */
export type VoicePhase = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'feedback'

interface ActiveRecording {
  stop(): Promise<void>
  release(): void
}

type Insertion = ReturnType<InputActions['captureInsertion']>

interface PendingSend {
  readonly revision: number
  readonly resolve: (insertion: Insertion | undefined) => void
}

const TIMER_INTERVAL_MS = 100

/** Render the language picker and microphone button, or the active recording state. */
export function VoiceInput({ sessionId, inputActions, useInput, useDocumentPortal, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  const [phase, setPhase] = useState<VoicePhase>('idle')
  const [language, setLanguage] = useState('en')
  const [autoSend, setAutoSend] = useState(false)
  const [maxChunks, setMaxChunks] = useState(readChunkLimit)
  const [chunkLimitSaved, setChunkLimitSaved] = useState(true)
  const [catalog, setCatalog] = useState<VoiceCatalog | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [level, setLevel] = useState(0)
  const activeRef = useRef<ActiveRecording | undefined>(undefined)
  const [pendingSend, setPendingSend] = useState<PendingSend>()
  const input = useInput(state => pendingSend ? state : undefined)

  useEffect(() => {
    if (!pendingSend || !input) return
    if (input.phase !== 'plain' && input.phase !== 'claimed') return
    const insertion = inputActions.captureInsertion()
    const cleared = input.phase === 'plain' && input.draft === '' && input.attachmentIds.length === 0
      && input.draftRev > pendingSend.revision && insertion.draftRev === input.draftRev
    pendingSend.resolve(cleared ? insertion : undefined)
    setPendingSend(undefined)
  }, [pendingSend, input, inputActions])

  useEffect(() => {
    const controller = new AbortController()
    const stream = voice.follow(controller.signal)
    void (async () => {
      try {
        for await (const snapshot of stream) {
          setCatalog(snapshot)
          setLanguage(snapshot.language)
          setAutoSend(snapshot.autoSend)
        }
      } catch {
        // The stream ends when the component disposes it.
      }
    })()
    return () => {
      controller.abort()
      stream.dispose()
    }
  }, [voice])

  useEffect(() => {
    setPhase('idle')
    setPendingSend(undefined)
    return () => {
      activeRef.current?.release()
      onActiveChange(false)
    }
  }, [sessionId, onActiveChange])

  const startRecording = useCallback(async () => {
    if (phase !== 'idle' || locked || activeRef.current) return
    const controller = new AbortController()
    const { signal } = controller
    const insertion = inputActions.captureInsertion()
    let timer: ReturnType<typeof setInterval> | undefined
    let live: LiveDictation | undefined
    let detector: SilenceDetector | undefined
    let stopping = false

    function release(): void {
      if (signal.aborted) return
      controller.abort()
      clearInterval(timer)
      live?.dispose()
      void recording.dispose()
      activeRef.current = undefined
    }

    function fail(error: unknown): void {
      if (signal.aborted) return
      release()
      setPendingSend(undefined)
      setError(error instanceof Error ? error.message : 'transcriptionFailed')
      setPhase('feedback')
      onActiveChange(false)
    }

    async function stop(): Promise<void> {
      if (!live || signal.aborted || stopping) return
      stopping = true
      clearInterval(timer)
      setPhase('transcribing')
      try {
        await recording.stopLive()
        if (!signal.aborted) live.finish('stop')
      } catch (error) {
        fail(error)
      }
    }

    async function submitOnPause(revision: number): Promise<Insertion> {
      const { promise, resolve } = Promise.withResolvers<Insertion | undefined>()
      const cancel = () => resolve(undefined)
      signal.addEventListener('abort', cancel, { once: true })
      try {
        inputActions.submit()
        setPendingSend({ revision, resolve })
        const nextInsertion = await promise
        if (!nextInsertion) throw new Error('sendFailed')
        return nextInsertion
      } finally {
        signal.removeEventListener('abort', cancel)
      }
    }

    function onLevel(rms: number): void {
      if (signal.aborted || stopping) return
      setLevel(rms)
      if (!detector?.feed(rms)) return
      detector.reset()
      try {
        recording.flushLive()
        if (!signal.aborted) live?.finish('pause')
      } catch (error) {
        fail(error)
      }
    }

    function onSamples(samples: Float32Array): void {
      if (signal.aborted) return
      try {
        live?.send(samples)
      } catch (error) {
        fail(error)
      }
    }

    const recording = createRecording?.(onLevel, onSamples) ?? new Recording(() => {}, '', onLevel, onSamples)
    activeRef.current = { stop, release }
    setLevel(0)
    setPhase('requesting')
    onActiveChange(true)
    try {
      let settings = catalog
      if (!settings) {
        const result = await voice.catalog()
        if (!result.ok) return fail(new Error('settingsUnavailable'))
        settings = result.value
      }
      if (signal.aborted) return
      const sendAutomatically = catalog ? autoSend : settings.autoSend
      const selectedLanguage = catalog ? language : settings.language
      if (sendAutomatically) {
        detector = new SilenceDetector({ ...DEFAULT_SILENCE_OPTIONS, silenceSeconds: settings.silenceSeconds })
      }
      try {
        await recording.start(fail)
      } catch (error) {
        return fail(error instanceof RecordingError ? error : new RecordingError('unavailable'))
      }
      if (signal.aborted) return
      live = new LiveDictation(() => voice.transcribeLive({ language: selectedLanguage }, signal), settings, maxChunks)
      setPhase('recording')
      setRecordingSeconds(0)
      const startedAt = Date.now()
      timer = setInterval(() => setRecordingSeconds((Date.now() - startedAt) / 1000), TIMER_INTERVAL_MS)
      await live.writeTo(inputActions, insertion, signal, sendAutomatically ? submitOnPause : undefined)
      if (signal.aborted) return
      release()
      setError(undefined)
      setPhase('idle')
      onActiveChange(false)
    } catch (error) {
      fail(error)
    }
  }, [phase, locked, inputActions, createRecording, onActiveChange, voice, catalog, language, autoSend, maxChunks])

  const cancelRecording = useCallback(() => {
    activeRef.current?.release()
    setPendingSend(undefined)
    setPhase('idle')
    setError(undefined)
    setRecordingSeconds(0)
    setLevel(0)
    onActiveChange(false)
  }, [onActiveChange])

  useEffect(() => {
    const cancel = () => { if (activeRef.current) cancelRecording() }
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel() }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pagehide', cancel)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pagehide', cancel)
    }
  }, [cancelRecording])

  const changeLanguage = useCallback((next: string) => {
    setLanguage(next)
    void voice.configure({ language: next }).then((result) => { if (!result.ok) setError(result.error.message) })
  }, [voice])

  const changeAutoSend = useCallback((next: boolean) => {
    setAutoSend(next)
    void voice.configure({ autoSend: next })
  }, [voice])

  function changeChunkLimit(count: number): void {
    if (!isChunkLimit(count)) return
    setMaxChunks(count)
    setChunkLimitSaved(saveChunkLimit(count))
  }

  const prepare = useCallback(() => {
    void voice.prepare().then((result) => { if (!result.ok) setError(result.error.message) })
  }, [voice])

  const cancelPreparation = useCallback(() => {
    void voice.cancelPreparation().then((result) => { if (!result.ok) setError(result.error.message) })
  }, [voice])

  const translateError = useCallback((kind: string) => t(kind as VoiceModeKey), [t])

  const preparation = catalog?.preparation
  const preparationLabel = preparation === undefined ? t('unprepared') : t(preparation.phase)
  const preparationProgress = preparation?.phase === 'downloading' && preparation.totalBytes !== undefined
    ? t('progress', { completedBytes: preparation.completedBytes ?? 0, totalBytes: preparation.totalBytes })
    : undefined

  if (phase === 'idle') {
    return (
      <div className="ds-voice-toolbar">
        <style>{voiceStyles}</style>
        <VoiceSettings
          key={sessionId}
          useDocumentPortal={useDocumentPortal}
          t={t}
          language={language}
          autoSend={autoSend}
          maxChunks={maxChunks}
          chunkLimitSaved={chunkLimitSaved}
          onChunkLimitChange={changeChunkLimit}
          onLanguageChange={changeLanguage}
          onAutoSendChange={changeAutoSend}
        />
        <button type="button" className="ds-voice-mic" aria-label={t('start')} title={t('start')} disabled={locked} onClick={() => void startRecording()}>
          <MicrophoneIcon />
        </button>
        <span className="ds-voice-preparation" data-phase={preparation?.phase} title={preparation?.message ?? preparationLabel}>
          {preparationLabel}
          {preparationProgress !== undefined ? ` ${preparationProgress}` : ''}
          {preparation?.phase === 'unprepared' ? <button type="button" onClick={prepare}>{t('prepare')}</button> : null}
          {preparation?.phase === 'failed' || preparation?.phase === 'cancelled' ? <button type="button" onClick={prepare}>{t('retry')}</button> : null}
          {preparation?.phase === 'checking' || preparation?.phase === 'downloading' || preparation?.phase === 'verifying' || preparation?.phase === 'loading' ? <button type="button" onClick={cancelPreparation}>{t('cancelPreparation')}</button> : null}
        </span>
      </div>
    )
  }

  if (phase === 'requesting' || phase === 'transcribing') {
    return (
      <div style={styles.row}>
        <button type="button" aria-label={phase === 'requesting' ? t('preparing') : t('transcribing')} disabled style={styles.button}>
          <SpinnerIcon />
        </button>
        <span role="status">{t(phase === 'requesting' ? 'preparing' : 'transcribing')}</span>
      </div>
    )
  }

  if (phase === 'recording') {
    return (
      <div style={styles.row}>
        <button type="button" aria-label={t('stop')} onClick={() => void activeRef.current?.stop()} style={styles.button}>
          <StopIcon />
        </button>
        <span role="status">{t('recording', { seconds: recordingSeconds.toFixed(1) })}</span>
        <LevelMeter level={level} />
        <button type="button" aria-label={t('cancel')} onClick={cancelRecording} style={styles.button}>
          <CancelIcon />
        </button>
      </div>
    )
  }

  return (
    <div style={styles.row}>
      <span role="status">{error !== undefined ? translateError(error) : ''}</span>
      <button type="button" aria-label={t('retry')} onClick={cancelRecording} style={styles.button}>{t('retry')}</button>
    </div>
  )
}

/** Render one RMS level meter. */
function LevelMeter({ level }: { readonly level: number }): React.JSX.Element {
  const width = Math.min(100, Math.max(0, level * 400))
  return (
    <div style={styles.meter} aria-label={NS}>
      <div style={{ ...styles.meterFill, width: `${width}%` }} />
    </div>
  )
}

function MicrophoneIcon(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="6" y="1" width="4" height="8" rx="2" fill="currentColor" />
      <path d="M3 7v1a5 5 0 0 0 10 0V7" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 13v2M6 15h4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function StopIcon(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor" />
    </svg>
  )
}

function CancelIcon(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function SpinnerIcon(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="28 12" />
    </svg>
  )
}

const styles: Record<string, React.CSSProperties> = {
  row: { display: 'flex', alignItems: 'center', gap: '6px', padding: '2px 4px' },
  button: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', padding: '0', border: '1px solid #d0d7de', borderRadius: '6px', background: '#f6f8fa', color: '#1f2328', cursor: 'pointer' },
  meter: { width: '64px', height: '6px', background: '#eaeef2', borderRadius: '3px', overflow: 'hidden' },
  meterFill: { height: '100%', background: '#1f883d', transition: 'width 100ms linear' },
}
