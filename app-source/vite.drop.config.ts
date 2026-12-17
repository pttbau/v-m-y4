// Static Netlify Drop build. Never loads .env. Supply verified PUBLIC backend settings locally.
import { defineConfig } from '@lovable.dev/vite-tanstack-config'
const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key || !/^https:\/\/[^/]+\/?$/.test(url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
  throw new Error('Set verified VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Never use a secret/service-role key.')
}
export default defineConfig({
  envDefine: false,
  // Match the known-working local fetch-bundle layout rather than CI auto-detection.
  nitro: { preset: 'cloudflare-module', output: { dir: '.output', serverDir: '.output/server', publicDir: '.output/public' } },
  tanstackStart: { server: { entry: 'server' }, spa: { enabled: true, maskPath: '/', prerender: { outputPath: '/index.html' } } },
  vite: {
    envDir: false,
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(key),
    },
  },
})
