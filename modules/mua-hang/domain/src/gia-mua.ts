// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 10:35 PM Nguyễn Văn Thủy] R-REV — ĐVT lập phiếu theo "Mua mặc định" của mặt hàng; giá NCC chọn dòng còn hiệu lực ở ngày chứng từ, chồng ngày lấy "Hiệu lực từ" muộn nhất rồi dòng khai sau (commit 37b41bb, eca1200, đóng góp).
// [2026-10-31 04:53 PM Johnny Chu - Chu Hoàng Anh] R-REV — duyệt thay đổi của Nguyễn Văn Thủy (commit 37b41bb, eca1200), biên bản docs/audits/REVIEW-2026-10-31-THUY.md §7.
/**
 * MẶT HÀNG & GIÁ MUA CỦA NHÀ CUNG CẤP (bảng supplier_products) + ĐƠN VỊ TÍNH của mặt hàng (product_units):
 *   - ĐVT chỉ khai ở Mặt hàng (tỉ lệ quy đổi về ĐVT nhỏ nhất); mọi chỗ khác CHỌN trong danh sách đó.
 *   - ĐVT mua mặc định: dòng NCC có is_default_unit → NCC chỉ khai một ĐVT cho mã thì ĐVT đó → cờ "mua mặc định" của mặt hàng
 *     → ĐVT bán chính → ĐVT nhỏ nhất.
 *   - Giá mua cố định: dòng của đúng NCC thắng dòng giá chung (NCC trống); đúng ĐVT; còn hiệu lực; hiệu lực mới nhất.
 *     Không có dòng đúng ĐVT thì quy đổi từ ĐVT khác theo tỉ lệ.
 */
export interface ProductUnit { unit: string; ratio: number; isDefault?: boolean; isPurchaseDefault?: boolean }
export interface SupplierProduct {
  id?: string;
  /** Trống / null = giá chung cho mọi NCC. */
  partnerCode?: string | null;
  sku: string;
  unit: string;
  isDefaultUnit?: boolean;
  nccSku?: string;
  /** Tên hàng bên NCC. */
  nccName?: string;
  price?: number | null;
  priceIncludesVat: boolean;
  warnPct: number;
  validFrom?: string;
  validTo?: string;
  note?: string;
  isActive: boolean;
  /** Thuộc hợp đồng mua (mã trong Danh mục hợp đồng); trống = không theo hợp đồng. */
  contractCode?: string;
  /** [2026-11-30 Nguyễn Văn Thủy] đơn vị khai giá (mã chi nhánh); trống = giá của Công ty áp mọi đơn vị (đóng góp) */
  branchCode?: string;
  /** [2026-12-01 09:02 AM kiennt] NT-MH-032 — thuế suất của dòng giá (mã danh mục loại thuế); trống = theo thuế của mặt hàng (đóng góp) */
  taxCode?: string;
  createdBy?: string; updatedBy?: string; createdAt?: string; updatedAt?: string;
}

const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
export const ratioOf = (units: ProductUnit[], unit?: string) => units.find((u) => same(u.unit, unit))?.ratio ?? 1;
export const baseUnitOf = (units: ProductUnit[]) => units.find((u) => Number(u.ratio) === 1)?.unit ?? units[0]?.unit ?? '';
const live = (r: SupplierProduct, date: string) => r.isActive && (!r.validFrom || r.validFrom <= date) && (!r.validTo || r.validTo >= date);

