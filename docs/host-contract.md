# Host contract

This file documents the Host plugin boundary. The code is the authority. This file states the public shape and the non-obvious decisions.

## Plugin entry

`src/index.ts` exports `inject`, `name`, `Config`, and `RawConfig`. The Host loader mounts the default export, `VoiceModeService`. The plugin row id is `dsh-local-voice-mode`. The Settings namespace is the plugin row id. The plugin reads the row id from `ctx.fiber.entry.options.id`.

## Service

`VoiceModeService` extends `TypertRemoteService`. The service key is `voiceMode`. The Remote namespace is `voice`. The service injects `typert` and looks up `settings` when it saves preferences.

The service owns one `TinyAsrPreparation`. The preparation owns the model cache, the worker, and the serialized inference queue. The service subscribes to preparation changes and Settings document updates. The service emits catalog changes to stream followers.

## Remote methods

| Method | Mode | Input | Output |
| --- | --- | --- | --- |
| `catalog` | direct | none | `VoiceCatalog` |
| `follow` | stream | `AbortSignal` | `AsyncIterable<VoiceCatalog>` |
| `configure` | direct | `VoiceSelectionPatch` | `void` |
| `prepare` | direct | none | `void` |
| `cancelPreparation` | direct | none | `void` |
| `transcribe` | direct | `VoiceTranscriptionRequest`, `AbortSignal` | `VoiceTranscript` |
| `transcribeLive` | stream | `VoiceLiveTranscriptionRequest`, `VoiceLiveAudioChunk` uplink, `AbortSignal` | `AsyncIterable<VoiceLiveTranscript>` |

The Host validates each WAV chunk and enforces the total byte and duration limits per stream.
One microphone recording can span several streams.
The live result carries the language, elapsed audio time, newly confirmed `text`, and an optional full `preview`.
The Client uses the preview when present, including an empty preview. The final update sets `final` to true.
The Host sends this update even if the preview has not changed.

The optional `wordTimings` array covers words near the start of the preview.
The final result also includes words near the end. Each edge covers up to two seconds of context.
`startSeconds` and `endSeconds` refer to this stream. `startOffset` and `endOffset` index UTF-16 units in `preview`.
The end offset is exclusive. An empty timing array on a progress update indicates support without changing the text.
The Client can replay the end of one stream at the start of another. Each stream has its own limits.

The Client receives `RemoteResult<T>` for direct methods. The Client receives `RemoteStreamHandle<VoiceCatalog, never>` for `follow`. The Client throws the error branch.

The Typert artifacts are hand-written. `src/typert.methods.ts` holds the method map. `src/typert.schemas.ts` holds the Zod schemas. `src/typert.host.ts` exports the Host manifest. `src/typert.remote-client.ts` exports the Client contribution. The build does not generate these artifacts.

## Catalog

`VoiceCatalog` carries the provider info, the preparation state, the saved language, the auto-send flag, the silence window, the audio byte limit, and the duration limit. The provider info lists every language code. The preparation state uses these phases: `unprepared`, `downloading`, `loading`, `ready`, `failed`, `cancelled`.

## Preparation

`TinyAsrPreparation` extends `EventEmitter`. The preparation exposes `snapshot`, `subscribe`, `prepare`, `transcribe`, `transcribeLive`, `cancel`, and `dispose`.

The preparation runs one task at a time. A second `prepare` call awaits the current task and then retries. The preparation links the caller signal to an internal controller. The preparation aborts the download and the worker on cancellation. The preparation disposes the worker on disposal.

The preparation downloads the shared assets and the selected pack. The preparation verifies the compressed size and SHA-256 before gunzip. The preparation verifies the gunzipped size before loading. The preparation renames the verified file into the cache atomically. The preparation reuses verified files.

The preparation starts the worker with the model paths. The worker loads the WASM build and the model pack. The worker posts `ready` when the model is loaded. The preparation waits for `ready` before it accepts a transcription.

## Worker protocol

The worker thread entry is `src/runtime/worker.ts`. The parent sends `init` messages with the model paths. The worker sends `ready`, `result`, and `error` messages. The parent sends `transcribe` messages with a request id, a language code, and PCM float32 samples. The worker sends `result` messages with the request id, the text, and the language code. The worker sends `error` messages with an optional request id and a message.

The parent serializes transcription requests. The parent maps each request id to a pending promise. The parent rejects pending promises on worker error and disposal. The parent honors the caller signal. The parent terminates the worker on disposal.

The Host looks up the pack by the saved language code. It uses the model code for both recording modes.
Norwegian Bokmål uses `nb` in settings and `no-Bokmål` in TinyASR. Nynorsk uses `nn` and `no-Nynorsk` respectively.

Each live stream opens one TinyASR session. Each push sends only new PCM samples.
The worker returns the session events in order. Finish, cancellation, or an inference error releases the session.

`src/runtime/transcript.ts` keeps confirmed words and the current preview.
A partial replaces the tentative words with the open words and tail.
A commit adds confirmed words once. A replace applies paragraph formatting to the current stream.
The Host sets `liveChunkAcknowledgements` in the catalog. It reports cumulative `audioSeconds` after each processed chunk.
For an unchanged preview without new words, the Host sends empty `text` and omits `preview`.
This acknowledges silence without erasing the current preview. An explicit empty `preview` still retracts words.
The live session and the file decoder use the same spacing rule. The formatter respects `join`, whitespace and line breaks.

## Audio format

The Host accepts canonical 16 kHz mono PCM16 WAV. The WAV header is 44 bytes. The header carries RIFF, WAVE, fmt, 1 channel, 16000 Hz, 32000 byte rate, 2 byte block align, 16 bits per sample, and data. The Host validates the header, the channel count, the sample rate, the bit depth, the byte rate, the block align, the data chunk, and the data length. The Host rejects odd data lengths and recordings above the duration limit.

The Host accepts base64 with no data URL prefix. The Host rejects non-canonical base64. The Host rejects audio above `maxAudioBytes`. The Host decodes the WAV to float32 in the range [-1, 1]. The Host passes the samples to the worker.

## Errors

The Host throws `RemoteError` with stable codes. The Client localizes the codes. The codes are:

- `voice/invalid-audio`: the audio is invalid or exceeds the byte limit.
- `voice/transcription-failed`: the worker or the model failed.
- `voice/settings-unavailable`: the Settings service is unavailable.
- `voice/invalid-selection`: the language or the silence window is invalid.

The preparation errors use these reasons: `cancelled`, `timeout`, `network`, `http`, `integrity`, `storage`, `unknown`. The WAV errors use these reasons: `short-header`, `riff`, `wave`, `fmt`, `pcm`, `mono`, `sample-rate`, `byte-rate`, `block-align`, `bit-depth`, `data-chunk`, `data-length`, `odd-data`, `duration-limit`.

## Non-obvious decisions

- The Host ships the WASM build. The Host verifies its SHA-256 at load. The Host never downloads the WASM build.
- The Host loads the model pack and Silero VAD from memory. The Host does not call the file-based C API. The file-based C API fails in the WebAssembly build.
- The Host loads the paragraph model. The Host does not load the language identification model. The first version has no `auto` option.
- The Host runs inference in a worker thread. The Host serializes requests. The Host honors `AbortSignal`.
- The Host never writes recordings to disk. The Host holds audio in memory during transcription.
