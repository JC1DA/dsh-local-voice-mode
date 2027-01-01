# AGENTS.md

This file tells human contributors and AI coding agents how to work in this repository. Agents follow it. When it conflicts with an agent's default behavior, this file wins.

## 1. Project overview

- **What it is:** A DeepSeek Harness bundle that adds local voice input to the Web UI. It uses TinyASR, a multilingual INT4 Zipformer speech recognition library. The user picks a language, clicks a microphone button, and sends the transcript to the agent. The microphone stays open across pauses and Host stream limits. Auto-send can send each message after a pause and keep listening.
- **Stack:** TypeScript, React, Cordis, Schemastery, Vitest, oxlint, tsdown, pnpm 11.28.5, PDD Kit. The Host runs TinyASR through its WebAssembly build. DSH 0.4.1-alpha.1. Node 24.22.3 or newer, or Node 26.13.1 or newer.
- **Entry points:** `package.json` declares the bundle and its `dsh.bundle.patch`. `cordis.patch.yml` inserts the plugin row. `src/index.ts` is the Host plugin. `src/client/index.ts` is the Client plugin. `locale/en.json` holds the bundle metadata. `icon.svg` is the plugin icon. Install the bundle with `dsh plugin --profile <name> add <bundle-path>`. Run the Web UI with `dsh --profile <name> --port <port> --no-open --trusted-host <host:port>`.
- **Data:** The plugin reads microphone audio from the browser and TinyASR model assets from the configured download origin. It writes verified model assets under `dataRoot`. The browser stores the chunk limit for this site. The Settings service stores the other preferences. It inserts transcripts into the composer draft. The host composer sends the draft when the user presses Enter or when auto-send submits it. The plugin never writes recordings to disk and never sends audio to a third-party service.

### Repository layout

The first version uses this layout:

```text
ds_voice_mode/
├── LICENSE
├── package.json
├── cordis.patch.yml
├── icon.svg
├── locale/
│   └── en.json
├── runtime/
│   └── tinyasr.wasm
├── src/
│   ├── index.ts
│   ├── config.ts
│   ├── service.ts
│   ├── typert.host.ts
│   ├── typert.remote-client.ts
│   ├── typert.methods.ts
│   ├── typert.schemas.ts
│   ├── runtime/
│   │   ├── manifest.ts
│   │   ├── verify.ts
│   │   ├── wav.ts
│   │   ├── wasm.ts
│   │   ├── transcript.ts
│   │   ├── worker.ts
│   │   ├── download.ts
│   │   └── preparation.ts
│   ├── shared/
│   │   ├── languages.ts
│   │   ├── package.ts
│   │   └── types.ts
│   └── client/
│       ├── index.ts
│       ├── mount.ts
│       ├── VoiceInput.tsx
│       ├── VoiceSettings.tsx
│       ├── voice-styles.ts
│       ├── audio.ts
│       ├── chunk-limit.ts
│       ├── live-dictation.ts
│       ├── overlap.ts
│       ├── silence.ts
│       └── locales.ts
├── scripts/
│   └── build-client.mjs
├── plans/
├── tests/
├── research/
└── docs/
```

## 2. Core rules

These apply to every task, small or large.

### Simplicity and structure

- Keep code simple and easy to understand.
- Avoid overly complex patterns, abstractions, or clever solutions unless they are clearly necessary.
- Make changes that are easy to understand and keep the project structure clear, so future work stays easy. Do not take the quickest path if it makes later changes harder.

### Naming and types

- Name everything for what it holds or the decision it makes. Write the whole word: `isSignedIn`, not `ssi`. `retryAttemptCount`, not `n`.
- Use one word for one concept across the file. Do not mix `user`, `account`, `member`, `principal` for one thing.
- Make state and units explicit. Write `timeoutMs` and `priceCents`, not `timeout` and `price`. Name every magic number and string as a constant.
- Use the type system as documentation. Give precise types, exhaustive unions, and non-null types where null is impossible. Avoid `any`, untyped bags, and `Map<string, unknown>`.
- Proof-check every name before you finish. Read the call site aloud. A reader who needs a comment there has found a name to fix. Rename it, split it, or type it more precisely.

### Readable code

- Write self-explanatory code. Use comments only for critical reasons that the code cannot express.
- Put the rule in the shape. Use guard clauses, early returns, and named booleans that read as sentences: `if (hasExpiredSession) return signInAgain()`.
- Make the wrong call hard to write. Narrow parameters, make invalid state unrepresentable, and let the compiler catch the mistake a comment would have warned about.

### Tests

- Name test cases for the behavior and the outcome. A test name documents the contract better than a comment does.

### Voice and audio

- Treat recordings, transcripts, and speaker data as sensitive. Keep them in memory. Never write them to disk, commit them, or log them.
- The browser owns microphone capture. The Host owns model preparation and inference. The Client never downloads model files.
- Send audio to the Host as canonical 16 kHz mono PCM16 WAV, base64 encoded. Validate the header and length before decoding.
- Run inference off the main event loop. Serialize requests. Honor `AbortSignal`. Release the microphone and worker on cancellation.
- Never add a cloud speech provider. This project is local-only.
- Model assets are large. Do not commit them. Download them at runtime. Verify size and SHA-256 before loading.
- The first version has one provider: TinyASR. Do not add a provider registry before a second provider needs it.
- The first version has no wake word, streaming captions, or speech synthesis. Do not add them without a new task.

