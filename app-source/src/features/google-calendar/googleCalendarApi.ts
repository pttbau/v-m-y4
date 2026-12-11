export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'
export const GOOGLE_CLIENT_ID =
  '734435520525-2np39cfqceeebgedbrvb2t0cqsbdg3mv.apps.googleusercontent.com'

const GIS_SCRIPT_ID = 'google-identity-services'
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client'
const CALENDAR_API = 'https://www.googleapis.com/calendar/v3'

export interface GoogleCalendar {
  id: string
  summary: string
  primary: boolean
  accessRole: string
  backgroundColor?: string | undefined
}

interface GoogleEventDate {
  date?: string | undefined
  dateTime?: string | undefined
  timeZone?: string | undefined
}

export interface GoogleCalendarEvent {
  id: string
  status?: string | undefined
  summary?: string | undefined
  location?: string | undefined
  updated?: string | undefined
  start?: GoogleEventDate | undefined
  end?: GoogleEventDate | undefined
}

export interface CalendarEventBatch {
  calendar: GoogleCalendar
  events: GoogleCalendarEvent[]
}

export class GoogleAccessExpiredError extends Error {
  constructor() {
    super('Phiên kết nối Google đã hết hạn. Vui lòng kết nối lại.')
  }
}

interface GoogleTokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}

interface GoogleTokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void
}

interface GoogleOauth2 {
  initTokenClient: (config: {
    client_id: string
    scope: string
    callback: (response: GoogleTokenResponse) => void
    error_callback?: (error: { type?: string }) => void
  }) => GoogleTokenClient
  revoke: (token: string, callback?: () => void) => void
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOauth2 } }
  }
}

let gisPromise: Promise<GoogleOauth2> | null = null

export function loadGoogleIdentityServices(): Promise<GoogleOauth2> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services chỉ khả dụng trong trình duyệt.'))
  }
  const existing = window.google?.accounts?.oauth2
  if (existing) return Promise.resolve(existing)
  if (gisPromise) return gisPromise

  gisPromise = new Promise<GoogleOauth2>((resolve, reject) => {
    const ready = () => {
      const oauth2 = window.google?.accounts?.oauth2
      if (oauth2) resolve(oauth2)
      else reject(new Error('Không thể khởi tạo Google Identity Services.'))
    }
    const current = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null
    if (current) {
      current.addEventListener('load', ready, { once: true })
      current.addEventListener('error', () => reject(new Error('Không tải được Google Identity Services.')), {
        once: true,
      })
      return
    }
    const script = document.createElement('script')
    script.id = GIS_SCRIPT_ID
    script.src = GIS_SCRIPT_URL
    script.async = true
    script.defer = true
    script.onload = ready
    script.onerror = () => reject(new Error('Không tải được Google Identity Services.'))
    document.head.appendChild(script)
  }).catch((error) => {
    gisPromise = null
    throw error
  })
  return gisPromise
}

async function googleFetch<T>(token: string, url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (response.status === 401) throw new GoogleAccessExpiredError()
  if (!response.ok) {
    let detail = ''
    try {
      const payload = (await response.json()) as { error?: { message?: string } }
      detail = payload.error?.message ?? ''
    } catch {
      // Google may return an empty/non-JSON response; keep the user-facing fallback below.
    }
    throw new Error(detail || `Google Calendar trả về lỗi ${response.status}.`)
  }
  return response.json() as Promise<T>
}

export async function requestGoogleAccessToken(): Promise<{ token: string; expiresIn: number }> {
  const oauth2 = await loadGoogleIdentityServices()
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: GOOGLE_CALENDAR_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || 'Google không cấp quyền truy cập Calendar.'))
          return
        }
        resolve({ token: response.access_token, expiresIn: response.expires_in ?? 3600 })
      },
      error_callback: (error) => {
        reject(
          new Error(
            error.type === 'popup_closed'
              ? 'Cửa sổ đăng nhập Google đã được đóng.'
              : 'Không thể mở cửa sổ đăng nhập Google.',
          ),
        )
      },
    })
    client.requestAccessToken()
  })
}

export async function revokeGoogleAccessToken(token: string): Promise<void> {
  const oauth2 = await loadGoogleIdentityServices()
  await new Promise<void>((resolve) => oauth2.revoke(token, resolve))
}

export async function listGoogleCalendars(token: string): Promise<GoogleCalendar[]> {
  const calendars: GoogleCalendar[] = []
  let pageToken = ''
  do {
    const query = new URLSearchParams({ maxResults: '250', minAccessRole: 'reader' })
    if (pageToken) query.set('pageToken', pageToken)
    const payload = await googleFetch<{
      items?: Array<{
        id?: string
        summary?: string
        primary?: boolean
        accessRole?: string
        backgroundColor?: string
      }>
      nextPageToken?: string
    }>(token, `${CALENDAR_API}/users/me/calendarList?${query}`)
    for (const item of payload.items ?? []) {
      if (!item.id) continue
      calendars.push({
        id: item.id,
        summary: item.summary || 'Lịch không tên',
        primary: item.primary === true,
        accessRole: item.accessRole || 'reader',
        backgroundColor: item.backgroundColor,
      })
    }
    pageToken = payload.nextPageToken ?? ''
  } while (pageToken)
  return calendars.sort((a, b) => Number(b.primary) - Number(a.primary) || a.summary.localeCompare(b.summary, 'vi'))
}

const rangeBoundary = (date: string, nextDay = false) => {
  const value = new Date(`${date}T00:00:00+07:00`)
  if (nextDay) value.setUTCDate(value.getUTCDate() + 1)
  return value.toISOString()
}

export async function listGoogleEvents(
  token: string,
  calendars: GoogleCalendar[],
  from: string,
  to: string,
): Promise<CalendarEventBatch[]> {
  return Promise.all(
    calendars.map(async (calendar) => {
      const events: GoogleCalendarEvent[] = []
      let pageToken = ''
      do {
        const query = new URLSearchParams({
          timeMin: rangeBoundary(from),
          timeMax: rangeBoundary(to, true),
          singleEvents: 'true',
          showDeleted: 'true',
          maxResults: '2500',
          timeZone: 'Asia/Ho_Chi_Minh',
        })
        if (pageToken) query.set('pageToken', pageToken)
        const payload = await googleFetch<{
          items?: GoogleCalendarEvent[]
          nextPageToken?: string
        }>(token, `${CALENDAR_API}/calendars/${encodeURIComponent(calendar.id)}/events?${query}`)
        events.push(...(payload.items ?? []).filter((event) => Boolean(event.id)))
        pageToken = payload.nextPageToken ?? ''
      } while (pageToken)
      return { calendar, events }
    }),
  )
}
