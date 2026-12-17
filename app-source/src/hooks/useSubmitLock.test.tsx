import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useSubmitLock } from './useSubmitLock'

describe('useSubmitLock', () => {
  it('runs one successful operation at most once for repeated immediate submits', () => {
    const operation = vi.fn(() => null)
    const hook = renderHook(() => useSubmitLock())

    act(() => {
      for (let index = 0; index < 10; index += 1) {
        void hook.result.current.run(operation)
      }
    })

    expect(operation).toHaveBeenCalledOnce()
    expect(hook.result.current.submitting).toBe(true)
  })

  it('releases the lock after a returned error so retry can succeed', async () => {
    const operation = vi.fn()
      .mockReturnValueOnce('Không lưu được.')
      .mockReturnValueOnce(null)
    const hook = renderHook(() => useSubmitLock())

    await act(async () => {
      await expect(hook.result.current.run(operation)).resolves.toEqual({
        started: true,
        error: 'Không lưu được.',
      })
    })
    expect(hook.result.current.submitting).toBe(false)

    await act(async () => {
      await expect(hook.result.current.run(operation)).resolves.toEqual({
        started: true,
        error: null,
      })
    })
    expect(operation).toHaveBeenCalledTimes(2)
  })

  it('releases the lock after an exception', async () => {
    const operation = vi.fn()
      .mockImplementationOnce(() => { throw new Error('write failed') })
      .mockReturnValueOnce(null)
    const hook = renderHook(() => useSubmitLock())

    await act(async () => {
      await expect(hook.result.current.run(operation)).rejects.toThrow('write failed')
    })
    await act(async () => { await hook.result.current.run(operation) })

    expect(operation).toHaveBeenCalledTimes(2)
  })

  it('starts unlocked again when a form is reopened as a new mount', async () => {
    const operation = vi.fn(() => null)
    const first = renderHook(() => useSubmitLock())
    await act(async () => { await first.result.current.run(operation) })
    first.unmount()

    const second = renderHook(() => useSubmitLock())
    await act(async () => { await second.result.current.run(operation) })
    expect(operation).toHaveBeenCalledTimes(2)
  })
})