### Workflow

- Read the relevant code before editing it. Search first; do not guess at file paths or APIs.
- Verify the change before reporting it done. Run the relevant build, tests, or a manual check.

### Working with the user

- Never create a git commit unless the user explicitly asks for one.
- Ask before deleting files, changing public APIs, or touching data the user may care about.
- When the user asks a question, answer the question. Do not implement anything unless the user explicitly asks you to implement.

### Formal verification

- Use [PDD Kit](https://github.com/githubnext/pdd-kit) 0.0.20 for every behavior-changing task: a feature, a bug fix, or a refactor. It is installed at `~/.pdd-kit/app` and available as `pdd-kit`. The skills are in `~/.dsh/skills/`.
- Use `pdd-plan` and `create-plan-artifact` to write the plan under `plans/` before implementation. Review the rules with the user before proving.
- Name each plan `YYYY-MM-DD-HHMM-<slug>.md` in UTC, for example `2026-12-30-2315-recording-state-machine.md`. The timestamp records the plan creation time. The proof report records the completion time.
- The plan says `Status: draft` at first. Set `Status: ready to prove` only after `pdd-kit tool plan check plans/<key>.md` passes and the user approves the rules.
- Get two independent reviews before proof. The plan is not reviewed without them.
- A proof covers only the approved rules. Check the rules and assumptions before relying on the result.
- Use `pdd-prove` to run the backend checker and tests. Fix the code or the spec, and report the result.
- Record progress with `pdd-kit tool progress record <key> <step>`. Add the proof check to the build and CI with `pdd-ship`.
- Keep the plan in `plans/` and the research in `research/`. The report separates Proven, Tested, Trusted, and Not applicable.
- A small pure function can use an inline check without a plan file. A docs-only or cosmetic task does not need a proof.
- The first proof covers the recording state machine and the silence detector.
- PDD Kit is a research prototype. It can change between releases. Pin the version in the project.

## 3. How to work

### Starting a task

1. Read this file, then the README and `package.json`.
2. Read the DSH plugin references in the installed DSH checkout before using a Host or Client API. The running DSH version is the authority. The loaded `dsh-doc` skill lists the references.
3. Find the code involved with search tools. Read enough of it to understand the current behavior.
4. For non-trivial tasks, state the plan in a few lines before editing: what changes, which files, how to verify.
5. For a behavior-changing task, use `pdd-plan` to write the plan under `plans/` before editing. Name it `YYYY-MM-DD-HHMM-<slug>.md` in UTC. Review the rules with the user. The plan says `Status: ready to prove` only after `pdd-kit tool plan check` passes and the user approves.

### While editing

- Change one concern at a time.
- Match the style already in the file: naming, indentation, imports, error handling.
- No drive-by refactors. Fix what the task needs.
- Keep functions small. A function that needs a paragraph of explanation is doing too much.

### Before reporting done

- Run the checks in section 6 that cover the changed code.
- Report what changed, how it was verified, and anything left undone.
- If a check fails, say so. Do not claim success you did not observe.

## 4. Code style

- Functions do one thing. Parameters stay few.
- Delete comments that restate the code.
- No dead code, no commented-out code, no TODOs that hide unfinished work.
- Handle errors where the code can respond to them. Do not swallow exceptions.
- Prefer the standard library and idiomatic code over a new dependency.
- Add a dependency only when it saves real work. Name the reason in the change.
- Keep the Host and Client in separate modules. The Client never imports Host-only packages.
- Use branded types for provider ids and language codes. Do not use plain strings where a branded type exists.
- Name audio fields with units: `silenceSeconds`, `maxAudioBytes`, `audioSeconds`, `inferenceSeconds`.
- Use one name for the model: TinyASR. Do not mix TinyASR, tinyasr, and ASR model.

## 5. Complexity budget

Simple wins. When in doubt, write the straightforward version.

- No new abstraction until the code needs it twice. Three similar lines beat a premature helper.
- No configuration, dependency injection, or framework layer unless the project already uses it or the task requires it.
- No clever one-liners, no bit tricks, no recursion when a loop reads better.
- If a long comment is the only way to explain a block, rewrite the block.

## 6. Commands

Run these commands from this repository. PDD Kit 0.0.20 is installed and available as `pdd-kit`.

- **Install dependencies:** `pnpm install`
- **Build:** `pnpm build`
- **Tests:** `pnpm test`
- **Lint:** `pnpm lint`
- **Type check:** `pnpm typecheck`
- **Format:** no formatter is configured. Match the surrounding file style.
- **Route a unit:** `pdd-kit tool backend <file>…`
- **Check a plan:** `pdd-kit tool plan check plans/<key>.md`
- **Show progress:** `pdd-kit tool progress show`
- **Prove a plan:** `pdd-prove` (PDD Kit skill)
- **Pack:** `pnpm pack`
- **Install the bundle:** `dsh plugin --profile <name> add <absolute-bundle-path>`
- **Show the composed config:** `dsh --profile <name> --dump-config`
- **Run the Web UI:** `dsh --profile <name> --port <port> --no-open --trusted-host <host:port>`
- **Dev server with client HMR:** `pnpm dev:web` from the DSH checkout

### Build pipeline

- The Host build runs `tsc -p tsconfig.host.json`. The compiler emits JavaScript and declarations to `lib/types`. The compiler also transforms the `@Remote` decorators.
- Then `tsdown` bundles the emitted JavaScript to `lib`. The Typert artifacts and the worker are separate entries.
- The Client build runs `node scripts/build-client.mjs`. It bundles the Client entry to `lib/client.cjs`. The bundle wraps the code in `window.__ModuleLoader__.load`. React and Zod stay external.
- The Host type check uses `tsconfig.host-check.json`. The Client type check uses `tsconfig.client.json`.

## 7. Testing

- Add or update tests when behavior changes.
- Test public behavior: inputs, outputs, side effects. Do not test private internals.
- Keep tests short and readable. A test that needs setup gymnastics is testing the wrong thing.
- Run the tests that cover the change. Run the full suite before finishing a larger task.
- Test the WAV encoder with known samples. Check the header, the sample rate, and the byte order.
- Test the silence detector with synthetic RMS sequences. Check the speech time, the silence time, and the stop decision.
- Test the language-to-pack mapping for every language in the manifest.
- Test the model manifest verification with wrong sizes and wrong hashes.
- Test cancellation and disposal. Check that the microphone and worker release their resources.
- Do not run inference against a real model in unit tests. Use a fixture or a fake worker.
- Run the Web client tests for the slot component.
- Run `pdd-kit tool plan check` for the changed plan. A proof covers only the approved rules.
- Keep the plan in `plans/` and the research in `research/`. The report separates Proven, Tested, Trusted, and Not applicable.

## 8. Git

- Never create a commit unless the user explicitly asks for one.
- Never push directly to `main`. Treat `main` as a protected branch.
- Create a new branch for each change, push that branch, and open a pull request targeting `main`.
- Do not tag or amend commits unless the user explicitly asks for that action.
- Leave changes uncommitted when the user has not asked to publish them.
- When asked to commit: imperative subject line under 72 characters, body explains why, one logical change per commit.

## 9. Documentation

### Maintaining docs

- Update the README and this file when the project structure, commands, or rules change.
- Document public APIs and non-obvious decisions where the code lives.
- Document the Host and Client contracts at the module boundary.
- The README states what to run, what the output is, and what the result does not do.
- Link the TinyASR model card and the DSH plugin references. Do not copy their text.
- Keep plans in `plans/` and research in `research/`. Do not restate the code in a plan. State the behavior and the rules.
- Name plan files `YYYY-MM-DD-HHMM-<slug>.md` in UTC. The timestamp is the plan creation time.

### Writing prose

- Write explanations and user docs in ASD-STE100 style. Apply it to prose only. Do not change code, identifiers, or output formats.
- Use short sentences. Put one idea in one sentence. Stay near 20 words.
- Use active voice and the present tense. Name the actor: "the script writes the file", not "the file is written".
- Use one word for one thing. Do not alternate names for the same object.
- Use plain words. Drop idioms and emphasis words: "just", "simply", "really", "obviously", "basically".
- Report measured numbers. Do not write "fast", "heavy", or "small" in place of a measured value.
- Do not nest clauses. Do not stack parentheses.
- Start an instruction with a verb: "Run `blender -b -P r_walk.py` from /tmp."
- Define each term once, at first use.
- Do not write docs that restate the code.
- User docs state three things: what to run, what the output is, what the result does not do.
- Before and after: "The build silently died, so the numbers came off the previous file" becomes "The build stopped. The numbers came from the old file."

## 10. Security and privacy

- Secrets go in environment variables or a local untracked file. Never in source, tests, or docs.
- Do not log secrets, tokens, or personal data.
- This project handles voice and audio. Treat recordings, transcripts, and speaker data as sensitive. Do not send them to third-party services without the user's explicit consent, and never commit them.
- Check what a new dependency collects or sends before adding it.
- The plugin has no cloud provider. Do not add one without a new task and explicit user consent.
- Model downloads use the configured origins. Do not send audio to the download origin.
- Verify model hashes. Do not load an unverified model.
- Do not log audio bytes, transcripts, or microphone device labels.
- Do not commit recordings, transcripts, or model assets.
- The browser requires HTTPS or loopback for microphone access. Do not serve the UI over plain HTTP on a remote host.

## 11. When stuck

- Stop and ask instead of guessing. A wrong assumption costs more than a question.
- Report blockers with what you tried, what failed, and what you need.
- Do not drop part of a task without saying so. If you cannot finish it, name the part and the reason.
