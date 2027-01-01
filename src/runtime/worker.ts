/** Worker thread that owns the TinyASR model and runs inference off the main loop. */
import { readFileSync } from 'node:fs'
import { parentPort } from 'node:worker_threads'
import { appendWords, type SessionEvent, type TimedWord } from './transcript.ts'
import { loadShippedWasm, type WasmMemory } from './wasm.ts'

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
type WorkerMessage = InitMessage | TranscribeMessage | StreamStartMessage | StreamPushMessage | StreamFinishMessage | StreamCancelMessage | DisposeMessage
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
type WorkerResponse = ReadyMessage | ResultMessage | StreamReadyMessage | StreamPartialMessage | StreamFinishedMessage | ErrorMessage

let memory: WasmMemory | undefined
let models = 0
let beam = 1
let disposed = false
const sessions = new Map<number, number>()

const ERROR_BUFFER_BYTES = 512
const LOW_CPU_DISABLED = 0

function post(response: WorkerResponse): void {
  parentPort?.postMessage(response)
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function initialize(message: InitMessage): Promise<void> {
  if (disposed) return
  beam = message.beam
  memory = await loadShippedWasm()
  const [asrPointer, asrLength] = memory.writeBytes(readFileSync(message.asrPath))
  const [vadPointer, vadLength] = memory.writeBytes(readFileSync(message.vadPath))
  const [errPointer, errLength] = memory.writeBytes(new Uint8Array(ERROR_BUFFER_BYTES))
  try {
    models = memory.exports.tinyasr_load(asrPointer, asrLength, vadPointer, vadLength, errPointer, errLength)
    if (models === 0) throw new Error(`tinyasr_load failed: ${memory.readString(errPointer)}`)
    const [paraPointer, paraLength] = memory.writeBytes(readFileSync(message.paraPath))
    try {
      const result = memory.exports.tinyasr_set_para(models, paraPointer, paraLength, errPointer, errLength)
      if (result !== 1) throw new Error(`tinyasr_set_para failed: ${memory.readString(errPointer)}`)
    } finally {
      memory.dealloc(paraPointer, paraLength)
    }
  } finally {
    memory.dealloc(asrPointer, asrLength)
    memory.dealloc(vadPointer, vadLength)
    memory.dealloc(errPointer, errLength)
  }
  post({ type: 'ready' })
}

function drainWords(file: number, text: string): string {
  if (memory === undefined) throw new Error('TinyASR is not initialized')
  for (;;) {
    const pointer = memory.exports.tinyasr_file_next(file)
    if (pointer === 0) break
    const words = JSON.parse(memory.readString(pointer)) as TimedWord[]
    text = appendWords(text, words)
  }
  return text
}

function transcribe(message: TranscribeMessage): void {
  const result = transcribePcm(message.language, message.pcm)
  post({ type: 'result', id: message.id, text: result.text, language: result.language })
}

function transcribePcm(language: string, pcm: Float32Array): { readonly text: string; readonly language: string } {
  if (memory === undefined || models === 0) throw new Error('TinyASR is not initialized')
  const [langPointer, langLength] = memory.writeString(language)
  const [errPointer, errLength] = memory.writeBytes(new Uint8Array(ERROR_BUFFER_BYTES))
  let file = 0
  try {
    file = memory.exports.tinyasr_file_new(models, langPointer, beam, errPointer, errLength)
    if (file === 0) throw new Error(`tinyasr_file_new failed: ${memory.readString(errPointer)}`)
    const chunkSize = 80000
    let text = ''
    for (let offset = 0; offset < pcm.length; offset += chunkSize) {
      const chunk = pcm.subarray(offset, offset + chunkSize)
      const bytes = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength)
      const [pcmPointer, pcmLength] = memory.writeBytes(bytes)
      try {
        memory.exports.tinyasr_file_push(file, pcmPointer, chunk.length)
      } finally {
        memory.dealloc(pcmPointer, pcmLength)
      }
      text = drainWords(file, text)
    }
    memory.exports.tinyasr_file_finish(file)
    text = drainWords(file, text)
    const languagePointer = memory.exports.tinyasr_file_lang(file)
    return { text: text.trim(), language: memory.readString(languagePointer) }
  } finally {
    if (file !== 0) memory.exports.tinyasr_file_free(file)
    memory.dealloc(langPointer, langLength)
    memory.dealloc(errPointer, errLength)
  }
}

function startStream(message: StreamStartMessage): void {
  if (memory === undefined || models === 0) throw new Error('TinyASR is not initialized')
  const [languagePointer, languageLength] = memory.writeString(message.language)
  const [errorPointer, errorLength] = memory.writeBytes(new Uint8Array(ERROR_BUFFER_BYTES))
  try {
    const session = memory.exports.tinyasr_session_new(
      models, languagePointer, memory.exports.tinyasr_clock(), beam, LOW_CPU_DISABLED, errorPointer, errorLength,
    )
    if (session === 0) throw new Error(`tinyasr_session_new failed: ${memory.readString(errorPointer)}`)
    sessions.set(message.id, session)
    post({ type: 'stream-ready', id: message.id })
  } finally {
    memory.dealloc(languagePointer, languageLength)
    memory.dealloc(errorPointer, errorLength)
  }
}

function processStream(message: StreamPushMessage | StreamFinishMessage): void {
  if (memory === undefined) throw new Error('TinyASR is not initialized')
  const session = sessions.get(message.id)
  if (session === undefined) throw new Error('TinyASR stream is not initialized')
  try {
    const language = memory.readString(memory.exports.tinyasr_session_lang(session))
    if (message.type === 'stream-finish') {
      const pointer = memory.exports.tinyasr_session_finish(session)
      const events = JSON.parse(memory.readString(pointer)) as SessionEvent[]
      post({ type: 'stream-finished', id: message.id, events, language })
      freeSession(message.id)
      return
    }
    const { pcm } = message
    const [pcmPointer, pcmLength] = memory.writeBytes(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength))
    try {
      const pointer = memory.exports.tinyasr_session_push(session, pcmPointer, pcm.length)
      const events = JSON.parse(memory.readString(pointer)) as SessionEvent[]
      post({ type: 'stream-partial', id: message.id, events, language })
    } finally {
      memory.dealloc(pcmPointer, pcmLength)
    }
  } catch (error) {
    freeSession(message.id)
    throw error
  }
}

function freeSession(id: number): void {
  const session = sessions.get(id)
  if (session === undefined) return
  sessions.delete(id)
  memory?.exports.tinyasr_session_free(session)
}

function dispose(): void {
  if (disposed) return
  disposed = true
  for (const id of sessions.keys()) freeSession(id)
  if (memory !== undefined && models !== 0) memory.exports.tinyasr_free(models)
  models = 0
}

parentPort?.on('message', (message: WorkerMessage) => {
  if (message.type === 'init') {
    void initialize(message).catch((error: unknown) => post({ type: 'error', message: errorText(error) }))
  } else if (message.type === 'transcribe') {
    try {
      transcribe(message)
    } catch (error: unknown) {
      post({ type: 'error', id: message.id, message: errorText(error) })
    }
  } else if (message.type === 'stream-start') {
    try {
      startStream(message)
    } catch (error: unknown) {
      post({ type: 'error', id: message.id, message: errorText(error) })
    }
  } else if (message.type === 'stream-push' || message.type === 'stream-finish') {
    try {
      processStream(message)
    } catch (error: unknown) {
      post({ type: 'error', id: message.id, message: errorText(error) })
    }
  } else if (message.type === 'stream-cancel') {
    freeSession(message.id)
  } else {
    dispose()
    parentPort?.close()
  }
})
