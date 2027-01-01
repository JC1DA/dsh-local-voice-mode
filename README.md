# DSH local voice mode

`dsh-local-voice-mode` is a DeepSeek Harness bundle that adds on-device voice input to the Web UI. It uses TinyASR, a multilingual INT4 Zipformer speech recognition library. The plugin keeps recordings on the Host machine. It does not upload audio to a cloud service.

## Status

The first version is implemented. The package builds, packs, and installs into a DSH profile. The Host plugin composes into the profile tree. The Client bundle loads through the DSH module loader. Unit tests pass. The browser check covers the voice settings menu in the DSH web profile.

## Terms

- **DSH:** DeepSeek Harness.
- **Host:** The DSH process that runs plugins and owns the session.
- **Client:** The browser page that renders the DSH Web UI.
- **TinyASR:** The speech recognition library and its model files.
- **Model pack:** One gzip-compressed TinyASR language pack.
- **Composer:** The DSH text input and submit control.
- **Draft:** The unsent text in the composer.
- **Slot:** A named place in the DSH UI where a plugin renders a component.
- **Remote:** A Host method that the Client calls through the DSH bridge.
- **INT4:** 4-bit integer quantization. TinyASR uses it to reduce model size.
- **VAD:** Voice activity detection. It finds speech in audio.
- **RMS:** Root mean square. The plugin uses it as a measure of audio level.
- **PCM16 WAV:** A WAV file with 16-bit integer samples. The Host accepts this format.
- **PDD Kit:** Proof-Driven Development Kit, version 0.0.20. It writes plans, proves code, and adds checks to CI.
- **Plan:** A Markdown file under `plans/` that states behavior and rules. Its name starts with the UTC date and time.
- **Proof:** A check that the code follows the approved rules.
- **SPOT:** A small proof test. The verifier proves it, and the test runner runs it.

## Features

- **Language choice.** The user selects one language from the TinyASR language list. The choice persists between sessions.
- **Live transcription.** The button sits in the composer toolbar. The composer shows words while the user speaks. TinyASR can correct these words in place.
- **Enter to send.** The transcript enters the composer draft. The host composer sends the draft when the user presses Enter.
- **Silence auto-send.** Turn on **Auto send** to send each message after a pause. The microphone stays open for the next message.
- **Local inference.** The Host runs TinyASR in a worker thread. Audio stays on the Host machine.
- **Cancellation.** Escape, Cancel, page hide, and session changes stop recording and release the microphone.

## How it works

### Components

The bundle has two parts:

1. **Host plugin.** It provides the voice mode service. It owns model preparation, model verification, and inference. It exposes a Remote service to the browser.
2. **Client plugin.** It renders the language picker and microphone button in the `conversation.input.activity` slot. It records audio, detects silence, and inserts the transcript into the composer draft.

The Host and Client share one package. The package manifest declares both the bundle patch and the Client entry point.

### Recording flow

1. The user picks a language and clicks the microphone button.
2. The browser asks for microphone access. The plugin captures short PCM frames and measures the RMS level.
3. Web Audio resamples each frame to 16 kHz mono float32.
4. The plugin encodes each frame as a canonical PCM16 WAV and sends it to the Host as base64.
5. The Host validates each WAV and feeds the audio to TinyASR in the selected language.
6. The Host separates words with spaces unless TinyASR marks a join or line break. The Client updates the dictated range.
7. The Client opens another stream before a chunk exceeds the selected count or a Host limit. The microphone and timer continue.
8. With auto-send on, a pause after speech ends one message. The Client submits the draft and keeps listening.
9. Stop releases the microphone and finishes the last message. Auto-send submits any remaining words once.

