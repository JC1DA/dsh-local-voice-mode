# Voice mode Host service registration

[Plan](../plans/2026-12-31-1150-voice-mode-service-registration.md) · [Research](2026-12-31-1150-voice-mode-service-registration.md)

## Observations

The running DSH `web` profile uses DSH `0.4.1-alpha.1` under Node `v26.15.1`.

The authenticated request below was sent to `POST /api/voice/catalog` with empty arguments:

```json
{"type":"client-request","rpcId":"voice-catalog-check","method":"voice/catalog","payload":{"args":{}}}
```

The response was:

```json
{"type":"server-response","rpcId":"voice-catalog-check","result":{"ok":false,"error":{"code":"gateway/service-unavailable","message":"typert gateway: voice/catalog: active Service \"voiceMode\" is unavailable","details":{"endpoint":"voice/catalog"}}}}
```

The Gateway source resolves direct Remote calls with `this.ctx.get(descriptor.service)`. The service source calls `ctx.plugin(VoiceModeService, config)`. `VoiceModeService` extends `TypertRemoteService` with the service key `voiceMode`.

The diagnostic plugin observed an active `ds-voice-mode` fiber whose context had `typert` and no `voiceMode`. The nested service fiber registered `voiceMode` in its own child context. The Gateway root context could not see a child service.

The smallest composition fix is to export `VoiceModeService` as the package default. The Loader then constructs the class as the Host entry, and `super(ctx, 'voiceMode')` registers the service in the entry context used by the Gateway.

Removing runtime dependencies did not change the live error. The dependency cleanup remains useful because the Host should supply its own Cordis and Typert runtime instances.

The current `cordis.patch.yml` adds `ds-voice-mode` to the `typert-loader` package list. The generated bundle has `lib/index.js`, `lib/typert.host.js`, and external imports for Cordis, Typert protocol, and Schemastery.

## Rationale

The error occurs after the Gateway has a `voice/catalog` descriptor. The missing object is the active `voiceMode` service. The source key is correct. The service scope is wrong because the package entry wraps the service in a nested plugin.

The default-export class form matches the DSH Host plugin reference for a service entry. It keeps service registration in the context selected by the Loader and removes the child-context visibility gap.

The Typert loader entry remains required because it publishes the Remote descriptor. The runtime dependency cleanup remains required for one Host runtime identity.

The service remains optional with respect to Settings. The current service reads Settings only inside `configure`, so catalog and transcription can proceed when Settings is absent.

The first live preparation attempt reached `tinylid.bin` and failed integrity validation. Hugging Face served 3,877,996 compressed bytes with SHA-256 `40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876`. The manifest expected 3,878,012 bytes and a different hash. The uncompressed size remains 4,443,098 bytes. The manifest and regression test now use the served values.

The next live preparation attempt loaded the TinyASR model and returned `tinyasr_set_para failed` with an empty message. The pinned TinyASR C API documents return code `1` as success for `tinyasr_set_para`. The worker checked for `0` instead, so it rejected successful paragraph-model loading. The worker now accepts `1` and allocates a 512-byte error buffer for useful failure text.

The model cache now qualifies each uncompressed file with the pinned compressed asset hash. A manifest change therefore cannot reuse a same-size file from an older pin.

After rebuilding and reinstalling the bundle, a Node 26 worker check prepared the cached English pack to `phase: ready`. A one-second silent PCM16-equivalent Float32 transcription completed with language `en` and transcript length `0`. The check did not log audio bytes or transcript text.

## Proof strategy

This task uses trusted integration behavior because the installed DSH Loader, Cordis composition, and Typert Gateway are external runtime boundaries.

1. Update `src/index.ts` to export `VoiceModeService` as the default Host entry and retain the named exports needed by the build.
2. Add regression tests for the default export shape and the corrected TinyASR asset pins.
3. Keep the manifest without runtime dependencies and keep `ds-voice-mode` in the `typert-loader` patch.
4. Rebuild and pack under Node 26.
5. Reinstall the packed bundle into the active `web` profile so stale cached files are replaced.
6. Restart DSH with Node 26 and send `voice/catalog` through the authenticated Gateway.
7. Verify the response succeeds and inspect the profile dependency tree for nested runtime copies.
8. Send invalid audio to `voice/transcribe` and require `voice/invalid-audio`. Prepare TinyASR and send a generated valid WAV transcription request. Do not log audio bytes or transcript text. Treat TinyASR `tinyasr_set_para` return code `1` as success.
9. Run `pnpm test`, `pnpm typecheck`, `pnpm build`, `pnpm lint`, and `pnpm pack`.

The formal proof remains open because LemmaScript refuses the asynchronous Cordis and EventEmitter closures in `src/service.ts`, and the package loader is outside the project source. The live RPC and unit tests provide evidence for this integration fix.

## Limits

The service registration check proves Gateway reachability. The direct worker check proves TinyASR preparation and the silent transcription response path with the installed bundle. The browser microphone path remains outside this live RPC check. The plan remains in draft because `pdd-kit tool plan check` still reports the older plan shape errors and the required independent review workflow is incomplete.
