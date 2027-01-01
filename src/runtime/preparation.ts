/** Host-owned TinyASR preparation state machine and serialized inference queue. */
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import type { VoiceLiveTranscript, VoicePreparationState } from '../shared/types.ts'
import { modelCodeForLanguage, packForLanguage, type LanguagePack } from '../shared/languages.ts'
import { LiveTranscript, type SessionEvent } from './transcript.ts'
import { PACK_ASSETS, SHARED_ASSETS, type AssetEntry } from './manifest.ts'
import { downloadAsset, PreparationError, type DownloadProgress } from './download.ts'

/** Locate the package root that owns the built worker file. */
function findPackageRoot(startUrl: string): string {
  let current = dirname(fileURLToPath(startUrl))
  while (current !== dirname(current)) {
    if (existsSync(join(current, 'package.json'))) return current
    current = dirname(current)
  }
  return current
}

/** Keep one cache file for each verified compressed asset pin. */
function cachePathForAsset(modelDir: string, asset: AssetEntry): string {
  return join(modelDir, `${asset.name}.${asset.sha256}`)
}

interface InitMessage {
  readonly type: 'init'
  readonly asrPath: string
  readonly vadPath: string
  readonly paraPath: string
  readonly beam: number
}
interface TranscribeMessage {
  readonly type: 'transcribe'
  readonly id: number
  readonly language: string
  readonly pcm: Float32Array
}
interface StreamStartMessage {
  readonly type: 'stream-start'
  readonly id: number
  readonly language: string
}
interface StreamPushMessage {
  readonly type: 'stream-push'
  readonly id: number
  readonly pcm: Float32Array
}
interface StreamFinishMessage {
  readonly type: 'stream-finish'
  readonly id: number
}
interface StreamCancelMessage {
  readonly type: 'stream-cancel'
  readonly id: number
}
interface DisposeMessage {
  readonly type: 'dispose'
}
interface ReadyMessage {
  readonly type: 'ready'
}
interface ResultMessage {
  readonly type: 'result'
  readonly id: number
  readonly text: string
  readonly language: string
}
interface StreamReadyMessage {
  readonly type: 'stream-ready'
  readonly id: number
}
interface StreamPartialMessage {
  readonly type: 'stream-partial'
  readonly id: number
  readonly events: readonly SessionEvent[]
  readonly language: string
}
interface StreamFinishedMessage {
  readonly type: 'stream-finished'
  readonly id: number
  readonly events: readonly SessionEvent[]
  readonly language: string
}
interface ErrorMessage {
  readonly type: 'error'
  readonly id?: number
  readonly message: string
}
type WorkerMessage = InitMessage | TranscribeMessage | StreamStartMessage | StreamPushMessage | StreamFinishMessage | StreamCancelMessage | DisposeMessage
type WorkerResponse = ReadyMessage | ResultMessage | StreamReadyMessage | StreamPartialMessage | StreamFinishedMessage | ErrorMessage
interface PendingRequest {
  readonly resolve: (value: { readonly text: string; readonly language: string }) => void
  readonly reject: (error: Error) => void
}

/** Own the preparation task, the worker, and the serialized transcription queue. */
export class TinyAsrPreparation extends EventEmitter {
  private state: VoicePreparationState = { phase: 'unprepared' }
  private task: Promise<void> | undefined
  private controller: AbortController | undefined
  private worker: Worker | undefined
  private ready: Promise<void> | undefined
  private preparedPack: LanguagePack | undefined
  private nextRequestId = 0
  private readonly pending = new Map<number, PendingRequest>()
  private disposed = false

  constructor(
    private readonly dataRoot: string,
    private readonly origin: string,
    private readonly beam: number,
  ) {
    super()
  }

  snapshot(): VoicePreparationState {
    return this.state
  }

  subscribe(listener: () => void): () => void {
    this.on('change', listener)
    return () => { this.off('change', listener) }
  }

  private update(patch: Partial<VoicePreparationState>): void {
    this.state = { ...this.state, ...patch }
    this.emit('change')
  }

  /** Prepare the pack that recognizes one language. */
  prepare(language: string, signal?: AbortSignal): Promise<void> {
    const pack = packForLanguage(language)
    if (pack === undefined) return Promise.reject(new PreparationError('integrity', `Unsupported language ${language}`))
    return this.preparePack(pack, signal)
  }

