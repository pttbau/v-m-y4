import { useCallback, useRef, useState } from 'react'

export interface SubmitResult {
  started: boolean
  error: string | null
}

/**
 * Khóa đồng bộ trước khi gọi thao tác ghi. Thành công giữ khóa tới khi form
 * unmount; lỗi trả về hoặc exception mở khóa để người dùng thử lại.
 */
export function useSubmitLock() {
  const locked = useRef(false)
  const [submitting, setSubmitting] = useState(false)

  const run = useCallback(async (
    operation: () => string | null | Promise<string | null>,
  ): Promise<SubmitResult> => {
    if (locked.current) return { started: false, error: null }
    locked.current = true
    setSubmitting(true)
    try {
      const error = await operation()
      if (error) {
        locked.current = false
        setSubmitting(false)
      }
      return { started: true, error }
    } catch (error) {
      locked.current = false
      setSubmitting(false)
      throw error
    }
  }, [])

  return { submitting, run }
}
