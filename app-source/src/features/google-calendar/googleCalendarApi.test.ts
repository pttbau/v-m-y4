import { afterEach, describe, expect, it, vi } from 'vitest'
import { GoogleAccessExpiredError, listGoogleCalendars } from './googleCalendarApi'

afterEach(() => vi.unstubAllGlobals())

describe('listGoogleCalendars HTTP contract used by Đồng bộ ngay', () => {
  it('reads every page from the real Calendar list endpoint with the supplied token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ items: [{ id: 'one', summary: 'A' }], nextPageToken: 'page-2' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ items: [{ id: 'two', summary: 'B', primary: true }] }) })
    vi.stubGlobal('fetch', fetchMock)
    const result = await listGoogleCalendars('test-only-token')
    expect(result.map((item) => item.id)).toEqual(['two', 'one'])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [url, options] = fetchMock.mock.calls[0]!
    expect(new URL(url).pathname).toBe('/calendar/v3/users/me/calendarList')
    expect(options.headers.Authorization).toBe('Bearer test-only-token')
    expect(new URL(fetchMock.mock.calls[1]![0]).searchParams.get('pageToken')).toBe('page-2')
  })

  it('preserves the actual Google error instead of reporting success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: { message: 'Insufficient Permission' } }) }))
    await expect(listGoogleCalendars('test-only-token')).rejects.toThrow('Insufficient Permission')
  })

  it('reports expired access only on an actual 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }))
    await expect(listGoogleCalendars('test-only-token')).rejects.toBeInstanceOf(GoogleAccessExpiredError)
  })
})
