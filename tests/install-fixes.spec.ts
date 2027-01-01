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

describe('Typert Host loader patch', () => {
  it('lists the voice bundle as a Host contribution package', () => {
    const patch = read('cordis.patch.yml')
    const manifest = JSON.parse(read('package.json')) as { name: string }
    expect(manifest.name).toBe('dsh-local-voice-mode')
    expect(patch).toContain(`id: ${manifest.name}`)
    expect(patch).toContain(`name: '${manifest.name}'`)
    expect(patch).toContain('id: typert-loader')
    expect(patch).toContain(`- '${manifest.name}'`)
    expect(patch).toContain("dshHomePath('voice-mode')")
  })
})

describe('README prepare instructions', () => {
  it('names the composer Prepare control', () => {
    const readme = read('README.md')
    expect(readme).toContain('click Prepare beside the microphone')
    expect(readme).toContain('If the composer shows Prepare, click it')
  })
})

describe('Client inject list', () => {
  it('omits remote:voice from the outer inject export because the plugin mounts its own namespace', () => {
    const source = read('src/client/mount.ts')
    expect(source).toContain("export const inject = ['remote', 'slots', 'locale']")
    expect(source).not.toContain("export const inject = ['remote', 'remote:voice', 'slots', 'locale']")
  })

  it('mounts the Remote contribution before the inner ctx.inject call', () => {
    const source = read('src/client/mount.ts')
    const mountIndex = source.indexOf('ctx.remote.$mount(contribution)')
    const injectIndex = source.indexOf("ctx.inject(['remote', 'remote:voice', 'slots', 'locale']")
    expect(mountIndex).toBeGreaterThanOrEqual(0)
    expect(injectIndex).toBeGreaterThanOrEqual(0)
    expect(mountIndex).toBeLessThan(injectIndex)
  })

  it('declares remote:voice in the inner ctx.inject call', () => {
    const source = read('src/client/mount.ts')
    expect(source).toContain("ctx.inject(['remote', 'remote:voice', 'slots', 'locale']")
    expect(source).not.toContain("ctx.inject(['remote', 'slots', 'locale']")
  })

  it('keeps ctx.remote.voice property access', () => {
    const source = read('src/client/mount.ts')
    expect(source).toContain('const voice = scope.remote.voice')
  })

  it('uses the injected scope inside the inner callback', () => {
    const source = read('src/client/mount.ts')
    expect(source).toContain("(scope: Context) => {")
    expect(source).not.toContain('const voice = ctx.remote.voice')
  })

  it('registers the locale and the composer activity slot', () => {
    const source = read('src/client/mount.ts')
    expect(source).toContain('scope.locale.register(NS, { zh, en })')
    expect(source).toContain("scope.slots.inject('conversation.input.activity'")
    expect(source).toContain("name: 'conversation.input.activity'")
  })
})

describe('bundle engine range', () => {
  it('declares the DSH engine range', () => {
    const manifest = JSON.parse(read('package.json')) as { engines: { dsh: string } }
    expect(manifest.engines.dsh).toBe('>=0.4.0-alpha.1 <0.5.0')
  })
})

describe('bundle build-time dependencies', () => {
  it('pins DSH packages to 0.4.1-alpha.1', () => {
    const manifest = JSON.parse(read('package.json')) as { devDependencies: Record<string, string> }
    for (const [name, version] of Object.entries(manifest.devDependencies)) {
      if (name.startsWith('@deepseek-ai/dsh-')) {
        expect(version).toBe('0.4.1-alpha.1')
      }
    }
    expect(manifest.devDependencies['@deepseek-ai/cordis']).toBe('4.3.1-alpha.1')
    expect(manifest.devDependencies['@deepseek-ai/schemastery']).toBe('3.21.1-alpha.1')
  })
})

describe('README DSH range', () => {
  it('names the supported range and the unsupported release', () => {
    const readme = read('README.md')
    expect(readme).toContain('0.4.0-alpha.1 through stable 0.4.x')
    expect(readme).toContain('The DSH 0.4.0 alpha releases, 0.4.0 RC releases, 0.4.1-alpha.1, 0.4.1-alpha.2, and current master are verified')
    expect(readme).toContain('research/2027-01-01-1843-dsh-04-compatibility.md#observations')
    expect(readme).toContain('0.3.0-rc.4 is unsupported')
    expect(readme).not.toContain('The plugin targets DSH 0.3.0-rc.4.')
  })
})

describe('Host inject list', () => {
  it('requires Typert without requiring the optional Settings service', () => {
    const source = read('src/index.ts')
    expect(source).toContain("export const inject = ['typert']")
  })

  it('checks Settings at preference-write time', () => {
    const source = read('src/service.ts')
    expect(source).toContain("const settings = this.ctx.get('settings')")
    expect(source).toContain("settings.update(entryId, next, form.revision)")
  })
})

describe('Host entry', () => {
  it('exports VoiceModeService as the default entry without nesting it in a child plugin', () => {
    const source = read('src/index.ts')
    expect(source).toContain('export default VoiceModeService')
    expect(source).not.toContain('ctx.plugin(VoiceModeService, config)')
  })
})

describe('TinyASR worker', () => {
  it('treats tinyasr_set_para return code 1 as success', () => {
    const source = read('src/runtime/worker.ts')
    expect(source).toContain('if (result !== 1) throw new Error(`tinyasr_set_para failed: ${memory.readString(errPointer)}`)')
    expect(source).toContain('const ERROR_BUFFER_BYTES = 512')
  })
})

describe('TinyASR model cache', () => {
  it('qualifies cache paths with the pinned asset hash', () => {
    const source = read('src/runtime/preparation.ts')
    expect(source).toContain('return join(modelDir, `${asset.name}.${asset.sha256}`)')
    expect(source).toContain('const path = cachePathForAsset(modelDir, asset)')
  })
})

describe('Client entry', () => {
  it('re-exports the mount inject list and mounts the Remote contribution', () => {
    const source = read('src/client/index.ts')
    expect(source).toContain("export { inject } from './mount.ts'")
    expect(source).toContain('mountVoiceInput(ctx, voiceRemote)')
  })
})
