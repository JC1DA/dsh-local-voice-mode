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

it('flushes a partial frame per message and releases the same microphone only on Stop', async () => {
  const stop = vi.fn()
  const close = vi.fn(async () => {})
  const processor = {
    onaudioprocess: null as ((event: { inputBuffer: Pick<AudioBuffer, 'getChannelData'> }) => void) | null,
    connect: vi.fn(),
    disconnect: vi.fn(),
  }
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }))
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  vi.stubGlobal('AudioContext', class {
    sampleRate = 16000
    close = close
    createAnalyser() { return { getFloatTimeDomainData: vi.fn() } }
    createMediaStreamSource() { return { connect: vi.fn() } }
    createScriptProcessor() { return processor }
    createGain() { return { gain: { value: 1 }, connect: vi.fn() } }
  })
  const sizes: number[] = []
  const release = vi.fn()
  const recording = new Recording(release, '', () => {}, samples => sizes.push(samples.length))
  const capture = (length: number) => {
    const inputBuffer = { getChannelData: () => new Float32Array(length) }
    processor.onaudioprocess?.({ inputBuffer })
  }
  try {
    await recording.start()
    capture(4096)
    recording.flushLive()
    recording.flushLive()
    expect(sizes).toEqual([4096])
    expect(stop).not.toHaveBeenCalled()
    expect(close).not.toHaveBeenCalled()
    capture(4096)
    capture(4096)
    await recording.stopLive()
    expect(sizes).toEqual([4096, 8000, 192])
    expect(processor.onaudioprocess).toBeNull()
  } finally {
    await recording.dispose()
    vi.unstubAllGlobals()
  }
  expect(getUserMedia).toHaveBeenCalledOnce()
  expect(stop).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
  expect(release).toHaveBeenCalledOnce()
})
