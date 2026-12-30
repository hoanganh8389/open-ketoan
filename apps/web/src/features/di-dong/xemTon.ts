// [2026-12-24 11:10 AM kiennt] NT-HT-007 — GĐ2: số liệu màn Xem tồn trên điện thoại, gom từ API sẵn có (cùng số ACC83 / ACC83N) (đóng góp)
/**
 * ============================================================================================================================
 * XEM TỒN TRÊN ĐIỆN THOẠI — gom số liệu
 * ----------------------------------------------------------------------------------------------------------------------------
 * Không có API riêng: mọi số lấy từ API của màn máy tính, hàm ở đây chỉ lọc đúng mã và cộng lại.
 *  - Tồn tại chi nhánh, đầu kỳ, nhập, xuất, giá trị: /api/v1/inventory/stock-movement (như ACC83), từ ngày 1 tới hôm nay.
 *  - Tồn nơi khác: cùng lần gọi đó không lọc chi nhánh — tồn cuối là tồn tới hôm nay (như ACC83N); máy chủ tự giới hạn
 *    theo chi nhánh người dùng được xem.
 *  - Đang chuyển đến: phiếu chuyển kho đã xuất, chưa nhận đủ, bên nhận là chi nhánh đang làm (như danh sách KHO01).
 *  - Lô gần hết hạn: gợi ý lô của chi nhánh (hạn gần nhất đứng đầu).
 *  - Cùng nhóm: stock-movement lọc theo nhóm hàng của mã.
 * Ô tìm của các API này khớp một phần (ILIKE) ⇒ luôn lọc lại đúng mã ở đây.
 * ============================================================================================================================
 */
