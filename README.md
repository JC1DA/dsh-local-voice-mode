# DeepSeek local voice mode

A DeepSeek Harness bundle that adds on-device voice input to the Web UI. It uses TinyASR, a multilingual INT4 Zipformer speech recognition library. The plugin keeps recordings on the Host machine. It does not upload audio to a cloud service.

## Status

This repository holds the design and contributor rules for the plugin. It has no plugin code yet. The sections below describe the target behavior. They do not describe an installed feature.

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
- **Microphone button.** The button sits in the composer toolbar. Clicking it starts recording. Clicking Stop ends recording and transcribes the audio.
- **Enter to send.** The transcript enters the composer draft. The host composer sends the draft when the user presses Enter.
- **Silence auto-send.** An optional switch ends recording after a set number of seconds of silence. The plugin transcribes the audio and submits the draft. The user sets the silence window.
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
2. The browser asks for microphone access. The plugin captures audio with `MediaRecorder`.
3. Web Audio resamples the audio to 16 kHz mono float32. The plugin measures the RMS level.
4. The user clicks Stop, or the silence window expires.
5. The plugin encodes the recording as PCM16 WAV and sends it to the Host as base64.
6. The Host validates the WAV, loads the selected TinyASR model pack, and transcribes the audio.
7. The Host returns the text, the audio duration, and the inference duration.
8. The Client inserts the text into the composer draft.
9. If auto-send is on, the Client submits the draft. If auto-send is off, the user presses Enter.

```mermaid
sequenceDiagram
    participant U as User
    participant C as Client plugin
    participant H as Host plugin
    participant W as TinyASR worker
    U->>C: Pick language, click microphone
    C->>U: Request microphone access
    U->>C: Allow access
    C->>C: Capture audio, measure RMS
    U->>C: Click Stop, or silence expires
    C->>H: transcribe(base64 WAV, language)
    H->>W: Load model pack, decode WAV
    W->>H: Text, audio seconds, inference seconds
    H->>C: Transcript
    C->>C: Insert text into draft
    alt Auto-send on
        C->>C: Submit draft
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
4. Download `tinylid.bin.gz` when the user selects `auto`.
5. Download `tinypar.tpar.gz` when paragraph formatting is enabled.
6. Verify each file size and SHA-256 hash against the pinned manifest.
7. Gunzip the files into the cache directory.
8. Load the WebAssembly module and the model pack.

The plugin never downloads all language packs. It downloads the pack that the user selects. Verified files remain in the cache. The next session reuses them.

TinyASR model packs are 30–38 MiB gzipped each. Silero VAD is about 1.9 MB. The language identification model is about 3.9 MB. The paragraph model is about 0.7 MB. The WebAssembly build is about 0.9 MB. A loaded model uses about 100–120 MiB of RAM.

### Language selection

TinyASR recognizes one language per session. It does not guess the language. The language picker lists every language code in the pinned manifest. The Host maps the selected code to its model pack. Some packs cover several languages. The same pack serves each of them.

The `auto` option uses TinyASR language identification (`tinylid`). The plugin detects the spoken language, then loads the matching pack. The `auto` option requires the `tinylid` asset. If the asset is missing, the user must choose a language.

### Silence detection

The Client measures the microphone RMS level every 100 ms. It tracks two timers:

- **Speech time.** The total time above the silence threshold.
- **Silence time.** The current run below the silence threshold.

The plugin stops recording when both conditions hold:

- Silence time reaches `silenceSeconds`.
- Speech time reaches `minSpeechSeconds`.

The plugin also stops when the recording reaches `maxDurationSeconds`. A recording that is too short is discarded. The user can tune the threshold and the silence window. The defaults are a starting point, not a measured optimum.

### Sending the transcript

The plugin uses the host composer for sending. It does not bypass the composer submit action.

- **Manual send.** The plugin inserts the transcript into the draft. The user reviews it and presses Enter. The host composer submits the draft.
- **Automatic send.** The plugin inserts the transcript and calls the composer `submit()` action. The host composer runs the same adjudication as a manual send.

If the draft changed during transcription, insertion fails. The plugin keeps the transcript pending and offers Insert and Discard. Automatic send does not fire on a failed insertion.

## Requirements

- DeepSeek Harness 0.3.0-rc.4 or a compatible version. The bundle declares its range in `engines.dsh`.
- Node 24.22.3 or newer, or Node 26.13.1 or newer.
- pnpm 11.28.5 for development.
- A browser with Web Audio, `MediaRecorder`, and WebAssembly support.
- Microphone access over HTTPS or loopback. The operating system must grant microphone permission.
- About 100–120 MiB of free RAM for one loaded model.
- Disk space for one model pack, Silero VAD, and optional language identification and paragraph assets.

## Installation

The bundle is not published yet. Build it from this repository, then install it into a DSH profile.

1. Build the bundle. Run `pnpm install` and `pnpm build` from this repository.
2. Install the bundle into a profile. Run `dsh plugin --profile <name> add <absolute-bundle-path>`.
3. Check the composed configuration. Run `dsh --profile <name> --dump-config`.
4. Start the Web UI. Run `dsh web` or `dsh --profile <name>`.
5. Open the Web UI in a browser. The default address is `http://127.0.0.1:3080`.
6. Enable the plugin in Plugins. The plugin row shows the title from `locale/en.json`.
7. Prepare the model. Open the plugin details and click Download and prepare. The first preparation downloads the selected language pack.

