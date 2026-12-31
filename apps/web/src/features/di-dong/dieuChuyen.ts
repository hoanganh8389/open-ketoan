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
 * Lập phiếu (màn 3a): Chuyển hàng đi = phiếu chuyển kho KHO01 (không vượt tồn kho xuất); Xin hàng về = đề nghị KHO04 có bên xuất là nơi xin.
 * ============================================================================================================================
 */
import { conCho, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { soThieu } from './trangChu';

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

// [2026-12-30 04:28 PM kiennt] NT-HT-007 — sát bản vẽ đợt 1: tab Phiếu chuyển gồm cả phiếu đi và phiếu đến, số thiếu trên thẻ (đóng góp)
/** Phiếu đang chờ chi nhánh `cn` nhận (mở màn kiểm hàng). */
export const choCnNhan = (d: Pick<CkDoc, 'status' | 'toBranchCode'>, cn: string): boolean => dangDi(d) && d.toBranchCode === cn;

/** Tab Phiếu chuyển: phiếu đi và phiếu đến của `cn`, bỏ trùng giữa hai lần gọi; phiếu chờ mình nhận trước (cũ trước), còn lại mới trước. Nháp của nơi khác chưa phải hàng đang đến nên không hiện. */
export function phieuCuaChiNhanh<T extends PhieuCk>(docs: readonly T[], cn: string): T[] {
  const ds = [...new Map(docs.map((d) => [d.id, d])).values()].filter((d) => d.fromBranchCode === cn || (d.toBranchCode === cn && d.status !== 'draft'));
  const conLai = ds.filter((d) => !choCnNhan(d, cn)).sort((a, b) => b.docDate.localeCompare(a.docDate) || b.docNo.localeCompare(a.docNo));
  return [...phieuChoNhan(ds, cn), ...conLai];
}

/** Phiếu nhận lệch của `cn` (đã nhận một phần, còn thiếu), cả bên nhận lẫn bên gửi; phiếu mình nhận trước. */
export function phieuNhanLech<T extends PhieuCk>(docs: readonly T[], cn: string): T[] {
  return [...phieuChoNhan(docs, cn), ...phieuDaXuat(docs, cn).filter((d) => d.toBranchCode !== cn)].filter((d) => d.status === 'receiving');
}

/** Số nhận thiếu hiện trên thẻ: đang nhận = phần còn chờ; đã nhận xong = xuất − thực nhận. Trạng thái khác = 0. */
export function thieuCua(d: Pick<CkDoc, 'status' | 'lines' | 'receipts'>): { n: number; dvt: string } {
  if (d.status === 'receiving') return soThieu(d);
  if (d.status !== 'received') return { n: 0, dvt: '' };
  const nhan = daNhanTheoDong(d);
  const con = d.lines.map((l) => ({ n: Math.max(0, tron(l.qty - (nhan[l.lineKey] ?? 0))), dvt: l.unit })).filter((x) => x.n > 0);
  const dvt = new Set(con.map((x) => x.dvt));
  return { n: tron(con.reduce((a, x) => a + x.n, 0)), dvt: dvt.size === 1 ? con[0]!.dvt : '' };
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
/** Quét / gõ thêm mã vào đề nghị: đã có thì cộng 1, chưa có thì thêm dòng số lượng 1. */
export function themMaDeNghi(dong: readonly DongDeNghi[], ma: string): DongDeNghi[] {
  const i = dong.findIndex((x) => cungMa(x.sku, ma));
  if (i >= 0) return dong.map((x, k) => (k === i ? { ...x, qty: tron(x.qty + 1) } : x));
  return [...dong, { sku: ma, name: '', unit: '', qty: 1, ton: null }];
}

/* ------------------------------------------------------------------ lập phiếu (màn 3a) */
// [2026-12-30 03:40 PM kiennt] NT-HT-007 — màn 3a lập phiếu: Chuyển hàng đi = phiếu chuyển kho KHO01, Xin hàng về = đề nghị KHO04 nhận về chi nhánh đang làm (đóng góp)

/** di = Chuyển hàng đi (phiếu chuyển kho KHO01); ve = Xin hàng về (đề nghị KHO04, bên xuất là nơi xin, bên nhận là chi nhánh đang làm). */
export type KieuLap = 'di' | 've';
export type LoiDongLap = 'khong_co_ma' | 'so_luong' | 'vuot_ton';
export type LoiLap = 'chua_co_dong' | 'khong_co_ma' | 'vuot_ton' | 'so_luong' | 'chua_chon_noi' | 'ngay';

/** Lỗi của một dòng hàng: mã không có, số ≤ 0, vượt tồn (tồn chưa biết thì không kiểm). Mỗi mã một dòng (themMaDeNghi gộp) nên so từng dòng là so theo mã. */
export function loiDongLap(x: Pick<DongDeNghi, 'qty' | 'ton'>, coMa: boolean): LoiDongLap | null {
  if (!coMa) return 'khong_co_ma';
  if (!(x.qty > 0)) return 'so_luong';
  if (x.ton !== null && x.qty > x.ton + 1e-9) return 'vuot_ton';
  return null;
}

/** Kiểm trước khi Ghi nháp / Xuất kho / Gửi đề nghị; null = gửi được. Thứ tự như nút chân màn của bản vẽ: chưa có hàng → vượt tồn → thiếu số lượng, rồi nơi và ngày. */
export function kiemLapPhieu(noi: string, ngay: string, dong: readonly DongDeNghi[], khongCo: readonly string[]): LoiLap | null {
  if (!dong.length) return 'chua_co_dong';
  const loi = dong.map((x) => loiDongLap(x, !khongCo.some((m) => cungMa(m, x.sku))));
  if (loi.includes('khong_co_ma')) return 'khong_co_ma';
  if (loi.includes('vuot_ton')) return 'vuot_ton';
  if (loi.includes('so_luong')) return 'so_luong';
  if (!noi) return 'chua_chon_noi';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay)) return 'ngay';
  return null;
}

/** Thân lệnh lập phiếu chuyển kho như KHO01: kho xuất / kho nhập để trống = kho mặc định của chi nhánh (máy chủ tự lấy), số phiếu máy chủ cấp, lô máy chủ tự lấy khi xuất. */
export function thanPhieuChuyen(cn: string, noi: string, ngay: string, ghiChu: string, dong: readonly DongDeNghi[], mode: 'draft' | 'ship') {
  return {
    docNo: '', docDate: ngay, fromBranchCode: cn, fromWarehouse: '', toBranchCode: noi, toWarehouse: '', note: ghiChu.trim(), mode,
    lines: dong.map((x, i) => ({ lineKey: String(i + 1), sku: x.sku, name: x.name || x.sku, unit: x.unit, qty: x.qty })),
  };
}

/** Thân lệnh đề nghị xin hàng về: bên đề nghị (bên xuất) là nơi xin, bên nhận là chi nhánh đang làm — như "Đề nghị điều chuyển" từ Xem tồn. */
export function thanXinHang(cn: string, noi: string, ghiChu: string, dong: readonly DongDeNghi[]) {
  return { branchCode: noi, toBranchCode: cn, note: ghiChu.trim() || undefined, source: 'ketoan' as const, lines: dong.map((x) => ({ sku: x.sku, name: x.name || x.sku, unit: x.unit, qty: x.qty })) };
}
