/** Voice mode Remote controller. */
import { Context } from '@deepseek-ai/cordis'
import { EventEmitter } from 'node:events'
import { Remote, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@deepseek-ai/dsh-settings'
import { Config } from './config.ts'
import { LANGUAGES, languageByCode } from './shared/languages.ts'
import type {
  VoiceCatalog,
  VoiceLiveAudioChunk,
  VoiceLiveTranscript,
  VoiceSelectionPatch,
  VoiceTranscript,
  VoiceTranscriptionRequest,
  VoiceLiveTranscriptionRequest,
} from './shared/types.ts'
import { TinyAsrPreparation } from './runtime/preparation.ts'
import { PreparationError } from './runtime/download.ts'
import { decodeWav } from './runtime/wav.ts'

/** Editable preference fields written through the Settings service. */
interface ConfigPatch {
  readonly language?: string
  readonly autoSend?: boolean
  readonly silenceSeconds?: number
}

/** Stable Remote error details the Client can localize. */
declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    'voice/invalid-audio': { readonly reason: string }
    'voice/transcription-failed': { readonly reason: string }
    'voice/settings-unavailable': { readonly reason: string }
    'voice/invalid-selection': { readonly reason: string }
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Voice mode Remote controller. */
    voiceMode: VoiceModeService
  }
}

/** Host service that owns preparation, inference, and user preferences. */
export class VoiceModeService extends TypertRemoteService {
  // The web profile may not mount the legacy Settings service. Voice inference
  // remains available; preference writes report an actionable Remote error.
  static inject = ['typert']
  static Config = Config
  private readonly preparation: TinyAsrPreparation
  private readonly entryId: string | undefined
  private readonly listeners = new Set<() => void>()

  constructor(ctx: Context, private readonly config: Config) {
    super(ctx, 'voiceMode', { namespace: 'voice' })
    this.preparation = new TinyAsrPreparation(config.dataRoot, config.modelOrigins[0]!, config.beam)
    const fiber = ctx.fiber as unknown as { readonly entry?: { readonly options: { readonly id: string } } }
    this.entryId = fiber.entry?.options.id
    ctx.effect(() => {
      const unsubscribe = this.preparation.subscribe(() => this.changed())
      return () => {
        unsubscribe()
        void this.preparation.dispose()
      }
    })
    ctx.on('settings/document-updated', (ns) => { if (ns === this.entryId) this.changed() })
  }

  private changed(): void {
    for (const listener of this.listeners) listener()
  }

  private snapshot(): VoiceCatalog {
    return {
      provider: {
        id: 'tinyasr',
        name: 'TinyASR',
        location: 'host-local',
        languages: LANGUAGES.map((entry) => entry.code),
      },
      preparation: this.preparation.snapshot(),
      language: this.config.language.get(),
      autoSend: this.config.autoSend.get(),
      silenceSeconds: this.config.silenceSeconds.get(),
      liveChunkAcknowledgements: true,
      maxAudioBytes: this.config.maxAudioBytes,
      maxDurationSeconds: this.config.maxDurationSeconds,
    }
  }

  /** Read the current provider, preparation state, and user preferences. */
  @Remote
  catalog(): VoiceCatalog {
    return this.snapshot()
  }