  private async preparePack(pack: LanguagePack, signal?: AbortSignal): Promise<void> {
    if (this.disposed) throw new PreparationError('cancelled', 'Preparation was disposed')
    if (this.preparedPack === pack && this.worker !== undefined && this.ready !== undefined) {
      await this.ready
      return
    }
    if (this.task !== undefined) {
      await this.task.catch(() => {})
      return this.preparePack(pack, signal)
    }
    const controller = new AbortController()
    const linked = signal === undefined ? controller.signal : AbortSignal.any([signal, controller.signal])
    this.controller = controller
    this.task = this.run(pack, linked).finally(() => {
      this.task = undefined
      this.controller = undefined
    })
    await this.task
  }

  private async run(pack: LanguagePack, signal: AbortSignal): Promise<void> {
    const assets = [...SHARED_ASSETS, PACK_ASSETS[pack]] as readonly AssetEntry[]
    const modelDir = join(this.dataRoot, 'models')
    await mkdir(modelDir, { recursive: true })
    this.update({ phase: 'checking', resource: pack })
    for (const asset of assets) {
      signal.throwIfAborted()
      const path = cachePathForAsset(modelDir, asset)
      this.update({ phase: 'downloading', resource: asset.name, completedBytes: 0, totalBytes: asset.bytes })
      await downloadAsset(this.origin, asset, path, signal, (progress: DownloadProgress) => {
        this.update({ phase: 'downloading', resource: progress.resource, completedBytes: progress.completedBytes, totalBytes: progress.totalBytes })
      })
      this.update({ phase: 'verifying', resource: asset.name })
    }
    this.update({ phase: 'loading', resource: pack })
    await this.startWorker(
      cachePathForAsset(modelDir, PACK_ASSETS[pack]!),
      cachePathForAsset(modelDir, SHARED_ASSETS[0]!),
      cachePathForAsset(modelDir, SHARED_ASSETS[2]!),
    )
    this.preparedPack = pack
    this.update({ phase: 'ready', resource: pack })
  }

  private async startWorker(asrPath: string, vadPath: string, paraPath: string): Promise<void> {
    await this.stopWorker()
    const workerPath = join(findPackageRoot(import.meta.url), 'lib', 'runtime', 'worker.js')
    const worker = new Worker(workerPath)
    this.worker = worker
    this.ready = new Promise<void>((resolve, reject) => {
      const onMessage = (message: WorkerResponse) => {
        if (message.type === 'ready') {
          worker.off('message', onMessage)
          resolve()
        } else if (message.type === 'error') {
          worker.off('message', onMessage)
          reject(new PreparationError('unknown', message.message))
        }
      }
      const onError = (error: Error) => {
        worker.off('message', onMessage)
        reject(error)
      }
      worker.on('message', onMessage)
      worker.on('error', onError)
      worker.postMessage({ type: 'init', asrPath, vadPath, paraPath, beam: this.beam } satisfies InitMessage)
    })
    await this.ready
    worker.on('error', (error) => {
      for (const pending of this.pending.values()) pending.reject(error)
      this.pending.clear()
    })
  }