```mermaid
sequenceDiagram
    participant U as User
    participant C as Client plugin
    participant H as Host plugin
    participant W as TinyASR worker
    U->>C: Pick language, click microphone
    C->>U: Request microphone access
    U->>C: Allow access
    C->>C: Capture PCM frames, measure RMS
    loop Until Stop
        C->>H: transcribeLive(base64 WAV chunk, language)
        H->>W: Decode and push chunk
        W->>H: Word events
        H->>C: Updated preview and new confirmed words
        C->>C: Update dictated range
        opt Chunk count or Host limit
            C->>H: Finish stream and continue in another stream
        end
        opt Auto-send on and silence after speech
            C->>H: Finish message and continue listening
            H->>C: Final preview
            C->>C: Submit nonempty draft and wait for clear
        end
    end
    U->>C: Click Stop
    C->>H: End live stream
    H->>W: Finish session
    W->>H: Final word events
    H->>C: Final preview
    C->>C: Apply any last correction
    alt Auto-send on
        C->>C: Submit remaining words once
    else Auto-send off
        U->>C: Press Enter
        C->>C: Host composer submits draft
    end
```

### Model preparation

The Host prepares one TinyASR model pack at a time. Preparation has these steps:

1. Check the model cache for verified files.
2. Download the selected `.tzf.gz` language pack.
3. Download Silero VAD (`silero_vad.onnx.gz`).
4. Download `tinypar.tpar.gz` for paragraph formatting.
5. Verify each file size and SHA-256 hash against the pinned manifest.
6. Gunzip the files into the cache directory.
7. Load the WebAssembly module and the model pack.

