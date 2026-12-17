import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { cloudClient } from '@/lib/cloudClient'
import { createCloudTransport } from '@/lib/cloudTransport'
import { AccountSyncCoordinator, type AccountSyncResult } from '@/lib/accountSyncCoordinator'
import { accountStorageKey, FINANCE_DIRTY_EVENT, setFinanceAccount, setFinanceWritable } from '@/lib/financeStorage'
import { createAppBackup } from '@/lib/appBackup'
import { emptyWallet } from '@/features/wallet/walletLogic'
import { SHIFT_CHANGED_EVENT } from '@/features/shifts/shiftStorage'
import { WALLET_CHANGED_EVENT } from '@/features/wallet/walletStorage'

interface AccountContext {
  user: User | null; status: string; error: string | null; blocked: boolean; needsChoice: boolean
  login: () => Promise<void>; logout: () => Promise<void>; choose: (importLocal: boolean) => Promise<void>; retry: () => Promise<void>
}
const Context = createContext<AccountContext | null>(null)
const notify = () => { window.dispatchEvent(new Event(SHIFT_CHANGED_EVENT)); window.dispatchEvent(new Event(WALLET_CHANGED_EVENT)) }
const labels: Record<string, string> = { 'validation-error': 'Dữ liệu bị server từ chối (PT422). Bản chờ lưu vẫn được giữ; đã dừng gửi lại tự động.', ready: 'Đã lưu trên đám mây', pending: 'Có thay đổi đang chờ lưu', saving: 'Đang lưu lên đám mây…', conflict: 'Xung đột: thiết bị khác có dữ liệu mới. Đã dừng tự lưu.', error: 'Chưa lưu được lên đám mây' }

