/** The silence detector stops only after the configured window and minimum duration. */
import { describe, expect, it } from 'vitest'
import { DEFAULT_SILENCE_OPTIONS, SilenceDetector } from '../src/client/silence.ts'

const options = { ...DEFAULT_SILENCE_OPTIONS, speechThreshold: 0.02, silenceThreshold: 0.01, windowMilliseconds: 100, silenceSeconds: 1.5, minRecordingSeconds: 0.5 }

describe('SilenceDetector', () => {
  it('starts speech above the speech threshold and resets the silence timer', () => {
    const detector = new SilenceDetector(options)
    expect(detector.feed(0.005)).toBe(false)
    expect(detector.hasSpeech).toBe(false)
    expect(detector.feed(0.03)).toBe(false)
    expect(detector.hasSpeech).toBe(true)
    expect(detector.feed(0.005)).toBe(false)
    expect(detector.feed(0.005)).toBe(false)
    expect(detector.feed(0.03)).toBe(false)
    expect(detector.feed(0.005)).toBe(false)
  })

  it('stops after the silence window following speech', () => {
    const detector = new SilenceDetector(options)
    expect(detector.feed(0.03)).toBe(false)
    for (let index = 0; index < 14; index++) expect(detector.feed(0.005)).toBe(false)
    expect(detector.feed(0.005)).toBe(true)
  })

  it('never stops before the minimum recording duration', () => {
    const short = new SilenceDetector({ ...options, minRecordingSeconds: 2 })
    expect(short.feed(0.03)).toBe(false)
    for (let index = 0; index < 18; index++) expect(short.feed(0.005)).toBe(false)
    expect(short.feed(0.005)).toBe(true)
  })

  it('does not stop before speech starts', () => {
    const detector = new SilenceDetector(options)
    for (let index = 0; index < 100; index++) expect(detector.feed(0.005)).toBe(false)
    expect(detector.hasSpeech).toBe(false)
  })

  it('ignores levels between the thresholds without resetting speech', () => {
    const detector = new SilenceDetector(options)
    expect(detector.feed(0.03)).toBe(false)
    for (let index = 0; index < 14; index++) expect(detector.feed(0.015)).toBe(false)
    for (let index = 0; index < 14; index++) expect(detector.feed(0.005)).toBe(false)
    expect(detector.feed(0.005)).toBe(true)
  })

  it('resets every counter', () => {
    const detector = new SilenceDetector(options)
    detector.feed(0.03)
    detector.feed(0.005)
    detector.reset()
    expect(detector.hasSpeech).toBe(false)
    expect(detector.elapsedSeconds).toBe(0)
    expect(detector.feed(0.005)).toBe(false)
  })
})
