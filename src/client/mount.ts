/** Mount the voice mode Client plugin. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { RemoteResult, RemoteStreamHandle, TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import type { VoiceCatalog, VoiceSelectionPatch, VoiceTranscript, VoiceTranscriptionRequest } from '../shared/types.ts'
import { VoiceInput } from './VoiceInput.tsx'
import { NS, en, zh } from './locales.ts'

/** Client-side Remote namespace map for voice mode. */
declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteNamespaceMap {
    voice: {
      catalog(): Promise<RemoteResult<VoiceCatalog>>
      follow(signal: AbortSignal): RemoteStreamHandle<VoiceCatalog, never>
      transcribe(request: VoiceTranscriptionRequest, signal: AbortSignal): Promise<RemoteResult<VoiceTranscript>>
      prepare(): Promise<RemoteResult<void>>
      cancelPreparation(): Promise<RemoteResult<void>>
      configure(patch: VoiceSelectionPatch): Promise<RemoteResult<void>>
    }
  }
}

/** Client dependencies the module loader waits for. */
export const inject = ['remote', 'remote:voice', 'slots', 'locale']

/** Mount the Remote contribution, locale, and composer slot. */
export async function mountVoiceInput(ctx: Context, contribution: TypertRemoteContribution): Promise<() => Promise<void>> {
  const disposeRemote = await ctx.remote.$mount(contribution)
  const ui = ctx.inject(['remote', 'remote:voice', 'slots', 'locale'], () => {
    ctx.effect(() => ctx.locale.register(NS, { zh, en }))
    const voice = ctx.remote.voice
    ctx.slots.inject('conversation.input.activity', () => ctx.slots.register({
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
