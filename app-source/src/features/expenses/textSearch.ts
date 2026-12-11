/** Bỏ dấu tiếng Việt để tìm "an trua" vẫn ra "Ăn trưa". */
export const normalizeText = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim()
