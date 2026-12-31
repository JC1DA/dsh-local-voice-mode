Status: draft
Created: 2026-12-31T11:50:00Z

# Voice mode Host service registration Specification

| Author(s) | Tags |
| --- | --- |
| DeepSeek Harness voice mode contributors | voice, Host, Typert, packaging, runtime |

# Summary

- **What it does:** makes the installed voice bundle register its Host service in the Gateway context so live voice Remote calls reach TinyASR.
- **Entrypoints:** `dsh plugin --profile <name> add` activates the `ds-voice-mode` Host entry and the Typert loader publishes its Remote methods.

[Plan](2026-12-31-1150-voice-mode-service-registration.md) · [Research](../research/2026-12-31-1150-voice-mode-service-registration.md) · [Proof strategy](../research/2026-12-31-1150-voice-mode-service-registration.md#proof-strategy)

```mermaid
sequenceDiagram
    participant P as Plugin manager
    participant H as Host context
    participant L as Typert loader
    participant V as VoiceModeService
    participant G as Gateway
    P->>H: activate ds-voice-mode default export
    H->>V: construct VoiceModeService in Host context
    H->>L: load generated voice descriptors
    G->>V: voice/catalog or voice/transcribe
    V-->>G: catalog or transcript
```

**Caption:** The bundle entry constructs `VoiceModeService` in the Host context. The Typert loader publishes the descriptors. The Gateway resolves `voiceMode` and invokes the service.

Scope: the Host entry shape, Typert loader package list, runtime dependency layout, TinyASR asset pins, hash-qualified model caching, worker return-code handling, and live RPC verification. The recording state machine and browser microphone capture remain unchanged.

Preconditions: DSH `0.4.1-alpha.1` runs with Node 26. The profile installs a rebuilt bundle. The Gateway and Typert loader are active.

Postconditions: the Host resolves `ctx.get('voiceMode')` to `VoiceModeService`. `POST /api/voice/catalog` returns a successful catalog result. A later valid `voice/transcribe` call reaches the Host service. A missing or rejected model preparation result remains an explicit voice error.

Observable effects: `voice/catalog` succeeds. The composer can read the catalog and show the voice control. The bundle uses the DSH Host runtime packages.

Security boundaries: the plugin keeps audio and transcripts in memory on the Host. The bundle adds no cloud speech provider. The DSH runtime, Typert Gateway, browser microphone, and model download origin remain trusted boundaries.

## Decisions

- **Host entry shape:** the previous `apply` function called `ctx.plugin(VoiceModeService, config)`. Cordis registered that service in a child context. The Gateway performs direct lookup in its Host context, so the service was unavailable. **Answer:** export `VoiceModeService` as the package default so the Loader constructs it in the Host entry context. Keep the named export for the generated Host build.
- **Host runtime dependencies:** the profile contained duplicate DSH package copies during the first investigation. The live error remained after those copies were removed. **Answer:** keep DSH packages in `devDependencies` and omit runtime dependencies for package hygiene. Service scope is the active fix.
- **Typert loader registration:** the DSH 0.4.1 loader reads packages from the composed `typert-loader` row. **Answer:** keep `ds-voice-mode` in `cordis.patch.yml` beside `@deepseek-ai/dsh-file-reference`.
- **Settings availability:** catalog and transcription work when Settings is absent. **Answer:** keep Settings lookup optional at preference-write time.
- **TinyASR shared asset integrity:** the live preparation check found that the pinned Hugging Face `tinylid.bin.gz` size and hash were stale. **Answer:** pin the currently served 3,877,996-byte asset and verify its SHA-256 before loading.
- **TinyASR paragraph loading:** the upstream C API returns `1` when `tinyasr_set_para` succeeds. **Answer:** accept return code `1`, and use a 512-byte error buffer for failure details.
- **TinyASR paragraph asset integrity:** Hugging Face serves the paragraph asset with 714,826 compressed bytes and SHA-256 `cc84c450dd4e4fd84932e09f1e4154cced22ce2026a2e949d26ceeca072a4d50`. **Answer:** pin the served compressed asset. Its uncompressed bytes remain 809,036.
- **TinyASR cache reuse:** cached uncompressed files must belong to the current compressed asset pin. **Answer:** include the full pinned SHA-256 in every cache filename and keep older files untouched.
- **Live verification:** the active profile returned `gateway/service-unavailable` for `voice/catalog`. **Answer:** rebuild, pack, reinstall the `web` profile, restart DSH with Node 26, and require a successful `voice/catalog` RPC before claiming the service is fixed.
- **Intent approval:** The engineer approved the service registration rules and the shared-runtime dependency assumption. **Answer:** Matches my intent. [chat, 31 Dec 11:57 UTC](pdd-chat:pkb0eb929c3?at=2026-12-31T11%3A57%3A50.439Z&codex=01a2cbdd-b25e-7ce2-88aa-78049751d688&codex.call=exec-092d3ec1-d9d3-4402-a057-e7144322bb10)

# Entrypoints

## 1. `dsh plugin --profile <name> add` → `ds-voice-mode` Host activation → [`VoiceModeService`](https://github.com/lt/deepseek-local-voice-mode/blob/4e47a32fb708c7cec1545372b44ce5858158c343/src/index.ts#L1-L13)

- **Description:** The installed bundle activates the default Host service and makes its voice methods available to the Gateway.

### Formal Spec

<details>
<summary>Formal spec</summary>

The Host entry exports the `VoiceModeService` class as its default plugin. Its constructor receives the Loader-created Host Context and registers the service key `voiceMode` through `TypertRemoteService`. The generated Typert contribution names the same key. A direct Gateway call resolves the service and returns the service method result.

</details>

### Formal Model

<details>
<summary>Formal model</summary>

No separate protocol model is added. The runtime boundary is checked through source assertions, build checks, and a live Gateway call.

</details>

### Invariants

<details>
<summary>The Host entry makes `VoiceModeService` visible in the Gateway context.</summary>

```mermaid
flowchart LR
    P[Host loader] --> E[default VoiceModeService export]
    E --> C[Host Context]
    C --> S[voiceMode service]
    S --> G[Gateway lookup]
    G --> R[voice/catalog result]
```

**Caption:** The default export is constructed in the Host Context. The service key is visible to the Gateway lookup.

**Formal spec**

The entry module's default export is `VoiceModeService`. The module does not wrap construction in a nested `ctx.plugin` call.

**Tests**

<details><summary>Scenario: exports the service class as the Host default</summary>

```gherkin
@unit @planned @host_entry_shape
Scenario: exports the service class as the Host default
  Given src/index.ts
  When  the Host entry exports are read
  Then  the default export is VoiceModeService
  And   the module retains the named VoiceModeService export
  And   the module has no ctx.plugin(VoiceModeService, config) call
```

</details>

<details><summary>Scenario: catalog reaches the active service</summary>

```gherkin
@integration @planned @voice_catalog_live_rpc
Scenario: catalog reaches the active service
  Given DSH 0.4.1-alpha.1 runs under Node 26 with the rebuilt profile
  When  the authenticated client calls POST /api/voice/catalog with empty args
  Then  the response result is ok
  And   the response does not contain gateway/service-unavailable
  And   the result provider id is tinyasr
```

</details>

</details>

<details>
<summary>The Typert loader registers the voice Host contribution before Gateway calls.</summary>

```mermaid
flowchart TD
    C[Composed config] --> L[typert-loader package list]
    L --> T[ds-voice-mode Host contribution]
    T --> G[Gateway descriptors]
    G --> V[voiceMode service]
    V --> Q[voice/catalog succeeds]
```

**Caption:** The loader reads `ds-voice-mode` before the Gateway call. The descriptor and service use the same `voiceMode` key.

**Formal spec**

The bundle patch includes `ds-voice-mode` in the `typert-loader` package list. The generated descriptor names the `voice` namespace and the service key `voiceMode`.

**Tests**

<details><summary>Scenario: patch lists the voice Typert package</summary>

```gherkin
@unit @planned @typert_loader_patch
Scenario: patch lists the voice Typert package
  Given cordis.patch.yml
  When  the typert-loader package list is read
  Then  it contains ds-voice-mode
```

</details>

</details>

<details>
<summary>The bundle reuses the DSH Host runtime packages.</summary>

```mermaid
flowchart LR
    B[Bundle manifest] -->|devDependencies only| D[Build and typecheck]
    H[DSH Host] -->|owns| R[Host Cordis and Typert packages]
    B -->|no runtime dependencies| R
```

**Caption:** The bundle uses DSH packages for builds. The Host owns the runtime copies used after installation.

**Formal spec**

The packed manifest has no `dependencies` or `peerDependencies`. The DSH packages stay in `devDependencies`.

**Tests**

<details><summary>Scenario: packed manifest has no runtime dependencies</summary>

```gherkin
@unit @planned @bundle_manifest_runtime_dependencies
Scenario: packed manifest has no runtime dependencies
  Given the packed ds-voice-mode manifest
  When  runtime dependencies are read
  Then  dependencies is absent
  And   peerDependencies is absent
  And   the DSH Host packages remain in devDependencies
```

</details>

</details>

<details>
<summary>Voice transcription remains local after service registration.</summary>

```mermaid
sequenceDiagram
    participant C as Browser
    participant G as Gateway
    participant V as VoiceModeService
    participant T as TinyASR
    C->>G: canonical PCM16 WAV
    G->>V: voice/transcribe
    V->>T: in-memory samples
    T-->>V: text
    V-->>C: transcript
```

**Caption:** The audio path stays inside the local Host. The request reaches TinyASR through the registered service.

**Formal spec**

A valid canonical PCM16 WAV reaches `VoiceModeService.transcribe`. Invalid audio returns `voice/invalid-audio`. The service does not write recordings or transcripts to disk.

**Tests**

<details><summary>Scenario: invalid audio remains rejected by the Host service</summary>

```gherkin
@integration @planned @voice_transcribe_invalid_audio
Scenario: invalid audio remains rejected by the Host service
  Given voice/catalog succeeds
  When  the client sends a non-WAV base64 payload
  Then  the response returns voice/invalid-audio
  And   no audio is written to disk
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Terms

**Host service**:
A Cordis Service registered in the DSH Host Context. Voice mode uses the service key `voiceMode`.

**Typert loader**:
The DSH Host component that loads a bundle's generated Host contribution and registers its Remote descriptors.

**Nested runtime copy**:
A package instance installed under the bundle's profile-local dependency tree instead of using the DSH Host runtime instance.

**Gateway**:
The DSH component that validates and dispatches Remote calls such as `voice/catalog`.

## Checking

**Invariant**:
A rule about what the code does in every case, checked by tests and, where the tools allow, by a formal spec or model.

**Test**:
One concrete example of an invariant, checked against a formal spec, a formal model, or the running app.

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of the code's behaviour checked in place of the code.

## Relationships

- The Typert loader registers descriptors for a Host service.
- The Gateway dispatches calls to the Host service.
- A nested runtime copy can break the identity shared by the Host service and the Gateway.

## Flagged ambiguities

- `voiceMode` is the Cordis service key. `voice` is the Remote namespace. They are different names.

## Trusted Computing Base

**DSH module loader, Cordis composition, and Typert Gateway** *(assumed)*:
The live checks assume DSH loads the installed package, composes the Host row, loads `typert.host`, and dispatches the Remote call according to its documented runtime contracts. → [`deepseek-harness/packages/api/gateway/src/index.ts`](https://github.com/lt/deepseek-harness/blob/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b/packages/api/gateway/src/index.ts)

**TinyASR runtime and model origin** *(assumed)*:
The transcription check assumes the configured local TinyASR runtime and verified model assets behave according to the existing preparation contract. → [`src/runtime/preparation.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/4e47a32fb708c7cec1545372b44ce5858158c343/src/runtime/preparation.ts)

</details>
