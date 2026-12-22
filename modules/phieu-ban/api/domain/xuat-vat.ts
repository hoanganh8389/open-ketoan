/**
 * Ô "Xuất VAT" trên dòng mặt hàng của đơn đặt hàng (BH20) và phiếu bán (BH10) — hàm thuần (đặc tả kế toán 11/12, BR-01…07).
 * Một trường duy nhất `xuatVat` trên dòng: thiếu / true = có hoá đơn, kê khai GTGT; false = không hoá đơn (Ghi / Duyệt tách sang phiếu
 * số + "Z", sổ kho cờ không hoá đơn). Luật chép từ apps/api/src/phan-he/thue/xuat-vat.ts (module không import được phần lõi).
 */
// [2026-12-15 12:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: luật Xuất VAT của phân hệ Bán — mặc định, kế thừa chính sách, quyền, khoá (đóng góp)

export const XUAT_VAT_PERMISSION = 'thue:vat-flag-clear';
export const MSG_XUAT_VAT_KHONG_QUYEN = 'Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống.';
export const MSG_XUAT_VAT_DA_KHOA = 'Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế.';
export const MSG_KHONG_CO_HANG_XUAT_HD = 'Đơn hàng không có mặt hàng cần xuất hóa đơn.';

/** Dòng có xuất VAT không: thiếu trường = có (BR-02). */
export const coXuatVat = (l: { xuatVat?: boolean | null }) => l.xuatVat !== false;

/** Mã hàng bỏ tích Xuất VAT của một chính sách bán (BH18): dòng quà và dòng mặt hàng (hàng mua / được giảm). */
export type ChinhSachKhongVat = { qua: ReadonlySet<string>; hang: ReadonlySet<string> };

const skus = (x: unknown): string[] => (Array.isArray(x) ? x.map((s) => String(s).trim()).filter(Boolean) : []);
/**
 * Đọc tham số chính sách: `noVatGifts` (quà bỏ tích), `noVatItems` (mặt hàng bỏ tích). Dữ liệu cũ NT-BH-121: `zGifts` (quà tách bill Z)
 * cùng nghĩa quà không hoá đơn → tính vào quà bỏ tích.
 */
export function khongVatCuaChinhSach(params: unknown): ChinhSachKhongVat {
  const p = (params && typeof params === 'object' ? params : {}) as { noVatGifts?: unknown; noVatItems?: unknown; zGifts?: unknown };
  return { qua: new Set([...skus(p.noVatGifts), ...skus(p.zGifts)]), hang: new Set(skus(p.noVatItems)) };
}

type DongMacDinh = { sku: string; isGift?: boolean | null; policyRef?: { key: string } | null };
/**
 * Giá trị mặc định của dòng MỚI (US-HANG0-03, BR-05): dòng mang chương trình → theo ô Xuất VAT của dòng đó trên chính sách; dòng không mang
 * chương trình mà chứng từ áp chính sách có mặt hàng đó (vd hàng mua của Mua X tặng Y) → theo chính sách; không có → theo ô Khai thuế của
 * mặt hàng (bỏ tích Khai thuế = mặc định không xuất VAT); còn lại = có (BR-02).
 */
export function macDinhXuatVat(l: DongMacDinh, c: {
  chinhSach: ReadonlyMap<string, ChinhSachKhongVat>; maChungTu: readonly string[]; khaiThue: ReadonlyMap<string, boolean>;
}): boolean {
  const keys = l.policyRef?.key ? [l.policyRef.key] : c.maChungTu;
  for (const k of keys) {
    const p = c.chinhSach.get(k);
    if (p && (l.isGift && l.policyRef ? p.qua : p.hang).has(l.sku)) return false;
  }
  return c.khaiThue.get(l.sku) !== false;
}

/**
 * Điền ô Xuất VAT cho các dòng và tìm dòng người dùng ĐỔI so với giá trị "đáng lẽ" (BR-06, US-HANG0-04 AC3–AC5): dòng đã lưu (cùng khoá
 * dòng, cùng mã, cùng chương trình) → giá trị đã lưu; dòng mới → `macDinh` (kế thừa chính sách / Khai thuế). Dòng không gửi ô (thiếu / null) nhận giá trị đáng lẽ
 * — người không có quyền vẫn nhận kế thừa (AC4). Kết quả lưu gọn: `xuatVat: false` khi bỏ tích, bỏ khoá khi có tích.
 */
type DongXv = { lineKey: string; sku: string; xuatVat?: boolean | null; policyRef?: { key: string } | null };
/** Dòng đã lưu còn là "cùng dòng" (giữ giá trị đã lưu): cùng mã hàng và cùng chương trình — dòng vừa áp / đổi / bỏ chương trình kế thừa lại. */
const cungDong = (o: DongXv, l: DongXv) => o.sku === l.sku && (o.policyRef?.key ?? '') === (l.policyRef?.key ?? '');
export function apXuatVat<L extends DongXv>(
  lines: readonly L[], truoc: readonly DongXv[] | null | undefined, macDinh: (l: L) => boolean,
): { lines: L[]; doi: L[] } {
  const cu = new Map((truoc ?? []).map((l) => [l.lineKey, l]));
  const doi: L[] = [];
  const out = lines.map((l) => {
    const o = cu.get(l.lineKey);
    const dangLe = o && cungDong(o, l) ? coXuatVat(o) : macDinh(l);
    const gui = l.xuatVat === undefined || l.xuatVat === null ? null : l.xuatVat;
    if (gui !== null && gui !== dangLe) doi.push(l);
    const v = gui ?? dangLe;
    const { xuatVat: _x, ...rest } = l;
    return (v ? rest : { ...rest, xuatVat: false }) as L;
  });
  return { lines: out, doi };
}

/** Mọi dòng bỏ tích Xuất VAT (đặt sẵn: phiếu số đuôi Z — phiếu không hoá đơn). */
export const tatCaKhongVat = <L extends object>(lines: readonly L[]): L[] => lines.map((l) => ({ ...l, xuatVat: false }));

/** Chứng từ bán có số hoá đơn mà mọi dòng bỏ tích Xuất VAT → không có gì để xuất hoá đơn (US-HANG0-01 AC5). */
export const khongCoHangXuatHd = (lines: readonly { xuatVat?: boolean | null }[]) => lines.length > 0 && lines.every((l) => !coXuatVat(l));

/**
 * Chứng từ đã xuất hoá đơn (BR-07, US-HANG0-01 AC6): có số hoá đơn và đã duyệt / đã từng ghi sổ (bỏ duyệt vẫn giữ số hoá đơn đã kê). Kỳ đã
 * lưu tờ khai GTGT: module không đọc được bảng tờ khai của Core (chưa có action / khung nhìn đọc) — chưa xét.
 */
// [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh giữ số hoá đơn đã xuất của phiếu trước: khoá Xuất VAT như phiếu trước, so dòng với phiếu trước (đóng góp)
export const daXuatHoaDon = (r: { status: string; ledger_version?: number | null; body: { invoice?: { no?: string } | null; adjustOf?: { hoaDon?: string } | null } }) =>
  Boolean(r.body.invoice?.no) && (r.status === 'approved' || Number(r.ledger_version ?? 0) > 0 || r.body.adjustOf?.hoaDon === r.body.invoice?.no);
