/** Build the browser Client bundle as a module-loader factory. */
import { build } from 'tsdown'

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
  banner: { js: 'window.__ModuleLoader__.load({ id: "ds-voice-mode", factory: (require) => {' },
  footer: { js: 'return module.exports; } });' },
  intro: { js: 'var module = { exports: {} }; var exports = module.exports;' },
})
