# Live transcription and word spacing

[Research](__research__.md) · [Plan](../plans/2027-01-01-0040-live-word-spacing.md)

## Observations

The [worker](../src/runtime/worker.ts) used to concatenate the text of all words.
TinyASR emits one word object per unit. Its [word serializer](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/src/ffi.rs#L134-L154) omits the join flag for ordinary words.
The [reference client](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/web/index.html#L526-L536) inserts a space before a new word unless it joins the previous word.

A new pass over the same audio can change the beginning of a sentence.
Appending everything after the common prefix keeps both versions in the draft.
A count of characters already inserted can also cut a word when an earlier correction changes length.
A filter for repeated strings would discard deliberate repetitions.

The shipped WASM has the same SHA-256 as the [pinned version](../src/runtime/manifest.ts).
Its [session interface](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/include/tinyasr.h#L133-L155) accepts PCM chunks and returns partial, commit, replace and end-of-utterance events.
The [event handler](https://github.com/dkaraush/tinyasr/blob/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/web/index.html#L570-L577) replaces provisional words on each partial result.
The [DSH input facade](../../deepseek-harness/packages/client/ui-conversation/src/client/input/facade.ts) checks the draft revision before it applies a span.
The editor uses UTF-16 offsets. Its discrete edit updates the revision synchronously.

## Proof strategy

Use synthetic word events to check spacing, repeated previews, corrections, deliberate repetition and finalization.
Check the resulting editable draft before and after Stop. Check cancellation and conflicts with a user edit.
Run the built worker separately with local synthetic speech in memory. Report counts and assertions only.
Keep the existing browser and Host privacy boundaries.

## Verification report

Checks ran on 1 January 2027 UTC under Node 26.15.1.

### Proven

No formal proof. The PDD Kit 0.0.20 plan check passes.
The LemmaScript backend rejects TSX, the callback captures, a computed lookup and the spacing regular expression.
Two independent review verdicts are unavailable. The plan stays in draft. The build has no new proof gate.

### Tested

- The [word and stream tests](../tests/live-transcription.spec.ts) cover word boundaries, joins, corrections, repeated words and paragraphs.
- The [composer tests](../tests/client/voice-input.client.spec.tsx) cover preview replacement, guarded edits, cancellation, auto-send and incremental results.
- All 76 tests in 9 files passed. Type checking, lint, build, pack and the Git whitespace check passed.
- In JSDOM the voice component used the DSH session editor with a simulated Remote stream.
  The draft matched the expected text before and after Stop. A file reference and draft prefix survived the edits.
- The installed worker accepted cancellation and then processed three synthetic English recordings from Flite in memory.
  It returned 8, 5 and 4 nonfinal updates and one final update per recording.
  The first update followed 0.5, 1 and 1 seconds of input audio respectively.
  Each final preview matched the session commits. No three-word phrase repeated. The deliberate word repetition remained.
  Two recordings differed from the scripted words. Some eSpeak samples produced empty recognition in separate checks.
- The web profile matched all 110 packaged files. DSH loaded the profile configuration.
  The local listener on port 3090 required authentication.

### Trusted

TinyASR supplies the words, join flags and event order. DSH guards insertions with the draft revision.
The checks do not establish recognition accuracy. They do not exercise a physical microphone or an authenticated browser session.

### Not applicable

These checks cover local speech recognition. They do not cover translation or a cloud provider.
