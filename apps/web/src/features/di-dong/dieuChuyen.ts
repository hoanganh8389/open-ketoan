// [2026-12-24 11:10 AM kiennt] NT-HT-007 — GĐ3: Điều chuyển trên điện thoại — lọc phiếu chờ nhận / đã xuất, kiểm số nhận như hộp Nhận hàng KHO01, đề nghị như KHO04 (đóng góp)
/**
 * ============================================================================================================================
 * ĐIỀU CHUYỂN TRÊN ĐIỆN THOẠI — luật (hàm thuần)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Nhận hàng giữ đúng luật hộp Nhận hàng của KHO01 (NhanHangModal): số nhận ≤ số còn chờ từng dòng, tổng > 0, ngày nhận
 * không trước ngày xuất / lần nhận trước, nhận thiếu phải ghi lý do. Luật "thiếu phải ghi chú" máy chủ KHÔNG kiểm ⇒ màn
 * điện thoại phải tự chặn. Gửi đủ mọi dòng (kể cả 0) + phiên bản phiếu (expectedRev) như bản máy tính.
 * Thêm riêng điện thoại: mỗi dòng phải được "kiểm" (quét mã / chạm / Nhận đủ) trước khi ghi — để không ghi nhận mà chưa xem.
 * Đề nghị chuyển kho (KHO04): chi nhánh đề nghị là bên XUẤT hàng = shop đang làm (máy chủ kiểm tồn kho mặc định của shop);
 * chi nhánh nhận chọn trong danh sách được phép (cùng cấp / cấp trên theo cơ cấu — API danh-muc).
 * ============================================================================================================================
 */
