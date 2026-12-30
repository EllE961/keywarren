import { defineConfig } from 'vite'

export default defineConfig({
  build: { ssr: 'cli/main.ts', outDir: 'dist-cli', target: 'node22', rollupOptions: { output: { entryFileNames: 'keywarren.js' } } },
  ssr: { noExternal: true }, publicDir: false,
})
