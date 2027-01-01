/** Zod wire schemas shared by the Host descriptor and the Client remote contribution. */
import { z } from 'zod'

/** Loose wire schemas accept unknown fields. */
export const voiceProviderSchema = z.object({
  id: z.literal('tinyasr'),
  name: z.string(),
  location: z.literal('host-local'),
  languages: z.array(z.string()),
})
export const voicePreparationSchema = z.object({
  phase: z.enum(['unprepared', 'checking', 'downloading', 'verifying', 'loading', 'ready', 'failed', 'cancelled']),
  resource: z.string().optional(),
  completedBytes: z.number().optional(),
  totalBytes: z.number().optional(),
  message: z.string().optional(),
})
export const voiceCatalogSchema = z.object({
  provider: voiceProviderSchema,
  preparation: voicePreparationSchema,
  language: z.string(),
  autoSend: z.boolean(),
  silenceSeconds: z.number(),
  liveChunkAcknowledgements: z.boolean().optional(),
  maxAudioBytes: z.number(),
  maxDurationSeconds: z.number(),
})
export const voiceTranscriptSchema = z.object({
  text: z.string(),
  audioSeconds: z.number(),
  inferenceSeconds: z.number(),
})
export const voiceTranscriptionRequestSchema = z.object({
  audioBase64: z.string(),
  language: z.string(),
})
export const voiceLiveTranscriptionRequestSchema = z.object({
  language: z.string(),
})
export const voiceLiveAudioChunkSchema = z.object({
  audioBase64: z.string(),
})
const wordTimingFields = {
  startSeconds: z.number(),
  endSeconds: z.number(),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
}
export const voiceLiveTranscriptSchema = z.object({
  text: z.string(),
  preview: z.string().optional(),
  wordTimings: z.array(z.object(wordTimingFields)).optional(),
  final: z.boolean(),
  audioSeconds: z.number(),
  language: z.string(),
  inferenceSeconds: z.number().optional(),
})
export const voiceSelectionPatchSchema = z.object({
  language: z.string().optional(),
  autoSend: z.boolean().optional(),
  silenceSeconds: z.number().optional(),
})

/** Strict wire schemas reject unknown fields. */
export const voiceProviderStrictSchema = z.strictObject({
  id: z.literal('tinyasr'),
  name: z.string(),
  location: z.literal('host-local'),
  languages: z.array(z.string()),
})
export const voicePreparationStrictSchema = z.strictObject({
  phase: z.enum(['unprepared', 'checking', 'downloading', 'verifying', 'loading', 'ready', 'failed', 'cancelled']),
  resource: z.string().optional(),
  completedBytes: z.number().optional(),
  totalBytes: z.number().optional(),
  message: z.string().optional(),
})
export const voiceCatalogStrictSchema = z.strictObject({
  provider: voiceProviderStrictSchema,
  preparation: voicePreparationStrictSchema,
  language: z.string(),
  autoSend: z.boolean(),
  silenceSeconds: z.number(),
  liveChunkAcknowledgements: z.boolean().optional(),
  maxAudioBytes: z.number(),
  maxDurationSeconds: z.number(),
})
export const voiceTranscriptStrictSchema = z.strictObject({
  text: z.string(),
  audioSeconds: z.number(),
  inferenceSeconds: z.number(),
})
export const voiceTranscriptionRequestStrictSchema = z.strictObject({
  audioBase64: z.string(),
  language: z.string(),
})
export const voiceLiveTranscriptionRequestStrictSchema = z.strictObject({
  language: z.string(),
})
export const voiceLiveAudioChunkStrictSchema = z.strictObject({
  audioBase64: z.string(),
})
export const voiceLiveTranscriptStrictSchema = z.strictObject({
  text: z.string(),
  preview: z.string().optional(),
  wordTimings: z.array(z.strictObject(wordTimingFields)).optional(),
  final: z.boolean(),
  audioSeconds: z.number(),
  language: z.string(),
  inferenceSeconds: z.number().optional(),
})
export const voiceSelectionPatchStrictSchema = z.strictObject({
  language: z.string().optional(),
  autoSend: z.boolean().optional(),
  silenceSeconds: z.number().optional(),
})
