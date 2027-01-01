Status: draft

# Live local transcription in the composer

| Author(s) | Tags |
| --- | --- |
| DeepSeek Harness voice mode contributors | voice, streaming, TinyASR, composer |

# Summary

- **What it does:** sends microphone audio to the local TinyASR worker in short chunks and appends recognized text to the selected composer draft while speech continues.
- **Entrypoints:**
  - `conversation.input.activity` → `VoiceInput`: The microphone control appends selected-language TinyASR text pieces to the composer while the user speaks.

[Plan](__plan__.md) · [Research](../research/2026-12-31-2131-live-transcription.md) · [Proof strategy](../research/2026-12-31-2131-live-transcription.md#proof-strategy)

```mermaid
sequenceDiagram
    participant U as User
    participant C as VoiceInput
    participant A as Browser audio capture
    participant G as Typert Gateway
    participant H as VoiceModeService
    participant W as TinyASR worker
    U->>C: Choose language and start microphone
    C->>A: Capture 16 kHz mono PCM chunks
    C->>G: Send one canonical WAV chunk
    G->>H: Validate chunk and stream it
    H->>W: Push PCM into one TinyASR file
    W-->>H: Release a recognized text segment
    H-->>C: Stream the segment
    C-->>U: Append the segment to the composer
    U->>C: Stop or wait for silence
    C->>G: End the stream
    H-->>C: Stream the final segment
```

**Caption:** The browser keeps the microphone and the Host keeps inference. Each TinyASR text piece reaches the composer before the recording ends.

Scope covers browser PCM chunk capture, the Host uplink stream, TinyASR incremental file processing, composer insertion, cancellation, and auto-send finalization. The feature keeps audio and text in memory. It uses the selected speech language. It does not add translation, cloud speech, streaming captions outside the composer, or a second speech provider.

Preconditions include microphone permission, an active `voiceMode` service, and a prepared TinyASR language pack. Each uplink item is a canonical 16 kHz mono PCM16 WAV. The Host validates each item and enforces the existing byte and duration limits across the stream.

Postconditions include one composer insertion for each recognized TinyASR text piece, a final stream close on Stop or silence, and an auto-send action only after finalization when auto-send is enabled. Cancellation stops capture, closes the Host stream, and keeps text already inserted into the draft because the current InputActions contract has no text-removal action.

## Decisions

- **Partial text behavior:** TinyASR text pieces are appended in release order. The Client captures a fresh insertion span for each piece so user edits can continue between updates. The Client does not replace an earlier piece.
- **Audio transport:** Each browser chunk is encoded as a canonical 16 kHz mono PCM16 WAV and sent as base64. The Host decodes and validates every chunk before it reaches TinyASR.
- **Host inference:** One TinyASR file is created for one live recording. The worker pushes each chunk into that file and drains `tinyasr_file_next` after every push. The worker finishes and frees the file when the uplink ends or is cancelled.
- **Update timing:** The Client sends roughly 500 ms chunks. The UI updates when TinyASR releases a text piece. The plan does not promise a text update for every chunk.
- **Stop and silence:** Stop and the existing silence detector half-close the uplink. The Client waits for the final stream item before auto-send or feedback.
- **Cancellation:** Cancellation stops the microphone, disposes the stream, and leaves already inserted text in the composer. This preserves user text because the current `InputActions` contract does not expose a revision-safe removal operation.
- **Backpressure:** The Client keeps at most four unsent chunks. It stops with an error if the Host cannot accept the stream fast enough, so it does not grow an unbounded audio queue.
- **Privacy boundary:** Audio and transcripts remain in browser or Host memory. The feature adds no file output and no cloud speech request.
- **Intent review:** The user confirmed that live segments should append to the selected composer draft and that the planned cancellation behavior is acceptable. **Answer:** Matches my intent. [chat, 31 Dec 21:45 UTC](pdd-chat:pk15c639e1?at=2026-12-31T21%3A45%3A49.476Z&codex=01a2cbdd-b25e-7ce2-88aa-78049751d688&codex.call=exec-d1c77c02-cd1f-483b-aa58-8fee06c0fadf)

# Entrypoints

## 1. `conversation.input.activity` → [`VoiceInput`](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/client/VoiceInput.tsx#L42-L59)

- **Description:** The microphone control appends selected-language TinyASR text pieces to the composer while the user speaks.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/client/VoiceInput.tsx#L42-L59)

```typescript
export function VoiceInput(props: VoiceInputProps): React.JSX.Element {
  // A recognized TinyASR text piece is inserted into the current composer draft in release order.
  // Stop and silence wait for the final stream item before auto-send submits the draft.
  // Cancellation stops capture and leaves already inserted text in the draft.
  // proposed
}
```

</details>

### Invariants

<details>
<summary>Recognized text pieces appear in the composer while speech continues</summary>

```mermaid
stateDiagram-v2
    [*] --> Recording
    Recording --> Recording: receive segment / insert segment
    Recording --> Finalizing: Stop or silence
    Finalizing --> Idle: receive final item / keep draft
    Recording --> Idle: Cancel / stop stream and keep inserted text
```

**Caption:** Each released text piece enters the current draft during Recording. Stop waits for finalization, and Cancel keeps text already inserted.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/client/VoiceInput.tsx#L42-L59)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // A recognized TinyASR text piece is inserted into the current composer draft in release order.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: segments append in release order</summary>

```gherkin
@unit @planned @voice_input_segments_append_in_release_order
Scenario: segments append in release order
  Given the selected language is en and the composer caret is active
  When the Host stream releases "hello" and then "world"
  Then the Client inserts "hello" and then "world" in the same order
```

</details>

<details>
<summary>Scenario: a changed draft accepts the next segment at the current caret</summary>

```gherkin
@unit @planned @voice_input_segments_follow_current_caret
Scenario: a changed draft accepts the next segment at the current caret
  Given the user edits the composer after the first segment
  When the Host releases the second segment
  Then the Client captures the current insertion span before inserting it
```

</details>

</details>

<details>
<summary>Stop and silence finalize the stream before auto-send</summary>

```mermaid
sequenceDiagram
    participant C as VoiceInput
    participant S as Host stream
    participant D as Composer draft
    C->>S: send audio chunks
    S-->>C: partial segments
    C->>S: end uplink on Stop or silence
    S-->>C: final segment
    C->>D: insert final segment
    C->>D: submit when auto-send is enabled
```

**Caption:** Auto-send runs after the final segment enters the draft. The Host stream remains the source of final text.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/client/VoiceInput.tsx#L42-L59)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Stop and silence wait for the final stream item before auto-send submits the draft.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: auto-send waits for final stream output</summary>

```gherkin
@unit @planned @voice_input_auto_send_waits_for_final
Scenario: auto-send waits for final stream output
  Given auto-send is enabled and the Host has released one partial segment
  When the user stops recording and the Host releases the final segment
  Then the Client inserts the final segment before it submits the draft
```

</details>

</details>

<details>
<summary>Cancellation releases resources and preserves inserted text</summary>

```mermaid
flowchart LR
    C[Cancel] --> M[Stop microphone]
    M --> R[Dispose Remote stream]
    R --> D[Keep text already in draft]
```

**Caption:** Cancellation releases browser and Host resources. Text already accepted by the composer remains available to the user.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/client/VoiceInput.tsx#L42-L59)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Cancellation stops capture and leaves already inserted text in the draft.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: cancellation stops future updates</summary>

```gherkin
@unit @planned @voice_input_cancel_releases_resources
Scenario: cancellation stops future updates
  Given the composer contains one live segment
  When the user cancels the recording
  Then the microphone and Remote stream are disposed and later segments are ignored
```

</details>

</details>

<details>
<summary>Each chunk stays canonical and within the configured recording limits</summary>

```mermaid
flowchart TD
    P[PCM frame] --> W[16 kHz mono PCM16 WAV]
    W --> B[base64 uplink item]
    B --> V[Host validation]
    V -->|valid and totals fit| T[TinyASR]
    V -->|invalid or totals exceed limits| E[voice/invalid-audio]
```

**Caption:** The Host validates every canonical WAV chunk and refuses invalid input before TinyASR receives it.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/client/VoiceInput.tsx#L42-L59)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Each uplink item is a canonical 16 kHz mono PCM16 WAV validated before inference.
  // proposed
}
```

[`src/service.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/service.ts#L163-L196)

