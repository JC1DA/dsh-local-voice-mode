Status: draft
Created: 2026-12-31T07:36:34Z

# Voice mode DSH 0.4.1-alpha.1 upgrade Specification

| Author(s) | Tags |
| --- | --- |
| DeepSeek Harness voice mode contributors | voice, DSH, upgrade, Client, Cordis |

# Summary

- **What it does:** makes the installed bundle load on DSH 0.4.1-alpha.1 and register the composer voice control.
- **Entrypoints:**
  - `dsh plugin --profile <name> add` → `ds-voice-mode` bundle: The plugin manager installs the tarball and activates the Host row and Client slot on DSH 0.4.1-alpha.1.

[Plan](2026-12-31-0736-voice-mode-dsh-041-alpha1.md) · [Research](../research/2026-12-31-0736-voice-mode-dsh-041-alpha1.md) · [Proof strategy](../research/2026-12-31-0736-voice-mode-dsh-041-alpha1.md#proof-strategy)

```mermaid
flowchart LR
    P[Plugin manager] -->|tarball| B[Bundle manifest]
    B -->|Host row| H[Host Remote service]
    B -->|Client bundle| C[Client entry]
    C -->|remote:voice inject| R[ctx.remote.voice]
    C -->|slot| S[conversation.input.activity]
    S -->|component| U[Composer Dictate control]
```

**Caption:** The plugin manager installs the bundle. The manifest activates the Host row. The Client bundle declares `remote:voice`. The Remote service and slot activate. The composer shows the Dictate control.

Scope: the Client inject declaration, the `engines.dsh` range, the build-time DSH dependencies, and the README requirements. The recording state machine is out of scope.

Preconditions: DSH 0.4.1-alpha.1. The profile lists the bundle. The tarball contains `lib`, `locale`, `runtime`, `src`, `cordis.patch.yml`, `icon.svg`, `README.md`, and `package.json`.

Postconditions: the Client entry activates. The slot registers. The composer shows the Dictate control. The manifest declares a range that accepts 0.4.1-alpha.1.

Observable effects: the browser console has no `ds-voice-mode` boot warning. The DOM has an element with `aria-label="Dictate"`.

Security boundaries: unchanged. The plugin keeps audio on the Host machine. The plugin has no cloud provider. The plan adds no audio, transcript, or model asset handling.

## Decisions

- **Associated service key:** DSH 0.4.1-alpha.1 resolves associated child services with `:` instead of `.`. The plugin mounts its own Remote namespace. The outer inject list must not wait for `remote:voice`. **Answer:** keep `export const inject` as `['remote', 'slots', 'locale']`. Add `'remote:voice'` only to the inner `ctx.inject()` call after `ctx.remote.$mount`. Keep `ctx.remote.voice` property access dotted.
- **Engine range:** the old range `>=0.3.0-rc.4 <0.4.0` rejects `0.4.1-alpha.1`. **Answer:** set the range to `>=0.4.1-alpha.1 <0.5.0`.
- **Cordis compatibility:** DSH `0.3.0-rc.4` uses Cordis `4.2.1` with `remote.voice`. DSH `0.4.1-alpha.1` uses Cordis `4.3.1-alpha.1` with `remote:voice`. **Answer:** use `remote:voice` and drop `0.3.0-rc.4` support.
- **Build-time dependencies:** the devDependencies pin DSH packages at `0.3.0-rc.4`. **Answer:** pin the DSH packages to `0.4.1-alpha.1`, Cordis to `4.3.1-alpha.1`, and Schemastery to `3.21.1-alpha.1` for typecheck and build. The engine range accepts `0.4.1-alpha.1` and `0.4.x`.
- **README:** the Requirements and Limitations sections name `0.3.0-rc.4` only. **Answer:** name `0.4.1-alpha.1` through stable `0.4.x`, state that `0.4.1-alpha.1` is verified, and state that `0.3.0-rc.4` is unsupported.
- **Regression tests:** the existing tests do not check the inject list or the engine range. **Answer:** extend `tests/install-fixes.spec.ts` with scenarios for both.

# Entrypoints

## 1. `dsh plugin --profile <name> add` → `ds-voice-mode` bundle

- **Description:** The plugin manager installs the tarball and activates the Host row and Client slot on DSH 0.4.1-alpha.1.

### Formal Spec

<details><summary>Formal spec</summary>

Not written yet.

</details>

### Formal Model

<details><summary>Formal model</summary>

Not written yet.

</details>

### Invariants

<details><summary>The Client outer inject list omits remote:voice because the plugin mounts its own namespace.</summary>

```mermaid
flowchart LR
    C[Client entry] -->|export const inject| I[Outer inject list]
    I -->|remote, slots, locale| M[ctx.remote.$mount]
    M -->|registers| R[remote:voice]
    R -->|inner ctx.inject| V[ctx.remote.voice]
    V -->|slot inject| S[conversation.input.activity]
```

**Caption:** The Client entry exports an outer inject list. The outer list contains `remote`, `slots`, and `locale`. The list omits `remote:voice`. The plugin mounts its own Remote namespace. The inner `ctx.inject` list waits for `remote:voice` after the mount. Cordis resolves `ctx.remote.voice`. The slot receives the voice Remote.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: omits remote:voice from the outer inject list</summary>

```gherkin
@unit @planned @install-fixes.spec.ts
Scenario: omits remote:voice from the outer inject list
  Given the Client mount source
  When  the inject export is read
  Then  it equals ['remote', 'slots', 'locale']
  And   it does not contain 'remote:voice'
  And   it does not contain 'remote.voice'
```

</details>

<details><summary>Scenario: mounts the Remote contribution before the inner inject</summary>

```gherkin
@unit @planned @install-fixes.spec.ts
Scenario: mounts the Remote contribution before the inner inject
  Given the Client mount source
  When  the ctx.remote.$mount call is located
  And   the inner ctx.inject call is located
  Then  the $mount call appears before the ctx.inject call
```

</details>

</details>

<details><summary>The Client ctx.inject call declares the same associated Remote service.</summary>

```mermaid
flowchart LR
    M[mountVoiceInput] -->|ctx.inject| I[Service list]
    I -->|remote:voice| C[Callback]
    C -->|ctx.remote.voice| S[Slot registration]
```

**Caption:** `mountVoiceInput` calls `ctx.inject`. The service list contains `remote:voice`. The callback reads `ctx.remote.voice` and registers the slot.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: declares remote:voice in ctx.inject</summary>

```gherkin
@unit @planned @install-fixes.spec.ts
Scenario: declares remote:voice in ctx.inject
  Given the Client mount source
  When  the ctx.inject call is read
  Then  its first argument contains 'remote'
  And   its first argument contains 'remote:voice'
  And   its first argument contains 'slots'
  And   its first argument contains 'locale'
```

</details>

</details>

<details><summary>The manifest engine range declares the target DSH range.</summary>

```mermaid
flowchart LR
    M[package.json] -->|engines.dsh| R[>=0.4.1-alpha.1 <0.5.0]
    R -->|rejects| A[0.3.0-rc.4]
    R -->|accepts| B[0.4.1-alpha.1]
    R -->|rejects| C[0.5.0]
```

**Caption:** The manifest declares `>=0.4.1-alpha.1 <0.5.0`. The range accepts `0.4.1-alpha.1`. The range rejects `0.3.0-rc.4` and `0.5.0`.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: declares the DSH engine range</summary>

```gherkin
@unit @planned @install-fixes.spec.ts
Scenario: declares the DSH engine range
  Given the bundle manifest
  When  engines.dsh is read
  Then  it equals '>=0.4.1-alpha.1 <0.5.0'
```

</details>

</details>

<details><summary>The build-time DSH dependencies pin 0.4.1-alpha.1.</summary>

```mermaid
flowchart LR
    M[package.json] -->|devDependencies| D[DSH packages]
    D -->|0.4.1-alpha.1| T[Typecheck and build]
    C[Cordis] -->|4.3.1-alpha.1| T
```

**Caption:** The devDependencies pin the DSH packages to `0.4.1-alpha.1`. Cordis is pinned to `4.3.1-alpha.1`. The build and typecheck use the target release.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: pins DSH build-time dependencies to 0.4.1-alpha.1</summary>

```gherkin
@unit @planned @install-fixes.spec.ts
Scenario: pins DSH build-time dependencies to 0.4.1-alpha.1
  Given the bundle manifest
  When  devDependencies are read
  Then  each @deepseek-ai/dsh-* package has version 0.4.1-alpha.1
  And   @deepseek-ai/cordis has version 4.3.1-alpha.1
  And   @deepseek-ai/schemastery has version 3.21.1-alpha.1
```

</details>

</details>

<details><summary>The README names the supported DSH range.</summary>

```mermaid
flowchart LR
    R[README] -->|Requirements| A[0.4.1-alpha.1 through stable 0.4.x]
    R -->|Limitations| B[0.4.1-alpha.1 verified and 0.3.0-rc.4 unsupported]
    A -->|user| U[Installer]
    B -->|user| U
```

**Caption:** The README Requirements section names `0.4.1-alpha.1` through stable `0.4.x`. The Limitations section states that `0.4.1-alpha.1` is verified and `0.3.0-rc.4` is unsupported. The installer reads both.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: names the supported DSH range</summary>

```gherkin
@unit @planned @install-fixes.spec.ts
Scenario: names the supported DSH range
  Given the README
  When  Requirements and Limitations are read
  Then  they contain 0.4.1-alpha.1
  And   they contain 0.3.0-rc.4
  And   they state 0.3.0-rc.4 is unsupported
  And   they do not claim the plugin targets only 0.3.0-rc.4
```

</details>

</details>

# Glossary

<details><summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Terms

**Associated service key**:
The Cordis key for a child service of a tracked parent. DSH 0.4.1-alpha.1 uses `:` between the parent and child names. The voice Remote key is `remote:voice`.
_Avoid_: service name, inject path

**Build-time dependency**:
A package in `devDependencies` that the build and typecheck use. The packed bundle does not install it at runtime.
_Avoid_: runtime dependency, peer dependency

**Client entry**:
The browser plugin module that the DSH module loader imports. The voice Client entry exports `inject` and `apply`.
_Avoid_: Host row, bundle

**Engine range**:
The SemVer range in `engines.dsh`. DSH uses it to accept or refuse the bundle.
_Avoid_: peer range, version string

**Host row**:
A plugin entry in the composed Cordis configuration. The voice Host row has id `ds-voice-mode`.
_Avoid_: service, backend

**Remote namespace**:
A named group of Host methods exposed to the Client. The voice namespace is `voice`. The Client reads it as `ctx.remote.voice`.
_Avoid_: API, endpoint

**Slot**:
A named place in the DSH Web UI where a Client plugin registers a component. The voice plugin uses `conversation.input.activity`.
_Avoid_: hook, injection point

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

- A **Client entry** declares one **associated service key** for the voice **Remote namespace**.
- The **engine range** accepts one DSH release and rejects another.
- A **build-time dependency** pins one package version for the build.
- The **Host row** and the **Client entry** belong to one bundle.

## Flagged ambiguities

- "remote.voice" meant both a service key and a property read. Settled: the service key is `remote:voice`. The property read stays `ctx.remote.voice`.

## Trusted Computing Base

**DSH plugin manager and Client module loader** *(assumed)*:
The DSH runtime installs the bundle, resolves the Host row, and loads the Client bundle with a `?rev=` query. The checks assume this runtime works. → [`packages/boot/plugin-manager/src/index.ts`](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/packages/boot/plugin-manager/src/index.ts#L1-L40)

**Cordis associated service resolution** *(assumed)*:
Cordis resolves `remote:voice` when the inner Client inject list declares it after the mount. The checks assume this resolution works. → [`vendor/cordis/src/registry.ts`](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/vendor/cordis/src/registry.ts#L326-L357)

**DSH Remote bridge** *(assumed)*:
The DSH Remote bridge exposes `ctx.remote.voice` after the Host row activates. The checks assume this bridge works. → [`packages/api/remotes/src/client/index.ts`](https://github.com/deepseek-ai/deepseek-harness/blob/c66d0951286d8351e85186dc50d660ae2703ba4c/packages/api/remotes/src/client/index.ts#L224-L224)

**TinyASR runtime** *(assumed)*:
The Host prepares and runs TinyASR. The checks assume this runtime works. → [`src/runtime/preparation.ts`](https://github.com/lt/deepseek-local-voice-mode/blob/16bde6042aa98c64fe718364d5c3bd5ec5623dd7/src/runtime/preparation.ts#L1-L28)

</details>
