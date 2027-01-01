Status: draft

# TinyASR language pack integrity

| Author(s) | Tags |
| --- | --- |
| Voice mode contributors | TinyASR, Vietnamese, downloads |

# Summary

- **What it does:** prepares Vietnamese and the other affected language packs with the correct archive pins.
- **Entrypoints:**
  - Language pack preparation → `downloadAsset`: The Host prepares the requested language from a verified TinyASR archive.

[Plan](__plan__.md) · [Research](../research/2027-01-01-0111-tinyasr-pack-integrity.md) · [Proof strategy](../research/2027-01-01-0111-tinyasr-pack-integrity.md#proof-strategy)

```mermaid
flowchart LR
  A[Choose Vietnamese] --> B[Fetch pinned archive]
  B --> C[Verify size and SHA-256]
  C --> D[Verify expanded size]
  D --> E[Load local worker]
```

**Caption:** The Host checks the downloaded model before it loads the worker.

The user selects an available language. A cache miss requires access to the configured origin.
The Host reuses verified files. It keeps audio local and does not send it to the model origin.

## Decisions

- Use the Hugging Face revision identified in the project research for the default origin.
- Preserve the existing path for custom mirrors. Keep the model and cache integrity checks.
- Correct the 15 archive pins that differ only in gzip metadata. Keep the model bytes and pack mapping.
- Check model language codes separately in the [language selection plan](2027-01-01-0119-tinyasr-language-selection.md).

# Entrypoints

## 1. Language pack preparation → [`downloadAsset`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/9100ef83a992dd3b5af08e0eb9c76299449de08e/src/runtime/download.ts#L52-L58)

- **Description:** The Host prepares the requested language from a verified TinyASR archive.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`src/runtime/download.ts`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/9100ef83a992dd3b5af08e0eb9c76299449de08e/src/runtime/download.ts#L52-L58)

```typescript
export async function downloadAsset(
  origin: string,
  asset: AssetEntry,
  cachePath: string,
  signal: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<string> {
  // The archive size and SHA-256 match the selected model release.
  // A download with an incorrect size or SHA-256 cannot enter the model cache.
  // proposed
}
```

</details>

### Invariants

<details>
<summary>The archive size and SHA-256 match the selected model release.</summary>

```mermaid
flowchart LR
  A[Language] --> B[Pack] --> C[Archive at verified revision]
```

**Caption:** The model release identifies the archive used for each pack.

**Formal spec**

[`src/runtime/download.ts`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/9100ef83a992dd3b5af08e0eb9c76299449de08e/src/runtime/download.ts#L52-L58)

```typescript
export async function downloadAsset(
  origin: string,
  asset: AssetEntry,
  cachePath: string,
  signal: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<string> {
  // The archive size and SHA-256 match the selected model release.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: Vietnamese resolves to the published archive</summary>

```gherkin
@unit @passed @vi_archive
Scenario: Vietnamese resolves to the published archive
  Given the Vietnamese language pack
  When the Host reads its archive metadata
  Then the archive has 36794068 bytes and the published SHA-256
```

</details>

<details>
<summary>Scenario: The default origin uses an immutable model revision</summary>

```gherkin
@unit @passed @model_origin
Scenario: The default origin uses an immutable model revision
  Given the configured model origin
  When the Host builds a download URL
  Then the default origin uses the model revision and custom mirrors retain their existing paths
```

</details>

</details>

<details>
<summary>A download with an incorrect size or SHA-256 cannot enter the model cache.</summary>

```mermaid
flowchart LR
  A[Downloaded bytes] --> B{Match pins?}
  B -->|No| C[Reject]
  B -->|Yes| D[Check expanded size]
```

**Caption:** The Host rejects invalid downloads before it writes a verified cache entry.

**Formal spec**

[`src/runtime/download.ts`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/9100ef83a992dd3b5af08e0eb9c76299449de08e/src/runtime/download.ts#L52-L58)

```typescript
export async function downloadAsset(
  origin: string,
  asset: AssetEntry,
  cachePath: string,
  signal: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<string> {
  // A download with an incorrect size or SHA-256 cannot enter the model cache.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: The verifier rejects incorrect archive bytes</summary>

```gherkin
@unit @passed @invalid_archive
Scenario: The verifier rejects incorrect archive bytes
  Given a file with a wrong size or a wrong SHA-256
  When the verifier checks the archive
  Then the verifier reports an integrity error
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Model assets

**Archive**:
The compressed file from the download origin.

**Pin**:
An expected value for an asset in the manifest.

**Test**:
A check of an observable result.

## Relationships

- Each language maps to a pack. The archive supplies the model for the pack.

## Flagged ambiguities

- Correct model preparation does not guarantee recognition accuracy.

## Trusted Computing Base

**Model repository** *(assumed)*:
The publisher supplies the release metadata. → [Release](https://huggingface.co/TelegramMessenger/TinyASR/tree/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models)

**Host verification** *(assumed)*:
The downloader validates the archive before extraction. → [Downloader](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/9100ef83a992dd3b5af08e0eb9c76299449de08e/src/runtime/download.ts#L52-L116)

</details>
