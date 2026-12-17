import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const auth = vi.hoisted(() => ({ callback: null as null | ((event: string, session: unknown) => void), signInWithOAuth: vi.fn(), signOut: vi.fn() }))
vi.mock('@/lib/cloudClient', () => ({ cloudClient: { auth: {
  onAuthStateChange: (callback: typeof auth.callback) => { auth.callback = callback; return { data: { subscription: { unsubscribe() {} } } } },
  signInWithOAuth: auth.signInWithOAuth, signOut: auth.signOut,
} } }))
import { CloudAccountProvider } from './CloudAccountProvider'
import CloudAccountSettings from './CloudAccountSettings'
import { setFinanceAccount } from '@/lib/financeStorage'
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); setFinanceAccount(null, true) })
afterEach(() => { cleanup(); setFinanceAccount(null, true) })
it('renders real sign-in action for anonymous users and uses current origin callback', async () => {
  auth.signInWithOAuth.mockResolvedValue({ error: null })
  render(<CloudAccountProvider><CloudAccountSettings /></CloudAccountProvider>)
  act(() => auth.callback?.('INITIAL_SESSION', null))
  const button = await screen.findByRole('button', { name: 'Đăng nhập Google để lưu dữ liệu' })
  fireEvent.click(button)
  expect(auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: `${location.origin}/` } })
})
it('shows actual auth errors instead of claiming a signed-in account', async () => {
  auth.signInWithOAuth.mockResolvedValue({ error: new Error('Provider not enabled') })
  render(<CloudAccountProvider><CloudAccountSettings /></CloudAccountProvider>)
  act(() => auth.callback?.('INITIAL_SESSION', null))
  fireEvent.click(await screen.findByRole('button', { name: 'Đăng nhập Google để lưu dữ liệu' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Provider not enabled')
})
