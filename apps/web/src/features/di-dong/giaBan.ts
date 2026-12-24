// [2026-12-24 01:15 PM kiennt] NT-HT-007 — GĐ3: Giá bán trên điện thoại — chọn bảng giá của shop, dòng theo đơn vị, thân lệnh ghi giá như DM14 (đóng góp)
/**
 * ============================================================================================================================
 * GIÁ BÁN TRÊN ĐIỆN THOẠI — luật (hàm thuần)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Bảng giá: GET /api/v1/catalog/price-lists (không lọc theo người) ⇒ mặc định chọn bảng đang dùng có chi nhánh đang làm,
 * không có thì bảng giá công ty. Bảng tự động (isAuto) chỉ xem. Dòng: GET …/:code/rows (mỗi mã × đơn vị một dòng).
 * Ghi: PUT …/:code/prices { rows: [{ sku, unit, price, expected }], source: 'sua-gia' } — `expected` là giá lúc mở, máy chủ
 * từ chối nếu người khác đã sửa trong lúc đó (như DM14). Ghi là áp ngay, không có ngày hiệu lực, không qua duyệt.
 * ============================================================================================================================
 */

export interface BangGia { code: string; name: string; isCompany: boolean; isAuto: boolean; isActive: boolean; branchCodes: string[]; pricedRows?: number }
export interface DongGia { sku: string; name: string; unit: string; ratio: number; isDefault: boolean; price: number | null; companyPrice?: number | null; isActive?: boolean; noSale?: boolean }

/** Bảng giá mặc định cho shop: bảng đang dùng gắn chi nhánh `cn` (không tự động trước), không có thì bảng công ty. */
export function bangCuaShop(ds: readonly BangGia[], cn: string): BangGia | null {
  const dung = ds.filter((b) => b.isActive);
  const cuaCn = dung.filter((b) => b.branchCodes.includes(cn)).sort((a, b) => Number(a.isAuto) - Number(b.isAuto));
  return cuaCn[0] ?? dung.find((b) => b.isCompany) ?? null;
}

/** Một dòng mỗi mã: đơn vị chính (isDefault), không có thì dòng đầu; bỏ mã ngừng dùng / không bán. */
export function dongTheoMa(rows: readonly DongGia[]): DongGia[] {
  const m = new Map<string, DongGia>();
  for (const r of rows) {
    if (r.isActive === false || r.noSale) continue;
    const cu = m.get(r.sku);
    if (!cu || (!cu.isDefault && r.isDefault)) m.set(r.sku, r);
  }
  return [...m.values()];
}

const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Lọc theo mã (khớp đầu / đúng) hoặc tên (không dấu, chứa). Rỗng ⇒ tất cả. */
export function locDongGia(rows: readonly DongGia[], q: string): DongGia[] {
  const s = boDau(q.trim());
  if (!s) return [...rows];
  return rows.filter((r) => boDau(r.sku).startsWith(s) || boDau(r.name).includes(s));
}

/** Các đơn vị của một mã (đơn vị chính trước). */
export function donViCuaMa(rows: readonly DongGia[], sku: string): DongGia[] {
  return rows.filter((r) => r.sku === sku).sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.ratio - b.ratio);
}

/** Giá gõ trên điện thoại → số đồng: bỏ dấu chấm / phẩy / khoảng trắng phân nghìn. Rỗng / sai / âm ⇒ null. */
export function docGia(s: string): number | null {
  const sach = s.replace(/[\s.,_]/g, '');
  if (!/^\d+$/.test(sach)) return null;
  const n = Number(sach);
  return Number.isSafeInteger(n) ? n : null;
}

/** Thân lệnh ghi một ô giá — kèm giá lúc mở (expected) để máy chủ chặn ghi đè. */
export function thanGhiGia(r: Pick<DongGia, 'sku' | 'unit' | 'price'>, giaMoi: number) {
  return { rows: [{ sku: r.sku, unit: r.unit, price: giaMoi, expected: r.price ?? null }], source: 'sua-gia' as const };
}
