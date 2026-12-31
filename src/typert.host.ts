/** Host Typert contribution for the voice mode Remote namespace. */
import { METHODS, hostInvocation } from './typert.methods.ts'
import {
  voiceCatalogSchema,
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
    { name: 'VoiceTranscriptionRequest', create: () => voiceTranscriptionRequestSchema },
    { name: 'VoiceSelectionPatch', create: () => voiceSelectionPatchSchema },
  ],
  model: { services: [], events: [], objects: [] },
  get invocations() {
    return Object.entries(METHODS).map(([endpoint, spec]) => hostInvocation(endpoint, spec))
  },
} as const
