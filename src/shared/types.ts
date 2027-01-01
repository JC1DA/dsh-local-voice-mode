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
  /** Reports cumulative audioSeconds after each live chunk, including silence. */
  readonly liveChunkAcknowledgements?: boolean
  /** Maximum decoded WAV bytes per request, including headers. */
  readonly maxAudioBytes: number
  /** Maximum audio duration per request in seconds. */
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

/** One live transcription stream request. */
export interface VoiceLiveTranscriptionRequest {
  /** Language hint for the whole stream. */
  readonly language: string
}

/** One canonical WAV chunk sent during live transcription. */
export interface VoiceLiveAudioChunk {
  /** Canonical PCM16 WAV encoded as base64. */
  readonly audioBase64: string
}

/** The Client can reuse this much audio at the start of a new stream. */
export const MAX_OVERLAP_SECONDS = 2

/** One TinyASR word in stream time and UTF-16 offsets into the current preview. */
export interface VoiceWordTiming {
  readonly startSeconds: number
  readonly endSeconds: number
  readonly startOffset: number
  readonly endOffset: number
}

/** One text piece released during live transcription. */
export interface VoiceLiveTranscript {
  /** Newly confirmed words with their leading separator, if any. */
  readonly text: string
  /** Complete preview of this stream so far. Replace the last preview instead of appending text when present. */
  readonly preview?: string
  /** Word positions near the start of the preview and, on finish, near the end. */
  readonly wordTimings?: readonly VoiceWordTiming[]
  /** Whether the stream has finished. */
  readonly final: boolean
  /** Total audio duration received so far. */
  readonly audioSeconds: number
  /** Language reported by TinyASR. */
  readonly language: string
  /** Host inference time when the stream finishes. */
  readonly inferenceSeconds?: number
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