/** ĐVT mua mặc định của một mã khi lập phiếu cho NCC. */
export function defaultUnitFor(units: ProductUnit[], rows: SupplierProduct[], partnerCode: string, sku: string, fallback = ''): string {
  // Thứ tự (30/10/2026 — đặt hàng chuẩn theo Thùng; mỗi ĐVT có thể có giá NCC niêm yết riêng):
  //   1. ĐVT "Mua mặc định" của mặt hàng (vd Thùng): NCC có dòng giá ĐVT đó thì lấy đúng giá niêm yết, không có thì giá tự quy đổi
  //      từ dòng ĐVT khác (priceFor) — không cần thêm dòng;
  //   2. mặt hàng không đặt Mua mặc định: dòng giá mới nhất của NCC; 3. Bán chính → ĐVT nhỏ nhất.
  // (Ô tích "Đặt theo ĐVT này" của dòng giá đã bỏ từ trước — không dùng, tránh dấu cũ còn sót.)
  const mine = partnerCode ? rows.filter((r) => r.sku === sku && r.isActive && r.partnerCode === partnerCode) : [];
  const buyDefault = units.find((u) => u.isPurchaseDefault)?.unit;
  if (buyDefault) return buyDefault;
  const own = [...mine].sort((a, b) => (b.validFrom ?? '').localeCompare(a.validFrom ?? ''))[0];
  return own?.unit || units.find((u) => u.isDefault)?.unit || baseUnitOf(units) || fallback;
}

/** Giá mua cố định áp cho (NCC, mã, ĐVT, ngày). Trả dòng giá + giá đã quy về đúng ĐVT hỏi. */
export function priceFor(rows: SupplierProduct[], ctx: { date: string; partnerCode?: string; sku: string; unit?: string; contractCode?: string; /** Đơn vị lập phiếu + các cấp trên (gần → xa); trống = chỉ giá Công ty. */ branchCodes?: string[] }, units: ProductUnit[] = []): { row: SupplierProduct; price: number } | undefined {
  // [2026-11-30 09:00 AM Nguyễn Văn Thủy] GĐ16: giá theo đơn vị — giá của chính đơn vị trước, rồi đơn vị cấp trên, rồi giá Công ty; giá đơn vị khác không dùng (đóng góp)
  const dv = ctx.branchCodes ?? [];
  // [2026-11-18 Nguyễn Văn Thủy] phiếu thuộc hợp đồng: giá của đúng hợp đồng đó trước; giá thuộc hợp đồng khác không dùng (đóng góp)
  const cand = rows.filter((r) => r.sku === ctx.sku && r.price !== null && r.price !== undefined && live(r, ctx.date) && (!r.partnerCode || r.partnerCode === ctx.partnerCode)
    && (!ctx.contractCode || !r.contractCode || r.contractCode === ctx.contractCode) && (!r.branchCode || dv.includes(r.branchCode)));
  const rank = (r: SupplierProduct) => (r.branchCode ? 8 * (dv.length - dv.indexOf(r.branchCode)) : 0) + (ctx.contractCode && r.contractCode === ctx.contractCode ? 4 : 0) + (r.partnerCode ? 2 : 0) + (!ctx.unit || same(r.unit, ctx.unit) ? 1 : 0);
  // Giá như chính sách: chỉ dòng còn hiệu lực ở NGÀY CHỨNG TỪ (không "Từ" = luôn có, không "Đến" = vô hạn). Nhiều dòng cùng hiệu
  // lực (chồng ngày) → dòng có "Hiệu lực từ" muộn nhất; cùng ngày bắt đầu → dòng khai sau cùng.
  const later = (a: SupplierProduct, b: SupplierProduct) => (b.validFrom ?? '').localeCompare(a.validFrom ?? '') || (Number(b.id) || 0) - (Number(a.id) || 0);
  const best = cand.sort((a, b) => rank(b) - rank(a) || later(a, b))[0];
  if (!best) return undefined;
  if (!ctx.unit || same(best.unit, ctx.unit)) return { row: best, price: Number(best.price) };
  // Quy đổi theo tỉ lệ — chỉ khi cả hai ĐVT đều có ở mặt hàng (ĐVT lạ thì không so giá).
  const from = units.find((u) => same(u.unit, best.unit))?.ratio, to = units.find((u) => same(u.unit, ctx.unit))?.ratio;
  return from && to ? { row: best, price: Math.round((Number(best.price) / from) * to * 10000) / 10000 } : undefined;
}

/** Câu tóm tắt một dòng giá. */
export const priceText = (r: SupplierProduct) => (r.price === null || r.price === undefined ? 'Có bán (chưa khai giá)' : `${Number(r.price).toLocaleString('vi-VN')}đ / ${r.unit} (${r.priceIncludesVat ? 'gồm' : 'chưa'} thuế)`);
