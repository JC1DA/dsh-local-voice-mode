# Live local transcription in the composer

[Plan](../plans/2026-12-31-2131-live-transcription.md) · [Research](2026-12-31-2131-live-transcription.md)

## Observations

The current `VoiceInput` waits for `Recording.stop`, creates one complete WAV, calls `voice.transcribe`, and inserts one final `VoiceTranscript.text` value.

The current `Recording` uses `MediaRecorder` for WebM chunks. Those chunks do not form independent canonical WAV requests during capture. Live mode therefore needs an in-memory PCM path from the browser audio graph.

The TinyASR worker already calls `tinyasr_file_new`, `tinyasr_file_push`, `tinyasr_file_next`, and `tinyasr_file_finish`. The worker drains text pieces after each 80,000-sample push and again after finish. The live path can keep one file open and drain after shorter pushes.

The DSH Typert protocol supports a stream with a typed Host-to-Client result and a typed Client-to-Host uplink. The Client handle exposes `send`, `end`, and `dispose`. The Host receives uplink items through `this.ctx.invocation.uplink()`.

`InputActions.insertText` accepts one revision-guarded insertion. It has no removal operation. A live Client can append each recognized text piece with a fresh `captureInsertion()` call. Cancellation can stop future insertions and preserve accepted text.

## Rationale

A repeated complete-recording request would resend earlier audio, duplicate recognized text, and keep the Host worker busy with repeated model setup. One TinyASR file per recording preserves decoder context and lets `tinyasr_file_next` release ordered pieces.

The browser sends canonical WAV chunks because the project contract requires PCM16 WAV validation at the Host boundary. Each chunk carries a 44-byte WAV header. The Host decodes each item and tracks total samples and bytes before it pushes samples to TinyASR.

The Client inserts segments instead of replacing a provisional string. The input API revision guard protects user edits. A fresh insertion span for each segment keeps the insertion compatible with the current composer contract.

The feature uses the selected language from the voice control. The Host prepares the matching language pack before it accepts the first audio chunk. The stream returns a stable error when preparation or inference fails.

## Proposed contracts

The Client `VoiceInput` contract covers ordered insertion, finalization, cancellation, and auto-send. The Host `VoiceModeService.transcribeLive` contract covers per-item WAV validation, total limits, ordered text pieces, and file disposal. The worker contract covers one live TinyASR file, ordered push and drain operations, and cleanup on cancellation.

## Open questions

The cancellation rule keeps text already accepted by the composer. The existing `InputActions` API has no revision-safe removal operation. A later task can add one if the user wants Cancel to restore the pre-recording draft.

The plan targets roughly 500 ms browser chunks. Actual visible latency depends on TinyASR VAD and text-piece release behavior. The plan does not claim a fixed latency.

## Proof strategy

1. Add a browser PCM chunk source that emits 16 kHz mono Float32 frames without writing recordings to disk.
2. Extend the Typert schemas and method descriptors with a typed live stream uplink and text-piece result.
3. Add `VoiceModeService.transcribeLive` to validate each WAV chunk, enforce aggregate limits, prepare the selected pack, and stream ordered text pieces.
4. Extend `TinyAsrPreparation` and `worker.ts` with one live file per request, per-chunk pushes, per-chunk event draining, and cancellation cleanup.
5. Update `VoiceInput` to open the live stream, send bounded chunks, insert each result at the current composer caret, half-close on Stop or silence, and submit after the final result.
6. Add unit tests for WAV chunk encoding, aggregate validation, stream ordering, cancellation, and the Client insertion sequence. Add a live integration check with a fake worker. Do not run a real model in unit tests.
7. Run `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm lint`, and `pnpm pack` under Node 26. Run the DSH profile with the rebuilt bundle and verify the live Remote stream with a generated silent WAV sequence.

The formal backend scan found that LemmaScript refuses the existing TSX, browser API, worker, and preparation constructs. Those units remain trusted boundaries with Vitest and live integration evidence. The Typert carrier, browser audio APIs, and TinyASR WASM API remain external assumptions.

## Limits

The live check will validate stream reachability, ordered outputs, and cleanup. A silent fixture cannot prove speech recognition quality. A real microphone run remains a manual browser check. The feature remains local-only and adds no translation service.