```typescript
async transcribeLive(request: VoiceLiveRequest, signal: AbortSignal): AsyncIterable<VoiceLiveTranscript> {
  // Each uplink item is a canonical 16 kHz mono PCM16 WAV validated before inference.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: invalid live audio is refused before inference</summary>

```gherkin
@integration @planned @voice_live_invalid_chunk_is_refused
Scenario: invalid live audio is refused before inference
  Given a live stream is open
  When the Client sends a WAV with the wrong sample rate
  Then the Host returns voice/invalid-audio and sends no samples to TinyASR
```

</details>

<details>
<summary>Scenario: a live stream stops at the configured total duration</summary>

```gherkin
@integration @planned @voice_live_total_duration_is_capped
Scenario: a live stream stops at the configured total duration
  Given the configured maximum duration is 120 seconds
  When the Client sends chunks whose total duration exceeds 120 seconds
  Then the Host returns voice/invalid-audio and frees the TinyASR file
```

</details>

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Live transcription terms

**Text piece**:
One incremental string released by TinyASR after a PCM chunk reaches its file decoder.
_Avoid_: partial translation.

**Live stream**:
One Typert stream with browser-to-Host audio chunks and Host-to-browser text pieces.
_Avoid_: repeated complete-recording requests.

**Composer draft**:
The current editable text in the Web UI input.
_Avoid_: chat message, until submission.

## Checking

**Invariant**:
A rule about what the code does in every case, checked by tests and, where available, a formal spec or model.
_Avoid_: property, guarantee, promise.

**Test**:
One concrete example of an invariant checked against the running code.
_Avoid_: SPOT.

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of code behavior in a modeling language.

## Relationships

- Browser audio chunks flow to the Typert stream, and text pieces flow to the composer draft.

## Flagged ambiguities

- The plan uses **text piece** for each incremental string released by TinyASR.

## Trusted Computing Base

**Browser audio APIs** *(assumed)*:
The browser delivers microphone samples and releases tracks when the Client closes the recording. → [the browser recording contract](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/client/audio.ts#L39-L181)

**Typert stream carrier** *(assumed)*:
The DSH carrier preserves uplink order, validates JSON items through the descriptor codec, and ends the Host uplink when the Client calls `end()` or `dispose()`. → [the Typert stream contract](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/client/mount.ts#L16-L35)

**TinyASR WASM API** *(assumed)*:
`tinyasr_file_push` accepts each PCM chunk, `tinyasr_file_next` releases text pieces in order, and `tinyasr_file_free` releases a live file. → [the TinyASR worker boundary](https://github.com/lt/deepseek-local-voice-mode/blob/54b105d/src/runtime/worker.ts#L91-L121)

</details>
