import { defineConfig } from '@lovable.dev/vite-tanstack-config'

const supabaseUrl = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !publishableKey) {
  throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in Netlify environment variables.')
}

if (!supabaseUrl.startsWith('https://') || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
  throw new Error('Netlify build requires an HTTPS Supabase URL and a publishable key (not a secret key).')
}

export default defineConfig({
  envDefine: false,
  nitro: { preset: 'netlify' },
  tanstackStart: { server: { entry: 'server' } },
  vite: {
    envDir: false,
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(publishableKey),
    },
  },
})