  /** Follow preparation state changes independently of recording lifetimes. */
  @Remote({ mode: 'stream' })
  async *follow(signal: AbortSignal): AsyncIterable<VoiceCatalog> {
    const queue = new EventEmitter()
    const listener = () => queue.emit('change')
    this.listeners.add(listener)
    try {
      yield this.snapshot()
      while (!signal.aborted) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, this.config.idleTimeoutMs)
          const onAbort = () => {
            clearTimeout(timer)
            resolve()
          }
          signal.addEventListener('abort', onAbort, { once: true })
          queue.once('change', () => {
            clearTimeout(timer)
            signal.removeEventListener('abort', onAbort)
            resolve()
          })
        })
        if (signal.aborted) return
        yield this.snapshot()
      }
    } finally {
      this.listeners.delete(listener)
    }
  }

  /** Save the language hint, auto-send preference, and silence window. */
  @Remote
  async configure(patch: VoiceSelectionPatch): Promise<void> {
    if (patch.language !== undefined && languageByCode(patch.language) === undefined) {
      throw new RemoteError('voice/invalid-selection', `Unsupported language ${patch.language}`, { reason: 'language' })
    }
    if (patch.silenceSeconds !== undefined && (patch.silenceSeconds < 0.5 || patch.silenceSeconds > 10)) {
      throw new RemoteError('voice/invalid-selection', 'silenceSeconds must be between 0.5 and 10', { reason: 'silenceSeconds' })
    }
    const settings = this.ctx.get('settings')
    const entryId = this.entryId
    const form = entryId === undefined
      ? undefined
      : settings?.describe().find((namespace) => namespace.ns === entryId)
    if (form === undefined || settings === undefined) {
      throw new RemoteError('voice/settings-unavailable', 'Voice mode settings are unavailable', { reason: 'settings' })
    }
    if (entryId === undefined) return
    const section = form.user as Partial<ConfigPatch> | undefined
    const next: Partial<ConfigPatch> = {
      ...section,
      ...(patch.language === undefined ? {} : { language: patch.language }),
      ...(patch.autoSend === undefined ? {} : { autoSend: patch.autoSend }),
      ...(patch.silenceSeconds === undefined ? {} : { silenceSeconds: patch.silenceSeconds }),
    }
    await settings.update(entryId, next, form.revision)
    this.changed()
  }

  /** Start or join one Host-owned model preparation task. */
  @Remote
  prepare(): void {
    void this.preparation.prepare(this.config.language.get()).catch((error) => {
      this.ctx.logger.warn(error)
      this.changed()
    })
  }

  /** Cancel the running preparation task and release its worker. */
  @Remote
  async cancelPreparation(): Promise<void> {
    await this.preparation.cancel()
  }

  /** Transcribe one canonical PCM16 WAV recording. */
  @Remote
  async transcribe(request: VoiceTranscriptionRequest, signal: AbortSignal): Promise<VoiceTranscript> {
    signal.throwIfAborted()
    const encoded = request.audioBase64
    if (encoded.length > Math.ceil(this.config.maxAudioBytes / 3) * 4) {
      throw new RemoteError('voice/invalid-audio', 'Audio is invalid or exceeds the configured byte limit', { reason: 'encoding-or-size' })
    }
    const audio = Buffer.from(encoded, 'base64')
    if (audio.toString('base64') !== encoded) {
      throw new RemoteError('voice/invalid-audio', 'Audio must use canonical base64 encoding', { reason: 'canonical-base64' })
    }
    if (audio.length > this.config.maxAudioBytes) {
      throw new RemoteError('voice/invalid-audio', 'Audio exceeds the configured byte limit', { reason: 'byte-limit' })
    }
    let decoded: ReturnType<typeof decodeWav>
    try {
      decoded = decodeWav(audio, this.config.maxDurationSeconds)
    } catch (error) {
      throw new RemoteError('voice/invalid-audio', error instanceof Error ? error.message : String(error), { reason: 'invalid-wav' })
    }
    const language = languageByCode(request.language) === undefined ? this.config.language.get() : request.language
    const startedAt = performance.now()
    try {
      const result = await this.preparation.transcribe(decoded.samples, language, signal)
      const inferenceSeconds = (performance.now() - startedAt) / 1000
      return { text: result.text, audioSeconds: decoded.audioSeconds, inferenceSeconds }
    } catch (error) {
      signal.throwIfAborted()
      const reason = error instanceof Error ? error.message : String(error)
      if (error instanceof PreparationError) throw new RemoteError('voice/transcription-failed', reason, { reason: error.reason })
      throw new RemoteError('voice/transcription-failed', reason, { reason: 'unknown' })
    }
  }

  /** Transcribe canonical PCM16 WAV chunks while the recording continues. */
  @Remote({ mode: 'stream' })
  async *transcribeLive(request: VoiceLiveTranscriptionRequest, signal: AbortSignal): AsyncIterable<VoiceLiveTranscript> {
    signal.throwIfAborted()
    const language = languageByCode(request.language) === undefined ? this.config.language.get() : request.language
    const invocation = this.ctx.invocation
    if (invocation === undefined) throw new Error('Live transcription requires a Remote invocation')
    const uplink = invocation.uplink<VoiceLiveAudioChunk>()
    const maxAudioBytes = this.config.maxAudioBytes
    const maxDurationSeconds = this.config.maxDurationSeconds
    let totalAudioBytes = 0
    let totalAudioSeconds = 0
    const startedAt = performance.now()
    const chunks = (async function* (): AsyncIterable<Float32Array> {
      for await (const chunk of uplink) {
        signal.throwIfAborted()
        const encoded = chunk.audioBase64
        if (encoded.length > Math.ceil(maxAudioBytes / 3) * 4) {
          throw new RemoteError('voice/invalid-audio', 'Audio is invalid or exceeds the configured byte limit', { reason: 'encoding-or-size' })
        }
        const audio = Buffer.from(encoded, 'base64')
        if (audio.toString('base64') !== encoded) {
          throw new RemoteError('voice/invalid-audio', 'Audio must use canonical base64 encoding', { reason: 'canonical-base64' })
        }
        totalAudioBytes += audio.length
        if (totalAudioBytes > maxAudioBytes) {
          throw new RemoteError('voice/invalid-audio', 'Audio exceeds the configured byte limit', { reason: 'byte-limit' })
        }
        let decoded: ReturnType<typeof decodeWav>
        try {
          decoded = decodeWav(audio, maxDurationSeconds)
        } catch (error) {
          throw new RemoteError('voice/invalid-audio', error instanceof Error ? error.message : String(error), { reason: 'invalid-wav' })
        }
        totalAudioSeconds += decoded.audioSeconds
        if (totalAudioSeconds > maxDurationSeconds) {
          throw new RemoteError('voice/invalid-audio', 'Audio exceeds the configured duration limit', { reason: 'duration-limit' })
        }
        yield decoded.samples
      }
    })()
    try {
      for await (const piece of this.preparation.transcribeLive(chunks, language, signal)) {
        yield {
          ...piece,
          audioSeconds: totalAudioSeconds,
          ...(piece.final ? { inferenceSeconds: (performance.now() - startedAt) / 1000 } : {}),
        }
      }
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof RemoteError) throw error
      const reason = error instanceof Error ? error.message : String(error)
      if (error instanceof PreparationError) throw new RemoteError('voice/transcription-failed', reason, { reason: error.reason })
      throw new RemoteError('voice/transcription-failed', reason, { reason: 'unknown' })
    }
  }
}
