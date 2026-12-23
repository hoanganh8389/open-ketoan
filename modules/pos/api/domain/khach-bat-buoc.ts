/**
 * Thông tin khách bắt buộc theo chương trình (BH18, phiếu NT-BH-133) — hàm thuần, không đọc CSDL.
 * Chương trình khai `requireCustomer` (các trường: phone, name, address, taxCode, email, birthday). Đơn được áp chương trình đó mà khách
 * thiếu trường nào (hoặc là Khách lẻ) thì máy bán chặn thanh toán; module pos kiểm lại khi nhận đơn có mạng.
 * Máy chủ không có ngày sinh của khách trên đơn — `birthday` chỉ máy bán kiểm (theo hồ sơ khách đã tải).
 */
// [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: trường khách bắt buộc của chương trình — kiểm khi nhận đơn (đóng góp)

export const KHACH_FIELDS = ['phone', 'name', 'address', 'taxCode', 'email', 'birthday'] as const;
export type KhachField = (typeof KHACH_FIELDS)[number];
export const KHACH_FIELD_LABEL: Record<KhachField, string> = {
  phone: 'SĐT', name: 'Tên khách', address: 'Địa chỉ', taxCode: 'MST', email: 'Email', birthday: 'Ngày sinh',
};
/** Trường máy chủ kiểm được từ đơn (ngày sinh không đi cùng đơn). */
const SERVER_FIELDS: readonly KhachField[] = ['phone', 'name', 'address', 'taxCode', 'email'];

/** Trường bắt buộc của chương trình (bỏ trường lạ, bỏ trùng). */
export function khachBatBuocCua(params: unknown): KhachField[] {
  const v = params && typeof params === 'object' ? (params as { requireCustomer?: unknown }).requireCustomer : undefined;
  return Array.isArray(v) ? [...new Set(v.filter((x): x is KhachField => (KHACH_FIELDS as readonly string[]).includes(String(x))))] : [];
}

export type KhachTrenDon = Partial<Record<KhachField, string | null | undefined>> | null;
export type KhachThieu = { key: string; missing: KhachField[] };

/**
 * Chương trình trên đơn còn thiếu trường khách nào. `khach` null = Khách lẻ (thiếu mọi trường bắt buộc).
 * `onlyServer` = bỏ ngày sinh (máy chủ không có trên đơn).
 */
export function khachThieu(batBuoc: ReadonlyMap<string, readonly KhachField[]>, keys: readonly string[], khach: KhachTrenDon, onlyServer = false): KhachThieu[] {
  const out: KhachThieu[] = [];
  for (const key of [...new Set(keys)].sort()) {
    const req = (batBuoc.get(key) ?? []).filter((f) => !onlyServer || SERVER_FIELDS.includes(f));
    const missing = req.filter((f) => !String(khach?.[f] ?? '').trim());
    if (missing.length) out.push({ key, missing });
  }
  return out;
}

export function khachThieuMessage(items: readonly KhachThieu[]): string {
  return `Chương trình yêu cầu đủ thông tin khách: ${items.map((x) => `${x.key} cần ${x.missing.map((f) => KHACH_FIELD_LABEL[f]).join(', ')}`).join('; ')} — chọn / bổ sung khách rồi thanh toán lại`;
}
