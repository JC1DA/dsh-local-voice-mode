Status: draft
Created: 2027-01-01T18:43:00Z

# DSH 0.4 compatibility range Specification

| Author(s) | Tags |
| --- | --- |
| Voice mode contributors | DSH, compatibility, packaging, regression |

# Summary

- **What it does:** Allows the voice bundle to install on the tested DSH 0.4 releases.
- **Entrypoints:**
  - `dsh plugin --profile <name> add` → `dsh-local-voice-mode` bundle: The plugin manager accepts the bundle on the declared DSH 0.4 range and preserves the existing Host and Client activation paths.

[Plan](__plan__.md) · [Research](../research/2027-01-01-1843-dsh-04-compatibility.md) · [Proof strategy](../research/2027-01-01-1843-dsh-04-compatibility.md#proof-strategy)

```mermaid
flowchart LR
    D[DSH runtime] -->|version| P[engines.dsh]
    P -->|accepts| I[Plugin install]
    I --> C[Host and Client bundle]
```

**Caption:** The plugin manager reads the bundle engine range before it installs the bundle.

Scope: the `engines.dsh` range, the manifest regression test, and README compatibility wording. The Host and Client APIs stay unchanged. Build-time dependencies stay pinned to the verified 0.4.1-alpha.1 toolchain.

Preconditions: the runtime is one of the requested DSH 0.4 releases. The bundle contains its existing Host and Client artifacts.

Postconditions: DSH accepts the bundle for every tested 0.4 release. The README and regression test state the same range. DSH continues to reject versions below 0.4 and versions at 0.5 or newer.

Observable effects: the plugin manager installs the bundle instead of reporting an unmet `engines.dsh` requirement. The bundle's existing Host row and Client slot remain unchanged.

Security boundaries: unchanged. The range affects package installation only. It adds no network endpoint, audio path, transcript storage, or model source.

## Decisions

- Which range does the bundle declare?
  **Answer:** Use `>=0.4.0-alpha.1 <0.5.0`, because the compatibility matrix passed for every available 0.4.0 alpha, every available 0.4.0 RC, 0.4.1-alpha.1, 0.4.1-alpha.2, and current `master`. [chat, 1 Jan 18:43 UTC]
- Which source dependencies change?
  Keep the existing 0.4.1-alpha.1 build-time pins. The compatibility matrix already type-checks and builds the source against each requested DSH package set.
- What does “and above” mean for the declared range?
  The supported claim covers the tested 0.4 line. DSH 0.5 and later need a new compatibility check because future APIs are unknown.

# Entrypoints

## 1. `dsh plugin --profile <name> add` → `dsh-local-voice-mode` bundle

- **Description:** The plugin manager accepts the bundle on the declared DSH 0.4 range and preserves the existing Host and Client activation paths.

### Formal Spec

<details><summary>Formal spec</summary>

Not written yet. The package manager is a trusted boundary. Regression tests and cross-version build checks cover this change.

</details>

### Formal Model

<details><summary>Formal model</summary>

Not written yet. This compatibility metadata has no new state machine.

</details>

### Invariants

<details><summary>The manifest accepts every tested DSH 0.4 release and rejects versions outside the supported 0.4 line.</summary>

```mermaid
flowchart LR
    R[Runtime version] --> Q{>=0.4.0-alpha.1 and <0.5.0?}
    Q -->|Yes| A[Install bundle]
    Q -->|No| X[Reject bundle]
```

**Caption:** The engine range accepts the tested 0.4 releases and rejects versions outside the declared range.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: declare the DSH 0.4 range</summary>

```gherkin
@unit @planned @install-fixes.spec.ts
Scenario: declare the DSH 0.4 range
  Given the bundle manifest
  When engines.dsh is read
  Then it equals '>=0.4.0-alpha.1 <0.5.0'
```

</details>

<details><summary>Scenario: install across the requested DSH versions</summary>

```gherkin
@integration @planned @compatibility_matrix
Scenario: install across the requested DSH versions
  Given the bundle engine range
  When the bundle is installed on each requested DSH 0.4 tag
  Then each installation is accepted
  And the composed profile contains dsh-local-voice-mode
```

</details>

</details>

<details><summary>The compatibility documentation and regression test use the declared range.</summary>

```mermaid
flowchart LR
    M[Manifest] --> T[Regression test]
    M --> D[README]
    T --> G[Future change gate]
    D --> U[User installation choice]
```

**Caption:** The manifest, test, and README carry one supported range.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: document the tested range</summary>

```gherkin
@unit @planned @install-fixes.spec.ts
Scenario: document the tested range
  Given the README
  When the DSH requirements are read
  Then the README names DSH 0.4.0-alpha.1 through stable 0.4.x
  And the README states that the requested 0.4 versions were verified
```

</details>

</details>

# Glossary

<details><summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Terms

**DSH 0.4 range**:
The SemVer interval `>=0.4.0-alpha.1 <0.5.0` used by the bundle manifest.

**Engine range**:
The `engines.dsh` value that DSH reads before it installs or activates a bundle.

**Compatibility matrix**:
The build, typecheck, install, and activation checks run against the requested DSH tags.

**Build-time dependency**:
A package in `devDependencies` used by the plugin build and typecheck. The packed bundle does not install it at runtime.

## Relationships

- The engine range controls installation.
- The compatibility matrix supplies evidence for the tested range.
- The README and regression test describe the engine range.

## Flagged ambiguities

- “And above” could mean future DSH 0.5 releases. This plan limits the claim to DSH 0.4 because later APIs were not tested.

## Trusted Computing Base

**DSH plugin manager** *(assumed)*:
DSH evaluates `engines.dsh` and blocks an incompatible bundle. The compatibility matrix observes its install result. → [the plugin manager compatibility contract](https://github.com/deepseek-ai/deepseek-harness/blob/361c7c02f1cdfd9afb63042cbbdf7f909d127754/packages/boot/app-boot/src/plugin-compatibility.ts#L51-L60)

**SemVer implementation** *(assumed)*:
The DSH plugin manager evaluates the declared interval according to SemVer. → [the SemVer range contract](https://github.com/deepseek-ai/deepseek-harness/blob/361c7c02f1cdfd9afb63042cbbdf7f909d127754/packages/boot/app-boot/src/plugin-compatibility.ts#L51-L52)

</details>
