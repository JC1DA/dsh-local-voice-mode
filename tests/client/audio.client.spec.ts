// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Recording } from '../../src/client/audio.ts'

it('releases the recorder once', async () => {
  const onDispose = vi.fn()
  const recording = new Recording(onDispose)
  await recording.dispose()
  await recording.dispose()
  expect(onDispose).toHaveBeenCalledTimes(1)
})
