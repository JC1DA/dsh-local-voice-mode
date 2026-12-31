/** Pure silence-window detector fed by 100 ms RMS windows. */

/** Detector settings. */
export interface SilenceOptions {
  /** RMS at or above this value counts as speech. */
  readonly speechThreshold: number
  /** RMS below this value counts as silence. */
  readonly silenceThreshold: number
  /** Duration of one RMS window in milliseconds. */
  readonly windowMilliseconds: number
  /** Continuous silence after speech that stops the recording, in seconds. */
  readonly silenceSeconds: number
  /** Minimum recording duration before a stop decision, in seconds. */
  readonly minRecordingSeconds: number
}

/** Default detector settings. */
export const DEFAULT_SILENCE_OPTIONS: SilenceOptions = {
  speechThreshold: 0.02,
  silenceThreshold: 0.01,
  windowMilliseconds: 100,
  silenceSeconds: 1.5,
  minRecordingSeconds: 0.5,
}

/** Detect the configured silence window from synthetic or measured RMS windows. */
export class SilenceDetector {
  private windowCount = 0
  private speechStarted = false
  private silenceWindowCount = 0

  constructor(private readonly options: SilenceOptions = DEFAULT_SILENCE_OPTIONS) {}

  /** Reset every counter. */
  reset(): void {
    this.windowCount = 0
    this.speechStarted = false
    this.silenceWindowCount = 0
  }

  /** Whether speech has started. */
  get hasSpeech(): boolean {
    return this.speechStarted
  }

  /** Elapsed window time in seconds. */
  get elapsedSeconds(): number {
    return (this.windowCount * this.options.windowMilliseconds) / 1000
  }

  /**
   * Feed one RMS window.
   * @param rms - measured RMS level.
   * @returns whether the silence window has expired and the recording should stop.
   */
  feed(rms: number): boolean {
    this.windowCount++
    if (rms >= this.options.speechThreshold) {
      this.speechStarted = true
      this.silenceWindowCount = 0
      return false
    }
    if (!this.speechStarted) return false
    if (rms < this.options.silenceThreshold) this.silenceWindowCount++
    const silenceMilliseconds = this.silenceWindowCount * this.options.windowMilliseconds
    const elapsedMilliseconds = this.windowCount * this.options.windowMilliseconds
    return silenceMilliseconds >= this.options.silenceSeconds * 1000
      && elapsedMilliseconds >= this.options.minRecordingSeconds * 1000
  }
}
