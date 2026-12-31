/** Shared Host and Client contracts for voice mode. */

/** The one provider this bundle registers. */
export interface VoiceProviderInfo {
  /** Stable provider id. */
  readonly id: 'tinyasr'
  /** Display name. */
  readonly name: string
  /** Processing location. */
  readonly location: 'host-local'
  /** Accepted language hints. */
  readonly languages: readonly string[]
}

/** Host-owned model preparation state. */
export interface VoicePreparationState {
  /** Current phase. */
  readonly phase: 'unprepared' | 'checking' | 'downloading' | 'verifying' | 'loading' | 'ready' | 'failed' | 'cancelled'
  /** Resource name while a download or load runs. */
  readonly resource?: string
  /** Completed bytes while a download runs. */
  readonly completedBytes?: number
  /** Total bytes while a download runs. */
  readonly totalBytes?: number
  /** Failure message. */
  readonly message?: string
}

/** One catalog snapshot sent to the browser. */
export interface VoiceCatalog {
  /** Provider facts. */
  readonly provider: VoiceProviderInfo
  /** Current preparation state. */
  readonly preparation: VoicePreparationState
  /** Saved language hint. */
  readonly language: string
  /** Whether auto-send is on. */
  readonly autoSend: boolean
  /** Silence window in seconds. */
  readonly silenceSeconds: number
  /** Maximum decoded WAV bytes. */
  readonly maxAudioBytes: number
  /** Maximum recording duration in seconds. */
  readonly maxDurationSeconds: number
}

/** Final transcription. */
export interface VoiceTranscript {
  /** Recognized text. */
  readonly text: string
  /** Measured audio duration in seconds. */
  readonly audioSeconds: number
  /** Measured inference duration in seconds. */
  readonly inferenceSeconds: number
}

/** One transcription request. */
export interface VoiceTranscriptionRequest {
  /** Canonical PCM16 WAV encoded as base64. */
  readonly audioBase64: string
  /** Language hint. */
  readonly language: string
}

/** User preference changes. */
export interface VoiceSelectionPatch {
  /** New language hint. */
  readonly language?: string
  /** New auto-send value. */
  readonly autoSend?: boolean
  /** New silence window in seconds. */
  readonly silenceSeconds?: number
}
