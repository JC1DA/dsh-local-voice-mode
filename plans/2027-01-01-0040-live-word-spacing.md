Status: draft

# Live transcription and word spacing

| Author(s) | Tags |
| --- | --- |
| Voice mode contributors | voice, TinyASR, composer |

# Summary

- **What it does:** shows each spoken word once and preserves the spacing that TinyASR specifies.
- **Entrypoints:**
  - `conversation.input.activity` → `VoiceInput`: The composer displays live words in order and keeps the final text once.

[Plan](__plan__.md) · [Research](../research/2027-01-01-0040-live-word-spacing.md) · [Proof strategy](../research/2027-01-01-0040-live-word-spacing.md#proof-strategy)

```mermaid
flowchart LR
  A[Microphone] --> B[Host validates WAV]
  B --> C[TinyASR session]
  C --> D[Space and join words]
  D --> E{Safe draft edit?}
  E -->|Yes| F[Update dictation]
  E -->|No| G[Keep user edits and do not send]
```

**Caption:** The browser captures audio. The local worker recognizes speech. The Client protects the draft.

Source links identify the existing entrypoint signature. The [verification report](../research/2027-01-01-0040-live-word-spacing.md#verification-report) covers the local changes.
Use the selected language and one verified pack. Keep audio and results in memory.
Stop or silence finishes the session. Cancel keeps the visible draft and stops later updates.
This refines the [live transcription plan](2026-12-31-2131-live-transcription.md).

## Decisions

- A word starts with a space unless it starts a line or TinyASR marks it as joined. Keep paragraph breaks.
- A partial result describes speech that can still change. Confirmed words enter the draft once.
- Keep repeated words at different speech positions. Do not filter repetitions from the final recognition.
- The user approved in-place corrections in the [chat, 1 Jan 00:50 UTC](pdd-chat:pkb3977e5c?at=2027-01-01T00%3A50%3A58.414Z&codex=01a2cbdd-b25e-7ce2-88aa-78049751d688&codex.call=exec-bbc96242-850f-4fca-b6a2-6da02927d66e).
  Add an optional `preview` field with the current recording. Keep confirmed `text` incremental.
  Update only the recording range while its revision is current. Stop on a conflicting edit and suppress auto-send.
  Support earlier Hosts that send only incremental text.

# Entrypoints

## 1. `conversation.input.activity` → [`VoiceInput`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/54b105d1ce0e0fa176bc1905d8123c1a805728d0/src/client/VoiceInput.tsx#L42-L43)

- **Description:** The composer displays live words in order and keeps the final text once.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`src/client/VoiceInput.tsx`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/54b105d1ce0e0fa176bc1905d8123c1a805728d0/src/client/VoiceInput.tsx#L42-L43)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Each speech position contributes once with the spacing specified by TinyASR.
  // Cancellation and stale corrections preserve existing edits and prevent submission.
  // proposed
}
```

</details>

### Invariants

<details>
<summary>Each speech position contributes once with the spacing specified by TinyASR.</summary>

```mermaid
flowchart LR
  P[Partial words] --> R[Revise tentative words]
  R --> C[Confirm words once]
  C --> F[Finish once]
```

**Caption:** Repeated updates for a word represent one position. A second spoken occurrence has its own position.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/54b105d1ce0e0fa176bc1905d8123c1a805728d0/src/client/VoiceInput.tsx#L42-L43)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Each speech position contributes once with the spacing specified by TinyASR.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: repeated previews and final words agree</summary>

```gherkin
@unit @passed @live_preview_once
Scenario: repeated previews and final words agree
  Given two previews of the same two words
  When the recognizer confirms them and finishes
  Then the draft contains one copy with a space between the words
```

</details>

<details>
<summary>Scenario: word boundaries survive multiple batches</summary>

```gherkin
@unit @passed @live_word_boundaries
Scenario: word boundaries survive multiple batches
  Given words in separate batches and two joined characters
  When the worker formats the words
  Then it separates ordinary words and keeps joined characters together
  And it keeps paragraph breaks and intentional repetitions
```

</details>

</details>

<details>
<summary>Cancellation and stale corrections preserve existing edits and prevent submission.</summary>

```mermaid
flowchart LR
  A[Late result] --> B{Cancelled or unsafe?}
  B -->|Yes| C[Keep draft and do not send]
  B -->|No| D[Apply only the voice edit]
```

**Caption:** A correction cannot erase a later user edit.

**Formal spec**

[`src/client/VoiceInput.tsx`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/54b105d1ce0e0fa176bc1905d8123c1a805728d0/src/client/VoiceInput.tsx#L42-L43)

```typescript
export function VoiceInput({ sessionId, inputActions, locked, onActiveChange, t, voice, createRecording }: VoiceInputProps): React.JSX.Element {
  // Cancellation and stale corrections preserve existing edits and prevent submission.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: a cancelled recording receives a late result</summary>

```gherkin
@unit @passed @live_cancel_preserves_draft
Scenario: a cancelled recording receives a late result
  Given the user has cancelled a recording
  When the last words arrive
  Then the draft stays unchanged and the Client does not submit
```

</details>

<details>
<summary>Scenario: the draft rejects a voice edit</summary>

```gherkin
@unit @passed @live_rejected_edit
Scenario: the draft rejects a voice edit
  Given auto-send is on
  When the draft rejects a voice edit
  Then the user keeps the current draft and the Client does not submit
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Speech

**Preview**:
Tentative words for the current recording.

**Test**:
One example that checks an observable outcome.

## Relationships

- The worker reads word events and the Client applies edits to the composer.

## Flagged ambiguities

- The recognizer can return a different word from the one the user said. This plan covers formatting and insertion.

## Trusted Computing Base

**TinyASR** *(assumed)*:
The WASM module reports word order and join flags. → [word serialization](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/src/ffi.rs#L134-L154)

**DSH** *(assumed)*:
The composer checks the revision of each edit. → [composer revision contract](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/54b105d1ce0e0fa176bc1905d8123c1a805728d0/docs/client-contract.md#L41-L43)

</details>
