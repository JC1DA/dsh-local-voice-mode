# Local Voice Mode for DeepSeek Harness

**Dictate a prompt and watch it appear in your draft.** This plugin adds a microphone to the DeepSeek Harness (DSH) Web UI.
When you run DSH and your browser on the same computer, **your audio stays on your device**.

![A sound wave passes through a CPU and becomes the editable prompt “Explain this diff.”](README.svg)

- **Offline dictation.** Download your language pack once. Speech recognition needs no cloud service or API key.
- **74 languages and variants.** [Telegram’s TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) turns speech into text on your CPU. No GPU required.
- **Live drafts.** In our [CPU test](#cpu-performance), TinyASR returned the first words in about **1.4 seconds**.
- **Open source.** [Read the plugin code](src/), inspect the [TinyASR source](https://github.com/dkaraush/tinyasr/tree/c2e03f26442ab2e4b9e14c3919a85eede2f86d84) and build your own copy.

[Build from source](#build-from-source) · [Try dictation](#try-dictation) · [What stays local](#what-stays-local) · [Languages](#languages) · [Inspect the code](#inspect-the-code)

## Build from source

The plugin is not on npm. Use [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness#run) 0.4.0-alpha.1 through stable 0.4.x.
You need the `dsh` command, pnpm 11.28.5 and Node.js `^24.22.3` or `>=26.13.1`.

Run these commands from the root of this repository.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm pack
```

The build writes the plugin to `lib/`. The last command creates `dsh-local-voice-mode-0.1.0.tgz` without the model files.

Install the package in the DSH `web` profile and start the Web UI on your computer.

```sh
dsh plugin --profile web add "$PWD/dsh-local-voice-mode-0.1.0.tgz"
dsh --profile web --host 127.0.0.1 --port 3081 --no-open --trusted-host 127.0.0.1:3081
```

Open the URL that DSH prints in the terminal. Keep it private because it can contain a sign-in token.

## Try dictation

1. Open a session. Click the language name next to the microphone in the message box.
2. Choose **Language** and search by name or code. Leave **Auto send** off for your first prompt.
3. If the composer shows Prepare, click it and wait for **Ready**. The first download totals about **35–44 MiB**.
4. Click the microphone (**Dictate**) and allow microphone access.
5. Say “Explain this diff.” Pause, then add “Which changes need tests?” Both questions stay in one draft.
6. Click **Stop**. Check the draft, correct any file names and press **Enter** to send.

### Send each prompt after a pause

Turn on **Auto send** in **Voice settings** before you start. A blue send icon shows that it’s on.
With the default settings, DSH sends the draft after **1.5 seconds of silence** following speech.
The microphone stays open for your next prompt.

| Action | Auto send off (default) | Auto send on |
| --- | --- | --- |
| Pause after speaking | Keep adding to the same draft. | Send the draft and keep listening. |
| Click **Stop** | Finish the draft for review. | Send any remaining words once and stop. |
| Click **Cancel** or press **Esc** | Stop and keep the visible text. | Stop and keep the unsent text. |

Cancel cannot recall a message. If you edit the draft while speaking, the next update stops dictation to protect your edit.

## What stays local

| Data | Where it goes |
| --- | --- |
| **Microphone audio** | Your browser sends audio to the computer running DSH (the Host). The plugin processes it in memory. It never saves recordings or sends audio to a cloud speech service. |
| **Model files** | The Host downloads one language pack and three shared files from [Hugging Face](https://huggingface.co/TelegramMessenger/TinyASR/tree/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models) by default. The Host checks each download’s size and SHA-256 hash, then caches the files. The download server receives no audio. |
| **Text** | The plugin puts the words in your draft. When you or **Auto send** submit it, DSH handles it like a typed message. DSH can save the text in session history and send it to your configured model provider. |

**Using a remote Host?** Audio travels to that machine for transcription. Use HTTPS for remote access.
For on-device dictation, use the local address in the setup steps above.

**Try it offline.** For a new installation, click Prepare beside the microphone while you have a connection.
Once the model is ready, disconnect from the internet. Dictate into the open local session with **Auto send** off.
You can review your draft offline. A remote chat model needs a connection to answer.

## Languages

Choose one language before recording. The plugin remembers your choice. It does not detect the language for you.
The [74 options share 37 model packs](src/shared/languages.ts). For example, you can switch between French and German without a second download.

**A–F** · Afrikaans, Albanian, Amharic, Arabic, Armenian, Assamese, Azerbaijani, Bashkir, Belarusian, Bengali, Bosnian, Bulgarian, Burmese, Cantonese, Chinese, Croatian, Czech, Danish, Dutch, English, Estonian, Finnish, French.

**G–M** · Georgian, German, Greek, Gujarati, Hebrew, Hindi, Hungarian, Icelandic, Indonesian, Italian, Japanese, Kannada, Kazakh, Khmer, Korean, Kurdish, Kyrgyz, Lao, Latvian, Lithuanian, Macedonian, Malay, Malayalam, Marathi, Mongolian.

**N–Z** · Norwegian Bokmål, Norwegian Nynorsk, Odia, Persian, Polish, Portuguese, Punjabi, Romanian, Russian, Serbian, Sinhala, Slovak, Slovenian, Spanish, Swedish, Tajik, Tamil, Tatar, Telugu, Thai, Turkish, Turkmen, Ukrainian, Urdu, Uzbek, Vietnamese.

## CPU performance

The browser sends half a second of audio at a time. A single worker runs TinyASR on the Host CPU.
You can see words before you click **Stop**. TinyASR can revise them as you speak.

| Speech length | Time to first words | Time to finish after speech ends |
| --- | --- | --- |
| 5 seconds | 1.37 seconds | 1.46 seconds |
| 30 seconds | 1.36 seconds | 9.82 seconds |

These are median times for three runs per clip on a Linux virtual machine with an AMD Ryzen 9 5950X.
We fed synthetic English speech to the [live transcription worker](src/runtime/preparation.ts) at normal speed with the model in memory.
We used Node.js 26.15.1 and the default settings. The timings exclude browser and network delays.
Longer prompts can leave more audio to process after you stop.

## Inspect the code

[Follow the microphone capture](src/client/audio.ts) through [live dictation](src/client/live-dictation.ts) to the [Host service](src/service.ts) and the [TinyASR worker](src/runtime/worker.ts).
The plugin uses 16 kHz mono PCM16 WAV audio. The Host [checks each chunk](src/runtime/wav.ts) before it passes samples to TinyASR.

The build compiles the plugin and includes a prebuilt [TinyASR WebAssembly module](runtime/tinyasr.wasm).
Compare it with [the upstream binary](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/web/tinyasr.wasm) or follow [the Rust build script](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/web/build.sh) to build TinyASR yourself.
The [asset manifest](src/runtime/manifest.ts) lists the pinned versions and hashes.
Check the [download code](src/runtime/download.ts) to see what the Host requests and verifies.

## Settings and troubleshooting

Click the language name or code to open **Voice settings**. DSH saves your language and **Auto send** preferences.
Your browser saves **Max chunks** for this site. Choose 50–240 chunks in steps of 10.
The default is 100 chunks, about 50 seconds. At the limit, recording continues in a new stream without sending your draft.

- **No microphone button?** Run `dsh --profile web --dump-config`. Check for `dsh-local-voice-mode` and `@deepseek-ai/dsh-web-app`. A base-only profile cannot serve the Web UI.
- **Microphone unavailable?** Use HTTPS or loopback. Check browser and operating system permissions. The browser needs Web Audio and `ScriptProcessorNode`.
- **Upgrading from an older package name?** Back up your profile before removing the old bundle. Change both `id` and `name` in any voice override to `dsh-local-voice-mode`. Keep the existing configuration and cache path. Restart DSH and refresh the page.

### Host configuration

See the [bundle patch](cordis.patch.yml) and [configuration schema](src/config.ts) for the full settings.
A profile override replaces the plugin’s configuration. Include `dataRoot` in the override.

| Setting | Default | Purpose |
| --- | --- | --- |
| `dataRoot` | `dshHomePath('voice-mode')` | Store model files in the `models/` subdirectory. |
| `modelOrigins` | `["https://huggingface.co"]` | Use the first origin. A mirror must serve identical archives under `TelegramMessenger/TinyASR/resolve/main/models/`. |
| `language` | `en` | Select the spoken language. |
| `autoSend` | `false` | Send each message after a pause. |
| `silenceSeconds` | `1.5` | Set the pause for automatic sending, from 0.5 to 10 seconds. |
| `maxAudioBytes` | `4194304` | Limit each stream to 4 MiB of WAV data, including headers. |
| `maxDurationSeconds` | `120` | Limit each stream to 120 seconds of audio. |
| `beam` | `1` | Set the TinyASR beam width from 0 to 4. |

## Development

Run `pnpm typecheck` and `pnpm lint` alongside the build and test commands above.
The unit tests use a fake Host and worker. They do not measure recognition accuracy.
GitLab CI runs `pnpm install --frozen-lockfile` and `pnpm test` with Node.js 26.15.1 and pnpm 11.28.5. It caches the pnpm store by `pnpm-lock.yaml`.
The pipeline does not run the build, lint, typecheck, packaging, or deployment commands.
The DSH 0.4.0 alpha releases, 0.4.0 RC releases, 0.4.1-alpha.1, 0.4.1-alpha.2, and current master are verified in the [DSH compatibility checks](research/2027-01-01-1843-dsh-04-compatibility.md#observations). DSH 0.3.0-rc.4 is unsupported.

- Read the [build](docs/build-contract.md), [browser](docs/client-contract.md) and [Host](docs/host-contract.md) contracts.
- See the DSH guides for [plugin packaging](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.md) and [configuration](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/config.md).
- Follow the [contributor guide](AGENTS.md) for [PDD Kit](https://github.com/githubnext/pdd-kit) 0.0.20, [plans](plans/) and [verification reports](research/).

## License and credits

The plugin uses the [MIT License](LICENSE). Telegram and [dkaraush](https://github.com/dkaraush/tinyasr) provide TinyASR and its models under [Apache 2.0](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/LICENSE).
[Silero VAD](https://github.com/snakers4/silero-vad) detects speech under the MIT License.
See the [TinyASR model card](https://huggingface.co/TelegramMessenger/TinyASR) for attribution to ESPnet’s [YODAS v3](https://huggingface.co/datasets/espnet/yodas3) training data (CC BY 3.0).
The [DSH voice input subsystem](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/voice-input.md) inspired the microphone controls.
