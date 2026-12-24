// [2026-12-21 10:30 PM kiennt] BL-14 — logic thuần trung tâm kiểm soát chuỗi (M01): bộ lọc trên địa chỉ, dải độ đủ dữ liệu, năm số phải hành động, cây đơn vị (đóng góp)
/**
 * Trung tâm kiểm soát chuỗi (M01, phần trên của TC02) — logic thuần, không gọi API.
 *   GET /api/v1/reports/chain-control?from&to&branchCodes&unit       tám chỉ số + cây đơn vị (KiemSoatChuoi)
 *   GET /api/v1/reports/chain-control/docs?kpi&...&page&pageSize     danh sách chứng từ của một chỉ số (CtKpi)
 *   GET /api/v1/m/pos/data-completeness?date&branches                độ đủ dữ liệu cửa hàng (BL-08) — 404 khi chưa cài bán lẻ
 * Năm số phải hành động đếm đúng dòng của màn đích với cùng bộ lọc (locHang / locCap dùng chung với bảng ở dưới).
 */
import type { CapDonVi, DoiSoatCap, DongCho, HangCho } from './kiem-soat-noi-bo';

export interface Kpi { key: string; label: string; accounts: string[]; value: number | null; denied: boolean }
export type SoDonVi = Record<'tien' | 'hang' | 'diDuong' | 'chiPhi' | 'noiBo', number | null>;
export interface DonVi { code: string; name: string; parent: string | null; own: SoDonVi; total: SoDonVi }
export interface KiemSoatChuoi { from: string; to: string; canSeeCost: boolean; unit: string | null; kpis: Kpi[]; units: DonVi[] }
export interface DongCtKpi { entryId: string; postingDate: string; docNo: string; docType: string; docKey: string | null; description: string; branchCode: string; isReversal: boolean; amount: number | null }
export interface CtKpi { kpi: string; label: string; denied: boolean; value: number | null; opening: number | null; sum: number | null; total: number; rows: DongCtKpi[] }
export interface DoDuNgay {
  date: string; expected: number; sent: number; missingCount: number; revenue: number; missing: { code: string; name: string }[];
  stores: { code: string; name: string; status: 'sent' | 'missing'; lastReceivedAt: string | null }[];
}

/** Bộ lọc của màn — nằm trên địa chỉ để Quay lại giữ phạm vi, kỳ, chỉ số đang mở, trang, thẻ dưới. */
export interface ThamSo {
  from: string; to: string; branchCodes: string;
  /** Đơn vị đang thu hẹp (đơn vị đó và cấp con). */ unit: string;
  /** Chỉ số đang mở danh sách chứng từ. */ kpi: string; page: string;
  /** [2026-12-24 05:40 AM Nguyễn Văn Thủy] BL-10 — thẻ C vốn, giá vốn, chi phí, nghĩa vụ nội bộ (đóng góp) */
  the: 'hang' | 'cap' | 'von'; /** Thẻ A chỉ dòng chưa có giá vốn. */ chuaGia: string; /** Thẻ B chỉ cặp lệch thật. */ chiLech: string;
}
export const MAC_DINH: ThamSo = { from: '', to: '', branchCodes: '', unit: '', kpi: '', page: '1', the: 'hang', chuaGia: '', chiLech: '' };

export function docThamSo(search: string, macDinh: ThamSo): ThamSo {
  const q = new URLSearchParams(search);
  const f = { ...macDinh };
  for (const k of Object.keys(macDinh) as (keyof ThamSo)[]) { const v = q.get(k); if (v !== null) (f as Record<string, string>)[k] = v; }
  if (f.the !== 'hang' && f.the !== 'cap') f.the = macDinh.the;
  if (!/^[1-9]\d*$/.test(f.page)) f.page = '1';
  return f;
}

/** Chuỗi tham số của bộ lọc; giá trị trống / mặc định không ghi. */
export function viThamSo(f: ThamSo): string {
  const q = new URLSearchParams();
  for (const k of Object.keys(MAC_DINH) as (keyof ThamSo)[]) if (f[k] && f[k] !== MAC_DINH[k]) q.set(k, f[k]);
  return q.toString();
}

/** Thẻ A khi lọc "chưa có giá vốn". */
export const locHang = (rows: DongCho[], f: Pick<ThamSo, 'chuaGia'>) => (f.chuaGia ? rows.filter((r) => r.pendingValue === null) : rows);
/** Thẻ B khi lọc "chỉ cặp lệch". */
export const locCap = (rows: CapDonVi[], f: Pick<ThamSo, 'chiLech'>) => (f.chiLech ? rows.filter((r) => r.status === 'lech_that') : rows);

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const gioVn = (iso: string) => { const d = new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString(); return `${ddmm(d)} ${d.slice(11, 16)}`; };
const homTruoc = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Ngày xét độ đủ: cuối kỳ; kỳ tới hôm nay thì hôm qua (ca hôm nay còn mở là chuyện thường). */
export const ngayDoDu = (to: string, homNay: string) => (to < homNay ? to : homTruoc(homNay));

