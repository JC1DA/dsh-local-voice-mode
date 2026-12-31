Status: draft
Created: 2026-12-31T06:27:00Z

# Voice mode install fixes Specification

| Author(s) | Tags |
| --- | --- |
| DeepSeek Harness voice mode contributors | voice, DSH, install, packaging, PDD |

# Summary

- **What it does:** makes the installed bundle register its Client slot, show its detail page, and install without DSH runtime copies.
- **Entrypoints:**
  - `dsh plugin add` → `ds-voice-mode` bundle: The plugin manager installs the tarball and activates the Host row and Client slot.

[Plan](2026-12-31-0627-voice-mode-install-fixes.md) · [Research](../research/2026-12-31-0627-voice-mode-install-fixes.md) · [Proof strategy](../research/2026-12-31-0627-voice-mode-install-fixes.md#proof-strategy)

```mermaid
flowchart LR
    P[Plugin manager] -->|tarball| B[Bundle manifest]
    B -->|Host row| H[Host service]
    B -->|Client bundle| C[Client slot]
    C -->|slot| U[Composer]
```

**Caption:** The plugin manager installs the bundle. The manifest activates the Host row. The Client bundle registers the slot. The composer shows the control.

Scope: the install and activation path. The recording state machine is out of scope.

Preconditions: DSH 0.3.0-rc.4. The profile lists the bundle. The tarball contains `lib`, `locale`, `runtime`, `src`, `cordis.patch.yml`, `icon.svg`, `README.md`, and `package.json`.

Postconditions: the plugin row is enabled. The Client slot registers. The detail page reads `README.md`. The profile has no DSH runtime copies.

Observable effects: the composer shows the microphone button and language picker. The Plugin Manager Overview shows the README.

Security boundaries: the bundle declares no runtime dependencies. The Client never downloads model files. The Host keeps audio on the machine.

## Decisions

- **Detail document:** the locale declared `docs/DETAIL.md`, which the tarball did not contain. **Answer:** remove `meta.detail`. DSH falls back to `README.md`.
- **Client wrapper:** tsdown 0.22.14 ignores `intro`. **Answer:** put the `module` and `exports` preamble inside the banner.
- **Runtime dependencies:** the manifest declared DSH packages as dependencies. **Answer:** remove `dependencies` and `peerDependencies`. Build-time packages are `devDependencies`.
- **README prepare steps:** the README named the plugin details page. **Answer:** name the composer Prepare control.

# Entrypoints

## 1. `dsh plugin add` → `ds-voice-mode` bundle

- **Description:** The plugin manager installs the tarball and activates the Host row and Client slot.

### Formal Spec

<details><summary>Formal spec</summary>

Not written yet.

</details>

### Formal Model

<details><summary>Formal model</summary>

Not written yet.

</details>

### Invariants

<details><summary>The packed Client bundle defines module and exports before any export use.</summary>

```mermaid
flowchart LR
    B[Bundle start] --> W[Wrapper banner]
    W --> M[var module and exports]
    M --> E[Export assignments]
```

**Caption:** The banner defines `module` and `exports` before the export assignments. The footer returns `module.exports`.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: defines module and exports inside the factory banner</summary>

```gherkin
@unit @passed @install-fixes.spec.ts
Scenario: defines module and exports inside the factory banner
  Given the Client build script
  When  the banner is read
  Then  it contains var module = { exports: {} }
  And   it contains var exports = module.exports
```

</details>

</details>

<details><summary>The locale declares no detail file that the tarball lacks.</summary>

```mermaid
flowchart LR
    L[Locale metadata] -->|no meta.detail| D[Detail reader]
    D -->|fallback| R[README.md]
```

**Caption:** The locale has no `meta.detail`. The detail reader falls back to `README.md`.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: declares no detail file</summary>

```gherkin
@unit @passed @install-fixes.spec.ts
Scenario: declares no detail file
  Given the English locale file
  When  the locale is parsed
  Then  meta.detail is absent
```

</details>

</details>

<details><summary>The manifest declares no runtime or peer dependencies.</summary>

```mermaid
flowchart LR
    M[Bundle manifest] -->|no dependencies| I[Profile install]
    I -->|no DSH copies| N[Profile node_modules]
```

**Caption:** The manifest has no `dependencies` or `peerDependencies`. The profile install adds only the bundle.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: declares no runtime or peer dependencies</summary>

```gherkin
@unit @passed @install-fixes.spec.ts
Scenario: declares no runtime or peer dependencies
  Given the bundle manifest
  When  the manifest is parsed
  Then  dependencies is absent
  And   peerDependencies is absent
  And   the five build-time packages are devDependencies
```

</details>

</details>

<details><summary>The README prepare steps name the composer Prepare control.</summary>

```mermaid
flowchart LR
    R[README prepare steps] -->|composer Prepare| U[User]
    U -->|Ready state| T[Transcription]
```

**Caption:** The README tells the user to click Prepare beside the microphone. The user waits for Ready before recording.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: names the composer Prepare control</summary>

```gherkin
@unit @passed @install-fixes.spec.ts
Scenario: names the composer Prepare control
  Given the README
  When  the prepare instructions are read
  Then  they contain click Prepare beside the microphone
  And   they contain If the composer shows Prepare, click it
```

</details>

</details>

# Glossary

<details><summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Terms

**Bundle**:
A package whose `package.json` declares `dsh.bundle.patch`. The patch inserts plugin rows.
_Avoid_: plugin, extension

**Client slot**:
A named place in the DSH Web UI where a Client plugin registers a component. The voice plugin uses `conversation.input.activity`.
_Avoid_: hook, injection point

**Detail document**:
The Markdown file the Plugin Manager shows for a bundle. DSH reads the file `meta.detail` names, or the bundle README when `meta.detail` is absent.
_Avoid_: description, summary

**Host row**:
A plugin entry in the composed Cordis configuration. The voice plugin row has id `ds-voice-mode`.
_Avoid_: service, backend

**Plugin manager**:
The DSH plugin that installs bundles, lists them, and reads their detail documents.
_Avoid_: marketplace, store

**Volatile field**:
A configuration field declared with Schemastery `.volatile()`. The Settings service updates it in place. The code reads it with `config.field.get()`.
_Avoid_: mutable config, live setting

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code.

## Relationships

- A **bundle** owns one **Host row** and one **Client slot**.
- The **plugin manager** reads one **detail document** per **bundle**.
- A **volatile field** belongs to one **Host row**.

## Flagged ambiguities

- "plugin" meant both a DSH plugin row and an npm bundle. Settled: **bundle** means the npm package. **Host row** means the composed plugin entry.

## Trusted Computing Base

**DSH plugin manager and Client module loader** *(assumed)*:
The DSH runtime installs the bundle, resolves the Host row, and loads the Client bundle at `/plugins/<id>/client.js`. The checks assume this runtime works. → [`packages/boot/plugin-manager/src/index.ts`](https://github.com/deepseek-ai/deepseek-harness/blob/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b/packages/boot/plugin-manager/src/index.ts#L1-L40)

**Schemastery and Cordis configuration resolution** *(assumed)*:
The runtime resolves the bundle manifest and applies the Config schema. The checks assume this resolution works. → [`src/config.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/d2acca46ef8b4f053baed16d4879f0da8152a495/src/config.ts#L1-L30)

</details>
