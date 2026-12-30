# AGENTS.md

This file tells human contributors and AI coding agents how to work in this repository. Agents follow it. When it conflicts with an agent's default behavior, this file wins.

## 1. Project overview

<!-- Fill in before the first real task. -->

- **What it is:** <one sentence describing the project>
- **Stack:** <languages, frameworks, runtime versions>
- **Entry points:** <main source files and how the app starts>
- **Data:** <what the project reads, stores, or sends>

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

### Workflow

- Read the relevant code before editing it. Search first; do not guess at file paths or APIs.
- Verify the change before reporting it done. Run the relevant build, tests, or a manual check.

### Working with the user

- Never create a git commit unless the user explicitly asks for one.
- Ask before deleting files, changing public APIs, or touching data the user may care about.
- When the user asks a question, just answer the question. Do not implement anything unless the user explicitly asks you to implement.

### Formal verification

- Use [PDD Kit](https://github.com/githubnext/pdd-kit) to formally verify every new task.
- Describe the behavior. Write the rules in a plan. Review them with the user before proving.
- A proof covers only the approved rules. Check the rules and assumptions before relying on the result.
- Add the proof check to the build and CI.

## 3. How to work

### Starting a task

1. Read this file, then the README and project config (package.json, Cargo.toml, go.mod, or equivalent).
2. Find the code involved with search tools. Read enough of it to understand the current behavior.
3. For non-trivial tasks, state the plan in a few lines before editing: what changes, which files, how to verify.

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

## 5. Complexity budget

Simple wins. When in doubt, write the straightforward version.

- No new abstraction until the code needs it twice. Three similar lines beat a premature helper.
- No configuration, dependency injection, or framework layer unless the project already uses it or the task requires it.
- No clever one-liners, no bit tricks, no recursion when a loop reads better.
- If a long comment is the only way to explain a block, rewrite the block.

## 6. Commands

<!-- Fill in with the real commands. -->

- **Dev server:** `<command>`
- **Tests:** `<command>`
- **Lint:** `<command>`
- **Type check:** `<command>`
- **Build:** `<command>`
- **Format:** `<command>`

## 7. Testing

- Add or update tests when behavior changes.
- Test public behavior: inputs, outputs, side effects. Do not test private internals.
- Keep tests short and readable. A test that needs setup gymnastics is testing the wrong thing.
- Run the tests that cover the change. Run the full suite before finishing a larger task.

## 8. Git

- Never create a commit unless the user explicitly asks for one.
- Do not push, tag, amend, or create branches unless asked.
- Leave changes uncommitted and report them. The user decides what enters history.
- When asked to commit: imperative subject line under 72 characters, body explains why, one logical change per commit.

## 9. Documentation

### Maintaining docs

- Update the README and this file when the project structure, commands, or rules change.
- Document public APIs and non-obvious decisions where the code lives.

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

## 11. When stuck

- Stop and ask instead of guessing. A wrong assumption costs more than a question.
- Report blockers with what you tried, what failed, and what you need.
- Do not drop part of a task without saying so. If you cannot finish it, name the part and the reason.
