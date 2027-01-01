Status: draft

# Continuous dictation

| Author(s) | Tags |
| --- | --- |
| Voice mode contributors | voice, composer, TinyASR |

# Summary

- **What it does:** keeps the microphone open while the composer receives live text.
- **Entrypoints:**
  - `conversation.input.activity` → `VoiceInput`: The composer shows live words across pauses and stream changes until the user clicks Stop.

[Plan](__plan__.md) · [Research](../research/2027-01-01-0137-continuous-dictation.md) · [Proof strategy](../research/2027-01-01-0137-continuous-dictation.md#proof-strategy)

```mermaid
flowchart LR
  M[Microphone] --> S[Bounded local streams]
  S --> C[Composer]
  C --> A{Auto-send?}
  A -->|Yes| D[Send after speech and silence]
  A -->|No| E[Review draft after Stop]
```

**Caption:** A recording can include several streams and several messages.

Created 2027-01-01 01:37:40 UTC. Start with microphone permission and a selected language.
Keep audio in memory. Use the current Host limits and composer checks.
Stop flushes remaining audio and releases the microphone. Cancel ignores late results.
The links identify the original signature. The [report](../research/2027-01-01-0137-continuous-dictation.md#verification-report) covers local checks.

## Decisions

- Should a pause end recording with auto-send enabled, or should both modes wait for Stop?
  **Answer:** Both modes wait for Stop. With auto-send enabled, send after a pause and keep listening for more messages. [chat, 1 Jan 01:36 UTC](pdd-chat:pkfdbad16a?at=2027-01-01T01%3A36%3A48.601Z&codex=01a2cbdd-b25e-7ce2-88aa-78049751d688&codex.call=exec-a761dd1a-7303-429f-bf26-541dd797d777)
- Should Stop send the last unfinished message or leave it in the draft?
  **Answer:** Send remaining words once on Stop when auto-send is on. Keep a manual draft for review. [chat, 1 Jan 01:40 UTC](pdd-chat:pk3085cbf4?at=2027-01-01T01%3A40%3A04.556Z&codex=01a2cbdd-b25e-7ce2-88aa-78049751d688&codex.call=exec-f6e9c3f2-63a4-441f-b5d7-616527dbb0e0)
- A stream limit alone never submits a message. An error or a conflicting edit ends dictation to protect the draft.

# Entrypoints

## 1. `conversation.input.activity` → [`VoiceInput`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/0e737d4bc75330abca2517e4e920395589230fa1/src/client/VoiceInput.tsx#L50-L51)

- **Description:** The composer shows live words across pauses and stream changes until the user clicks Stop.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`src/client/VoiceInput.tsx`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/0e737d4bc75330abca2517e4e920395589230fa1/src/client/VoiceInput.tsx#L50-L51)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Manual dictation keeps one draft across silence and stream limits without sending.
  // Auto-send submits each nonempty message once and keeps listening after a pause.
  // Cancellation and conflicting edits prevent later voice edits and submissions.
  // proposed
}
```

</details>

### Invariants

<details>
<summary>Manual dictation keeps one draft across silence and stream limits without sending.</summary>

```mermaid
flowchart LR
  A[Speech] --> B[Live draft]
  B --> C[Pause or stream limit]
  C --> B
  B --> D[Stop and review]
```

**Caption:** The microphone stays open between streams.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/0e737d4bc75330abca2517e4e920395589230fa1/src/client/VoiceInput.tsx#L50-L51)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Manual dictation keeps one draft across silence and stream limits without sending.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: manual dictation resumes after a pause</summary>

```gherkin
@unit @passed @manual_pause
Scenario: manual dictation resumes after a pause
  Given auto-send is off
  When speech resumes after five seconds of silence
  Then the composer shows both phrases before Stop
  And the Client sends no message
```

</details>

<details>
<summary>Scenario: a recording exceeds two minutes</summary>

```gherkin
@unit @passed @stream_limit
Scenario: a recording exceeds two minutes
  Given a stream accepts 120 seconds of audio
  When the microphone supplies 121 seconds of audio
  Then the next stream receives the extra second
  And the composer keeps the corrected words in order
```

</details>

<details>
<summary>Scenario: the byte limit includes WAV headers</summary>

```gherkin
@unit @passed @byte_limit
Scenario: the byte limit includes WAV headers
  Given one whole WAV fits the byte limit
  When another WAV would exceed it
  Then the next stream receives the new samples once
```

</details>

</details>

<details>
<summary>Auto-send submits each nonempty message once and keeps listening after a pause.</summary>

```mermaid
flowchart LR
  S[Speech] --> P[Silence]
  P --> F[Finish message]
  F --> D[Submit and wait for clear]
  D --> S
```

**Caption:** The microphone can receive the next message while DSH accepts the first.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/0e737d4bc75330abca2517e4e920395589230fa1/src/client/VoiceInput.tsx#L50-L51)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Auto-send submits each nonempty message once and keeps listening after a pause.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: two pauses end two messages</summary>

```gherkin
@unit @passed @repeat_send
Scenario: two pauses end two messages
  Given auto-send is on
  When two phrases each end with a pause
  Then the Client submits each phrase once
  And silence and Stop add no empty message
```

</details>

<details>
<summary>Scenario: the user speaks during a send</summary>

```gherkin
@unit @passed @pending_send
Scenario: the user speaks during a send
  Given DSH is processing the first message
  When the user speaks again
  Then the next words appear after DSH clears the first draft
```

</details>

<details>
<summary>Scenario: a pause has no recognized words</summary>

```gherkin
@unit @passed @silent_send
Scenario: a pause has no recognized words
  Given auto-send is on
  When a final result contains no words
  Then the Client skips submission and keeps listening
```

</details>

</details>

<details>
<summary>Cancellation and conflicting edits prevent later voice edits and submissions.</summary>

```mermaid
flowchart LR
  A[Update] --> B{Current draft?}
  B -->|Yes| C[Apply words]
  B -->|No| D[Protect existing text]
```

**Caption:** Failure to clear a sent draft also prevents the next edit.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/0e737d4bc75330abca2517e4e920395589230fa1/src/client/VoiceInput.tsx#L50-L51)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Cancellation and conflicting edits prevent later voice edits and submissions.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: the user cancels while a stream finishes</summary>

```gherkin
@unit @passed @cancel_stream
Scenario: the user cancels while a stream finishes
  Given two streams have pending results
  When the user cancels
  Then the Client discards late results and releases the microphone
```

</details>

<details>
<summary>Scenario: the composer retains a rejected message</summary>

```gherkin
@unit @passed @reject_send
Scenario: the composer retains a rejected message
  Given DSH refuses a submission
  When the next phrase arrives
  Then the first draft stays unchanged and the Client does not retry
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Voice input

**Stream**:
One bounded local transcription request.

**Message**:
Words for one submission to the composer.

**VoiceInput**:
The Client control that coordinates the microphone and the composer.

## Relationships

- One message can span several streams. A recording can include several messages.

## Flagged ambiguities

- The recognizer can split a word at a stream boundary. Recognition quality is outside these rules.

## Trusted Computing Base

**DSH** *(assumed)*:
The composer applies revision checks and clears accepted drafts. → [composer](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/packages/client/ui-conversation/src/client/input/facade.ts#L780-L807)

**TinyASR** *(assumed)*:
The Host returns results in stream order. → [Host contract](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/0e737d4bc75330abca2517e4e920395589230fa1/docs/host-contract.md#L21-L26)

</details>
