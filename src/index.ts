/** Host plugin entry for voice mode. */
import { Context } from '@deepseek-ai/cordis'
import { VoiceModeService } from './service.ts'
import { Config, type RawConfig } from './config.ts'

export { Config }
export type { RawConfig }
export const inject = ['typert', 'settings']
export const name = 'ds-voice-mode'

/** Activate the voice mode Host plugin. */
export function apply(ctx: Context, config: Partial<RawConfig>): void {
  ctx.plugin(VoiceModeService, config)
}
