// Build preparation only. Never deploy automatically. Does not load .env.
import { defineConfig } from '@lovable.dev/vite-tanstack-config'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const file = fileURLToPath(new URL('./production-public-config.local', import.meta.url))
let config: { projectRef?: string; url?: string; publishableKey?: string }
try { config = JSON.parse(readFileSync(file, 'utf8')) }
catch { throw new Error('Thiếu/sai production-public-config.local: cần cấu hình public đã xác minh, không dùng staging hoặc secret.') }
if (config.projectRef !== 'tlqbvckkwfecxonofbot' || !config.url || !config.publishableKey || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey)) throw new Error('Cấu hình public Production chưa hợp lệ; dừng build.')
// Both origins appeared in prior Production history. Operator must confirm the active gateway/key pair.
const allowed = ['https://tlqbvckkwfecxonofbot.supabase.co', 'https://c--593d435a-20f3-4385-90f4-e847ea994671-prod.lovable.cloud']
if (!allowed.includes(config.url)) throw new Error('URL ngoài danh sách Production đã biết; không tự đổi backend.')
export default defineConfig({
  envDefine: false,
  tanstackStart: { server: { entry: 'server' }, spa: { enabled: true, maskPath: '/', prerender: { outputPath: '/index.html' } } },
  vite: {
    envDir: false,
    define: {
      'import.meta.env.VITE_SUPABASE_PROJECT_ID': JSON.stringify(config.projectRef),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(config.url),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(config.publishableKey),
    },
  },
})