import { conCho, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';

/** Một dòng của /api/v1/inventory/stock-movement (chỉ các trường màn dùng). */
export interface DongTon {
  branchCode: string;
  branchName?: string;
  sku: string;
  name: string;
  unit: string;
  openingQty: number;
  inQty: number;
  outQty: number;
  closingQty: number;
  /** Ô tiền máy chủ che khi người dùng không có quyền xem giá trị tồn. */
  openingValue?: number | null;
  inValue?: number | null;
  outValue?: number | null;
  closingValue?: number | null;
}

/** Một mã trong kết quả /api/v1/lots/suggest. */
export interface GoiYLo {
  sku: string;
  lots: { lotNo: string; expDate: string | null; warehouse: string; available: number }[];
}

export interface TonTaiChiNhanh {
  sku: string;
  name: string;
  unit: string;
  ton: number;
  dauKy: number;
  nhap: number;
  xuat: number;
  giaTri: number;
}

const tron = (n: number) => Math.round(n * 10000) / 10000;
const cung = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();

/** Mã người dùng gõ / dán: bỏ khoảng trắng hai đầu và ký tự xuống dòng của máy quét. */
export function chuanMa(s: string): string {
  return s.replace(/[\r\n\t]/g, '').trim();
}

/** Tồn của đúng mã tại chi nhánh đang làm (cộng mọi dòng của chi nhánh đó); không có dòng nào ⇒ null. */
export function tonTaiChiNhanh(rows: readonly DongTon[], ma: string, cn: string): TonTaiChiNhanh | null {
  const ds = rows.filter((r) => cung(r.sku, ma) && r.branchCode === cn);
  const dau = ds[0];
  if (!dau) return null;
  return {
    sku: dau.sku,
    name: dau.name,
    unit: dau.unit,
    ton: tron(ds.reduce((a, r) => a + r.closingQty, 0)),
    dauKy: tron(ds.reduce((a, r) => a + r.openingQty, 0)),
    nhap: tron(ds.reduce((a, r) => a + r.inQty, 0)),
    xuat: tron(ds.reduce((a, r) => a + r.outQty, 0)),
    giaTri: ds.reduce((a, r) => a + (r.closingValue ?? 0), 0),
  };
}

/** Tên / ĐVT của mã lấy từ bất kỳ dòng nào (kể cả chi nhánh khác). */
export function thongTinMa(rows: readonly DongTon[], ma: string): { sku: string; name: string; unit: string } | null {
  const r = rows.find((x) => cung(x.sku, ma));
  return r ? { sku: r.sku, name: r.name, unit: r.unit } : null;
}

/** Tồn của đúng mã ở các chi nhánh khác (khác 0), nhiều trước. */
export function tonNoiKhac(rows: readonly DongTon[], ma: string, cn: string): { branchCode: string; branchName: string; ton: number }[] {
  const m = new Map<string, { branchCode: string; branchName: string; ton: number }>();
  for (const r of rows) {
    if (!cung(r.sku, ma) || r.branchCode === cn) continue;
    const x = m.get(r.branchCode) ?? m.set(r.branchCode, { branchCode: r.branchCode, branchName: r.branchName ?? '', ton: 0 }).get(r.branchCode)!;
    x.ton = tron(x.ton + r.closingQty);
  }
  return [...m.values()].filter((x) => x.ton !== 0).sort((a, b) => b.ton - a.ton || a.branchCode.localeCompare(b.branchCode));
}

/** Mã gần giống (ô tìm khớp một phần) để người dùng chọn khi gõ sai / gõ thiếu. */
export function maGanGiong(rows: readonly DongTon[], ma: string, toiDa = 8): { sku: string; name: string }[] {
  const m = new Map<string, string>();
  for (const r of rows) if (!cung(r.sku, ma) && !m.has(r.sku)) m.set(r.sku, r.name);
  return [...m].slice(0, toiDa).map(([sku, name]) => ({ sku, name }));
}

/** Số đang chuyển đến chi nhánh: phiếu đã xuất / đang nhận, bên nhận là `cn`, cộng số còn chờ của các dòng đúng mã. */
export function dangChuyenDen(docs: readonly Pick<CkDoc, 'toBranchCode' | 'status' | 'lines' | 'receipts'>[], ma: string, cn: string): { soLuong: number; soPhieu: number } {
  let soLuong = 0;
  let soPhieu = 0;
  for (const d of docs) {
    if (d.toBranchCode !== cn || (d.status !== 'shipped' && d.status !== 'receiving')) continue;
    const cho = conCho(d);
    const q = d.lines.filter((l) => cung(l.sku, ma)).reduce((a, l) => a + (cho[l.lineKey] ?? 0), 0);
    if (q > 0) { soLuong += q; soPhieu += 1; }
  }
  return { soLuong: tron(soLuong), soPhieu };
}

/** Lô còn hàng có hạn gần nhất của mã (gợi ý lô đã xếp hạn gần nhất trước); không quản lý lô / hết hàng ⇒ null. */
export function loGanHetHan(goiY: readonly GoiYLo[], ma: string): { lotNo: string; expDate: string | null; conLai: number } | null {
  const g = goiY.find((x) => cung(x.sku, ma));
  const lo = g?.lots.find((l) => l.available > 0 && l.lotNo);
  return lo ? { lotNo: lo.lotNo, expDate: lo.expDate, conLai: lo.available } : null;
}

/** Hàng cùng nhóm còn tồn tại chi nhánh (trừ chính mã đang xem), nhiều trước. */
export function cungNhom(rows: readonly DongTon[], ma: string, cn: string, toiDa = 10): { sku: string; name: string; unit: string; ton: number }[] {
  const m = new Map<string, { sku: string; name: string; unit: string; ton: number }>();
  for (const r of rows) {
    if (cung(r.sku, ma) || r.branchCode !== cn) continue;
    const x = m.get(r.sku) ?? m.set(r.sku, { sku: r.sku, name: r.name, unit: r.unit, ton: 0 }).get(r.sku)!;
    x.ton = tron(x.ton + r.closingQty);
  }
  return [...m.values()].filter((x) => x.ton > 0).sort((a, b) => b.ton - a.ton || a.sku.localeCompare(b.sku)).slice(0, toiDa);
}

// [2026-12-24 05:12 PM kiennt] NT-HT-007 — Tồn kho là danh sách mọi mặt hàng của chi nhánh, lọc Sắp hết hạn / Hết hàng, giá trị tồn của kỳ (đóng góp)
export interface DongDanhSach { sku: string; name: string; unit: string; ton: number; giaTri: number; hsd: string | null; conNgay: number | null }
export type LocTon = 'tat-ca' | 'sap-het' | 'het-hang';

/** Gom dòng nhập – xuất – tồn theo mã, kèm hạn dùng gần nhất trong số lô sắp hết hạn; xếp theo tên. */
export function danhSachTon(rows: readonly DongTon[], lo: readonly { sku: string; expDate: string | null; daysLeft: number | null }[]): DongDanhSach[] {
  const han = new Map<string, { hsd: string | null; conNgay: number | null }>();
  for (const l of lo) {
    const k = l.sku.toUpperCase();
    const cu = han.get(k);
    if (!cu || (l.daysLeft ?? 0) < (cu.conNgay ?? 0)) han.set(k, { hsd: l.expDate, conNgay: l.daysLeft });
  }
  const m = new Map<string, DongDanhSach>();
  for (const r of rows) {
    const k = r.sku.toUpperCase();
    const x = m.get(k) ?? m.set(k, { sku: r.sku, name: r.name, unit: r.unit, ton: 0, giaTri: 0, hsd: null, conNgay: null, ...han.get(k) }).get(k)!;
    x.ton = tron(x.ton + r.closingQty);
    x.giaTri += r.closingValue ?? 0;
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.sku.localeCompare(b.sku));
}

export const khopLoc = (x: DongDanhSach, loc: LocTon): boolean => loc === 'tat-ca' || (loc === 'het-hang' ? x.ton <= 0 : x.conNgay !== null);

const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
/** Khớp mã hoặc tên, không phân biệt hoa thường và dấu; nhiều chữ thì phải có đủ. */
export function khopTim(x: Pick<DongDanhSach, 'sku' | 'name'>, tim: string): boolean {
  const s = boDau(`${x.sku} ${x.name}`);
  return boDau(tim).split(/\s+/).filter(Boolean).every((c) => s.includes(c));
}

/** Tổng giá trị đầu kỳ, nhập, xuất, cuối kỳ của chi nhánh. */
export const tongGiaTri = (rows: readonly DongTon[]) => rows.reduce((a, r) => ({ dau: a.dau + (r.openingValue ?? 0), nhap: a.nhap + (r.inValue ?? 0), xuat: a.xuat + (r.outValue ?? 0), cuoi: a.cuoi + (r.closingValue ?? 0) }), { dau: 0, nhap: 0, xuat: 0, cuoi: 0 });
