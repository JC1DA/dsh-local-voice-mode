Status: draft

# TinyASR language selection

| Author(s) | Tags |
| --- | --- |
| Voice mode contributors | TinyASR, language, Norwegian |

# Summary

- **What it does:** keeps saved language codes compatible with the language names in TinyASR.
- **Entrypoints:**
  - Language selection → `languageByCode`: The Host selects the correct TinyASR variant for the saved language.

[Plan](__plan__.md) · [Research](../research/2027-01-01-0119-tinyasr-language-selection.md) · [Proof strategy](../research/2027-01-01-0119-tinyasr-language-selection.md#proof-strategy)

```mermaid
flowchart LR
  A[Selection] --> B[Host resolves the model code]
  B --> C[TinyASR worker]
```

**Caption:** The Host keeps the saved language and translates its code for the worker.

The Host uses an available language and a [verified pack](2027-01-01-0111-tinyasr-pack-integrity.md).
The worker returns the model language code. It keeps speech in memory.

## Decisions

- The user requested [coverage for other languages](pdd-chat:pka0c26a23?at=2027-01-01T01%3A17%3A09.925Z&codex=01a2cbdd-b25e-7ce2-88aa-78049751d688&codex.call=exec-4368a114-7dfc-4498-8f2b-f092562ab057).
  Check all 74 picker selections. Preserve each setting and use the matching TinyASR language code for both recognition modes.

# Entrypoints

## 1. Language selection → [`languageByCode`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/9100ef83a992dd3b5af08e0eb9c76299449de08e/src/shared/languages.ts#L97-L99)

- **Description:** The Host selects the correct TinyASR variant for the saved language.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`src/shared/languages.ts`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/9100ef83a992dd3b5af08e0eb9c76299449de08e/src/shared/languages.ts#L97-L99)

```typescript
export function languageByCode(code: string): LanguageEntry | undefined {
  // Each selection identifies the same language for a recording and a live session.
  // proposed
}
```

</details>

### Invariants

<details>
<summary>Each selection identifies the same language for a recording and a live session.</summary>

```mermaid
flowchart LR
  A[Saved selection] --> B[Pack and model code]
  B --> C[Live session]
  B --> D[Complete recording]
```

**Caption:** The picker and saved settings keep their existing codes.

**Formal spec**

[`src/shared/languages.ts`](https://192.168.254.4/lt/deepseek-local-voice-mode/-/blob/9100ef83a992dd3b5af08e0eb9c76299449de08e/src/shared/languages.ts#L97-L99)

```typescript
export function languageByCode(code: string): LanguageEntry | undefined {
  // Each selection identifies the same language for a recording and a live session.
  // proposed
}
```

**Tests**

<details>
<summary>Scenario: Norwegian settings select the correct model variants</summary>

```gherkin
@unit @passed @norwegian_codes
Scenario: Norwegian settings select the correct model variants
  Given the two Norwegian selections
  When the Host prepares their language codes
  Then nb selects no-Bokmål and nn selects no-Nynorsk
```

</details>

<details>
<summary>Scenario: every listed language starts and finishes recognition</summary>

```gherkin
@integration @passed @all_languages
Scenario: every listed language starts and finishes recognition
  Given the 74 selections and 37 verified model packs
  When the worker receives a synthetic silent chunk for each selection
  Then each session finishes once and both recognition modes report the expected language
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Selection

**Model code**:
The code that the selected TinyASR pack accepts.

**Test**:
A check of an observable result.

## Relationships

- Two Norwegian selections use one model pack with different codes.

## Flagged ambiguities

- Silence checks the language selection. It cannot measure word accuracy.

## Trusted Computing Base

**TinyASR** *(assumed)*:
The model reports the selected language code. → [Language interface](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/include/tinyasr.h#L130-L155)

</details>
