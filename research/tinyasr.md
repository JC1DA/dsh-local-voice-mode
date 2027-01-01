# TinyASR research

This file records the measured facts about TinyASR. The plugin pins these values. The code reads them from `src/runtime/manifest.ts`.

## Source

- Repository: `https://github.com/dkaraush/tinyasr`.
- Commit: `c2e03f26442ab2e4b9e14c3919a85eede2f86d84`.
- License: Apache-2.0.
- Model card: `https://huggingface.co/TelegramMessenger/TinyASR`.
- Model repository: `https://huggingface.co/TelegramMessenger/TinyASR`.
- Model commit: `0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239`.

TinyASR is a multilingual INT4 Zipformer speech recognition library. The WebAssembly build exposes the C API. The build is single-threaded and uses SIMD. The build imports one function: `env.now`. The build exports 45 functions. The build memory starts at 18 pages (1.15 MiB). The memory has no maximum. The memory is not shared.

There is no official npm package. There are no official Node, server, or worker instructions. The GitHub repository ships the WebAssembly build under `web/`. The Hugging Face repository hosts only the model assets. The plugin downloads the model assets at runtime. The plugin ships the WebAssembly build inside the package.

## WebAssembly build

| Field | Value |
| --- | --- |
| Path | `runtime/tinyasr.wasm` |
| Source path | `web/tinyasr.wasm` |
| Size | 885,977 bytes |
| SHA-256 | `feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7` |
| Version export | `tinyasr_version()` returns 10 |
| Import | `{ module: "env", name: "now", kind: "function" }` |
| Threads | Single-threaded |
| SIMD | Enabled |

The plugin instantiates the build with `WebAssembly.instantiate(module, { env: { now: () => performance.now() / 1000 } })`. The plugin verifies the size and SHA-256 before instantiation. The plugin checks `tinyasr_version()` against the pinned version.

## Model assets

The Hugging Face repository stores the assets under `models/`. The default origin uses the model commit above in `resolve/<commit>/models/<file>`. Custom mirrors use `resolve/main/models/<file>`.

| Asset | File | Compressed size | Compressed SHA-256 | Uncompressed size |
| --- | --- | --- | --- | --- |
| Silero VAD | `models/silero_vad.onnx.gz` | 1,936,861 bytes | `4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13` | 2,204,103 bytes |
| Language identification | `models/tinylid.bin.gz` | 3,877,996 bytes | `40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876` | 4,443,098 bytes |
| Paragraph formatting | `models/tinypar.tpar.gz` | 714,826 bytes | `cc84c450dd4e4fd84932e09f1e4154cced22ce2026a2e949d26ceeca072a4d50` | 809,036 bytes |
| Language packs | `models/<pack>.tzf.gz` | 30–38 MiB | Pinned per pack | Pinned per pack |

The plugin pins 37 language packs. The full pack table is in `src/runtime/manifest.ts`. The plugin downloads the selected pack and the shared assets. The plugin never downloads all packs.

The GitHub repository and the Hugging Face repository store the same model bytes. The gzip metadata differs. The compressed SHA-256 differs for 17 of 41 files. The decompressed bytes are identical for the tested files. The plugin verifies the compressed size and SHA-256 from the Hugging Face repository. The plugin verifies the gunzipped size before loading.

## Language codes

The model card lists 74 language codes. The plugin maps each code to one pack. Some packs cover several languages. The `yue` code has three letters. Every pack is reachable from at least one code.

The codes are: `af`, `am`, `ar`, `as`, `az`, `ba`, `be`, `bg`, `bn`, `bs`, `cs`, `da`, `de`, `el`, `en`, `es`, `et`, `fa`, `fi`, `fr`, `gu`, `he`, `hi`, `hr`, `hu`, `hy`, `id`, `is`, `it`, `ja`, `ka`, `kk`, `km`, `kn`, `ko`, `ku`, `ky`, `lo`, `lt`, `lv`, `mk`, `ml`, `mn`, `mr`, `ms`, `my`, `nb`, `nl`, `nn`, `or`, `pa`, `pl`, `pt`, `ro`, `ru`, `si`, `sk`, `sl`, `sq`, `sr`, `sv`, `ta`, `te`, `tg`, `th`, `tk`, `tr`, `tt`, `uk`, `ur`, `uz`, `vi`, `yue`, `zh`.

The official demo uses 37 packs and 69 language keys. The runtime language identification model reports 79 classes. The plugin does not load the language identification model. The first version has no `auto` option.

## C API used by the worker

The worker calls these functions:

- `tinyasr_version()` returns the build version.
- `tinyasr_load(asrPtr, asrLen, vadPtr, vadLen, err, errLen)` loads the model pack and Silero VAD from memory.
- `tinyasr_set_para(models, paraPtr, paraLen, err, errLen)` loads the paragraph model.
- `tinyasr_free(models)` releases the model.
- `tinyasr_file_new(models, lang, beam, err, errLen)` starts one file transcription.
- `tinyasr_file_push(file, pcm, sampleCount)` feeds PCM float32 chunks.
- `tinyasr_file_finish(file)` ends the audio.
- `tinyasr_file_next(file)` drains text pieces until it returns `NULL`.
- `tinyasr_file_lang(file)` returns the language code.
- `tinyasr_file_free(file)` releases the transcription.
- `tinyasr_alloc(length)` allocates 16-byte-aligned memory.
- `tinyasr_dealloc(pointer, length)` frees memory.

The worker does not call `tinyasr_load_file` or `tinyasr_set_para_file`. Those functions fail with `vad file: cannot read` in the WebAssembly build. The worker loads the bytes from memory.

The worker pushes PCM chunks of 80,000 samples. The worker drains `tinyasr_file_next` after each push. The worker drains again after `tinyasr_file_finish` until it returns `NULL`.

## Attribution

TinyASR and its model files use Apache-2.0. Silero VAD uses MIT. The models were trained primarily on YODAS v3, which uses CC BY 3.0. See the TinyASR model card for attribution.
