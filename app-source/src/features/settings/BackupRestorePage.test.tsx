import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import BackupRestorePage from './BackupRestorePage'

vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }))
afterEach(cleanup)

it('provides a named, focusable backup file input with a visible-focus style hook and accepts a selection', async () => {
  render(<BackupRestorePage />)
  const input = screen.getByLabelText('Chọn file sao lưu') as HTMLInputElement
  expect(input).toHaveAttribute('type', 'file')
  expect(input).toHaveAttribute('accept', 'application/json,.json')
  expect(input).toHaveClass('sr-only')
  expect(input).not.toHaveClass('hidden')
  expect(input).not.toHaveAttribute('hidden')
  expect(input).not.toBeDisabled()
  expect(input.tabIndex).toBe(0)
  input.focus()
  expect(input).toHaveFocus()
  // Unit assertion only. Actual outline rendering is checked separately in a browser.
  expect(input.closest('label')).toHaveClass(
    'rounded-xl', 'focus-within:outline-2', 'focus-within:outline-solid',
    'focus-within:outline-offset-4', 'focus-within:outline-sage-dark',
  )
  // No synthetic keyboard event is treated as proof of native Tab or OS picker activation.
  // A harmless wrong extension proves the real selection handler runs, without restoring data.
  fireEvent.change(input, { target: { files: [new File(['synthetic'], 'fixture.txt', { type: 'text/plain' })] } })
  expect((await screen.findAllByRole('alert')).some(alert => alert.textContent?.includes('Vui lòng chọn file JSON được tạo bởi Ví Mây.'))).toBe(true)
})
