# Client contract

This file documents the Client plugin boundary. The code is the authority. This file states the public shape and the non-obvious decisions.

## Plugin entry

`src/client/index.ts` exports `inject` and `apply`. The outer `inject` list is `remote`, `slots`, and `locale`. The plugin mounts its own Remote namespace. The outer list must not wait for `remote:voice`. The `apply` function mounts the Remote contribution. The inner `ctx.inject` list adds `remote:voice` after the mount. The `apply` function returns a disposer. The disposer unmounts the slot and the Remote.

`src/client/mount.ts` mounts the Remote contribution with `ctx.remote.$mount`. The mount registers the locale dictionaries. The mount registers the `conversation.input.activity` slot. The slot registration injects the `voice` Remote namespace.

## Slot

The slot is `conversation.input.activity`. The slot kind is `single`. The slot scope is `session`. The slot owner props are `locked` and `onActiveChange`. The session props provide `sessionId`, `useInput`, and `inputActions`. The component calls `onActiveChange(false)` on unmount. The composer hides the standard controls while the activity is active. The editor and the submit action remain.

## Component states

`VoiceInput` owns these states:

- `idle`: voice settings menu, microphone button, preparation label and preparation actions.
- `requesting`: microphone permission request spinner.
- `recording`: level meter, elapsed timer, Stop button, Cancel button.
- `transcribing`: status spinner.
- `feedback`: status message and Retry button.

The component starts in `idle`. The microphone button moves to `requesting`. The recorder start moves to `recording`. A pause leaves the component in `recording`. Stop moves it to `transcribing`. A successful final update returns to `idle`. Errors move to `feedback`. Retry moves to `idle`.

The component cancels from any state on Escape, page hide, session change, and unmount. The cancellation stops the microphone tracks, closes the AudioContext, aborts the Remote call, and releases the worker request. A late result from a cancelled recording is discarded.

## Voice settings

The idle toolbar shows the current language. A send icon indicates that **Auto send** is on.
`VoiceSettings` uses the slot's `useDocumentPortal` hook to open the menu above the toolbar.
The language list accepts a name or code. The switch exposes its state through `aria-checked`.
Language and Auto send each call `voice.configure` with one preference.
**Max chunks** uses the browser key `dsh-local-voice-mode.maxChunks` for the current origin.
The slider accepts 50 to 240 in steps of 10. Missing or invalid values select 100.
If storage fails, the selection stays in memory. The Host receives no chunk preference. The menu never starts recording or submits the draft.
Escape returns to the previous level. An outside click, a session change or the start of recording closes the menu.

## Audio capture

`src/client/audio.ts` owns microphone capture. The analyser measures RMS every 100 ms.
The live recorder collects 0.5 seconds of samples per chunk and resamples them to 16 kHz mono float32.
Stop flushes any remaining samples before the Client ends the uplink. The recorder releases the microphone and closes the AudioContext.

The encoder writes a 44-byte PCM16 WAV header. The encoder clamps samples to [-1, 1]. The encoder rounds to little-endian int16. The base64 helper chunks the bytes every 8192 bytes.

`src/client/live-dictation.ts` keeps one microphone open across Remote streams.
When the catalog sets `liveChunkAcknowledgements`, the Client sends at most two unconfirmed half-second chunks per stream.
Each progress update confirms the samples through `audioSeconds`. A repeated value releases no extra space.
The browser holds the remaining WAV frames in memory in capture order.
Stop releases the microphone and drains this queue before closing the uplink. Cancel discards the queue.
Older Hosts omit the flag and can skip silent chunks. The Client sends directly to those Hosts.

Each stream counts the WAV headers and samples against the Host byte and duration limits.
The Client also counts each WAV, including silence, short frames and replayed audio.
The Client finishes the current stream before the next chunk would exceed any limit.
The next stream can receive audio while the previous stream finishes.
The Client applies results in capture order. A stream limit alone never submits a message.
If eight streams still await processing, the Client reports an interruption before opening another stream.

## Silence detector

`src/client/silence.ts` is pure. The detector receives 100 ms RMS windows. The detector tracks the window count, the speech flag, and the silence window count. The detector starts speech when RMS reaches the speech threshold. The detector resets the silence window on speech. The detector signals a message boundary when silence reaches `silenceSeconds` and elapsed time reaches `minRecordingSeconds`.

Manual mode does not use the detector. Auto-send flushes the partial audio frame at each message boundary.
The Client resets the detector and starts another stream without releasing the microphone.

The defaults are: speech threshold 0.02, silence threshold 0.01, window 100 ms, silence window 1.5 s, minimum recording 0.5 s.

## Draft insertion

The component captures the selection and draft revision before recording.
Each `preview` contains the current stream. The component ignores identical previews.
At a limit, the Client keeps up to four recent chunks in memory for the next stream.
It skips replay if either side is quiet, the Host lacks word timing or the stream has under four seconds of audio.
Replay uses the same upload queue. The Client ignores previews that cover only replayed audio.
The Client can revise only the overlapping suffix and new words. It aligns matching words by time near the middle.
When spelling changes, the Client uses word times to replace the clipped word.
A pause that ends a message, Stop and cancellation discard the audio history.
It appends a new suffix or replaces the previous dictated range with `inputActions.insertText(text, span)`.
An empty preview removes the previous dictated text. An older Host can omit `preview` and send incremental `text` alone.

The component tracks the dictated range in UTF-16 units. A caret move does not move the range.
If the draft revision changes outside dictation, the next update stops recording and preserves the edit.
Auto-send calls `inputActions.submit()` only after a nonempty final result with a current draft revision.
While DSH processes the submission, the microphone continues capturing audio.
The Client waits for `useInput` to report a new revision with an empty, editable draft.
A rejected submission or conflicting edit stops recording and protects the draft.
Stop sends any remaining words once with auto-send on. A previous submission does not repeat.
Cancellation keeps the visible text and discards late results.

## Locale

`src/client/locales.ts` holds the English and Chinese dictionaries. The dictionaries are flat key-to-string maps. The dictionaries are bilingual. The locale namespace is `voice-mode`. The component uses the `t` prop from the locale service. The component casts unknown error strings to locale keys.

## Non-obvious decisions

- The Client never downloads model files. The Client sends WAV chunks to the Host during recording.
- The Client uses the host composer for sending. The Client does not bypass the composer submit action.
- The Client uses the host theme tokens. The Client does not write DOM outside its own component.
- The Client tests use a local translate stub. The tests do not load the DSH client test runtime. The tests do not load a real model.