The bundle also installs through the Plugins page. Select Add plugin and choose the bundle directory.

## Configuration

### Deployment configuration

Deployment values live in the plugin row in `cordis.patch.yml`. The plugin validates them with a Schemastery schema, the DSH configuration validator.

```yaml
- insert:
    - id: ds-voice-mode
      name: '@local/ds-voice-mode'
      config:
        dataRoot: !!js dshHomePath('ds-voice-mode', 'models')
        defaultLanguage: 'auto'
        threads: 1
        maxDurationSeconds: 120
```

| Field | Default | Meaning |
| --- | --- | --- |
| `providerId` | `tinyasr-local` | Registration id in the voice mode service. |
| `dataRoot` | required | Absolute directory for verified model assets. |
| `modelOrigin` | unset | One explicit download origin. It bypasses the origin list. |
| `modelOrigins` | `["https://huggingface.co", "https://hf-mirror.com"]` | Download origins tried in order. |
| `defaultLanguage` | `auto` | Language used before the user chooses one. |
| `threads` | `1` | TinyASR threads. The first implementation uses the single-threaded WebAssembly build. `1` is the only verified value. |
| `maxAudioBytes` | `4194304` | Maximum WAV bytes accepted by the Host. |
| `maxDurationSeconds` | `120` | Maximum recording duration. |
| `prepareTimeoutMs` | `3600000` | Deadline for model preparation. |
| `inferenceTimeoutMs` | `120000` | Deadline for one transcription. |
| `idleTimeoutMs` | `300000` | Idle period before the worker stops. `0` keeps it warm. |
| `maxPending` | `4` | Maximum accepted running and waiting transcriptions. |
| `graceMs` | `1000` | Worker termination grace period. |
| `maxLogBytes` | `65536` | Maximum retained worker diagnostic bytes. |
| `maxResponseBytes` | `131072` | Maximum transcript response bytes. |
| `progressIntervalMs` | `100` | Minimum interval between download progress events. |

### User preferences

User preferences live in the plugin UI. The plugin persists them with the Settings service. They survive page reloads and plugin reloads.

| Preference | Default | Meaning |
| --- | --- | --- |
| `language` | `auto` | The language code sent with each transcription. |
| `autoSendOnSilence` | `false` | Submit the draft after a silence-triggered transcription. |
| `silenceSeconds` | `2` | Silence window that ends recording. |
| `silenceThreshold` | `0.01` | RMS level below which audio counts as silence. |
| `minSpeechSeconds` | `0.5` | Minimum speech duration before a silence send. |

The language picker and the auto-send switch sit beside the microphone button. The silence window and threshold sit in the plugin details. The user can change them without editing configuration files.

## Usage

1. Open a session in the Web UI.
2. Open the plugin details and prepare the model. Wait for the Ready state.
3. Pick a language in the composer toolbar.
4. Click the microphone button.
5. Allow microphone access when the browser asks.
6. Speak. The waveform shows the measured audio level.
7. Click Stop, or wait for the silence window.
8. Review the transcript in the composer draft.
9. Press Enter to send the draft.

To enable automatic sending:

1. Open the plugin details.
2. Turn on Auto-send on silence.
3. Set the silence window in seconds.
4. Set the silence threshold.
5. Close the details.
6. Record speech. The plugin submits the draft after the silence window.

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

The first implementation will use this layout:

