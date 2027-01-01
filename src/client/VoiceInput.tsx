/** Composer voice input control. */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { InputActions } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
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
import { LANGUAGES } from '../shared/languages.ts'
import { Recording, RecordingError, audioBase64, encodeWave } from './audio.ts'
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
  readonly locked: boolean
  readonly onActiveChange: (active: boolean) => void
  readonly t: TranslateNS<typeof NS>
  readonly voice: VoiceActions
  readonly createRecording?: (onLevel: (rms: number) => void, onSamples?: (samples: Float32Array) => void) => Recording
}

/** Recording state machine phases. */
export type VoicePhase = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'feedback'

/** Minimum recording duration before the silence window can stop it. */
const MIN_RECORDING_SECONDS = 0.5

/** Render the language picker and microphone button, or the active recording state. */
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  const [phase, setPhase] = useState<VoicePhase>('idle')
  const [language, setLanguage] = useState('en')
  const [autoSend, setAutoSend] = useState(false)
  const [silenceSeconds, setSilenceSeconds] = useState(1.5)
  const [catalog, setCatalog] = useState<VoiceCatalog | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [level, setLevel] = useState(0)
  const recordingRef = useRef<Recording | undefined>(undefined)
  const controllerRef = useRef<AbortController | undefined>(undefined)
  const streamRef = useRef<RemoteStreamHandle<VoiceCatalog, never> | undefined>(undefined)
  const liveStreamRef = useRef<RemoteStreamHandle<VoiceLiveTranscript, VoiceLiveAudioChunk> | undefined>(undefined)
  const liveCompletionRef = useRef<Promise<void> | undefined>(undefined)
  const liveCompletionResolveRef = useRef<(() => void) | undefined>(undefined)
  const liveErrorRef = useRef<unknown>(undefined)
  const liveDraftRevisionRef = useRef<number | undefined>(undefined)
  const detectorRef = useRef<SilenceDetector | undefined>(undefined)
  const stopRef = useRef<(() => void) | undefined>(undefined)
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

  useEffect(() => {
    const controller = new AbortController()
    const stream = voice.follow(controller.signal)
    streamRef.current = stream
    void (async () => {
      try {
        for await (const snapshot of stream) {
          setCatalog(snapshot)
          setLanguage(snapshot.language)
          setAutoSend(snapshot.autoSend)
          setSilenceSeconds(snapshot.silenceSeconds)
        }
      } catch {
        // The stream ends when the component disposes it.
      }
    })()
    return () => {
      controller.abort()
      stream.dispose()
      streamRef.current = undefined
    }
  }, [voice])

  useEffect(() => {
    return () => {
      controllerRef.current?.abort()
      liveStreamRef.current?.dispose()
      liveStreamRef.current = undefined
      liveCompletionResolveRef.current?.()
      if (timerRef.current !== undefined) clearInterval(timerRef.current)
      void recordingRef.current?.dispose()
      recordingRef.current = undefined
      controllerRef.current = undefined
      stopRef.current = undefined
      onActiveChange(false)
    }
  }, [sessionId, onActiveChange])

  useEffect(() => () => onActiveChange(false), [onActiveChange])

  const stopRecording = useCallback(async () => {
    const recording = recordingRef.current
    const controller = controllerRef.current
    const liveStream = liveStreamRef.current
    if (recording === undefined || controller === undefined || liveStream === undefined) return
    recordingRef.current = undefined
    stopRef.current = undefined
    if (timerRef.current !== undefined) {
      clearInterval(timerRef.current)
      timerRef.current = undefined
    }
    setPhase('transcribing')
    try {
      await recording.stopLive()
      if (liveStreamRef.current !== liveStream) return
      if (liveErrorRef.current !== undefined) throw liveErrorRef.current
      liveStream.end()
      await liveCompletionRef.current
      if (liveStreamRef.current !== liveStream) return
      if (liveErrorRef.current !== undefined) throw liveErrorRef.current
      if (controller.signal.aborted) return
      const revision = liveDraftRevisionRef.current
      if (revision === undefined) throw new Error('empty')
      if (inputActions.captureInsertion().draftRev !== revision) throw new Error('stale')
      if (autoSend) inputActions.submit()
      setError(undefined)
      setPhase('idle')
      onActiveChange(false)
    } catch (transcriptionError) {
      if (liveStreamRef.current !== liveStream) return
      const error = liveErrorRef.current ?? transcriptionError
      setError(error instanceof Error ? error.message : String(error))
      setPhase('feedback')
      onActiveChange(false)
    } finally {
      if (liveStreamRef.current === liveStream) {
        liveStream.dispose()
        liveStreamRef.current = undefined
        controllerRef.current = undefined
        liveCompletionRef.current = undefined
        liveCompletionResolveRef.current = undefined
      }
      await recording.dispose()
    }
  }, [autoSend, inputActions, onActiveChange])

  const startRecording = useCallback(async () => {
    if (phase !== 'idle' || locked) return
    const controller = new AbortController()
    let insertion = inputActions.captureInsertion()
    controllerRef.current = controller
    const detector = new SilenceDetector({ ...DEFAULT_SILENCE_OPTIONS, silenceSeconds, minRecordingSeconds: MIN_RECORDING_SECONDS })
    detectorRef.current = detector
    liveErrorRef.current = undefined
    liveDraftRevisionRef.current = undefined
    const recording = (createRecording ?? ((onLevel, onSamples) => new Recording(() => {}, '', onLevel, onSamples)))((rms) => {
      setLevel(rms)
      if (detector.feed(rms)) stopRef.current?.()
    }, (samples) => {
      const liveStream = liveStreamRef.current
      if (liveStream === undefined || controller.signal.aborted) return
      try {
        liveStream.send({ audioBase64: audioBase64(encodeWave(samples)) })
      } catch (error) {
        liveErrorRef.current = error
        controller.abort()
        stopRef.current?.()
      }
    })
    recordingRef.current = recording
    setPhase('requesting')
    onActiveChange(true)
    try {
      await recording.start((recordingError) => {
        setError(recordingError.kind)
        void stopRecording()
      })
    } catch (recordingError) {
      if (controller.signal.aborted) return
      controller.abort()
      liveStreamRef.current?.dispose()
      liveStreamRef.current = undefined
      recordingRef.current = undefined
      controllerRef.current = undefined
      liveCompletionResolveRef.current?.()
      onActiveChange(false)
      setError(recordingError instanceof RecordingError ? recordingError.kind : 'unavailable')
      setPhase('feedback')
      return
    }
    if (controller.signal.aborted) {
      await recording.dispose()
      return
    }
    const liveStream = voice.transcribeLive({ language }, controller.signal)
    liveStreamRef.current = liveStream
    const completion = Promise.withResolvers<void>()
    liveCompletionRef.current = completion.promise
    liveCompletionResolveRef.current = completion.resolve
    setPhase('recording')
    setRecordingSeconds(0)
    const startedAt = Date.now()
    timerRef.current = setInterval(() => setRecordingSeconds((Date.now() - startedAt) / 1000), 100)
    stopRef.current = () => { void stopRecording() }
    void (async () => {
      try {
        let finished = false
        let visibleText = ''
        for await (const update of liveStream) {
          if (controller.signal.aborted || liveStreamRef.current !== liveStream || finished) return
          finished = update.final
          if (inputActions.captureInsertion().draftRev !== insertion.draftRev) throw new Error('stale')
          const nextText = update.preview ?? visibleText + update.text
          if (nextText === visibleText) continue
          const extendsPreview = visibleText !== '' && nextText.startsWith(visibleText)
          const span = extendsPreview ? { ...insertion, start: insertion.end } : insertion
          const replacement = extendsPreview ? nextText.slice(visibleText.length) : nextText
          if (!inputActions.insertText(replacement, span)) throw new Error('stale')
          visibleText = nextText
          await Promise.resolve()
          if (controller.signal.aborted || liveStreamRef.current !== liveStream) return
          const { draftRev } = inputActions.captureInsertion()
          insertion = { start: insertion.start, end: insertion.start + visibleText.length, draftRev }
          liveDraftRevisionRef.current = visibleText.trim() ? draftRev : undefined
        }
        if (!finished) throw new Error('interrupted')
      } catch (error) {
        if (!controller.signal.aborted) {
          liveErrorRef.current = error
          controller.abort()
          stopRef.current?.()
        }
      } finally {
        completion.resolve()
      }
    })()
  }, [phase, locked, inputActions, silenceSeconds, createRecording, onActiveChange, stopRecording, voice, language])

  const cancelRecording = useCallback(() => {
    controllerRef.current?.abort()
    liveStreamRef.current?.dispose()
    liveStreamRef.current = undefined
    stopRef.current = undefined
    if (timerRef.current !== undefined) {
      clearInterval(timerRef.current)
      timerRef.current = undefined
    }
    void recordingRef.current?.dispose()
    recordingRef.current = undefined
    controllerRef.current = undefined
    liveCompletionResolveRef.current?.()
    liveCompletionRef.current = undefined
    liveCompletionResolveRef.current = undefined
    liveErrorRef.current = undefined
    liveDraftRevisionRef.current = undefined
    setPhase('idle')
    setError(undefined)
    setRecordingSeconds(0)
    setLevel(0)
    onActiveChange(false)
  }, [onActiveChange])

  const retry = useCallback(() => {
    setPhase('idle')
    setError(undefined)
    setRecordingSeconds(0)
    setLevel(0)
    onActiveChange(false)
  }, [onActiveChange])

  const changeLanguage = useCallback((next: string) => {
    setLanguage(next)
    void voice.configure({ language: next }).then((result) => { if (!result.ok) setError(result.error.message) })
  }, [voice])

  const changeAutoSend = useCallback((next: boolean) => {
    setAutoSend(next)
    void voice.configure({ autoSend: next })
  }, [voice])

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
      <div style={styles.row}>
        <select aria-label={t('language')} value={language} onChange={(event) => changeLanguage(event.target.value)} style={styles.select}>
          {LANGUAGES.map((entry) => <option key={entry.code} value={entry.code}>{entry.name}</option>)}
        </select>
        <label style={styles.checkbox}>
          <input type="checkbox" checked={autoSend} onChange={(event) => changeAutoSend(event.target.checked)} />
          {t('autoSend')}
        </label>
        <button type="button" aria-label={t('start')} disabled={locked} onClick={() => void startRecording()} style={styles.button}>
          <MicrophoneIcon />
        </button>
        <span style={styles.preparation} title={preparation?.message ?? preparationLabel}>
          {preparationLabel}
          {preparationProgress !== undefined ? ` ${preparationProgress}` : ''}
          {preparation?.phase === 'unprepared' ? <button type="button" onClick={prepare} style={styles.link}>{t('prepare')}</button> : null}
          {preparation?.phase === 'failed' || preparation?.phase === 'cancelled' ? <button type="button" onClick={prepare} style={styles.link}>{t('retry')}</button> : null}
          {preparation?.phase === 'checking' || preparation?.phase === 'downloading' || preparation?.phase === 'verifying' || preparation?.phase === 'loading' ? <button type="button" onClick={cancelPreparation} style={styles.link}>{t('cancelPreparation')}</button> : null}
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
        <button type="button" aria-label={t('stop')} onClick={() => void stopRecording()} style={styles.button}>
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
      <button type="button" aria-label={t('retry')} onClick={retry} style={styles.button}>{t('retry')}</button>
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
  select: { fontSize: '12px', maxWidth: '120px' },
  checkbox: { display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px' },
  button: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', padding: '0', border: '1px solid #d0d7de', borderRadius: '6px', background: '#f6f8fa', color: '#1f2328', cursor: 'pointer' },
  link: { border: 'none', background: 'none', color: '#0969da', cursor: 'pointer', fontSize: '12px', padding: '0 2px' },
  preparation: { display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: '#57606a' },
  meter: { width: '64px', height: '6px', background: '#eaeef2', borderRadius: '3px', overflow: 'hidden' },
  meterFill: { height: '100%', background: '#1f883d', transition: 'width 100ms linear' },
}
