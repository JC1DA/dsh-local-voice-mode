# Client contract

This file documents the Client plugin boundary. The code is the authority. This file states the public shape and the non-obvious decisions.

## Plugin entry

`src/client/index.ts` exports `inject` and `apply`. The outer `inject` list is `remote`, `slots`, and `locale`. The plugin mounts its own Remote namespace. The outer list must not wait for `remote:voice`. The `apply` function mounts the Remote contribution. The inner `ctx.inject` list adds `remote:voice` after the mount. The `apply` function returns a disposer. The disposer unmounts the slot and the Remote.

`src/client/mount.ts` mounts the Remote contribution with `ctx.remote.$mount`. The mount registers the locale dictionaries. The mount registers the `conversation.input.activity` slot. The slot registration injects the `voice` Remote namespace.

## Slot

The slot is `conversation.input.activity`. The slot kind is `single`. The slot scope is `session`. The slot owner props are `locked` and `onActiveChange`. The session props provide `sessionId` and `inputActions`. The component calls `onActiveChange(false)` on unmount. The composer hides the standard controls while the activity is active. The editor and the submit action remain.

## Component states

`VoiceInput` owns these states:

- `idle`: language picker, auto-send switch, microphone button, preparation label, prepare button, retry button, cancel-preparation button.
- `requesting`: microphone permission request spinner.
- `recording`: level meter, elapsed timer, Stop button, Cancel button.
- `transcribing`: status spinner.
- `feedback`: status message and Retry button.

The component starts in `idle`. The microphone button moves to `requesting`. The recorder start moves to `recording`. Stop or silence moves to `transcribing`. A successful final update returns to `idle`. Errors move to `feedback`. Retry moves to `idle`.

The component cancels from any state on Escape, page hide, session change, and unmount. The cancellation stops the microphone tracks, closes the AudioContext, aborts the Remote call, and releases the worker request. A late result from a cancelled recording is discarded.

## Audio capture

`src/client/audio.ts` owns microphone capture. The analyser measures RMS every 100 ms.
The live recorder collects 0.5 seconds of samples per chunk and resamples them to 16 kHz mono float32.
Stop flushes any remaining samples before the Client ends the uplink. The recorder releases the microphone and closes the AudioContext.

The encoder writes a 44-byte PCM16 WAV header. The encoder clamps samples to [-1, 1]. The encoder rounds to little-endian int16. The base64 helper chunks the bytes every 8192 bytes.

## Silence detector

`src/client/silence.ts` is pure. The detector receives 100 ms RMS windows. The detector tracks the window count, the speech flag, and the silence window count. The detector starts speech when RMS reaches the speech threshold. The detector resets the silence window on speech. The detector stops when the silence window reaches `silenceSeconds` and the elapsed time reaches `minRecordingSeconds`.

The defaults are: speech threshold 0.02, silence threshold 0.01, window 100 ms, silence window 1.5 s, minimum recording 0.5 s.

## Draft insertion

The component captures the selection and draft revision before recording.
Each `preview` contains the full recording. The component ignores identical previews.
It appends a new suffix or replaces the previous dictated range with `inputActions.insertText(text, span)`.
An empty preview removes the previous dictated text. An older Host can omit `preview` and send incremental `text` alone.

The component tracks the dictated range in UTF-16 units. A caret move does not move the range.
If the draft revision changes outside dictation, the next update stops recording and preserves the edit.
Auto-send calls `inputActions.submit()` only after a nonempty final result with a current draft revision.
Cancellation keeps the visible text and discards late results.

## Locale

`src/client/locales.ts` holds the English and Chinese dictionaries. The dictionaries are flat key-to-string maps. The dictionaries are bilingual. The locale namespace is `voice-mode`. The component uses the `t` prop from the locale service. The component casts unknown error strings to locale keys.

## Non-obvious decisions

- The Client never downloads model files. The Client sends WAV chunks to the Host during recording.
- The Client uses the host composer for sending. The Client does not bypass the composer submit action.
- The Client uses the host theme tokens. The Client does not write DOM outside its own component.
- The Client tests use a local translate stub. The tests do not load the DSH client test runtime. The tests do not load a real model.
