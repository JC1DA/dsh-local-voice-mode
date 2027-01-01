/** Typert method facts shared by the Host descriptor and the Client remote contribution. */
import { PACKAGE_NAME } from './shared/package.ts'
import { z } from 'zod'
import type { InvocationDescriptor, TypertRemoteMethodSpec } from '@deepseek-ai/dsh-typert-protocol'
import {
  voiceCatalogSchema,
  voiceCatalogStrictSchema,
  voiceLiveAudioChunkSchema,
  voiceLiveTranscriptSchema,
  voiceLiveTranscriptionRequestSchema,
  voiceLiveTranscriptionRequestStrictSchema,
  voiceLiveTranscriptStrictSchema,
  voiceSelectionPatchSchema,
  voiceSelectionPatchStrictSchema,
  voiceTranscriptSchema,
  voiceTranscriptionRequestSchema,
  voiceTranscriptionRequestStrictSchema,
} from './typert.schemas.ts'

/** Cordis service key that owns the Remote methods. */
const SERVICE = 'voiceMode'
/** Wire namespace exposed to the browser. */
const NAMESPACE = 'voice'

/** One strict codec for a wire value. */
function codec(schema: z.ZodType<object>, typeSymbol: string, description?: string) {
  return {
    mode: 'strict' as const,
    typeSymbol,
    create: () => schema,
    ...(description === undefined ? {} : { description }),
    jsonSchema: z.toJSONSchema(schema),
  }
}

/** One JSON parameter with loose and strict codecs. */
function parameter(
  name: string,
  typeSymbol: string,
  schema: z.ZodType<object>,
  strictSchema: z.ZodType<object>,
  description?: string,
) {
  return {
    name,
    source: 'json' as const,
    ...(description === undefined ? {} : { description }),
    codec: codec(schema, typeSymbol, description),
    strictCodec: codec(strictSchema, typeSymbol, description),
  }
}

/** The void result codec used by actions that return nothing. */
const voidResult = {
  mode: 'strict' as const,
  typeSymbol: 'void',
  create: () => z.void(),
  jsonSchemaError: 'typert tool schema: unsupported void value',
}

/** The catalog result codec. */
const catalogResult = {
  ...codec(voiceCatalogSchema, `${PACKAGE_NAME}#VoiceCatalog`, 'Complete voice mode catalog.'),
  strictCodec: codec(voiceCatalogStrictSchema, `${PACKAGE_NAME}#VoiceCatalog`, 'Complete voice mode catalog.'),
}

/** The transcript result codec. */
const transcriptResult = codec(voiceTranscriptSchema, `${PACKAGE_NAME}#VoiceTranscript`, 'Final transcript without adding a Session event.')
/** The live transcript result codec. */
const liveTranscriptResult = {
  ...codec(voiceLiveTranscriptSchema, `${PACKAGE_NAME}#VoiceLiveTranscript`, 'Newly confirmed text and the current preview of the recording.'),
  strictCodec: codec(voiceLiveTranscriptStrictSchema, `${PACKAGE_NAME}#VoiceLiveTranscript`, 'Newly confirmed text and the current preview of the recording.'),
}
/** The live audio chunk codec. */
const liveAudioChunkCodec = codec(voiceLiveAudioChunkSchema, `${PACKAGE_NAME}#VoiceLiveAudioChunk`, 'One canonical WAV chunk from a live recording.')

/** The Remote method specs keyed by endpoint. */
export const METHODS = {
  'voice/catalog': {
    service: SERVICE,
    description: 'Read the current provider, preparation state, and user preferences.',
    invocation: { kind: 'direct' as const },
    parameters: [],
    result: catalogResult,
  },
  'voice/follow': {
    service: SERVICE,
    description: 'Follow preparation state changes independently of recording lifetimes.',
    mode: 'stream' as const,
    invocation: { kind: 'direct' as const },
    parameters: [],
    cancellation: { parameter: 'signal' },
    result: catalogResult,
  },
  'voice/transcribe': {
    service: SERVICE,
    description: 'Transcribe one canonical PCM16 WAV recording.',
    invocation: { kind: 'direct' as const },
    parameters: [
      parameter(
        'request',
        `${PACKAGE_NAME}#VoiceTranscriptionRequest`,
        voiceTranscriptionRequestSchema,
        voiceTranscriptionRequestStrictSchema,
        'Audio and language hint.',
      ),
    ],
    cancellation: { parameter: 'signal' },
    result: transcriptResult,
  },
  'voice/transcribeLive': {
    service: SERVICE,
    description: 'Transcribe canonical PCM16 WAV chunks while the recording continues.',
    mode: 'stream' as const,
    invocation: { kind: 'direct' as const },
    parameters: [
      parameter(
        'request',
        `${PACKAGE_NAME}#VoiceLiveTranscriptionRequest`,
        voiceLiveTranscriptionRequestSchema,
        voiceLiveTranscriptionRequestStrictSchema,
        'Language hint for the live recording.',
      ),
    ],
    uplink: { codec: liveAudioChunkCodec },
    cancellation: { parameter: 'signal' },
    result: liveTranscriptResult,
  },
  'voice/prepare': {
    service: SERVICE,
    description: 'Start or join one Host-owned model preparation task.',
    invocation: { kind: 'direct' as const },
    parameters: [],
    result: voidResult,
  },
  'voice/cancelPreparation': {
    service: SERVICE,
    description: 'Cancel the running preparation task and release its worker.',
    invocation: { kind: 'direct' as const },
    parameters: [],
    result: voidResult,
  },
  'voice/configure': {
    service: SERVICE,
    description: 'Save the language hint, auto-send preference, and silence window.',
    invocation: { kind: 'direct' as const },
    parameters: [
      parameter(
        'patch',
        `${PACKAGE_NAME}#VoiceSelectionPatch`,
        voiceSelectionPatchSchema,
        voiceSelectionPatchStrictSchema,
        'Preference changes.',
      ),
    ],
    result: voidResult,
  },
} as const satisfies Record<string, TypertRemoteMethodSpec>

/** Build one Host invocation descriptor from a method spec. */
export function hostInvocation(endpoint: string, spec: TypertRemoteMethodSpec): InvocationDescriptor {
  const separator = endpoint.indexOf('/')
  const namespace = endpoint.slice(0, separator)
  const method = endpoint.slice(separator + 1)
  return {
    id: `${PACKAGE_NAME}#${endpoint}`,
    service: spec.service,
    namespace,
    method,
    ...(spec.description === undefined ? {} : { description: spec.description }),
    ...(spec.mode === undefined ? {} : { mode: spec.mode }),
    invocation: spec.invocation,
    parameters: spec.parameters.map((entry) => ({ ...entry, wire: entry.name })),
    ...(spec.uplink === undefined ? {} : { uplink: spec.uplink }),
    ...(spec.cancellation === undefined ? {} : { cancellation: spec.cancellation }),
    result: spec.result,
    sourceLocation: { file: 'src/typert.methods.ts', line: 1, column: 1 },
  }
}

/** The wire namespace exposed to the browser. */
export const REMOTE_NAMESPACE = NAMESPACE
