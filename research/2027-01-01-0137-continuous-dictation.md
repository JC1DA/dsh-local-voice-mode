# Continuous dictation

[Research](__research__.md) · [Plan](../plans/2027-01-01-0137-continuous-dictation.md)

## Evidence

The Client invokes Stop after 1.5 seconds of silence after speech, even in manual mode.
The Host counts total WAV bytes and duration per live request. The default duration limit is 120 seconds.
The [Host](../src/service.ts) accepts several requests for the same language.
Keep one microphone open while each request finishes. Preserve the limits and the Remote contract.

The DSH composer locks insertions during submission. Its submit action returns no promise.
The session slot provides the input state. Wait for DSH to clear the accepted draft before applying the next preview.
Preserve a rejected draft and suppress further submissions.

## Proof strategy

Use synthetic levels, WAV frames and ordered Remote responses in the Client tests.
Check live edits, repeated pauses, stream limits, delayed submissions, cancellation and refused edits.
Exercise the installed DSH composer with an in-memory sink.

## Verification report

### Proven

No formal proof. PDD Kit 0.0.20 cannot check TSX, the script boundary expression or browser capture callbacks.
The user approved the behavior. Two independent proof reviews are unavailable. The plan remains a draft without a proof gate.

### Tested

On 2027-01-01 at 01:54 UTC, Node 26.15.1 passed type checking, 92 tests, lint, build and packaging.
The [composer tests](../tests/client/voice-input.client.spec.tsx) cover pauses, delayed and rejected submissions, byte and duration limits, cancellation and Stop.
The [capture test](../tests/client/audio.client.spec.ts) checks partial frames and one microphone release with a simulated Web Audio device.

Two local checks used DSH SessionInputShell, the TinyASR worker, synthetic English speech and an in-memory message sink.
Manual mode received 125.55875 seconds of audio across two streams. It produced eight live updates and no submission.
Auto-send produced 16 live updates. The sink received three distinct messages from two pauses and Stop.
The first send waited while the next phrase arrived. Both checks started and stopped capture once.
These checks used a local adapter for the Remote and a simulated recorder. They did not use a live chat.

All 112 installed package files matched the packed bundle. The loopback server on port 3090 returned HTTP 401 without authentication.

### Trusted

The browser supplies microphone frames. DSH reports the editor state. TinyASR supplies the words.
The Client infers spacing between streams from punctuation, whitespace and script. TinyASR can split a word at a boundary.

### Not applicable

The checks do not measure recognition accuracy. They do not use a physical microphone or an authenticated browser.