```text
ds_voice_mode/
├── package.json
├── cordis.patch.yml
├── icon.svg
├── locale/
│   └── en.json
├── src/
│   ├── index.ts
│   ├── config.ts
│   ├── service.ts
│   ├── runtime/
│   │   ├── manifest.ts
│   │   ├── languages.ts
│   │   ├── wasm.ts
│   │   └── worker.ts
│   └── client/
│       ├── index.ts
│       ├── VoiceInput.tsx
│       ├── audio.ts
│       ├── silence.ts
│       └── locales.ts
├── plans/
├── tests/
└── docs/
```

### Host service

The Host plugin provides one service. The Client calls it through a Remote.

```ts
export interface VoiceModeCatalog {
  readonly ready: boolean
  readonly preparation: VoiceModePreparationState
  readonly languages: readonly string[]
  readonly selection: VoiceModeSelection
  readonly maxAudioBytes: number
  readonly maxDurationSeconds: number
}

export interface VoiceModeSelection {
  readonly language: string
  readonly autoSendOnSilence: boolean
  readonly silenceSeconds: number
  readonly silenceThreshold: number
  readonly minSpeechSeconds: number
}

export interface VoiceModeTranscript {
  readonly text: string
  readonly audioSeconds: number
  readonly inferenceSeconds: number
}

export interface VoiceModeController {
  catalog(): VoiceModeCatalog
  follow(signal: AbortSignal): AsyncIterable<VoiceModeCatalog>
  transcribe(request: VoiceModeRequest, signal: AbortSignal): Promise<VoiceModeTranscript>
  prepare(options?: VoiceModePreparationOptions): void
  cancelPreparation(): Promise<void>
  configure(patch: VoiceModeSelectionPatch): Promise<void>
}
```

The preparation types describe download progress, readiness, and cancellation. The request type carries base64 WAV and a language code. The patch type carries changed preference fields.

The service owns one TinyASR provider. It does not build a provider registry. A second provider can join later through the same interface.

### TinyASR runtime

The Host loads the TinyASR WebAssembly build in a worker thread. The worker provides the `env.now` import. It uses `performance.now()` divided by 1000. The first implementation uses the single-threaded build. The multi-threaded build is a future option.

The worker calls these TinyASR C API functions:

- `tinyasr_load` or `tinyasr_load_file` loads the model pack and Silero VAD.
- `tinyasr_set_para` loads the optional paragraph model.
- `tinyasr_file_new` starts one file transcription with one language code.
- `tinyasr_file_push` feeds PCM float32 chunks.
- `tinyasr_file_finish` ends the audio.
- `tinyasr_file_next` drains text pieces until it returns `NULL`.
- `tinyasr_file_free` releases the transcription.
- `tinyasr_free` releases the model.

The plugin decodes PCM16 WAV to float32 before it calls TinyASR. TinyASR expects mono float32 audio at 16 kHz in the range [-1, 1].

The bundle ships the WebAssembly build at a pinned TinyASR commit. It downloads model packs at runtime. It verifies every file against the pinned manifest.

### Client component

The Client component registers in the `conversation.input.activity` slot. The slot props provide `sessionId`, `inputActions`, `locked`, and `onActiveChange`. The component uses these props:

- `inputActions.captureInsertion()` captures the draft revision before recording.
- `inputActions.insertText(text, span)` inserts the transcript in one undo step.
- `inputActions.submit()` submits the draft for automatic sending.
- `onActiveChange(expanded)` tells the composer to reserve space for the recording toolbar.

The component owns these states:

- `idle`: language picker and microphone button.
- `requesting`: microphone permission request.
- `recording`: waveform, Cancel, and Stop.
- `transcribing`: status message.
- `feedback`: error message, retry, Insert, and Discard.

The component uses the host theme tokens and the Client locale service. It does not import host UI packages as modules. It does not write DOM outside its own component.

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

Install the packed bundle into a DSH profile:

```sh
dsh plugin --profile <name> add ./ds-voice-mode-0.1.0.tgz
dsh --profile <name> --dump-config
dsh web
```

Run the Web client tests with the DSH client test runtime. The tests use a fake Host service. They do not load a real model.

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

For example, name the recording state machine plan `2026-12-30-2315-recording-state-machine.md`. Its content starts like this:

