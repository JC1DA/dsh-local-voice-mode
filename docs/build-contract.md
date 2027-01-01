# Build contract

This file documents the build pipeline and the package boundary. The code is the authority. This file states the non-obvious decisions.

## Package

The package name is `dsh-local-voice-mode`. The version is `0.1.0`. The package is private. The package type is `module`. The package engines are Node `^24.22.3 || >=26.13.1` and DSH `>=0.4.1-alpha.1 <0.5.0`.

The package exports:

| Subpath | Types | Default |
| --- | --- | --- |
| `.` | `lib/types/index.d.ts` | `lib/index.js` |
| `./client` | `lib/types/client/index.d.ts` | `lib/client.cjs` |
| `./typert` | `lib/types/typert.host.d.ts` | `lib/typert.host.js` |
| `./remote` | `lib/types/typert.remote-client.d.ts` | `lib/typert.remote-client.js` |
| `./package.json` | none | `package.json` |
| `./locale/*.json` | none | `locale/*.json` |
| `./icon` | none | `icon.svg` |

The package files are `lib`, `locale`, `runtime`, `src`, `cordis.patch.yml`, and `icon.svg`. The package ships the WASM build at `runtime/tinyasr.wasm`. The package does not ship model packs.

## Bundle patch

`cordis.patch.yml` inserts one plugin row. The row id is `dsh-local-voice-mode`. The row name is `dsh-local-voice-mode`. The Typert loader registers the same package. The row config sets `dataRoot` to `dshHomePath('voice-mode')`. The package manifest declares `dsh.bundle.patch` and `dsh.client`.

The `dsh.client` declaration sets `platform` to `web`. The declaration lists the Client inject packages. The declaration lists no external packages. The Client bundle stays external for React and Zod.

## Host build

The Host build runs two steps:

1. `tsc -p tsconfig.host.json` emits JavaScript and declarations to `lib/types`. The compiler transforms the `@Remote` decorators. The compiler rewrites relative `.ts` imports to `.js`.
2. `tsdown` bundles the emitted JavaScript to `lib`. The entries are `index`, `typert.host`, `typert.remote-client`, and `runtime/worker`. The output format is ESM. The output extension is `.js`. The declarations stay in `lib/types`. The build does not clean `lib/types`.

The Host build externalizes `@deepseek-ai/*`, React, React DOM, and Zod. The Host build does not bundle the Client entry. The Client build handles the Client entry.

The Host type check uses `tsconfig.host-check.json`. The check includes `src` and the Host tests. The check does not emit.

## Client build

The Client build runs `node scripts/build-client.mjs`. The script calls `tsdown` with `config: false`. The script bundles `src/client/index.ts` to `lib/client.cjs`. The output format is CJS. The output platform is browser. The script wraps the output in `window.__ModuleLoader__.load({ id, factory: (require) => { ... return module.exports; } })`.

The Client build externalizes React, React JSX runtime, React DOM, React DOM client, and Zod. The Client build bundles `@deepseek-ai/dsh-typert-protocol/remote-info`. The bundle requires only React, React JSX runtime, and Zod.

The Client type check uses `tsconfig.client.json`. The check includes `src/client` and the Client tests. The check uses DOM libraries and the React JSX transform.

## Tests

The test runner is Vitest. The test files are under `tests/`. The Host tests run in the Node environment. The Client tests run in the jsdom environment. The Client tests use a `// @vitest-environment jsdom` pragma.

The tests cover:

- The WAV encoder with known samples.
- The silence detector with synthetic RMS sequences.
- The language-to-pack mapping for every language.
- The model manifest verification with wrong sizes and hashes.
- The WAV validation with invalid headers and lengths.
- The recording disposal.
- The Client slot component with a fake Host service.

The tests do not run inference against a real model. The tests use a fake worker and a fake Host service.

## Non-obvious decisions

- The Host build uses `tsc` before `tsdown`. The `tsdown` TypeScript transform does not support decorators. The `tsc` emit transforms them.
- The Host build does not clean `lib/types`. The `lib/types` directory holds the declarations and the emitted JavaScript.
- The Client build uses `config: false`. The Client build does not read the Host `tsdown.config.ts`.
- The Client bundle is CJS. The DSH browser module loader expects CJS. The bundle wraps the code in `window.__ModuleLoader__.load`.
- The Client bundle bundles the Typert remote-info module. The module is a dependency. The bundle must be self-contained.
- The package exports point to the actual build outputs. The Host outputs are `.js` and `.d.ts`. The Client output is `.cjs`.
