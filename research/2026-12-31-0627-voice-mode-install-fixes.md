# Voice mode install fixes

[Plan](../plans/2026-12-31-0627-voice-mode-install-fixes.md) · [Research](2026-12-31-0627-voice-mode-install-fixes.md)

## Observations

The installed bundle showed `The plugin declares an invalid details file.` in Plugin Manager Overview. The main chat had no voice-mode button and no language selector.

The locale file declared `"detail": "docs/DETAIL.md"`. The tarball contained no `docs` directory. DSH requires `meta.detail` to name an existing `.md` or `.markdown` file. DSH does not read the README when `meta.detail` names a missing file.

The built `lib/client.cjs` opened the `window.__ModuleLoader__.load` factory but never defined `module` or `exports`. Line 2 used `exports`. Calling the factory threw `ReferenceError: exports is not defined`. The browser script failed before it registered the plugin. The slot stayed empty.

The cause was tsdown 0.22.14. It ignored the `intro` option in `scripts/build-client.mjs`. The CJS preamble sat outside the factory banner.

The manifest declared `dependencies` on `@deepseek-ai/cordis`, `@deepseek-ai/dsh-settings`, `@deepseek-ai/dsh-typert-protocol`, and `@deepseek-ai/schemastery`. DSH ships these packages. The DSH contract says a bundle declares no dependencies on them. The profile install copied them into the profile `node_modules`.

The README prepare steps named the plugin details page. The composer shows a Prepare control beside the microphone. The README did not match the UI.

## Rationale

Remove `meta.detail` from `locale/en.json`. DSH then falls back to the packed README. The README is always packed by npm.

Move the CJS preamble into the banner. The banner sits inside the factory. The footer returns `module.exports`. The bundle then defines `module` and `exports` before any export use.

Remove `dependencies` and `peerDependencies` from `package.json`. Keep the build-time packages in `devDependencies`. The tarball does not pack `devDependencies`. The runtime resolves DSH packages from the DSH installation. `engines.dsh` alone decides compatibility.

Update the README prepare steps. The user clicks Prepare beside the microphone. The user waits for Ready before recording.

Add `tests/install-fixes.spec.ts`. The tests read the build script, locale, manifest, and README. They check the four fixes. They keep the fixes from regressing.

## Proof strategy

The plan is a draft. The formal spec and formal model are not written yet. The proof can use empirical checks and the regression tests.

The empirical checks are:

1. `pnpm build` emits the Host files and `lib/client.cjs`. The Client bundle starts with the wrapper banner and the `module` and `exports` preamble.
2. `pnpm test` runs the regression tests and the existing suite. The suite passed 8 files and 41 tests.
3. `pnpm typecheck` checks the Host and Client types. It passed.
4. `pnpm lint` runs oxlint on `src` and `tests`. It passed.
5. `pnpm pack` produces `ds-voice-mode-0.1.0.tgz`. The tarball has no `docs` directory. The manifest has no `dependencies` or `peerDependencies`.
6. DSH `readPackageDocument` on the installed bundle returned `origin: "readme"` and `path: "README.md"`.
7. `dsh plugin --profile voice-test remove` and `add` installed the tarball. The install printed no peer warning. The profile `node_modules` has only `ds-voice-mode` and `@standard-schema`. The profile `@deepseek-ai` directory is empty.
8. `dsh --profile voice-test --dump-config` shows the enabled `ds-voice-mode` row with `dataRoot: !!js dshHomePath('voice-mode')`.
9. The test server on port 3082 served the boot manifest with `ds-voice-mode` in the application batch. The entry had the inject list and config `language: "en"`, `autoSend: false`, `silenceSeconds: 1.5`. The Client bundle route returned 200 with 44478 bytes and the fixed preamble.

The browser UI check is not complete. CamoFox blocks loopback. The server response was checked with curl. The Plugin Manager Overview and composer were not rendered in a browser.

The old 3081 server log contains a `ValidationError` for `$.language`. The log is from an HMR reload of the old bundle. The 3082 server started and reloaded the final bundle without errors. The log is stale evidence, not a fresh-start failure.

## Limits

The other machine was not inspected. The local `voice-test` profile verifies the install and activation path. The browser UI remains unverified. The formal proof is not written. The plan is a draft.