```md
---
Status: draft
Created: 2026-12-30T23:15:00Z
---

# Recording state machine

## Behavior

The recording starts when the user clicks the microphone. It stops on Stop, Escape, page hide, session change, or silence.

## Rules

1. The microphone starts only after the user grants access.
2. Escape stops the recording and releases the microphone.
3. The silence detector stops the recording after `silenceSeconds` below `silenceThreshold`.
4. The silence detector requires `minSpeechSeconds` above the threshold.
5. The recording stops at `maxDurationSeconds`.
6. A session change cancels the recording.
7. The plugin releases the microphone on unmount.

## Assumptions

- The browser provides a monotonic clock.
- The RMS level is measured every 100 ms.

## Out of scope

- Streaming captions.
- Wake word.
```

The example is a short project plan. PDD Kit's `create-plan-artifact` shape adds Summary, Entrypoints, Formal Spec or Formal Model, Invariants, Glossary, and Decisions. `pdd-kit tool plan check` expects that shape.

| Task | Plan |
| --- | --- |
| Feature | Full plan: rules, state machine, inputs, outputs, errors, cancellation, edge cases. |
| Bug fix | Short plan: failing rule, expected rule, regression case, proof scope. |
| Refactor | Characterization plan: existing rules must still hold. |
| Small pure function | Inline check. No plan file. |
| Docs-only or cosmetic task | No proof. |
| Exploratory spike | No plan until the behavior is settled. |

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
- The silence detector stops at the configured window.
- The Host validates WAV headers and lengths.
- The Host honors cancellation.
- The transcript enters the draft.
- Enter sends the draft.
- Auto-send submits the draft.
- A draft conflict keeps the transcript pending.
- A session switch cancels recording.
- The plugin releases the microphone on unmount.
- The plugin releases the worker on disposal.
- The model manifest rejects wrong sizes and hashes.
- The plugin shows localized text in English and the user's locale.

## Design decisions

### Local-only inference

The plugin has no cloud provider. It does not send audio to DeepSeek or any other service. This keeps recordings on the Host machine. It also removes API keys, account sign-in, and billing from the voice path.

### Host-side WebAssembly

The plugin runs TinyASR in a Host worker thread. The browser sends one complete recording. The Host owns the model cache and the inference queue. This keeps model files on the Host disk. It also keeps inference off the browser main thread.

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

- TinyASR recognizes one language per session. It does not guess the language. The `auto` option requires the `tinylid` asset.
- Inference runs on the CPU. The plugin has no GPU acceleration.
- A loaded model uses about 100–120 MiB of RAM. The multi-threaded WebAssembly build allows a 1 GiB memory limit.
- Model packs are 30–38 MiB gzipped each. The plugin downloads one pack at a time.
- The plugin transcribes after recording ends. It does not show streaming captions.
- The plugin has no wake word, speech synthesis, or cloud fallback.
- Browser microphone access requires HTTPS or loopback.
- The plugin targets DSH 0.3.0-rc.4. Newer DSH versions may change the slot or Remote APIs.
- The plugin does not register with the experimental speech service. Other speech consumers cannot select TinyASR.
- The plugin does not verify transcription quality. The TinyASR benchmark reports word error rates for its models. The plugin does not add a benchmark.

## Model assets and languages

The plugin uses these TinyASR assets:

| Asset | File | Size | Purpose |
| --- | --- | --- | --- |
| Language pack | `models/<pack>.tzf.gz` | 30–38 MiB | INT4 Zipformer ASR weights for one or more languages. |
| Voice activity detection | `models/silero_vad.onnx.gz` | about 1.9 MB | Silero VAD v5 or v6. |
| Language identification | `models/tinylid.bin.gz` | about 3.9 MB | Detects the spoken language for `auto`. |
| Paragraph formatting | `models/tinypar.tpar.gz` | about 0.7 MB | Adds paragraph breaks to long text. |
| WebAssembly build | `tinyasr.wasm` | about 0.9 MB | The TinyASR C API for Node. |

The model card lists 74 language codes. The pinned manifest maps each code to its pack. Some packs cover several languages. The language picker lists every code in the manifest.

TinyASR and its model files use Apache-2.0. Silero VAD uses MIT. The models were trained primarily on YODAS v3, which uses CC BY 3.0. See the TinyASR model card for attribution.

## Roadmap

1. Implement the Host service and the WebAssembly worker.
2. Implement the Client component and the silence detector.
3. Add the pinned model manifest and download verification.
4. Add unit tests and Web client tests.
5. Add localization and the plugin icon.
6. Add the plugin detail page.
7. Add the PDD Kit proof check to the build and CI.
8. Publish the bundle.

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
