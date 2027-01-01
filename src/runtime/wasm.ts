/** Load and address the shipped TinyASR WebAssembly build. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { TINYASR_VERSION, WASM_ASSET } from './manifest.ts'
import { verifyAssetBytes } from './verify.ts'

/** The TinyASR C API exports this worker uses. */
export interface TinyAsrExports {
  readonly memory: WebAssembly.Memory
  tinyasr_alloc(length: number): number
  tinyasr_dealloc(pointer: number, length: number): void
  tinyasr_version(): number
  tinyasr_load(asrPointer: number, asrLength: number, vadPointer: number, vadLength: number, err: number, errLen: number): number
  tinyasr_set_para(models: number, paraPointer: number, paraLength: number, err: number, errLen: number): number
  tinyasr_free(models: number): void
  tinyasr_clock(): number
  tinyasr_session_new(models: number, lang: number, clock: number, beam: number, lowCpu: number, err: number, errLen: number): number
  tinyasr_session_push(session: number, pcm: number, sampleCount: number): number
  tinyasr_session_finish(session: number): number
  tinyasr_session_lang(session: number): number
  tinyasr_session_free(session: number): void
  tinyasr_file_new(models: number, lang: number, beam: number, err: number, errLen: number): number
  tinyasr_file_push(file: number, pcm: number, sampleCount: number): void
  tinyasr_file_finish(file: number): void
  tinyasr_file_next(file: number): number
  tinyasr_file_lang(file: number): number
  tinyasr_file_free(file: number): void
}

/** Allocate, copy, and read NUL-terminated strings in the TinyASR memory. */
export class WasmMemory {
  constructor(readonly exports: TinyAsrExports) {}

  private view(): Uint8Array {
    return new Uint8Array(this.exports.memory.buffer)
  }

  alloc(length: number): number {
    return this.exports.tinyasr_alloc(length)
  }

  dealloc(pointer: number, length: number): void {
    this.exports.tinyasr_dealloc(pointer, length)
  }

  writeBytes(bytes: Uint8Array): [number, number] {
    const pointer = this.alloc(bytes.length)
    this.view().set(bytes, pointer)
    return [pointer, bytes.length]
  }

  writeString(text: string): [number, number] {
    return this.writeBytes(new TextEncoder().encode(`${text}\0`))
  }

  readString(pointer: number): string {
    if (pointer === 0) return ''
    const memory = this.view()
    let end = pointer
    while (memory[end] !== 0) end++
    return new TextDecoder().decode(memory.slice(pointer, end))
  }
}

/** Instantiate one verified TinyASR WebAssembly build. */
export async function loadTinyAsr(bytes: Uint8Array): Promise<WasmMemory> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  const module = await WebAssembly.compile(buffer)
  const instance = await WebAssembly.instantiate(module, { env: { now: () => performance.now() / 1000 } })
  const exports = instance.exports as unknown as TinyAsrExports
  const version = exports.tinyasr_version()
  if (version !== TINYASR_VERSION) throw new Error(`TinyASR WASM version is ${version}; the manifest pins ${TINYASR_VERSION}`)
  return new WasmMemory(exports)
}

/** Read and verify the WASM build shipped inside this package. */
export async function loadShippedWasm(): Promise<WasmMemory> {
  const bytes = new Uint8Array(readFileSync(fileURLToPath(new URL('../../runtime/tinyasr.wasm', import.meta.url))))
  verifyAssetBytes(bytes, WASM_ASSET)
  return loadTinyAsr(bytes)
}
