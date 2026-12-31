/** Worker thread that owns the TinyASR model and runs inference off the main loop. */
import { readFileSync } from 'node:fs'
import { parentPort } from 'node:worker_threads'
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
interface DisposeMessage {
  readonly type: 'dispose'
}
type WorkerMessage = InitMessage | TranscribeMessage | DisposeMessage
interface ReadyMessage {
  readonly type: 'ready'
}
interface ResultMessage {
  readonly type: 'result'
  readonly id: number
  readonly text: string
  readonly language: string
}
interface ErrorMessage {
  readonly type: 'error'
  readonly id?: number
  readonly message: string
}
type WorkerResponse = ReadyMessage | ResultMessage | ErrorMessage

let memory: WasmMemory | undefined
let models = 0
let beam = 1
let disposed = false

const ERROR_BUFFER_BYTES = 512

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

function drainEvents(file: number): string {
  if (memory === undefined) throw new Error('TinyASR is not initialized')
  let text = ''
  for (;;) {
    const pointer = memory.exports.tinyasr_file_next(file)
    if (pointer === 0) break
    const events = JSON.parse(memory.readString(pointer)) as Array<{ readonly text?: unknown }>
    for (const event of events) if (typeof event.text === 'string') text += event.text
  }
  return text
}

function transcribe(message: TranscribeMessage): void {
  if (memory === undefined || models === 0) throw new Error('TinyASR is not initialized')
  const [langPointer, langLength] = memory.writeString(message.language)
  const [errPointer, errLength] = memory.writeString('')
  let file = 0
  try {
    file = memory.exports.tinyasr_file_new(models, langPointer, beam, errPointer, errLength)
    if (file === 0) throw new Error(`tinyasr_file_new failed: ${memory.readString(errPointer)}`)
    const chunkSize = 80000
    let text = ''
    for (let offset = 0; offset < message.pcm.length; offset += chunkSize) {
      const chunk = message.pcm.subarray(offset, offset + chunkSize)
      const bytes = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength)
      const [pcmPointer, pcmLength] = memory.writeBytes(bytes)
      try {
        memory.exports.tinyasr_file_push(file, pcmPointer, chunk.length)
      } finally {
        memory.dealloc(pcmPointer, pcmLength)
      }
      text += drainEvents(file)
    }
    memory.exports.tinyasr_file_finish(file)
    text += drainEvents(file)
    const languagePointer = memory.exports.tinyasr_file_lang(file)
    post({ type: 'result', id: message.id, text: text.trim(), language: memory.readString(languagePointer) })
  } finally {
    if (file !== 0) memory.exports.tinyasr_file_free(file)
    memory.dealloc(langPointer, langLength)
    memory.dealloc(errPointer, errLength)
  }
}

function dispose(): void {
  if (disposed) return
  disposed = true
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
  } else {
    dispose()
    parentPort?.close()
  }
})
