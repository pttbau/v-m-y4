export interface StorageReadResult<T> {
  data: T
  error: string | null
}

const messageOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : 'Lỗi không xác định.'

/**
 * Đọc JSON nhưng không bao giờ âm thầm coi dữ liệu hỏng là dữ liệu trống.
 * `fallback` chỉ được dùng khi khóa chưa tồn tại hoặc để giữ UI hoạt động trong lúc báo lỗi.
 */
export function readStoredJson<T>(
  storage: Storage,
  key: string,
  fallback: () => T,
  parse: (value: unknown) => T,
): StorageReadResult<T> {
  try {
    const raw = storage.getItem(key)
    if (raw === null) return { data: fallback(), error: null }
    return { data: parse(JSON.parse(raw)), error: null }
  } catch (error) {
    return {
      data: fallback(),
      error: `Không đọc được dữ liệu đã lưu. Dữ liệu gốc vẫn được giữ nguyên: ${messageOf(error)}`,
    }
  }
}

export function writeStoredJson(storage: Storage, key: string, value: unknown): string | null {
  try {
    storage.setItem(key, JSON.stringify(value))
    return null
  } catch (error) {
    return `Không ghi được dữ liệu vào bộ nhớ trình duyệt: ${messageOf(error)}`
  }
}
