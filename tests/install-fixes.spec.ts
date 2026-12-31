/** The install fixes keep the Client wrapper, detail fallback, manifest, and README consistent. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path: string) => readFileSync(join(root, path), 'utf8')

describe('Client build wrapper', () => {
  it('defines module and exports inside the factory banner', () => {
    const script = read('scripts/build-client.mjs')
    expect(script).toContain('var module = { exports: {} }; var exports = module.exports;')
    expect(script).not.toContain('intro:')
  })
})

describe('bundle locale', () => {
  it('declares no detail file', () => {
    const locale = JSON.parse(read('locale/en.json')) as { meta?: { detail?: string } }
    expect(locale.meta?.detail).toBeUndefined()
  })
})

describe('bundle manifest', () => {
  it('declares no runtime or peer dependencies', () => {
    const manifest = JSON.parse(read('package.json')) as {
      dependencies?: object
      peerDependencies?: object
      devDependencies: Record<string, string>
    }
    expect(manifest.dependencies).toBeUndefined()
    expect(manifest.peerDependencies).toBeUndefined()
    for (const name of [
      '@deepseek-ai/cordis',
      '@deepseek-ai/dsh-settings',
      '@deepseek-ai/dsh-typert-protocol',
      '@deepseek-ai/schemastery',
      'zod',
    ]) {
      expect(manifest.devDependencies[name]).toBeTruthy()
    }
  })
})

describe('README prepare instructions', () => {
  it('names the composer Prepare control', () => {
    const readme = read('README.md')
    expect(readme).toContain('click Prepare beside the microphone')
    expect(readme).toContain('If the composer shows Prepare, click it')
  })
})
