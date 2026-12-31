/** Host build configuration. */
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    index: 'lib/types/index.js',
    'typert.host': 'lib/types/typert.host.js',
    'typert.remote-client': 'lib/types/typert.remote-client.js',
    'runtime/worker': 'lib/types/runtime/worker.js',
  },
  outDir: 'lib',
  format: ['esm'],
  platform: 'node',
  target: 'es2024',
  fixedExtension: false,
  dts: false,
  clean: false,
  deps: { neverBundle: [/^@deepseek-ai\//, 'react', 'react/jsx-runtime', 'react-dom', 'zod'] },
})