  private waitForStreamResponse(
    worker: Worker,
    id: number,
    expectedType: 'stream-ready' | 'stream-partial' | 'stream-finished',
    signal: AbortSignal,
    request: StreamStartMessage | StreamPushMessage | StreamFinishMessage,
  ): Promise<StreamReadyMessage | StreamPartialMessage | StreamFinishedMessage> {
    signal.throwIfAborted()
    if (worker !== this.worker) throw new PreparationError('cancelled', 'TinyASR worker was stopped')
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.off('message', onMessage)
        worker.off('error', onError)
        worker.off('exit', onExit)
        signal.removeEventListener('abort', onAbort)
      }
      const onMessage = (message: WorkerResponse) => {
        if (message.type === 'error' && message.id === id) {
          cleanup()
          reject(new PreparationError('unknown', message.message))
        } else if (message.type === expectedType && message.id === id) {
          cleanup()
          resolve(message)
        }
      }
      const onError = (error: Error) => {
        cleanup()
        reject(error)
      }
      const onExit = () => onError(new PreparationError('cancelled', 'TinyASR worker was stopped'))
      const onAbort = () => onError(new PreparationError('cancelled', 'Transcription was cancelled'))
      signal.addEventListener('abort', onAbort, { once: true })
      worker.on('message', onMessage)
      worker.on('error', onError)
      worker.on('exit', onExit)
      worker.postMessage(request satisfies WorkerMessage)
    })
  }

  private async stopWorker(): Promise<void> {
    const worker = this.worker
    this.worker = undefined
    this.ready = undefined
    for (const pending of this.pending.values()) {
      pending.reject(new PreparationError('cancelled', 'TinyASR worker was stopped'))
    }
    this.pending.clear()
    if (worker !== undefined) await worker.terminate()
  }

  /** Transcribe one float32 recording with the pack for one language. */
  async transcribe(pcm: Float32Array, language: string, signal: AbortSignal): Promise<{ readonly text: string; readonly language: string }> {
    const pack = packForLanguage(language)
    if (pack === undefined) throw new PreparationError('integrity', `Unsupported language ${language}`)
    await this.preparePack(pack, signal)
    const worker = this.worker
    if (worker === undefined) throw new PreparationError('unknown', 'TinyASR worker is not running')
    const id = ++this.nextRequestId
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.off('message', onMessage)
        signal.removeEventListener('abort', onAbort)
        this.pending.delete(id)
      }
      const onMessage = (message: WorkerResponse) => {
        if (message.type === 'result' && message.id === id) {
          cleanup()
          resolve({ text: message.text, language: message.language })
        } else if (message.type === 'error' && message.id === id) {
          cleanup()
          reject(new PreparationError('unknown', message.message))
        }
      }
      const onAbort = () => {
        cleanup()
        reject(new PreparationError('cancelled', 'Transcription was cancelled'))
      }
      signal.addEventListener('abort', onAbort, { once: true })
      worker.on('message', onMessage)
      this.pending.set(id, { resolve, reject })
      worker.postMessage({ type: 'transcribe', id, language: modelCodeForLanguage(language), pcm } satisfies TranscribeMessage)
    })
  }

  /** Stream one live float32 recording through one TinyASR session. */
  async *transcribeLive(
    chunks: AsyncIterable<Float32Array>,
    language: string,
    signal: AbortSignal,
  ): AsyncIterable<Pick<VoiceLiveTranscript, 'text' | 'preview' | 'wordTimings' | 'language' | 'final'>> {
    const pack = packForLanguage(language)
    if (pack === undefined) throw new PreparationError('integrity', `Unsupported language ${language}`)
    await this.preparePack(pack, signal)
    const worker = this.worker
    if (worker === undefined) throw new PreparationError('unknown', 'TinyASR worker is not running')
    const id = ++this.nextRequestId
    const transcript = new LiveTranscript()
    let previousPreview = ''
    let finished = false
    try {
      await this.waitForStreamResponse(worker, id, 'stream-ready', signal, { type: 'stream-start', id, language: modelCodeForLanguage(language) })
      for await (const pcm of chunks) {
        const response = await this.waitForStreamResponse(worker, id, 'stream-partial', signal, { type: 'stream-push', id, pcm })
        if (response.type !== 'stream-partial') throw new PreparationError('unknown', 'TinyASR returned an invalid live response')
        const update = transcript.apply(response.events, false)
        if (update.text === '' && update.preview === previousPreview) {
          // Silence still releases upload capacity. Omitting preview keeps the current draft intact.
          yield { text: '', wordTimings: [], language: response.language, final: false }
          continue
        }
        previousPreview = update.preview
        yield { ...update, wordTimings: transcript.edgeTimings(false), language: response.language, final: false }
      }
      const response = await this.waitForStreamResponse(worker, id, 'stream-finished', signal, { type: 'stream-finish', id })
      if (response.type !== 'stream-finished') throw new PreparationError('unknown', 'TinyASR returned an invalid final response')
      finished = true
      const update = transcript.apply(response.events, true)
      yield { ...update, wordTimings: transcript.edgeTimings(true), language: response.language, final: true }
    } finally {
      if (!finished) worker.postMessage({ type: 'stream-cancel', id } satisfies StreamCancelMessage)
    }
  }

  /** Cancel the running preparation and release the worker. */
  async cancel(): Promise<void> {
    this.controller?.abort()
    await this.task?.catch(() => {})
    await this.stopWorker()
    this.preparedPack = undefined
    this.update({ phase: 'cancelled' })
  }

  /** Release the worker and every listener. */
  async dispose(): Promise<void> {
    if (this.disposed) return
    this.disposed = true
    this.controller?.abort()
    await this.task?.catch(() => {})
    await this.stopWorker()
    this.removeAllListeners()
  }
}
