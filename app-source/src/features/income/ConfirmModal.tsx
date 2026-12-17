import { useState, type FormEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Tint } from '@/lib/tints'
import Modal, { FormError } from '@/features/wallet/Modal'
import { dangerBtn, ghostBtn, primaryBtn } from '@/features/wallet/accountMeta'

interface Props {
  title: string
  icon: LucideIcon
  tint: Tint
  confirmLabel: string
  cancelLabel?: string
  submitting?: boolean
  submittingLabel?: string
  danger?: boolean
  children: ReactNode
  onClose: () => void
  onConfirm: () => string | null | Promise<string | null>
}

export default function ConfirmModal({
  title,
  icon,
  tint,
  confirmLabel,
  cancelLabel = 'Huỷ',
  submitting = false,
  submittingLabel = 'Đang xử lý…',
  danger = false,
  children,
  onClose,
  onConfirm,
}: Props) {
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const err = await onConfirm()
    if (err) return setError(err)
    onClose()
  }
  return (
    <Modal
      title={title} icon={icon} tint={tint} onClose={onClose} onSubmit={submit}
      footer={
        <>
          <button type="button" onClick={onClose} className={ghostBtn}>{cancelLabel}</button>
          <button type="submit" disabled={submitting} className={danger ? dangerBtn : primaryBtn}>
            {submitting ? submittingLabel : confirmLabel}
          </button>
        </>
      }
    >
      {children}
      <FormError message={error} />
    </Modal>
  )
}
