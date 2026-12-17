// Local validation only: never load .env or point to a live backend.
import { defineConfig } from '@lovable.dev/vite-tanstack-config'
export default defineConfig({
  envDefine: false,
  tanstackStart: { server: { entry: 'server' } },
  vite: {
    envDir: false,
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://cloud-sync-test.invalid'),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_test_fixture_not_a_real_key'),
    },
    server: { host: '127.0.0.1', port: 5178 },
  },
})
