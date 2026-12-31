Status: draft
Created: 2026-12-31T01:49:00Z

# Voice mode first version Specification

| Author(s) | Tags |
| --- | --- |
| DeepSeek Harness voice mode contributors | voice, TinyASR, DSH, local-only, PDD |

# Summary

- **What it does:** adds a language picker and a microphone button to the DSH composer, records audio in the browser, transcribes it on the Host with TinyASR, and inserts the transcript into the draft.
- **Entrypoints:**
  - Recording state machine and silence detector: The Client component moves through five states and stops recording on user action, silence, or cancellation.

[Plan](plans/2026-12-31-0149-voice-mode-first-version.md) · [Research](research/tinyasr.md) · [Proof strategy](research/2026-12-31-0149-voice-mode-first-version.md#proof-strategy)

```mermaid
flowchart LR
    U[User] --> C[Client component]
    C -->|base64 WAV| H[Host service]
    H -->|PCM float32| W[TinyASR worker]
    W -->|text| H
    H -->|transcript| C
    C -->|insertText| D[Composer draft]
```

**Caption:** The user drives the Client component. The Client sends one recording to the Host. The Host runs the worker. The worker returns text. The Client inserts the text into the draft.

Scope: the first version has one provider, one language per recording, one complete recording per transcription, and no streaming captions.

Preconditions: the browser grants microphone access. The Host has verified model assets. The composer permits editing.

Postconditions: the transcript enters the draft. The microphone tracks stop. The worker request settles. The recording is never written to disk.

Observable effects: the composer draft changes. The preparation state changes. The Settings document changes when the user saves preferences.

Security boundaries: audio stays on the Host machine. The Client never downloads model files. The Host never sends audio to the download origin. The plugin has no cloud provider.

## Decisions

- **Language identification:** the `auto` option needs the `tinylid` asset. **Answer:** the first version has no `auto` option. The asset is pinned but not loaded.
- **Model loading:** the file-based C API fails in the WebAssembly build. **Answer:** the Host loads the model pack and Silero VAD from memory.
- **WASM build:** the Host ships the WASM build. **Answer:** the Host verifies its SHA-256 at load.
- **Sending:** the Client uses the host composer for sending. **Answer:** the Client does not bypass the composer submit action.
- **Client tests:** the DSH client test runtime is not loaded. **Answer:** the Client tests use a local translate stub.
- **Browser UI check:** the browser tools use a proxy that blocks loopback. **Answer:** the server response was checked with curl.

# Entrypoints

## 1. Recording state machine and silence detector

- **Description:** The Client component moves through five states and stops recording on user action, silence, or cancellation.

### Formal Spec

<details><summary>Formal spec</summary>

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/VoiceInput.tsx#L1-L10)

```ts
type RecordingState = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'feedback'
interface RecordingController {
  // The component starts in idle and reaches recording only after microphone access.
  start(): Promise<void>
  // Stop or silence moves recording to transcribing.
  stop(): Promise<void>
  // Cancellation stops the microphone and aborts the Remote call from any state.
  cancel(): Promise<void>
  // The transcript enters the draft only while the revision is current.
  insert(text: string): boolean
  retry(): void
}
interface SilenceDetector {
  // The silence detector stops after silenceSeconds of continuous silence following speech.
  feed(rms: number): boolean
  reset(): void
  readonly hasSpeech: boolean
  readonly elapsedSeconds: number
}
```

</details>

### Formal Model

<details><summary>Formal model</summary>

[`research/tinyasr.md`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/research/tinyasr.md#L1-L10)

```ts
// Not written yet.
```

</details>

### Invariants

<details><summary>The component starts in idle and reaches recording only after microphone access.</summary>

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> requesting: microphone click
    requesting --> recording: recorder start
    requesting --> idle: permission denied
```

**Caption:** Green states are reachable. The red edge is the permission denial.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/VoiceInput.tsx#L1-L10)

```ts
type RecordingState = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'feedback'
    // The component starts in idle and reaches recording only after microphone access.
    state === 'idle' at construction
    start() => state === 'requesting'
    recorder start => state === 'recording'
    permission denial => state === 'idle'
```

**Tests**

<details><summary>Scenario: idle shows the picker and microphone button</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: idle shows the picker and microphone button
  Given the component is mounted
  When  the render completes
  Then  the language picker is visible
  And   the microphone button is visible
```

</details>

<details><summary>Scenario: microphone click requests access</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: microphone click requests access
  Given the component is idle
  When  the user clicks the microphone button
  Then  the state is requesting
  And   the spinner is visible
```

</details>

</details>

<details><summary>Stop or silence moves recording to transcribing.</summary>

```mermaid
stateDiagram-v2
    recording --> transcribing: Stop click
    recording --> transcribing: silence window
    transcribing --> feedback: Host result
```

**Caption:** The recording state leaves on Stop or silence. The Host result settles the feedback state.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/VoiceInput.tsx#L1-L10)

```ts
type RecordingState = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'feedback'
    // Stop or silence moves recording to transcribing.
    stop() while recording => state === 'transcribing'
    detector feed() returns true while recording => state === 'transcribing'
    Host result => state === 'feedback'
```

**Tests**

<details><summary>Scenario: Stop sends the recording</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: Stop sends the recording
  Given the component is recording
  When  the user clicks Stop
  Then  the state is transcribing
  And   the Host receives one base64 WAV
```

</details>

<details><summary>Scenario: silence sends the recording</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: silence sends the recording
  Given the component is recording
  And   the detector returns true
  When  the detector fires
  Then  the state is transcribing
  And   the Host receives one base64 WAV
```

</details>

</details>

<details><summary>Cancellation stops the microphone and aborts the Remote call from any state.</summary>

```mermaid
stateDiagram-v2
    idle --> [*]: unmount
    requesting --> [*]: cancel
    recording --> [*]: cancel
    transcribing --> [*]: cancel
    feedback --> [*]: unmount
```

**Caption:** Every state has a cancellation edge. The cancellation releases the microphone and the worker request.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/VoiceInput.tsx#L1-L10)

```ts
type RecordingState = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'feedback'
    // Cancellation stops the microphone and aborts the Remote call from any state.
    cancel() from any state => tracks stop
    cancel() from any state => AudioContext closes
    cancel() from any state => Remote signal aborts
    unmount() => onActiveChange(false)
```

**Tests**

<details><summary>Scenario: Cancel stops the recording</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: Cancel stops the recording
  Given the component is recording
  When  the user clicks Cancel
  Then  the recorder stops
  And   the Remote call is aborted
  And   the state is idle
```

</details>

<details><summary>Scenario: unmount releases the microphone</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: unmount releases the microphone
  Given the component is recording
  When  the component unmounts
  Then  the recorder stops
  And   onActiveChange is called with false
```

</details>

</details>

<details><summary>A late result from a cancelled recording is discarded.</summary>

```mermaid
sequenceDiagram
    C->>H: transcribe
    C->>C: cancel
    H-->>C: late result
    C->>C: discard
```

**Caption:** The Host result arrives after cancellation. The component discards it.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/VoiceInput.tsx#L1-L10)

```ts
type RecordingState = 'idle' | 'requesting' | 'recording' | 'transcribing' | 'feedback'
    // A late result from a cancelled recording is discarded.
    cancel() before Host result => result is discarded
    cancel() before Host result => state stays idle
```

**Tests**

<details><summary>Scenario: late result is discarded</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: late result is discarded
  Given the component is transcribing
  When  the user cancels
  And   the Host returns a result
  Then  the draft does not change
  And   the state stays idle
```

</details>

</details>

<details><summary>The silence detector stops after silenceSeconds of continuous silence following speech.</summary>

```mermaid
flowchart LR
    A[speech window] --> B[silence window]
    B -->|speech| A
    B -->|silenceSeconds| C[stop]
```

**Caption:** Speech resets the silence window. The stop fires after the configured window.

**Formal spec**

[`src/client/silence.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/silence.ts#L1-L10)

```ts
class SilenceDetector {
    // The silence detector stops after silenceSeconds of continuous silence following speech.
    feed(rms >= speechThreshold) => hasSpeech = true, silenceWindowCount = 0
    feed(rms < silenceThreshold) after speech => silenceWindowCount++
    silenceWindowCount * windowMilliseconds >= silenceSeconds * 1000 => stop
}
```

**Tests**

<details><summary>Scenario: speech then silence stops</summary>

```gherkin
@test @planned @silence.spec.ts
Scenario: speech then silence stops
  Given the detector defaults
  When  the detector receives one speech window
  And   the detector receives fifteen silence windows
  Then  the detector returns true
```

</details>

<details><summary>Scenario: speech resets the silence window</summary>

```gherkin
@test @planned @silence.spec.ts
Scenario: speech resets the silence window
  Given the detector defaults
  When  the detector receives one speech window
  And   the detector receives ten silence windows
  And   the detector receives one speech window
  And   the detector receives ten silence windows
  Then  the detector returns false
```

</details>

</details>

<details><summary>The silence detector never stops before minRecordingSeconds.</summary>

```mermaid
flowchart LR
    A[elapsed < minRecordingSeconds] --> B[no stop]
    C[elapsed >= minRecordingSeconds] --> D[stop when silence window expires]
```

**Caption:** The elapsed time gates the stop decision.

**Formal spec**

[`src/client/silence.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/silence.ts#L1-L10)

```ts
class SilenceDetector {
    // The silence detector never stops before minRecordingSeconds.
    elapsedSeconds < minRecordingSeconds => feed() returns false
    elapsedSeconds >= minRecordingSeconds => feed() may return true
}
```

**Tests**

<details><summary>Scenario: short recording does not stop</summary>

```gherkin
@test @planned @silence.spec.ts
Scenario: short recording does not stop
  Given the detector defaults
  When  the detector receives one speech window
  And   the detector receives four silence windows
  Then  the detector returns false
```

</details>

</details>

<details><summary>The encoder writes canonical 16 kHz mono PCM16 WAV.</summary>

```mermaid
flowchart LR
    A[float32 samples] --> B[clamp -1..1]
    B --> C[round to int16]
    C --> D[44-byte header]
    D --> E[little-endian data]
```

**Caption:** The encoder clamps, rounds, and writes the header.

**Formal spec**

[`src/client/audio.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/audio.ts#L1-L10)

```ts
function encodeWave(samples: Float32Array): Uint8Array {
    // The encoder writes canonical 16 kHz mono PCM16 WAV.
    bytes[0..3] = 'RIFF'
    bytes[8..11] = 'WAVE'
    sampleRate = 16000
    channelCount = 1
    bitsPerSample = 16
    dataLength = samples.length * 2
}
```

**Tests**

<details><summary>Scenario: known samples encode</summary>

```gherkin
@test @planned @audio.spec.ts
Scenario: known samples encode
  Given samples [0, 0.5, -0.5, 1, -1]
  When  encodeWave runs
  Then  the header is 44 bytes
  And   the data is little-endian int16
  And   the sample rate is 16000
```

</details>

</details>

<details><summary>The Host validates the WAV header and length.</summary>

```mermaid
flowchart LR
    A[base64] --> B[canonical base64]
    B --> C[RIFF WAVE]
    C --> D[fmt PCM mono 16 kHz]
    D --> E[data length]
    E --> F[decode]
```

**Caption:** The Host rejects invalid audio before decoding.

**Formal spec**

[`src/runtime/wav.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/runtime/wav.ts#L1-L10)

```ts
function decodeWav(bytes: Uint8Array, maxDurationSeconds: number): DecodedWav {
    // The Host validates the WAV header and length.
    header is 44 bytes
    RIFF and WAVE markers
    PCM, mono, 16000 Hz, 16-bit
    data length matches bytes
    duration <= maxDurationSeconds
}
```

**Tests**

<details><summary>Scenario: invalid header is rejected</summary>

```gherkin
@test @planned @wav.spec.ts
Scenario: invalid header is rejected
  Given a WAV with a wrong RIFF marker
  When  decodeWav runs
  Then  the decoder throws a WavError
```

</details>

<details><summary>Scenario: wrong sample rate is rejected</summary>

```gherkin
@test @planned @wav.spec.ts
Scenario: wrong sample rate is rejected
  Given a WAV with a 8000 Hz sample rate
  When  decodeWav runs
  Then  the decoder throws a WavError
```

</details>

</details>

<details><summary>The language picker lists every language code and maps each to one pack.</summary>

```mermaid
flowchart LR
    A[74 codes] --> B[packForLanguage]
    B --> C[37 packs]
```

**Caption:** Every code maps to one pack. Every pack is reachable.

**Formal spec**

[`src/shared/languages.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/shared/languages.ts#L1-L10)

```ts
const LANGUAGES: LanguageEntry[] = [...]
function packForLanguage(code: string): LanguagePack | undefined {
    // The language picker lists every language code and maps each to one pack.
    LANGUAGES.length = 74
    packForLanguage(code) => LanguagePack | undefined
    every pack is reachable from at least one code
}
```

**Tests**

<details><summary>Scenario: every language maps to a pack</summary>

```gherkin
@test @planned @languages.spec.ts
Scenario: every language maps to a pack
  Given the language table
  When  packForLanguage runs for every code
  Then  every code returns a pack
  And   the pack set has 37 entries
```

</details>

</details>

<details><summary>The Host verifies every model file size and SHA-256 before loading.</summary>

```mermaid
flowchart LR
    A[download] --> B[size check]
    B --> C[SHA-256 check]
    C --> D[gunzip]
    D --> E[uncompressed size check]
    E --> F[load]
```

**Caption:** The Host rejects wrong sizes and hashes before gunzip.

**Formal spec**

[`src/runtime/verify.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/runtime/verify.ts#L1-L10)

```ts
function verifyAssetBytes(bytes: Uint8Array, asset: AssetEntry): void {
    // The Host verifies every model file size and SHA-256 before loading.
    bytes.length = asset.bytes
    sha256(bytes) = asset.sha256
}
function verifyGunzippedBytes(bytes: Uint8Array, asset: AssetEntry): void {
    gunzip(bytes).length = asset.uncompressedBytes
}
```

**Tests**

<details><summary>Scenario: wrong size is rejected</summary>

```gherkin
@test @planned @manifest.spec.ts
Scenario: wrong size is rejected
  Given an asset with a wrong size
  When  verifyAssetBytes runs
  Then  the verifier throws an AssetVerificationError
```

</details>

<details><summary>Scenario: wrong hash is rejected</summary>

```gherkin
@test @planned @manifest.spec.ts
Scenario: wrong hash is rejected
  Given an asset with a wrong hash
  When  verifyAssetBytes runs
  Then  the verifier throws an AssetVerificationError
```

</details>

</details>

<details><summary>The Host serializes inference and honors AbortSignal.</summary>

```mermaid
sequenceDiagram
    C->>H: transcribe 1
    C->>H: transcribe 2
    H->>W: request 1
    W-->>H: result 1
    H->>W: request 2
    W-->>H: result 2
```

**Caption:** The Host runs one request at a time. The second request waits.

**Formal spec**

[`src/runtime/preparation.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/runtime/preparation.ts#L1-L10)

```ts
class TinyAsrPreparation {
    // The Host serializes inference and honors AbortSignal.
    transcribe(request, signal) => signal.throwIfAborted()
    transcribe(request, signal) => one worker request at a time
    cancel() => pending requests reject
    dispose() => worker terminates
}
```

**Tests**

<details><summary>Scenario: disposal releases the worker</summary>

```gherkin
@test @planned @audio.client.spec.ts
Scenario: disposal releases the worker
  Given a preparation with a worker
  When  dispose runs
  Then  the worker terminates
  And   the preparation state is disposed
```

</details>

</details>

<details><summary>The transcript enters the draft only while the revision is current.</summary>

```mermaid
flowchart LR
    A[captureInsertion] --> B[record]
    B --> C[transcribe]
    C --> D{revision current?}
    D -->|yes| E[insertText]
    D -->|no| F[keep pending]
```

**Caption:** The insertion checks the draft revision. A conflict keeps the transcript pending.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/VoiceInput.tsx#L1-L10)

```ts
interface VoiceInputProps {
    // The transcript enters the draft only while the revision is current.
    captureInsertion() => span
    insertText(text, span) => draft changes only when span is current
    insertText(text, span) => false when span is stale
    submit() => composer submits the draft
}
```

**Tests**

<details><summary>Scenario: current revision inserts</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: current revision inserts
  Given the component captured the revision
  When  the Host returns a transcript
  Then  insertText is called
  And   the draft contains the transcript
```

</details>

<details><summary>Scenario: stale revision keeps the transcript pending</summary>

```gherkin
@test @planned @voice-input.client.spec.tsx
Scenario: stale revision keeps the transcript pending
  Given the draft changed during transcription
  When  the Host returns a transcript
  Then  insertText is not called
  And   the feedback state offers Insert
```

</details>

</details>

<details><summary>The plugin has no cloud provider and never logs audio or transcripts.</summary>

```mermaid
flowchart LR
    A[microphone] --> B[Host memory]
    B --> C[worker memory]
    C --> D[draft]
    B -.->|never| E[disk]
    B -.->|never| F[network]
```

**Caption:** Audio stays in memory. The plugin never writes recordings or sends audio to a third party.

**Formal spec**

[`package.json`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/package.json#L1-L10)

```json
{
    // The plugin has no cloud provider and never logs audio or transcripts.
    "dependencies": {
      "no cloud speech provider": true
    },
    "no audio bytes logged": true,
    "no transcripts logged": true,
    "no recordings written to disk": true
}
```

**Tests**

<details><summary>Scenario: no cloud provider</summary>

```gherkin
@test @planned @package.json
Scenario: no cloud provider
  Given the package manifest
  When  the dependencies are read
  Then  no cloud speech provider is listed
```

</details>

</details>

# Glossary

<details><summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Terms

**DSH**:
The DeepSeek Harness process that runs plugins and owns the session.
_Avoid_: Harness, DSH process

**Host**:
The DSH process that runs plugins and owns the session.
_Avoid_: server, backend

**Client**:
The browser page that renders the DSH Web UI.
_Avoid_: frontend, browser app

**TinyASR**:
The speech recognition library and its model files.
_Avoid_: tinyasr, ASR model

**Model pack**:
One gzip-compressed TinyASR language pack.
_Avoid_: language model, pack file

**Composer**:
The DSH text input and submit control.
_Avoid_: input bar, editor

**Draft**:
The unsent text in the composer.
_Avoid_: buffer, text

**Slot**:
A named place in the DSH UI where a plugin renders a component.
_Avoid_: component, place

**Remote**:
A Host method that the Client calls through the DSH bridge.
_Avoid_: RPC, API

**INT4**:
4-bit integer quantization. TinyASR uses it to reduce model size.
_Avoid_: int4, quantization

**VAD**:
Voice activity detection. It finds speech in audio.
_Avoid_: silence detector

**RMS**:
Root mean square. The plugin uses it as a measure of audio level.
_Avoid_: level, volume

**PCM16 WAV**:
A WAV file with 16-bit integer samples. The Host accepts this format.
_Avoid_: WAV, audio file

**PDD Kit**:
Proof-Driven Development Kit, version 0.0.20.
_Avoid_: PDD

**Plan**:
A Markdown file under `plans/` that states behavior and rules.
_Avoid_: spec

**Proof**:
A check that the code follows the approved rules.
_Avoid_: verification

**Test**:
One concrete example of an invariant, with real values, checked against the running app.
_Avoid_: SPOT

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code.

## Relationships

- The Client component calls the Host **Remote**.
- The Host service owns the TinyASR worker.
- The worker returns text to the Host.
- The Host returns the transcript to the Client.
- The Client inserts the transcript into the **Draft**.

## Flagged ambiguities

- The browser UI check is open. The browser tools use a proxy that blocks loopback.
- The `auto` language option is out of scope. The `tinylid` asset is pinned but not loaded.

## Trusted Computing Base

**Browser clock and AudioContext** *(assumed)*:
The browser provides a monotonic clock and a working AudioContext. → [`src/client/audio.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/audio.ts#L1-L10)

**DSH services** *(assumed)*:
The Host provides the Settings service and the Typert gateway. → [`src/service.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/service.ts#L1-L10)

**TinyASR WebAssembly build** *(assumed)*:
The TinyASR WebAssembly build is correct at the pinned commit. → [`runtime/tinyasr.wasm`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/runtime/tinyasr.wasm)

**Model assets** *(assumed)*:
The model assets are correct at the pinned Hugging Face commit. → [`src/runtime/manifest.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/runtime/manifest.ts#L1-L10)

</details>
