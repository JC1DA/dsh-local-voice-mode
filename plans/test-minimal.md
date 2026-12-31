Status: draft

# Minimal Specification

| Author(s) | Tags |
| --- | --- |
| Test | `test` |

# Summary

- **What it does:** tests the plan shape.
- **Entrypoints:**
  - Minimal entrypoint: The minimal entrypoint does one thing.

# Entrypoints

## 1. Minimal entrypoint

- **Description:** The minimal entrypoint does one thing.

### Formal Spec

<details><summary>Formal spec</summary>

[`src/client/silence.ts:1-10`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/silence.ts#L1-L10)

```ts
class SilenceDetector {
    // The silence detector stops after silenceSeconds of continuous silence following speech.
    feed(rms: number): boolean
}
```

</details>

### Formal Model

<details><summary>Formal model</summary>

[`research/tinyasr.md:1-10`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/research/tinyasr.md#L1-L10)

```ts
// Not written yet.
```

</details>

### Invariants

<details><summary>The silence detector stops after silenceSeconds of continuous silence following speech.</summary>

```mermaid
flowchart LR
    A[speech] --> B[silence]
    B -->|window| C[stop]
```

**Caption:** Speech resets the silence window. The stop fires after the window.

**Formal spec**

[`src/client/silence.ts:1-10`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/silence.ts#L1-L10)

```ts
class SilenceDetector {
    // The silence detector stops after silenceSeconds of continuous silence following speech.
    feed(rms >= speechThreshold) => hasSpeech = true, silenceWindowCount = 0
    feed(rms < silenceThreshold) after speech => silenceWindowCount++
    silenceWindowCount * windowMilliseconds >= silenceSeconds * 1000 => stop
}
```

**Tests**

<details><summary>Scenario: speech then silence stops</summary>

```gherkin
@test @planned @silence.spec.ts
Scenario: speech then silence stops
  Given the detector defaults
  When  the detector receives one speech window
  And   the detector receives fifteen silence windows
  Then  the detector returns true
```

</details>

</details>

# Glossary

<details><summary>Glossary</summary>

## Terms

**Test**:
One concrete example of an invariant, with real values, checked against the running app.
_Avoid_: SPOT

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests**.
_Avoid_: property

**Test**:
One concrete example of an **invariant**, with real values, checked against the running app.
_Avoid_: SPOT

## Trusted Computing Base

**Detector** *(assumed)*:
The detector is pure. → [`src/client/silence.ts:1-10`](https://github.com/lt/deepseek-local-voice-mode/blob/5ceb75e039e2c44db8e4d4b28eb28aaa2e3a1f74/src/client/silence.ts#L1-L10)

</details>
