import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { SHIFT_CHANGED_EVENT, readShifts } from '@/features/shifts/shiftStorage'
import { WALLET_CHANGED_EVENT, readWallet } from '@/features/wallet/walletStorage'

/** Cảnh báo toàn ứng dụng nếu dữ liệu bền vững không thể đọc được; không tự sửa hay ghi đè. */
export default function StorageWarning() {
  const [errors, setErrors] = useState<string[]>([])

  useEffect(() => {
    const check = () => {
      const next = [readShifts().error, readWallet().error].filter((error): error is string => Boolean(error))
      setErrors([...new Set(next)])
    }
    check()
    window.addEventListener('storage', check)
    window.addEventListener(SHIFT_CHANGED_EVENT, check)
    window.addEventListener(WALLET_CHANGED_EVENT, check)
    return () => {
      window.removeEventListener('storage', check)
      window.removeEventListener(SHIFT_CHANGED_EVENT, check)
      window.removeEventListener(WALLET_CHANGED_EVENT, check)
    }
  }, [])

  if (errors.length === 0) return null
  return (
    <div role="alert" className="mb-5 flex items-start gap-3 rounded-2xl border border-blush-dark/20 bg-blush/40 p-4 text-sm text-blush-dark">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p className="font-semibold">Ví Mây không thể đọc dữ liệu đã lưu</p>
        {errors.map((error) => <p key={error} className="mt-1">{error}</p>)}
        <p className="mt-1">Ứng dụng đã chặn thao tác ghi để không làm mất dữ liệu cũ.</p>
      </div>
    </div>
  )
}
