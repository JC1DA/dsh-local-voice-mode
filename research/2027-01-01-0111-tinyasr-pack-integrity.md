# TinyASR language pack integrity

[Research](__research__.md) · [Plan](../plans/2027-01-01-0111-tinyasr-pack-integrity.md)

## Evidence

Vietnamese maps to `vi.tzf`. Its archive at the [TinyASR source commit](https://github.com/dkaraush/tinyasr/tree/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/models) has 36,794,081 bytes.
The [Hugging Face release](https://huggingface.co/TelegramMessenger/TinyASR/tree/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models) supplies 36,794,068 bytes.
Its published SHA-256 is `57435cb0ccc03aabd571b15fe550dcb5474f7abc75d4e7f541aaa7d5cf6d25fe`.
Both archives expand to 41,179,177 identical bytes.
The SHA-256 of the model is `6c4f2ad58ad6444bae8c636c98d0ed6ef8305f266bac5769d948dcb366ade31f`.

The [existing research](tinyasr.md#model-assets) identifies the two upstream repositories.
The manifest retained source archive metadata for 15 language packs.
For each, removing the original filename and clearing the gzip timestamp and filename flag reproduced the published archive hash.
This comparison ran offline. The downloader must verify each original response without rewriting it.

## Proof strategy

Compare all 40 paths, archive lengths and hashes with published metadata at the selected model revision.
Verify each changed archive against the local source checkout and compare the expanded bytes.
Test the default and mirror URLs, Vietnamese metadata and rejection of incorrect bytes.
Run the built worker separately with local synthetic Vietnamese speech. Keep speech and recognition results in memory.

## Verification report

### Proven

No formal proof. PDD Kit 0.0.20 rejects the URL regular expression for LemmaScript.
The plan stays in draft. Two independent reviews and a proof gate are unavailable.

### Tested

- The [manifest tests](../tests/manifest.spec.ts) check the Vietnamese pin, the release path and compatibility with custom mirrors.
- The 40 published asset lengths and SHA-256 values matched the manifest. All 40 download endpoints returned matching metadata.
- All 15 changed archives matched their published hashes after the offline header comparison. Their expanded bytes matched the source models.
- The built downloader fetched Vietnamese with an empty cache for the new pin. It verified and loaded the model.
- The prior installation also loaded the verified source archive from its separate cache entry.
- The entire suite passed 80 tests on Node 26.15.1. Type checking, lint, build, packaging and the plan check passed.
- All 111 installed package files matched the archive. The web server on port 3090 required authentication.

### Trusted

The Hugging Face release supplies the archive metadata. The existing verifier checks the downloaded bytes before loading.

### Not applicable

Speech accuracy is outside the archive integrity check. See the [language tests](2027-01-01-0119-tinyasr-language-selection.md#verification-report).
