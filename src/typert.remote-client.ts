/** Browser-side Typert remote contribution for the voice mode namespace. */
import { PACKAGE_NAME } from './shared/package.ts'
import { z } from 'zod'
import { createTypertRemoteInfo } from '@deepseek-ai/dsh-typert-protocol/remote-info'
import { METHODS } from './typert.methods.ts'

/** Remote contribution mounted by the Client plugin. */
export const TYPERT_REMOTE = createTypertRemoteInfo({ package: PACKAGE_NAME, methods: METHODS }, z)

export default TYPERT_REMOTE
