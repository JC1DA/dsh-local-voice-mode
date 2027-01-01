# GitLab test pipeline Research

[Plan](../plans/2027-01-01-1919-gitlab-tests-pipeline.md) · [Proof strategy](#proof-strategy)

## Observations

- `package.json` defines `pnpm test` as `vitest run`.
- `pnpm-lock.yaml` exists, so CI can use `pnpm install --frozen-lockfile`.
- `AGENTS.md` documents pnpm 11.28.5 and Node.js `^24.22.3 || >=26.13.1`.
- The local Node.js 26.15.1 environment has no `corepack` command, so CI should install pnpm with npm.
- `.gitlab-ci.yml` defines one `test` job with the selected Node.js image, a lockfile cache, and the install and test commands.
- The repository contains unit tests under `tests/` and uses Vitest through the package script.

## Proof strategy

This task adds CI configuration. It has no TypeScript entrypoint for an in-place formal backend. Parse the YAML locally, inspect the command order, and run the same install and test commands locally. A GitLab-specific linter and a remote GitLab run are unavailable in this workspace. The CI system remains a trusted boundary.

## Proven

No formal backend proof applies to this CI configuration.

## Tested

- PyYAML parsed `.gitlab-ci.yml` and the expected image, cache, stage, and script values matched.
- `npm install --global pnpm@11.28.5` completed successfully.
- `pnpm install --frozen-lockfile --store-dir .pnpm-store` completed successfully.
- `pnpm test` passed with 9 test files and 117 tests.

## Trusted

- GitLab parses the CI configuration and fails the job for a non-zero script command.
- The Node.js image provides the declared runtime and shell.
- npm installs the requested pnpm version.
- The package registry returns the packages described by the lockfile.
- Vitest reports test failures with a non-zero exit status.

## Not applicable

- No formal TypeScript backend proof applies to a YAML-only CI change.
- No remote GitLab run was available in this workspace.

## Limits

A local check cannot prove that a GitLab Runner can pull the image or reach the package registry. The pipeline does not test build, lint, typecheck, packaging, or deployment.
