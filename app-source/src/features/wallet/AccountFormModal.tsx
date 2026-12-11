import { useState, type FormEvent } from 'react'
import { Check, Info, Pencil, Plus } from 'lucide-react'
import type { Tint } from '@/lib/tints'
import { TINTS } from '@/lib/tints'
import Modal, { FormError } from './Modal'
import { ACCOUNT_TYPES, COLOR_OPTIONS, SWATCH, ghostBtn, inputClass, primaryBtn } from './accountMeta'
import { formatMoney, formatMoneyInput, MAX_NAME_LENGTH, parseMoney } from './walletLogic'
import type { AccountInput, WalletAccount, WalletAccountType } from './types'
import { useSubmitLock } from '@/hooks/useSubmitLock'

interface Props {
  /** null = tạo mới */
  account: WalletAccount | null
  currentBalance: number
  onClose: () => void
  onSubmit: (input: AccountInput) => Promise<string | null>
}

export default function AccountFormModal({ account, currentBalance, onClose, onSubmit }: Props) {
  const editing = account !== null
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<WalletAccountType | ''>(account?.type ?? '')
  const [color, setColor] = useState<Tint>(account?.color ?? 'sage')
  const [colorTouched, setColorTouched] = useState(editing)
  const [balance, setBalance] = useState('')
  const [note, setNote] = useState(account?.note ?? '')
  const [error, setError] = useState<string | null>(null)
  const { submitting, run } = useSubmitLock()

  const pickType = (t: WalletAccountType) => {
    setType(t)
    if (!colorTouched) setColor(ACCOUNT_TYPES.find((x) => x.value === t)?.color ?? 'sage')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const result = await run(() => onSubmit({ name, type, color, note, balance: parseMoney(balance) }))
    if (!result.started) return
    if (result.error) return setError(result.error)
    onClose()
  }

  return (
    <Modal
      title={editing ? 'Chỉnh sửa tài khoản' : 'Thêm tài khoản'}
      icon={editing ? Pencil : Plus}
      tint="sage"
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>Huỷ</button>
          <button type="submit" disabled={submitting} className={primaryBtn}>
            {submitting ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Thêm tài khoản'}
          </button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1 block font-medium">Tên tài khoản <span className="text-blush-dark">*</span></span>
        <input
          type="text" value={name} maxLength={MAX_NAME_LENGTH} autoFocus
          placeholder="VD: Vietcombank, Ví MoMo, Tiền mặt trong ví"
          onChange={(e) => setName(e.target.value)} className={inputClass}
        />
      </label>

      <fieldset>
        <legend className="mb-1 block font-medium">Loại tài khoản <span className="text-blush-dark">*</span></legend>
        <div className="grid grid-cols-2 gap-2">
          {ACCOUNT_TYPES.map(({ value, label, icon: Icon, color: c }) => {
            const active = type === value
            return (
              <button
                key={value} type="button" onClick={() => pickType(value)} aria-pressed={active}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  active ? 'border-sage-dark bg-sage/20 ring-2 ring-sage/40' : 'border-ink/10 bg-white hover:bg-lavender/30'
                }`}
              >
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${TINTS[c].icon}`}><Icon className="h-3.5 w-3.5" /></span>
                <span className="text-xs font-medium leading-tight">{label}</span>
              </button>
            )
          })}
        </div>
      </fieldset>

      {editing ? (
        <div className="flex gap-2 rounded-xl bg-sky/40 px-3 py-2 text-xs text-sky-dark">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Số dư hiện tại <b>{formatMoney(currentBalance)}</b> giữ nguyên khi sửa thông tin. Muốn thay đổi số dư,
            hãy dùng “Điều chỉnh số dư”.
          </span>
        </div>
      ) : (
        <label className="block">
          <span className="mb-1 block font-medium">Số dư ban đầu (VND)</span>
          <input
            type="text" inputMode="numeric" placeholder="0" value={balance}
            onChange={(e) => setBalance(formatMoneyInput(e.target.value))} className={inputClass}
          />
          <span className="mt-1 block text-xs text-ink-soft">Có thể để 0đ.</span>
        </label>
      )}

      <fieldset>
        <legend className="mb-1 block font-medium">Màu đại diện</legend>
        <div className="flex gap-2">
          {COLOR_OPTIONS.map(({ value, label }) => (
            <button
              key={value} type="button" aria-label={label} aria-pressed={color === value} title={label}
              onClick={() => { setColor(value); setColorTouched(true) }}
              className={`grid h-8 w-8 place-items-center rounded-full ${SWATCH[value]} transition ${
                color === value ? 'ring-2 ring-ink/40 ring-offset-2 ring-offset-cream' : 'hover:scale-110'
              }`}
            >
              {color === value && <Check className="h-4 w-4 text-cream" />}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1 block font-medium">Ghi chú (không bắt buộc)</span>
        <input type="text" value={note} maxLength={120} placeholder="VD: Tài khoản nhận lương" onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </label>

      <FormError message={error} />
    </Modal>
  )
}
