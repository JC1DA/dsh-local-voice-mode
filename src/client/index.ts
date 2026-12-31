/** Browser entry for the voice mode Client plugin. */
import type { Context } from '@deepseek-ai/cordis'
import voiceRemote from '../typert.remote-client.ts'
import { mountVoiceInput } from './mount.ts'

export { inject } from './mount.ts'

/** Activate the voice mode Client plugin. */
export async function apply(ctx: Context): Promise<() => Promise<void>> {
  return await mountVoiceInput(ctx, voiceRemote)
}