import { conCho, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';

type PhieuCk = Pick<CkDoc, 'id' | 'docNo' | 'docDate' | 'status' | 'fromBranchCode' | 'toBranchCode' | 'lines' | 'receipts'>;
const dangDi = (d: Pick<CkDoc, 'status'>) => d.status === 'shipped' || d.status === 'receiving';
const tron = (n: number) => Math.round(n * 10000) / 10000;
const cungMa = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();

/** Phiếu đã xuất tới chi nhánh `cn`, còn chờ nhận; cũ trước (nhận trước). */
export function phieuChoNhan<T extends PhieuCk>(docs: readonly T[], cn: string): T[] {
  return docs.filter((d) => dangDi(d) && d.toBranchCode === cn).sort((a, b) => a.docDate.localeCompare(b.docDate) || a.docNo.localeCompare(b.docNo));
}

/** Phiếu chi nhánh `cn` đã xuất đi, bên nhận chưa nhận đủ. */
export function phieuDaXuat<T extends PhieuCk>(docs: readonly T[], cn: string): T[] {
  return docs.filter((d) => dangDi(d) && d.fromBranchCode === cn).sort((a, b) => a.docDate.localeCompare(b.docDate) || a.docNo.localeCompare(b.docNo));
}

/** Số bên nhận đã nhận theo dòng (không tính biên bản chênh lệch). Phiếu cũ nhận một lần không có danh sách lần nhận ⇒ lấy số nhận của dòng. */
export function daNhanTheoDong(d: Pick<CkDoc, 'receipts' | 'status' | 'lines'>): Record<string, number> {
  if (d.status === 'received' && !d.receipts?.length) return Object.fromEntries(d.lines.map((l) => [l.lineKey, l.receivedQty ?? l.qty]));
  const m: Record<string, number> = {};
  for (const r of d.receipts ?? []) if (r.kind === 'receipt') for (const l of r.lines) m[l.lineKey] = tron((m[l.lineKey] ?? 0) + l.qty);
  return m;
}

/** Ngày nhận sớm nhất được chọn: lần nhận trước, chưa nhận lần nào thì ngày xuất. */
export function ngayNhanSomNhat(d: Pick<CkDoc, 'docDate' | 'receipts'>): string {
  return d.receipts?.length ? d.receipts[d.receipts.length - 1]!.date : d.docDate;
}

/** Ngày nhận mặc định: hôm nay, nhưng không trước ngày nhận sớm nhất. */
export function ngayNhanMacDinh(d: Pick<CkDoc, 'docDate' | 'receipts'>, homNay: string): string {
  const tu = ngayNhanSomNhat(d);
  return homNay < tu ? tu : homNay;
}

export type LoiNhan = 'vuot' | 'chua_co_so' | 'ngay_truoc' | 'thieu_ghi_chu' | 'chua_kiem';

/** Kiểm trước khi Ghi nhận hàng; null = ghi được. Thứ tự lỗi như nút Xác nhận của KHO01, thêm "chưa kiểm" của điện thoại. */
export function kiemNhan(d: Pick<CkDoc, 'docDate' | 'receipts' | 'lines'>, nhan: Readonly<Record<string, number>>, daKiem: ReadonlySet<string>, ghiChu: string, ngay: string): { loi: LoiNhan | null; thieu: boolean; tongCho: number; tongNhan: number } {
  const cho = conCho(d);
  const dong = d.lines.filter((l) => (cho[l.lineKey] ?? 0) > 0);
  const tongCho = tron(dong.reduce((a, l) => a + (cho[l.lineKey] ?? 0), 0));
  const tongNhan = tron(d.lines.reduce((a, l) => a + (nhan[l.lineKey] ?? 0), 0));
  const thieu = tongNhan < tongCho - 1e-9;
  let loi: LoiNhan | null = null;
  if (d.lines.some((l) => (nhan[l.lineKey] ?? 0) > (cho[l.lineKey] ?? 0) + 1e-9)) loi = 'vuot';
  else if (tongNhan <= 0) loi = 'chua_co_so';
  else if (ngay < ngayNhanSomNhat(d)) loi = 'ngay_truoc';
  else if (dong.some((l) => !daKiem.has(l.lineKey))) loi = 'chua_kiem';
  else if (thieu && !ghiChu.trim()) loi = 'thieu_ghi_chu';
  return { loi, thieu, tongCho, tongNhan };
}

/** Thân lệnh nhận hàng — giống hệt KHO01: mọi dòng (kể cả 0), ghi chú đã cắt khoảng trắng, phiên bản phiếu nếu có. */
export function thanNhan(d: Pick<CkDoc, 'lines' | 'rev'>, nhan: Readonly<Record<string, number>>, ghiChu: string, ngay: string) {
  return { receivedDate: ngay, note: ghiChu.trim(), lines: d.lines.map((l) => ({ lineKey: l.lineKey, receivedQty: nhan[l.lineKey] ?? 0 })), ...(d.rev ? { expectedRev: d.rev } : {}) };
}

/** Quét một mã khi kiểm hàng: dòng đúng mã còn chờ, ưu tiên dòng chưa kiểm. Không có dòng ⇒ null. */
export function dongCuaMa(d: Pick<CkDoc, 'lines' | 'receipts'>, ma: string, daKiem: ReadonlySet<string>): string | null {
  const cho = conCho(d);
  const ds = d.lines.filter((l) => cungMa(l.sku, ma) && (cho[l.lineKey] ?? 0) > 0);
  return (ds.find((l) => !daKiem.has(l.lineKey)) ?? ds[0])?.lineKey ?? null;
}

/* ------------------------------------------------------------------ đề nghị chuyển kho */

export interface DongDeNghi { sku: string; name: string; unit: string; qty: number; ton: number | null }
export type LoiDeNghi = 'chua_chon_ben_nhan' | 'chua_co_dong' | 'so_luong' | 'vuot_ton';

/** Kiểm đề nghị như KHO04 (có chi nhánh nhận, có dòng, số > 0, tổng từng mã không vượt tồn kho xuất của shop); null = gửi được. */
export function kiemDeNghi(benNhan: string, dong: readonly DongDeNghi[]): LoiDeNghi | null {
  if (!benNhan) return 'chua_chon_ben_nhan';
  if (!dong.length) return 'chua_co_dong';
  if (dong.some((x) => !(x.qty > 0))) return 'so_luong';
  const can = new Map<string, number>();
  for (const x of dong) can.set(x.sku, (can.get(x.sku) ?? 0) + x.qty);
  if (dong.some((x) => x.ton !== null && (can.get(x.sku) ?? 0) > x.ton + 1e-9)) return 'vuot_ton';
  return null;
}

/** Quét / gõ thêm mã vào đề nghị: đã có thì cộng 1, chưa có thì thêm dòng số lượng 1. */
export function themMaDeNghi(dong: readonly DongDeNghi[], ma: string): DongDeNghi[] {
  const i = dong.findIndex((x) => cungMa(x.sku, ma));
  if (i >= 0) return dong.map((x, k) => (k === i ? { ...x, qty: tron(x.qty + 1) } : x));
  return [...dong, { sku: ma, name: '', unit: '', qty: 1, ton: null }];
}