/** Câu của dải vàng; đủ cả thì null. */
export function daiDoDu(d: DoDuNgay | null): string | null {
  if (!d || !d.missingCount) return null;
  return `Đã nhận ca ${ddmm(d.date)} của ${d.sent} trên ${d.expected} cửa hàng. Doanh thu và số tổng dưới đây chưa gồm ${d.missingCount} cửa hàng chưa gửi.`;
}

export interface SoHanhDong {
  key: 'chuaGui' | 'hoSo' | 'chuaGia' | 'lech' | 'khongAi'; label: string; value: number | null; note: string;
  /** Mở thẻ dưới với bộ lọc này. */ den?: Partial<ThamSo>; /** Hoặc mở màn khác. */ href?: string;
}

/** Năm số phải hành động. Nguồn chưa có / không được cấp quyền thì value null kèm câu nói rõ — không hiện 0. */
export function soHanhDong(i: { doDu: DoDuNgay | null | 'absent' | 'denied'; hang: HangCho | null; cap: DoiSoatCap | null; khongAiLam: { items: unknown[] } | null | 'denied' }): SoHanhDong[] {
  const out: SoHanhDong[] = [];
  if (i.doDu !== 'absent') {
    const d = i.doDu === 'denied' || !i.doDu ? null : i.doDu;
    out.push({ key: 'chuaGui', label: d ? `Cửa hàng chưa gửi ca ${ddmm(d.date)}` : 'Cửa hàng chưa gửi ca', value: d ? d.missingCount : null,
      note: i.doDu === 'denied' ? 'Không được cấp quyền' : d ? d.missing.map((m) => m.name || m.code).join(', ') || 'Đã nhận đủ' : 'Đang đọc', href: '/app/pos/ca-ban' });
  }
  out.push({ key: 'hoSo', label: 'Hồ sơ ngoại lệ đang mở', value: null, note: 'Chưa có nguồn: hồ sơ ngoại lệ chưa làm (BL-05)' });
  const chuaGia = i.hang ? locHang(i.hang.rows, { chuaGia: '1' }) : null;
  out.push({ key: 'chuaGia', label: 'Dòng chờ nhận chưa có giá vốn', value: chuaGia ? chuaGia.length : null,
    note: chuaGia ? [...new Set(chuaGia.map((r) => r.docNo))].join(', ') || 'Không có' : 'Đang đọc', den: { the: 'hang', chuaGia: '1' } });
  const lech = i.cap ? locCap(i.cap.rows, { chiLech: '1' }) : null;
  out.push({ key: 'lech', label: 'Cặp nội bộ lệch hai bên', value: lech ? lech.length : null,
    note: lech ? `${lech.reduce((s, r) => s + (r.exceptionCount ?? 0), 0)} chứng từ lệch; chênh ròng từng cặp có thể bằng 0` : 'Đang đọc', den: { the: 'cap', chiLech: '1' } });
  out.push({ key: 'khongAi', label: 'Việc không ai làm được', value: i.khongAiLam && i.khongAiLam !== 'denied' ? i.khongAiLam.items.length : null,
    note: i.khongAiLam === 'denied' ? 'Không được cấp quyền' : i.khongAiLam ? 'Chưa ai được gán quyền làm' : 'Đang đọc', href: '/app/phan-quyen/vai-tro?tab=nguoi-dung' });
  return out;
}

/** Dòng hiện của cây: cha trước con (con theo mã), chỉ hiện con của cấp đang mở. */
export function cayHien(units: DonVi[], mo: Set<string>): { u: DonVi; depth: number; coCon: boolean }[] {
  const kids = new Map<string, DonVi[]>();
  for (const u of units) if (u.parent) kids.set(u.parent, [...(kids.get(u.parent) ?? []), u]);
  for (const l of kids.values()) l.sort((a, b) => a.code.localeCompare(b.code));
  const out: { u: DonVi; depth: number; coCon: boolean }[] = [];
  const walk = (u: DonVi, depth: number) => {
    const con = kids.get(u.code) ?? [];
    out.push({ u, depth, coCon: con.length > 0 });
    if (mo.has(u.code)) for (const c of con) walk(c, depth + 1);
  };
  for (const r of units.filter((u) => !u.parent).sort((a, b) => a.code.localeCompare(b.code))) walk(r, 0);
  return out;
}

/** Cột "Dữ liệu tới": cửa hàng — giờ gửi cuối (chưa gửi thì tô vàng); cấp trên — số cửa hàng chưa gửi trong nhánh. */
export function duLieuToi(u: DonVi, units: DonVi[], d: DoDuNgay | null): { text: string; warn: boolean } {
  if (!d) return { text: '', warn: false };
  const store = d.stores.find((s) => s.code === u.code);
  if (store) return { text: store.lastReceivedAt ? gioVn(store.lastReceivedAt) : 'Chưa gửi', warn: store.status === 'missing' };
  const kids = new Map<string, string[]>();
  for (const x of units) if (x.parent) kids.set(x.parent, [...(kids.get(x.parent) ?? []), x.code]);
  const miss = new Set(d.missing.map((m) => m.code));
  let n = 0;
  const walk = (c: string) => { for (const k of kids.get(c) ?? []) { if (miss.has(k)) n++; walk(k); } };
  walk(u.code);
  return n ? { text: `${n} chưa gửi`, warn: true } : { text: '', warn: false };
}
