/** Host plugin entry for voice mode. */
import { VoiceModeService } from './service.ts'
import { Config, type RawConfig } from './config.ts'

export { Config }
export type { RawConfig }
export const inject = ['typert']
export { PACKAGE_NAME as name } from './shared/package.ts'

/** The Host Loader constructs this service in the Gateway's owning Context. */
export default VoiceModeService
