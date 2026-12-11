// Dedicated local staging preview. Never loads .env or falls back to Production.
import { defineConfig } from '@lovable.dev/vite-tanstack-config'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const url = 'https://dpmhsfctqkllyplrdiad.supabase.co'
const file = fileURLToPath(new URL('./staging-public-config.local', import.meta.url))
let key: string
try { key = readFileSync(file, 'utf8').trim() }
catch { throw new Error('Staging chưa có cấu hình public: tự lưu publishable key vào staging-public-config.local trên máy, không gửi vào chat.') }
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
  throw new Error('Chỉ chấp nhận publishable key staging dạng sb_publishable_. Không dùng secret/service-role/JWT hoặc URL khác.')
}
export default defineConfig({
  envDefine: false,
  tanstackStart: { server: { entry: 'server' } },
  vite: {
    envDir: false,
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(key),
    },
    server: { host: '127.0.0.1', port: 5180, strictPort: true },
    plugins: [{
      name: 'staging-preview-label',
      transformIndexHtml(html) {
        return html.replace('<head>', '<head><meta name="robots" content="noindex,nofollow">')
      },
    }],
  },
})