The default origin uses a [fixed model revision](https://huggingface.co/TelegramMessenger/TinyASR/tree/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models).
Custom mirrors keep the `resolve/main` path and must serve the same compressed files.

The plugin never downloads all language packs. It downloads the pack that the user selects. Verified files remain in the cache. The next session reuses them.

TinyASR model packs are 30–38 MiB gzipped each. Silero VAD is 1,936,861 bytes. The paragraph model is 714,826 bytes. The WebAssembly build is 885,977 bytes. A loaded model uses about 100–120 MiB of RAM.

### Language selection

TinyASR recognizes one language per session. It does not guess the language. The language picker lists every language code in the pinned manifest. The Host maps the selected code to its model pack. Some packs cover several languages. The same pack serves each of them.

The first version has no `auto` option. Language identification needs the `tinylid` asset. The asset is pinned but not loaded. A later version can add `auto`.

### Silence detection

The Client measures the microphone level every 100 ms. In manual mode, silence never ends the recording.
With auto-send on, the Client waits for speech followed by the configured silence window.
The default window is 1.5 seconds. The detector resets after each message.
Silence alone cannot cause another submission.

The Client keeps at most two half-second audio chunks in flight per stream when the Host confirms each chunk.
If the Host falls behind, the browser holds waiting audio in memory. Live words can then appear later.
Stop releases the microphone immediately and lets the Host finish the remaining audio. Cancel discards waiting audio.

The Host limits each stream to 120 seconds and 4 MiB by default. Each WAV header counts toward the byte limit.
The Client continues in another stream without sending the message or closing the microphone.
If speech continues across a limit, the Client can replay up to two seconds in the next stream.
The Client uses word times to correct the end of the draft. Recognition errors can still occur.
Replayed chunks count toward all limits. A pause that sends a message clears the overlap.

### Sending the transcript

The plugin uses the host composer for sending. It does not bypass the composer submit action.

- **Manual send.** The plugin inserts the transcript into the draft. The user reviews it and presses Enter. The host composer submits the draft.
- **Automatic send.** The plugin inserts the transcript and calls the composer `submit()` action. The composer checks the draft. The Client applies new words after the composer clears the accepted draft. If the composer rejects the message, dictation stops and the draft remains.

The Client updates the dictated text at the initial selection. Identical previews leave the draft unchanged.
If you edit the draft, the next update stops dictation and prevents auto-send. Cancel keeps the visible text.

## Requirements

- DeepSeek Harness 0.4.1-alpha.1 through stable 0.4.x. The bundle declares its range in `engines.dsh`.
- Node 24.22.3 or newer, or Node 26.13.1 or newer.
- pnpm 11.28.5 for development.
- A browser with Web Audio, ScriptProcessorNode, and WebAssembly support.
- Microphone access over HTTPS or loopback. The operating system must grant microphone permission.
- About 100–120 MiB of free RAM for one loaded model.
- Disk space for one model pack, Silero VAD, and the paragraph asset.

## Installation

The bundle is not published. Build it from this repository, then install it into a DSH profile.

1. Build the bundle. Run `pnpm install` and `pnpm build` from this repository.
2. Pack the bundle. Run `pnpm pack`.
3. Install the bundle into a profile. Run `dsh plugin --profile <name> add <absolute-bundle-path>`.
4. Check the composed configuration. Run `dsh --profile <name> --dump-config`.
5. Start the Web UI. Run `dsh --profile <name> --port <port> --no-open --trusted-host <host:port>`.
6. Open the Web UI in a browser. The printed URL carries an auth token.
7. Prepare the model. Open a session and click Prepare beside the microphone. The first preparation downloads the selected language pack.

When you replace a previous package name, back up the profile first. Remove the previous bundle before starting DSH.
If the profile overrides the voice settings, change both `id` and `name` in that row to `dsh-local-voice-mode`.
Keep its `config` section and model cache path.

The profile needs the `@deepseek-ai/dsh-web-app` bundle. A profile that only lists `@deepseek-ai/dsh-base` cannot serve the Web UI.

## Configuration

### Deployment configuration

Deployment values live in the plugin row in `cordis.patch.yml`. The plugin validates them with a Schemastery schema, the DSH configuration validator.

```yaml
- insert:
    - id: dsh-local-voice-mode
      name: 'dsh-local-voice-mode'
      config:
        dataRoot: !!js dshHomePath('voice-mode')
```

| Field | Default | Meaning |
| --- | --- | --- |
| `dataRoot` | required | Absolute directory for verified model assets. |
| `modelOrigins` | `["https://huggingface.co"]` | Download origins tried in order. |
| `language` | `en` | Saved language hint. Editable through Settings. |
| `autoSend` | `false` | Submit each message after a pause and keep listening. Editable through Settings. |
| `silenceSeconds` | `1.5` | Silence after speech that triggers auto-send. Editable through Settings. |
| `maxAudioBytes` | `4194304` | Maximum WAV bytes per request, including headers. |
| `maxDurationSeconds` | `120` | Maximum audio duration per request in seconds. |
| `prepareTimeoutMs` | `3600000` | Deadline for model preparation. |
| `inferenceTimeoutMs` | `120000` | Deadline for one transcription. |
| `idleTimeoutMs` | `300000` | Idle period before the worker stops. `0` keeps it warm. |
| `beam` | `1` | TinyASR beam width. The range is 0–4. |

### User preferences

The Settings service saves language and Auto send preferences. The browser saves **Max chunks** for this site only.

| Preference | Default | Meaning |
| --- | --- | --- |
| `language` | `en` | The language code sent with each transcription. |
| `autoSend` | `false` | Submit each message after a pause and keep listening. |
| `silenceSeconds` | `1.5` | Silence after speech that triggers auto-send. |

Click the language name beside the microphone to open **Voice settings**. A narrow toolbar shows the language code.
Choose **Language** to search by name or code. A check marks the current language.
Use the **Auto send** switch to change how the composer sends messages. A blue send icon appears when this setting is on.
Move **Max chunks** below **Auto send** to select 50 to 240 chunks in steps of 10.
The default is 100 chunks, about 50 seconds. Silence and short chunks count.
This setting limits each stream. Live words appear while you speak. Recording continues until you stop it.
If the browser blocks storage, the selection applies to the current page.
Press Escape to go back one level. Click outside the menu to close it.

## Usage

1. Open a session in the Web UI.
2. Click the language name beside the microphone. Choose **Language** and select your spoken language.
3. If the composer shows Prepare, click it. Wait for the model to load.
4. Leave **Auto send** off. Click the microphone button.
5. Allow microphone access when the browser asks.
6. Speak. Check the live words in the draft. TinyASR can revise them as you speak.
7. Pause and resume as needed. Click **Stop** when you finish.
8. Review the transcript in the composer draft.
9. Press Enter to send the draft.

To enable automatic sending:

1. Click the language name beside the microphone. Turn on **Auto send**, then click the microphone.
2. Speak, then pause for the silence window. The composer submits the message.
3. Speak again without clicking the microphone. The next message appears when the composer clears the draft.
4. Click **Stop** to send remaining words once and end recording. Click **Cancel** to keep unsent words in the draft.

To cancel a recording:

- Click Cancel.
- Press Escape.
- Hide the page.
- Switch sessions.
- Disable the plugin.

Each action stops the microphone and releases its tracks.

## Privacy and security

- The plugin captures audio in the browser. It sends audio to the Host over the authenticated DSH Remote.
- The Host holds audio in memory during transcription. It does not write recordings to disk.
- The plugin does not use cloud speech recognition. It has no API key and no account sign-in.
- Model downloads fetch public model files. They do not contain user audio.
- The plugin does not add a transcript store. Transcripts enter the session log when the user sends them. The session log follows DSH privacy settings.
- The plugin does not log audio bytes, transcripts, or microphone device labels.
- Microphone access requires HTTPS or loopback. The operating system must grant permission.
- The plugin verifies every model file size and SHA-256 hash before loading it.

## Development

### Repository layout

```text
ds_voice_mode/
├── package.json
├── cordis.patch.yml
├── icon.svg
├── locale/
│   └── en.json
├── runtime/
│   └── tinyasr.wasm
├── src/
│   ├── index.ts
│   ├── config.ts
│   ├── service.ts
│   ├── typert.host.ts
│   ├── typert.remote-client.ts
│   ├── typert.methods.ts
│   ├── typert.schemas.ts
│   ├── runtime/
│   │   ├── manifest.ts
│   │   ├── verify.ts
│   │   ├── wav.ts
│   │   ├── wasm.ts
│   │   ├── transcript.ts
│   │   ├── worker.ts
│   │   ├── download.ts
│   │   └── preparation.ts
│   ├── shared/
│   │   ├── languages.ts
│   │   ├── package.ts
│   │   └── types.ts
│   └── client/
│       ├── index.ts
│       ├── mount.ts
│       ├── VoiceInput.tsx
│       ├── VoiceSettings.tsx
│       ├── voice-styles.ts
│       ├── audio.ts
│       ├── chunk-limit.ts
│       ├── live-dictation.ts
│       ├── overlap.ts
│       ├── silence.ts
│       └── locales.ts
├── scripts/
│   └── build-client.mjs
├── tests/
├── plans/
├── research/
└── docs/
```

### Host service

The Host plugin provides one service. The Client calls it through a Remote.

```ts
export interface VoiceCatalog {
  readonly provider: VoiceProviderInfo
  readonly preparation: VoicePreparationState
  readonly language: string
  readonly autoSend: boolean
  readonly silenceSeconds: number
  readonly liveChunkAcknowledgements?: boolean
  readonly maxAudioBytes: number
  readonly maxDurationSeconds: number
}

export interface VoiceTranscript {
  readonly text: string
  readonly audioSeconds: number
  readonly inferenceSeconds: number
}

export interface VoiceTranscriptionRequest {
  readonly audioBase64: string
  readonly language: string
}

export interface VoiceSelectionPatch {
  readonly language?: string
  readonly autoSend?: boolean
  readonly silenceSeconds?: number
}
```

The Remote namespace is `voice`. The methods are `catalog`, `follow`, `transcribe`, `transcribeLive`, `prepare`, `cancelPreparation`, and `configure`. `follow` and `transcribeLive` are streams. The other methods are direct calls.

The optional `liveChunkAcknowledgements` flag indicates that the Host reports `audioSeconds` for every chunk, including silence.
Older Hosts omit the flag. Restart DSH and refresh the Web UI after updating the plugin to enable upload pacing.

The live result includes newly confirmed `text` and an optional `preview` of the current stream.
The optional `wordTimings` field helps the Client align words across streams.
Clients that use `preview` ignore `text` for that update. See the [Host contract](docs/host-contract.md#remote-methods).

The service owns one TinyASR provider. It does not build a provider registry. A second provider can join later through the same interface.

### TinyASR runtime

The Host loads the TinyASR WebAssembly build in a worker thread. The worker provides the `env.now` import. It uses `performance.now()` divided by 1000. The first implementation uses the single-threaded build. The multi-threaded build is a future option.

The worker calls these TinyASR C API functions:

- `tinyasr_load` loads the model pack and Silero VAD from memory.
- `tinyasr_set_para` loads the optional paragraph model.
- `tinyasr_session_new` starts live recognition in the selected language.
- `tinyasr_session_push` and `tinyasr_session_finish` return word events. `tinyasr_session_free` releases the session.
- `tinyasr_file_new` starts transcription of a complete recording.
- `tinyasr_file_push` feeds PCM float32 chunks.
- `tinyasr_file_finish` ends the audio.
- `tinyasr_file_next` drains text pieces until it returns `NULL`.
- `tinyasr_file_free` releases the transcription.
- `tinyasr_free` releases the model.

The plugin decodes PCM16 WAV to float32 before it calls TinyASR. TinyASR expects mono float32 audio at 16 kHz in the range [-1, 1].

The bundle ships the WebAssembly build at a pinned TinyASR commit. It downloads model packs at runtime. It verifies every file against the pinned manifest.

### Client component

The Client component registers in the `conversation.input.activity` slot. The slot props provide `sessionId`, `useInput`, `inputActions`, `locked`, and `onActiveChange`. The component uses these props:

- `inputActions.captureInsertion()` captures the initial selection and checks the draft revision for subsequent updates.
- `inputActions.insertText(text, span)` extends or replaces the dictated text in one undo step.
- `useInput` reports when the composer accepts the message and clears the draft.
- `inputActions.submit()` submits the draft for automatic sending.
- `onActiveChange(expanded)` tells the composer to reserve space for the recording toolbar.

The component owns these states:

- `idle`: voice settings menu, microphone button and model preparation status.
- `requesting`: microphone permission request.
- `recording`: level meter, Cancel, and Stop.
- `transcribing`: status message.
- `feedback`: error message and retry.

The component uses the host theme tokens and the Client locale service. The menu uses the document portal that DSH supplies. The plugin does not import host UI packages as modules.

### Build and test

Run these commands from this repository:

```sh
pnpm install
pnpm build
pnpm test
pnpm lint
pnpm typecheck
pnpm pack
```

The Host build runs `tsc` first. The compiler emits JavaScript and declarations to `lib/types`. The compiler also transforms the `@Remote` decorators. Then `tsdown` bundles the emitted JavaScript to `lib`. The Client build runs `scripts/build-client.mjs`. It bundles the Client entry to `lib/client.cjs`. The bundle wraps the code in `window.__ModuleLoader__.load`. React and Zod stay external.

Install the packed bundle into a DSH profile:

```sh
dsh plugin --profile <name> add ./dsh-local-voice-mode-0.1.0.tgz
dsh --profile <name> --dump-config
dsh --profile <name> --port 3081 --no-open --trusted-host 127.0.0.1:3081
```

The Web client tests use a local translate stub. They do not load the DSH client test runtime. They do not load a real model.

### Formal verification

The project uses [PDD Kit](https://github.com/githubnext/pdd-kit) 0.0.20 for behavior-changing tasks. PDD Kit is a research prototype from Microsoft Research and GitHub Next. It can change between releases. Pin the version in the project. PDD Kit is installed at `~/.pdd-kit/app` and available as `pdd-kit`. The skills are in `~/.dsh/skills/`.

The workflow has these steps:

1. Describe the behavior to the agent.
2. Use `pdd-plan` and `create-plan-artifact` to write the plan under `plans/` with `Status: draft`.
3. Review the rules with the user. The user approves them.
4. Run `pdd-kit tool plan check plans/<key>.md`. Set `Status: ready to prove` only after it passes and the user approves.
5. Implement the code.
6. Ask the agent to prove the plan with `pdd-prove`.
7. The agent runs the backend checker and tests, fixes the code or the spec, and reports the result.
8. Add the proof check to the build and CI with `pdd-ship`.
9. Record progress with `pdd-kit tool progress record <key> <step>`. Keep the plan in `plans/` and the research in `research/`.

Run these PDD Kit commands:

```sh
pdd-kit tool backend <file>…
pdd-kit tool plan check plans/<key>.md
pdd-kit tool progress show
```

Get two independent reviews before proof. The plan is not reviewed without them.

Write the plan before implementation. A plan written after implementation can fit the code instead of the intent.

A short plan contains:

- Task and behavior.
- Numbered rules.
- Assumptions.
- Edge cases.
- Out-of-scope behavior.
- Proof scope.
- Status: `draft`, `ready to prove`, or `proved`.

The plan does not restate the code. It states what the code must do.

Name the plan file `YYYY-MM-DD-HHMM-<slug>.md` in UTC. Example: `2026-12-30-2315-recording-state-machine.md`. The timestamp records the plan creation time. It marks the task start. The proof report records the completion time.

The plan front matter records `Created` at second precision. Add `Proved` when the proof passes.

The project is TypeScript, so PDD Kit uses LemmaScript. Run `pdd-kit tool lemmascript install` to install the pinned toolchain. For state machines, the agent can check a TLA+ model and compare it with the implementation through tests. A proof about the model alone does not prove the code.

The proof report separates four labels:

| Label | Meaning |
| --- | --- |
| Proven | The proof passed for every input the spec covers, under its stated assumptions. |
| Tested | The tests passed for specific examples. |
| Trusted | The proof relies on an assumption it does not check. |
| Not applicable | The property is outside the spec. |

A proof covers only the approved rules. Review the rules and assumptions before relying on the result.

The first proof covers the recording state machine and the silence detector.

### Verification

Verify these behaviors before reporting a task done:

- The language picker lists every language in the manifest.
- The microphone button starts and stops recording.
- The WAV encoder produces 16 kHz mono PCM16.
- Manual mode keeps the draft across pauses. A stream limit never submits the draft.
- The Host validates WAV headers and lengths.
- The Host honors cancellation.
- The transcript enters the draft.
- Enter sends the draft.
- Auto-send submits one message per pause after speech and keeps listening.
- A failed live insertion ends the stream and shows an error.
- A session switch cancels recording.
- The plugin releases the microphone on unmount.
- The plugin releases the worker on disposal.
- The model manifest rejects wrong sizes and hashes.
- The plugin shows localized text in English and the user's locale.

## Design decisions

### Local-only inference

The plugin has no cloud provider. It does not send audio to DeepSeek or any other service. This keeps recordings on the Host machine. It also removes API keys, account sign-in, and billing from the voice path.

### Host-side WebAssembly

The plugin runs TinyASR in a Host worker thread. The browser sends canonical WAV chunks during one recording. The Host owns the model cache and the inference queue. This keeps model files on the Host disk. It also keeps inference off the browser main thread.

The native C API is a fallback for platforms that cannot run the WebAssembly build. The first implementation targets the WebAssembly build.

### One provider

The plugin has one provider: TinyASR. It does not build a provider registry. A registry adds configuration, selection, and fallback logic. The project does not need that logic yet. A second provider can join later through the service interface.

### Draft insertion, not direct submission

The plugin inserts the transcript into the composer draft. The host composer owns submission. This preserves the user's edits, attachments, and submit adjudication. The plugin does not bypass the composer.

### Reuse the composer slot

The plugin uses `conversation.input.activity`. The slot already allocates space between the model selector and Send. It retains the editor and submit action while the recording toolbar is open. The plugin does not add a second application or write DOM outside its component.

### No experimental speech service dependency

The plugin does not depend on the experimental speech-to-text packages. Those packages support cloud providers and a provider registry. This plugin is local-only and has one provider. A separate service keeps the bundle self-contained. The tradeoff is that other speech consumers cannot select TinyASR. Use the plugin UI.

## Limitations

- TinyASR recognizes one language per session. It does not guess the language. The first version has no `auto` option.
- Inference runs on the CPU. The plugin has no GPU acceleration.
- A loaded model uses about 100–120 MiB of RAM. The multi-threaded WebAssembly build allows a 1 GiB memory limit.
- Model packs are 30–38 MiB gzipped each. The plugin downloads one pack at a time.
- The plugin inserts TinyASR text pieces while the recording continues. It does not provide a separate caption panel.
- The plugin has no wake word, speech synthesis, or cloud fallback.
- Browser microphone access requires HTTPS or loopback.
- The plugin targets DSH 0.4.1-alpha.1 through stable 0.4.x. DSH 0.3.0-rc.4 is unsupported.
- DSH 0.4.1-alpha.1 is verified through build, test, typecheck, lint, and pack. See the [voice menu checks](research/2027-01-01-0228-voice-menu.md#verification-report).
- DSH 0.3.0-rc.4 uses the old `remote.voice` service key. The plugin uses the new `remote:voice` key.
- Newer DSH versions may change the slot or Remote APIs.
- The plugin does not register with the experimental speech service. Other speech consumers cannot select TinyASR.
- The plugin does not verify transcription quality. The TinyASR benchmark reports word error rates for its models. The plugin does not add a benchmark.

## Model assets and languages

The plugin uses these TinyASR assets:

| Asset | File | Size | Purpose |
| --- | --- | --- | --- |
| Language pack | `models/<pack>.tzf.gz` | 30–38 MiB | INT4 Zipformer ASR weights for one or more languages. |
| Voice activity detection | `models/silero_vad.onnx.gz` | 1,936,861 bytes | Silero VAD v5 or v6. |
| Language identification | `models/tinylid.bin.gz` | 3,877,996 bytes | Pinned but not loaded. A later `auto` option needs it. |
| Paragraph formatting | `models/tinypar.tpar.gz` | 714,826 bytes | Adds paragraph breaks to long text. |
| WebAssembly build | `runtime/tinyasr.wasm` | 885,977 bytes | The TinyASR C API for Node. |

The model card lists 74 language codes. The pinned manifest maps each code to its pack. Some packs cover several languages. The language picker lists every code in the manifest.

TinyASR and its model files use Apache-2.0. Silero VAD uses MIT. The models were trained primarily on YODAS v3, which uses CC BY 3.0. See the TinyASR model card for attribution.

## Roadmap

1. Add the `auto` language option with the `tinylid` asset.
2. Add the plugin detail page.
3. Add the PDD Kit proof check to the build and CI.
4. Publish the bundle.

## License

This repository has no license file yet. Add one before publishing.

TinyASR and its model files use Apache-2.0. Silero VAD uses MIT. The models were trained primarily on YODAS v3, which uses CC BY 3.0. See the TinyASR model card for attribution.

## Acknowledgments

- TinyASR by TelegramMessenger and dkaraush.
- Silero VAD by snakers4.
- The YODAS v3 dataset by ESPnet.
- The DeepSeek Harness voice input bundle, used as a design reference.

## References

- [TinyASR model card](https://huggingface.co/TelegramMessenger/TinyASR)
- [TinyASR GitHub repository](https://github.com/dkaraush/tinyasr)
- [TinyASR web demo](https://dkaraush.github.io/tinyasr/web/)
- [TinyASR benchmark](https://dkaraush.github.io/tinyasr/benchmark.html)
- [DeepSeek Harness repository](https://github.com/deepseek-ai/deepseek-harness)
- [DeepSeek Harness documentation](https://deepseek-harness.github.io/deepseek-harness/)
- [DeepSeek Harness voice input subsystem](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/voice-input.md)
- [DeepSeek Harness plugin packaging guide](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.md)
- [DeepSeek Harness plugin configuration guide](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/config.md)
- [PDD Kit](https://github.com/githubnext/pdd-kit)
