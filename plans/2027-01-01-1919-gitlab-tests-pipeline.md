Status: draft
Created: 2027-01-01T19:19:44Z

# GitLab test pipeline Specification

| Author(s) | Tags |
| --- | --- |
| Voice mode contributors | GitLab, CI, tests, pnpm |

# Summary

- **What it does:** Runs the repository test suite in GitLab CI with the documented Node.js and pnpm toolchain.
- **Entrypoints:**
  - GitLab pipeline → `pnpm test` job: The job installs the lockfile's dependencies and runs the repository's Vitest test suite.

[Plan](__plan__.md) · [Research](../research/2027-01-01-1919-gitlab-tests-pipeline.md) · [Proof strategy](../research/2027-01-01-1919-gitlab-tests-pipeline.md#proof-strategy)

```mermaid
flowchart LR
    G[GitLab pipeline] --> N[Node.js image]
    N --> P[pnpm 11.28.5]
    P --> I[pnpm install --frozen-lockfile]
    I --> T[pnpm test]
    T --> R[Job result]
```

**Caption:** GitLab installs the locked dependencies before it runs the repository test command.

Scope: add one `.gitlab-ci.yml` test job, cache the pnpm store by the lockfile, and document the CI command in the README development section. The pipeline does not add build, lint, typecheck, packaging, deployment, or model inference jobs.

Preconditions: GitLab Runner can pull the selected Node.js image and reach the package registry.

Postconditions: a dependency installation failure or a failing `pnpm test` command fails the GitLab job. A passing job reports the repository test command as successful.

Observable effects: GitLab shows one test job for pipeline runs. The job uses the lockfile and can reuse a cache keyed by `pnpm-lock.yaml`.

Security boundaries: the job uses the public package registry and GitLab cache. It does not access microphone input, model assets, audio, transcripts, or secrets.

## Decisions

- Which checks should the first pipeline run?
  **Answer:** Run only `pnpm test` because the request asks for a GitLab pipeline to run the tests. Build, lint, and typecheck remain local commands until requested. [chat, 1 Jan 19:26 UTC](pdd-chat:pkdfe45f03?at=2027-01-01T19%3A26%3A31.866Z&codex=01a2d2b0-6b31-7f71-81b5-62e637e567ef&codex.call=exec-a3d1e914-5ba2-4d7c-912c-16595a733c5e)
- Which runtime should CI use?
  **Assumption:** Use `node:26.15.1-bookworm-slim`, which satisfies the package engine range and matches the repository's documented supported Node 26 line.
- Which package manager should CI use?
  **Assumption:** Install pnpm `11.28.5` with npm because the Node.js 26 environment does not provide a `corepack` command, then run `pnpm install --frozen-lockfile`.
- Should the pipeline publish artifacts or deploy?
  **Assumption:** No. The job only reports test success or failure.

# Entrypoints

## 1. GitLab pipeline → `pnpm test` job

- **Description:** The job installs the lockfile's dependencies and runs the repository's Vitest test suite.

### Formal Spec

<details><summary>Formal spec</summary>

Not written yet. The GitLab runner, container image, package registry, npm package installer, and Vitest process are trusted execution boundaries. The job script and its command order are checked by GitLab configuration validation and a local command review.

</details>

### Formal Model

<details><summary>Formal model</summary>

Not written yet. This CI job has no application state machine.

</details>

### Invariants

<details><summary>The job installs the locked dependencies before it runs the repository test command.</summary>

```mermaid
flowchart LR
    B[Job starts] --> I[pnpm install --frozen-lockfile]
    I --> T[pnpm test]
    I -->|failure| F[Job fails]
    T -->|failure| F
    T -->|success| S[Job succeeds]
```

**Caption:** The test command runs only after a frozen-lockfile install succeeds, and either command can fail the job.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: run the repository tests in GitLab</summary>

```gherkin
@test @planned @gitlab_test_job
Scenario: run the repository tests in GitLab
  Given a GitLab Runner with the selected Node.js image
  When the job runs
  Then it activates pnpm 11.28.5
  And it runs `pnpm install --frozen-lockfile`
  And it runs `pnpm test` after installation succeeds
  And a non-zero command exit fails the job
```

</details>

</details>

<details><summary>The dependency cache is keyed by the lockfile.</summary>

```mermaid
flowchart LR
    L[pnpm-lock.yaml] --> K[Cache key]
    K --> C[pnpm store]
    C --> I[Dependency install]
```

**Caption:** Changes to the lockfile select a different cache key for the pnpm store.

**Formal spec**

Not written yet.

**Tests**

<details><summary>Scenario: reuse dependencies for the same lockfile</summary>

```gherkin
@test @planned @gitlab_cache
Scenario: reuse dependencies for the same lockfile
  Given the same `pnpm-lock.yaml` content
  When two pipelines run the test job
  Then both jobs use the same cache key
  And the cache contains only the configured pnpm store path
```

</details>

</details>

# Glossary

<details><summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Terms

**GitLab Runner**:
The CI worker that executes the job from the configured container image.

**Frozen-lockfile install**:
`pnpm install --frozen-lockfile`, which refuses to change `pnpm-lock.yaml` during installation.

**Test job**:
The GitLab CI job that activates pnpm, installs dependencies, and runs `pnpm test`.

**pnpm store**:
The local package content directory configured for the CI cache.

**Cache key**:
The GitLab cache identifier derived from `pnpm-lock.yaml`.

## Relationships

- The test job uses the GitLab Runner.
- The frozen-lockfile install populates the pnpm store.
- The cache key selects the pnpm store cache.
- The test command runs after the frozen-lockfile install.

## Flagged ambiguities

- The request names tests only. This plan does not add build, lint, typecheck, package, or deployment jobs.

## Trusted Computing Base

**GitLab CI executor** *(assumed)*:
GitLab parses `.gitlab-ci.yml`, runs the job script in order, and marks the job failed for a non-zero command exit. → [GitLab CI YAML and job execution contract](https://docs.gitlab.com/ci/yaml/)

**Node.js container image** *(assumed)*:
The selected image provides the declared Node.js runtime and shell environment. → [Node.js Docker image contract](https://github.com/nodejs/docker-node)

**npm package installer** *(assumed)*:
npm installs pnpm `11.28.5` for the job. → [npm global install contract](https://docs.npmjs.com/cli/v11/commands/npm-install)

**Package registry** *(assumed)*:
The registry returns the packages described by `pnpm-lock.yaml`. → [pnpm frozen-lockfile install contract](https://pnpm.io/cli/install)

**Vitest** *(assumed)*:
`pnpm test` returns a non-zero exit status when the repository test suite fails. → [Vitest CLI exit-status contract](https://vitest.dev/guide/cli)

</details>
