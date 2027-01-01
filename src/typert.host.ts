/** Host Typert contribution for the voice mode Remote namespace. */
import { METHODS, hostInvocation } from './typert.methods.ts'
import {
  voiceCatalogSchema,
  voiceLiveAudioChunkSchema,
  voiceLiveTranscriptSchema,
  voiceLiveTranscriptionRequestSchema,
  voiceSelectionPatchSchema,
  voiceTranscriptSchema,
  voiceTranscriptionRequestSchema,
} from './typert.schemas.ts'

/** Host contribution registered with the Typert registry. */
export const TYPERT = {
  package: 'ds-voice-mode',
  face: 'host',
  schemas: [
    { name: 'VoiceCatalog', create: () => voiceCatalogSchema },
    { name: 'VoiceTranscript', create: () => voiceTranscriptSchema },
    { name: 'VoiceLiveTranscriptionRequest', create: () => voiceLiveTranscriptionRequestSchema },
    { name: 'VoiceLiveAudioChunk', create: () => voiceLiveAudioChunkSchema },
    { name: 'VoiceLiveTranscript', create: () => voiceLiveTranscriptSchema },
    { name: 'VoiceTranscriptionRequest', create: () => voiceTranscriptionRequestSchema },
    { name: 'VoiceSelectionPatch', create: () => voiceSelectionPatchSchema },
  ],
  model: { services: [], events: [], objects: [] },
  get invocations() {
    return Object.entries(METHODS).map(([endpoint, spec]) => hostInvocation(endpoint, spec))
  },
} as const