export function CloudAccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState('Đang kiểm tra phiên đăng nhập…')
  const [error, setError] = useState<string | null>(null)
  const [blocked, setBlocked] = useState(true)
  const [needsChoice, setNeedsChoice] = useState(false)
  const [choiceDone, setChoiceDone] = useState(false)
  const [accountEpoch, setAccountEpoch] = useState(0)
  const engine = useRef<AccountSyncCoordinator | null>(null)
  const currentUser = useRef<string | null>(null)
  const operation = useRef(0)
  const selected = useRef(false)
  const cloudUnavailable = useRef(false)
  const [legacyAvailable, setLegacyAvailable] = useState(false)

  useEffect(() => {
    let alive = true
    const activate = async (nextUser: User | null) => {
      const token = ++operation.current
      cloudUnavailable.current = false
      setBlocked(true); setNeedsChoice(false); setChoiceDone(false); selected.current = false
      setError(null); setStatus('Đang tải dữ liệu tài khoản…')
      engine.current?.cancel(); engine.current = null
      currentUser.current = nextUser?.id ?? null
      setFinanceAccount(nextUser?.id ?? null, false)
      setUser(nextUser); setAccountEpoch(value => value + 1)
      if (!nextUser) {
        setFinanceAccount(null, true); notify()
        setStatus('Chưa đăng nhập — dữ liệu chỉ lưu trên trình duyệt'); setBlocked(false)
        return
      }
      try {
        if (!navigator.locks?.request) throw new Error('Trình duyệt cần hỗ trợ Web Locks để đồng bộ tài khoản an toàn. Hãy dùng Chrome/Edge mới.')
        const sync = new AccountSyncCoordinator(localStorage, createCloudTransport(cloudClient), nextUser.id)
        engine.current = sync
        const result = await sync.open()
        if (!alive || token !== operation.current) return
        const payload = result.payload
        const syncStatus = result.status
        const hasLocal = localStorage.getItem('vi-may-shifts') !== null || localStorage.getItem('vi-may-wallet') !== null
        setLegacyAvailable(hasLocal)
        // Explicit selection also prevents anonymous data being silently assigned to an account.
        setNeedsChoice(syncStatus !== 'conflict' && (!payload || (hasLocal && localStorage.getItem(accountStorageKey(nextUser.id, 'onboarded')) !== 'yes')))
        selected.current = !!payload && (!hasLocal || localStorage.getItem(accountStorageKey(nextUser.id, 'onboarded')) === 'yes')
        setChoiceDone(selected.current)
        setBlocked(!selected.current || syncStatus === 'conflict')
        setFinanceWritable(selected.current && syncStatus !== 'conflict')
        cloudUnavailable.current = !!result.error
        setStatus(result.error ? 'Đang dùng bản trên máy — chưa xác minh dữ liệu đám mây' : syncStatus === 'ready' && !payload ? 'Tài khoản mới — chưa có dữ liệu đám mây' : labels[syncStatus] ?? 'Tài khoản sẵn sàng'); setError(result.error); notify()
      } catch (issue) {
        if (alive && token === operation.current) { setError(issue instanceof Error ? issue.message : 'Không tải được tài khoản.'); setStatus('Không tải được dữ liệu — đã khóa chỉnh sửa'); setBlocked(true) }
      }
    }
    const { data: { subscription } } = cloudClient.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        if (event !== 'INITIAL_SESSION' && currentUser.current === (session?.user.id ?? null)) return
        // Never await Supabase calls inside its auth callback.
        setTimeout(() => { if (alive) void activate(session?.user ?? null) }, 0)
      }
    })
    return () => { alive = false; operation.current++; subscription.unsubscribe(); engine.current?.cancel(); setFinanceAccount(null, true) }
  }, [])

  const showResult = (result: AccountSyncResult) => {
    setStatus(labels[result.status] ?? 'Tài khoản sẵn sàng'); setError(result.error)
    const locked = result.status === 'conflict'
    setBlocked(locked); setFinanceWritable(!locked); notify()
  }
  const retry = async () => {
    const sync = engine.current, epoch = operation.current
    if (!sync || !selected.current) return
    try {
      if (cloudUnavailable.current) {
        const refreshed = await sync.open()
        if (epoch !== operation.current) return
        cloudUnavailable.current = refreshed.status === 'error'
        if (cloudUnavailable.current || refreshed.status === 'conflict') { showResult(refreshed); return }
      }
      setStatus('Đang lưu lên đám mây…')
      const result = await sync.flush()
      if (epoch === operation.current) showResult(result)
    } catch (issue) { if (epoch === operation.current) { setError(issue instanceof Error ? issue.message : 'Lưu thất bại.'); setStatus('Chưa lưu được — dữ liệu vẫn còn trên máy') } }
  }
  useEffect(() => {
    if (!user || !choiceDone) return
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => { clearTimeout(timer); timer = setTimeout(() => { void retry() }, 1000) }
    const storageChanged = (event: StorageEvent) => { if (event.key?.includes(encodeURIComponent(user.id))) schedule() }
    window.addEventListener('storage', storageChanged)
    window.addEventListener(FINANCE_DIRTY_EVENT, schedule); window.addEventListener('online', schedule)
    const interval = setInterval(schedule, 30000)
    schedule()
    return () => { clearTimeout(timer); clearInterval(interval); window.removeEventListener('storage', storageChanged); window.removeEventListener(FINANCE_DIRTY_EVENT, schedule); window.removeEventListener('online', schedule) }
  }, [user?.id, choiceDone])

  const choose = async (importLocal: boolean) => {
    const id = currentUser.current, sync = engine.current, epoch = operation.current
    if (!id || !sync) return
    try {
      let payload: string | null = null
      if (importLocal) payload = await createAppBackup(localStorage)
      else if (localStorage.getItem(accountStorageKey(id, 'vi-may-shifts')) === null) payload = JSON.stringify({ app: 'vi-may', version: 2, createdAt: new Date().toISOString(), shifts: [], wallet: emptyWallet(), deletedShiftIds: [] })
      if (epoch !== operation.current) return
      await sync.choose(payload)
      if (epoch !== operation.current) return
      selected.current = true; setChoiceDone(true); setNeedsChoice(false); setBlocked(false); setFinanceWritable(true); notify()
      setStatus('Đang chờ lưu dữ liệu đã chọn…'); void retry()
    } catch (issue) { if (epoch !== operation.current) return; setError(issue instanceof Error ? issue.message : 'Không chuyển được dữ liệu.'); setBlocked(true) }
  }
  const login = async () => {
    setError(null)
    try {
      const result = await cloudClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/` } })
      if (result.error) throw result.error
    } catch (issue) { setError(issue instanceof Error ? issue.message : 'Không mở được Google đăng nhập.') }
  }
  const logout = async () => {
    setBlocked(true); setFinanceWritable(false)
    const { error: issue } = await cloudClient.auth.signOut({ scope: 'local' })
    if (issue) { setError(issue.message); setBlocked(true) }
  }
  return <Context.Provider value={{ user, status, error, blocked, needsChoice, login, logout, choose, retry }}>
    {blocked && <section className="m-4 rounded-2xl border border-ink/10 bg-cream p-5" aria-label="Trạng thái tài khoản">
      <h2 className="font-semibold">Tài khoản Ví Mây</h2><p>{status}</p>{error && <p role="alert">{error}</p>}
      {needsChoice && <div className="mt-3 flex flex-wrap gap-3">
        <button className="rounded-xl border p-3" onClick={() => void choose(false)}>Dùng dữ liệu tài khoản / bắt đầu trống</button>
        {legacyAvailable && <button className="rounded-xl border p-3" onClick={() => { if (window.confirm('Thay dữ liệu tài khoản bằng dữ liệu trình duyệt này? Dữ liệu cloud hiện có sẽ được thay thế sau khi lưu. Bản local gốc được giữ lại.')) void choose(true) }}>Chuyển dữ liệu trên máy vào tài khoản</button>}
      </div>}
      {user && <button className="mt-3 rounded-xl border p-3" onClick={() => void logout()}>Đăng xuất, dùng bản trên máy</button>}
    </section>}
    {!blocked && <div key={accountEpoch}>{children}</div>}
  </Context.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export function useCloudAccount() { const value = useContext(Context); if (!value) throw new Error('Thiếu CloudAccountProvider'); return value }
