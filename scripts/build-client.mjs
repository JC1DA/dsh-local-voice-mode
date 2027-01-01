/** Build the browser Client bundle as a module-loader factory. */
import { build } from 'tsdown'
import manifest from '../package.json' with { type: 'json' }

await build({
  config: false,
  entry: { client: 'src/client/index.ts' },
  outDir: 'lib',
  format: ['cjs'],
  platform: 'browser',
  target: 'es2024',
  dts: false,
  clean: false,
  deps: {
    neverBundle: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', 'zod'],
    alwaysBundle: ['@deepseek-ai/dsh-typert-protocol/remote-info'],
    onlyBundle: false,
  },
  // tsdown ignores intro. The CJS preamble must sit inside the factory banner.
  banner: { js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(manifest.name)}, factory: (require) => {\nvar module = { exports: {} }; var exports = module.exports;` },
  footer: { js: 'return module.exports; } });' },
})
