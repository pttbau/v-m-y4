// Staging-only static artifact. Do not deploy over vimay.netlify.app.
import { defineConfig } from '@lovable.dev/vite-tanstack-config'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const key = readFileSync(fileURLToPath(new URL('./staging-public-config.local', import.meta.url)), 'utf8').trim()
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error('Cần publishable config staging hợp lệ; không dùng secret.')
export default defineConfig({
  envDefine: false,
  tanstackStart: {
    server: { entry: 'server' },
    spa: { enabled: true, maskPath: '/', prerender: { outputPath: '/index.html' } },
  },
  vite: {
    envDir: false,
    define: {
      'import.meta.env.VITE_SUPABASE_PROJECT_ID': JSON.stringify('dpmhsfctqkllyplrdiad'),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://dpmhsfctqkllyplrdiad.supabase.co'),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(key),
    },
    plugins: [{ name: 'staging-noindex', transformIndexHtml: html => html.replace('<head>', '<head><meta name="robots" content="noindex,nofollow">') }],
  },
})
