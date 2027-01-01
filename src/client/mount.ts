/** Mount the voice mode Client plugin. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { RemoteResult, RemoteStreamHandle, TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import type {
  VoiceCatalog,
  VoiceLiveAudioChunk,
  VoiceLiveTranscript,
  VoiceLiveTranscriptionRequest,
  VoiceSelectionPatch,
  VoiceTranscript,
  VoiceTranscriptionRequest,
} from '../shared/types.ts'
import { VoiceInput } from './VoiceInput.tsx'
import { NS, en, zh } from './locales.ts'

/** Client-side Remote namespace map for voice mode. */
declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteNamespaceMap {
    voice: {
      catalog(): Promise<RemoteResult<VoiceCatalog>>
      follow(signal: AbortSignal): RemoteStreamHandle<VoiceCatalog, never>
      transcribe(request: VoiceTranscriptionRequest, signal: AbortSignal): Promise<RemoteResult<VoiceTranscript>>
      transcribeLive(request: VoiceLiveTranscriptionRequest, signal: AbortSignal): RemoteStreamHandle<VoiceLiveTranscript, VoiceLiveAudioChunk>
      prepare(): Promise<RemoteResult<void>>
      cancelPreparation(): Promise<RemoteResult<void>>
      configure(patch: VoiceSelectionPatch): Promise<RemoteResult<void>>
    }
  }
}

/** Client dependencies the module loader waits for. The plugin mounts its own Remote namespace, so the outer list must not wait for `remote:voice`. */
export const inject = ['remote', 'slots', 'locale']

/** Mount the Remote contribution, locale, and composer slot. */
export async function mountVoiceInput(ctx: Context, contribution: TypertRemoteContribution): Promise<() => Promise<void>> {
  const disposeRemote = await ctx.remote.$mount(contribution)
  // `$mount` registered `remote:voice`; the inner list waits for it after the mount.
  const ui = ctx.inject(['remote', 'remote:voice', 'slots', 'locale'], (scope: Context) => {
    scope.effect(() => scope.locale.register(NS, { zh, en }))
    const voice = scope.remote.voice
    scope.slots.inject('conversation.input.activity', () => scope.slots.register({
      name: 'conversation.input.activity',
      locale: NS,
      inject: () => ({ voice }),
    }, VoiceInput))
  })
  try {
    await ui
  } catch (error) {
    await ui.dispose()
    await disposeRemote()
    throw error
  }
  return async () => {
    await ui.dispose()
    await disposeRemote()
  }
}
