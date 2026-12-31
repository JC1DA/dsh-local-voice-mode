# Voice mode DSH 0.4.1-alpha.1 upgrade

[Plan](../plans/2026-12-31-0736-voice-mode-dsh-041-alpha1.md) · [Research](2026-12-31-0736-voice-mode-dsh-041-alpha1.md)

## Observations

The user runs DSH `0.4.1-alpha.1`. Plugin Manager shows Voice mode enabled. Components shows 1 total. Voice mode shows Running. The composer has no voice control.

`dsh --profile web --dump-config` shows the Host row `ds-voice-mode` with `dataRoot: !!js dshHomePath('voice-mode')`.

The browser console shows:

```text
web boot: warning: 1 entry did not activate
ds-voice-mode: failed: Error: cannot get property "remote:voice" without inject
Settings container not found
GET http://127.0.0.1:3080/plugins/ds-voice-mode/client.js 404 (Not Found)
```

After the first fix, the plugin page shows `client-modules: ds-voice-mode is waiting for activation`. The outer inject list waited for `remote:voice` before the plugin mounted its own namespace. The DSH `client-hmr` plugin mounts its own namespace. Its outer inject list is `['modules', 'remote', 'remoteAccess']`. It calls `ctx.remote.$mount(pluginEventsRemote)` and then `ctx.get('remote:pluginEvents')`. It does not declare `remote:pluginEvents` in the outer inject. The fix keeps the outer inject as `['remote', 'slots', 'locale']` and adds `remote:voice` only to the inner `ctx.inject` after `$mount`.

The DSH `0.4.0-alpha.1` upgrade guide `cordis-associate-colon` says associated service keys use `:` instead of `.`. The guide applies to `0.4.1-alpha.1`. The guide lists `remote:<namespace>` as the new key. Property access stays dotted. Vendored Cordis normalizes `.` to `:` temporarily. The guide says to migrate now.

The DSH `0.4.1-alpha.1` source still has the composer slot:

- `packages/client/ui-conversation/src/client/contract/slots.ts:380` declares `conversation.input.activity`.
- `packages/client/ui-conversation/src/client/skeleton/InputBar.tsx:549` renders it.
- `packages/client/ui-conversation/src/client/skeleton/InputBar.module.css:481` hides an empty slot.

The DSH `0.4.1-alpha.1` source still has the Client APIs:

- `ctx.remote.$mount` in `packages/api/remotes/src/client/index.ts:224`.
- `ctx.slots.inject` in `packages/client/ui-renderer/src/client/registry.ts:222`.
- `ctx.slots.register` in `packages/client/ui-renderer/src/client/registry.ts:760`.
- `ctx.locale.register` in `packages/client/locale/src/client/index.ts:404`.
- `ctx.plugin` as an alias of `ctx.use` in `vendor/cordis/src/registry.ts:357`.

Our `src/client/mount.ts:29` exports `inject = ['remote', 'slots', 'locale']`. Our `src/client/mount.ts:34` calls `ctx.inject(['remote', 'remote:voice', 'slots', 'locale'], ...)`. Our `src/client/mount.ts:36` reads `ctx.remote.voice`. The outer inject list must not include `remote:voice` because the plugin mounts its own namespace. The inner `ctx.inject` list must include `remote:voice` after the mount.

Our `package.json:39` declares `engines.dsh: ">=0.3.0-rc.4 <0.4.0"`. The range rejects `0.4.1-alpha.1`. Our devDependencies pin the DSH packages at `0.3.0-rc.4`.

DSH `0.3.0-rc.4` vendors Cordis `4.2.1`. Its `vendor/cordis/src/utils.ts` uses `${tracker.associate}.${prop}` and has no `normalizeServiceName`. DSH `0.4.1-alpha.1` uses Cordis `4.3.1-alpha.1`. Its source normalizes associated service keys to `:`. The npm Cordis `4.3.1-alpha.1` in our devDependencies also normalizes to `:`.

The npm registry has `@deepseek-ai/dsh-*@0.4.1-alpha.1` and `@deepseek-ai/cordis@4.3.1-alpha.1`.

The 404 fetch omitted the `?rev=` query. The DSH module system loads bundles with `row.url` plus `?rev=`. The boot warning proves the bundle loaded. The 404 is not the cause of the missing button.

## Rationale

Add `remote:voice` only to the inner `ctx.inject` call after `ctx.remote.$mount`. Keep the outer `export const inject` as `['remote', 'slots', 'locale']`. The plugin mounts its own namespace, so the outer list must not wait for it. Keep `ctx.remote.voice` property access dotted. The upgrade guide says to leave property reads untouched.

Set `engines.dsh` to `>=0.4.1-alpha.1 <0.5.0`. This accepts `0.4.1-alpha.1` and stable `0.4.x` patch releases. It rejects `0.3.0-rc.4` and `0.5.0`.

Use `remote:voice`. The old `remote.voice` key would work on `0.4.1-alpha.1` through Cordis normalization. The upgrade guide says migrate now. The plugin uses the new key and drops `0.3.0-rc.4` support.

Pin the devDependencies to `0.4.1-alpha.1`. This typechecks and builds against the target release. The engine range accepts `0.4.1-alpha.1` and stable `0.4.x`.

Pin `@deepseek-ai/schemastery` to `3.21.1-alpha.1`. The `@deepseek-ai/dsh-settings@0.4.1-alpha.1` peer range wants `~3.21.1-alpha.1`. The previous `^3.20.1` resolved `3.21.0` and left the peer unmet.

Update the README Requirements and Limitations sections. The README names `0.4.1-alpha.1` through stable `0.4.x`. The README states that `0.4.1-alpha.1` is verified.

Extend `tests/install-fixes.spec.ts`. The tests read the Client mount source and the manifest. They check the inject list, the `ctx.inject` call, the engine range, the devDependencies, and the README. They keep the upgrade from regressing.

## Proof strategy

The plan is a draft. The formal spec and formal model are not written yet. The proof can use empirical checks and the regression tests.

The empirical checks are:

1. `pnpm install` resolves the DSH `0.4.1-alpha.1` devDependencies.
2. `pnpm build` emits the Host files and `lib/client.cjs`.
3. `pnpm test` runs the regression tests and the existing suite.
4. `pnpm typecheck` checks the Host and Client types against `0.4.1-alpha.1`.
5. `pnpm lint` runs oxlint on `src` and `tests`.
6. `pnpm pack` produces `ds-voice-mode-0.1.0.tgz`. The tarball manifest has the new `engines.dsh` and devDependencies.
7. The built `lib/client.cjs` contains `remote:voice` in the inner `ctx.inject` call and not in the outer inject export.
8. The user installs the tarball on DSH `0.4.1-alpha.1`. The browser console has no `ds-voice-mode` boot warning. The DOM has `[aria-label="Dictate"]`.

## Limits

The other machine was not inspected. Local verification uses the npm packages. The `voice-test` profile on DSH `0.3.0-rc.4` is not a compatibility target. The browser UI remains unverified locally. CamoFox blocks loopback. The formal proof is not written. The plan is a draft.

The local DSH checkout is `0.4.1-alpha.1`. The running GUI is `0.4.1-alpha.1`. The plan does not modify the running `web` profile. The user's runtime check is the authority.

The 404 fetch path is not a defect. The actual bundle URL includes `?rev=`. The plan does not change the bundle route.
