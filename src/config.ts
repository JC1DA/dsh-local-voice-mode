/** Schemastery configuration for the voice mode Host plugin. */
import { type Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { MODEL_ORIGIN } from './runtime/manifest.ts'

/** Host configuration. Volatile fields are editable through the Settings service. */
export interface Config {
  /** Model cache root. */
  dataRoot: string
  /** Model download origins in preference order. */
  modelOrigins: string[]
  /** Saved language hint. */
  language: Volatile<string>
  /** Whether auto-send is on. */
  autoSend: Volatile<boolean>
  /** Silence window in seconds. */
  silenceSeconds: Volatile<number>
  /** Maximum decoded WAV bytes per request, including headers. */
  maxAudioBytes: number
  /** Maximum audio duration per request in seconds. */
  maxDurationSeconds: number
  /** Preparation timeout in milliseconds. */
  prepareTimeoutMs: number
  /** Inference timeout in milliseconds. */
  inferenceTimeoutMs: number
  /** Stream idle timeout in milliseconds. */
  idleTimeoutMs: number
  /** TinyASR beam width. */
  beam: number
}

/** Raw profile values before Schemastery resolves volatile fields. */
export type RawConfig = Omit<Config, 'language' | 'autoSend' | 'silenceSeconds'> & {
  language: string
  autoSend: boolean
  silenceSeconds: number
}

/** Schemastery config schema. */
export const Config: z<Partial<RawConfig>, Config> = z.object({
  dataRoot: z.string().min(1).required(),
  modelOrigins: z.array(z.string().pattern(/^https?:\/\/[^\s]+$/)).min(1).default([MODEL_ORIGIN]),
  language: z.string().min(1).default('en').volatile(),
  autoSend: z.boolean().default(false).volatile(),
  silenceSeconds: z.number().min(0.5).max(10).default(1.5).volatile(),
  maxAudioBytes: z.natural().min(46).default(4 * 1024 * 1024),
  maxDurationSeconds: z.number().min(1).max(600).default(120),
  prepareTimeoutMs: z.natural().min(1).default(3_600_000),
  inferenceTimeoutMs: z.natural().min(1).default(120_000),
  idleTimeoutMs: z.natural().max(Number.MAX_SAFE_INTEGER).default(300_000),
  beam: z.natural().min(0).max(4).default(1),
})
