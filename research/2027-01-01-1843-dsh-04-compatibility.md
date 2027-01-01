# DSH 0.4 compatibility range

[Research](__research__.md) · [Plan](../plans/2027-01-01-1843-dsh-04-compatibility.md)

## Observations

The current bundle declares `engines.dsh: ">=0.4.1-alpha.1 <0.5.0"`.
DSH 0.4.0-alpha.1, 0.4.0-alpha.2, 0.4.0-alpha.3, 0.4.0-rc.1, and 0.4.0-rc.2 reject the current bundle before activation.
DSH 0.4.1-alpha.1 and 0.4.1-alpha.2 accept it.
The current `master` branch points to the same commit as `dsh-v0.4.1-alpha.2`.

A temporary bundle with `engines.dsh: ">=0.4.0-alpha.1 <0.5.0"` installed on every requested tag.
Each temporary profile composed `dsh-local-voice-mode`.
Each DSH Web UI start produced a local Web UI URL. DSH 0.4.1-alpha.1 also reported an unrelated approval-service warning about a missing `systemPrompt`.

The plugin source built and type-checked against each requested DSH package set.
The existing test suite passed except for the test that intentionally requires the old `0.4.1-alpha.1` dependency pin in the temporary matrix copies.

## Rationale

Change only the engine range because the source already compiles against the minimum requested APIs.
Keep the current build-time pins because they produce the verified plugin artifacts and do not affect runtime installation.
Update the regression test so the manifest expectation follows the new range.
Update the README so users see the tested 0.4 support before installation.

The range excludes DSH 0.3 releases and DSH 0.5 or newer releases.
The latter exclusion prevents an untested future API from being advertised as compatible.

## Proof strategy

No registered PDD backend verifies JSON package metadata or Markdown documentation in place.
Use the project regression tests as the executable check for the manifest and README.
Run the package build, typecheck, lint, full test suite, and pack checks after implementation.
Re-run the compatibility matrix with the updated tarball.

The checked behaviors are:

1. `package.json` contains the requested engine range.
2. `tests/install-fixes.spec.ts` asserts the same range.
3. `README.md` describes the tested DSH 0.4 support.
4. The source builds and type-checks against the requested DSH package sets.
5. DSH accepts the packed bundle on each requested runtime.

## Limits

The matrix covers the available repository tags listed in the request.
It does not prove compatibility with future DSH 0.5 releases.
It does not prove speech recognition accuracy or browser microphone behavior.
The DSH plugin manager and SemVer evaluator remain trusted boundaries.
