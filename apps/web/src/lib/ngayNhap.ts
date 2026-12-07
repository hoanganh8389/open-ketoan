// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — ô nhập ngày / giờ / ngày giờ dd/mm/yyyy, 24 giờ, không theo ngôn ngữ trình duyệt: hàm thuần đọc / viết / kiểm (đóng góp)
/**
 * Hàm thuần của ô nhập ngày (NgayInput), giờ (GioInput), ngày giờ (NgayGioInput).
 *
 * Giá trị trao đổi giữ đúng như ô gốc của trình duyệt — mọi màn và API không đổi:
 *   ngày      'yyyy-mm-dd'          giờ   'HH:mm' (24 giờ)          ngày giờ   'yyyy-mm-ddTHH:mm'          trống   ''
 * Chữ hiện / gõ: 'dd/mm/yyyy', 'HH:mm', 'dd/mm/yyyy HH:mm'.
 *
 * Hai mức đọc:
 *   - `chot = false` (đang gõ): chỉ nhận khi đã gõ đủ (năm 4 chữ số, giờ 2 + 2 chữ số) — không bắn giá trị dở dang (01/12/20 → năm 2020).
 *   - `chot = true` (rời ô / Enter): nhận cả dạng gọn — năm 2 chữ số (→ 20yy), thiếu năm (→ năm nay), '8' / '830' / '8h30' (→ 08:00 / 08:30),
 *     ngày giờ thiếu giờ (→ 00:00).
 */

const pad2 = (n: number) => String(n).padStart(2, '0');
const pad4 = (n: number) => String(n).padStart(4, '0');

export type KieuO = 'date' | 'time' | 'datetime-local';

/** Kết quả đọc chữ người gõ: `ok` + giá trị ISO ('' = ô trống), hoặc không hợp lệ kèm lý do. */
export type KetQuaDoc = { ok: true; value: string } | { ok: false; loi: string };

export const soNgayCuaThang = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const laNamNhuan = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export const isoNgay = (y: number, m: number, d: number): string => `${pad4(y)}-${pad2(m)}-${pad2(d)}`;

/** Ngày hôm nay 'yyyy-mm-dd' theo giờ máy (như ô gốc). */
export function homNayIso(now: Date = new Date()): string {
  return isoNgay(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** 'yyyy-mm-dd' hợp lệ → { y, m, d }; khác → null. */
export function tachIso(v: string | null | undefined): { y: number; m: number; d: number } | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? '');
  if (!a) return null;
  const y = +a[1]!, m = +a[2]!, d = +a[3]!;
  if (m < 1 || m > 12 || d < 1 || d > soNgayCuaThang(y, m)) return null;
  return { y, m, d };
}

// ───────────────────────── Viết (giá trị → chữ hiện) ─────────────────────────

/** 'yyyy-mm-dd' → 'dd/mm/yyyy'; trống → ''; không phải ngày → giữ nguyên chữ. */
export function vietNgay(v: string | null | undefined): string {
  if (!v) return '';
  const p = tachIso(v);
  return p ? `${pad2(p.d)}/${pad2(p.m)}/${pad4(p.y)}` : String(v);
}

/** 'HH:mm' / 'HH:mm:ss' → 'HH:mm'; trống → ''. */
export function vietGio(v: string | null | undefined): string {
  if (!v) return '';
  const a = /^(\d{2}):(\d{2})/.exec(v);
  return a ? `${a[1]}:${a[2]}` : String(v);
}

/** 'yyyy-mm-ddTHH:mm' → 'dd/mm/yyyy HH:mm'; trống → ''. */
export function vietNgayGio(v: string | null | undefined): string {
  if (!v) return '';
  const a = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(v);
  if (a) return `${vietNgay(a[1])} ${a[2]}`;
  return tachIso(v) ? vietNgay(v) : String(v);
}

export function vietTheoKieu(kieu: KieuO, v: string | null | undefined): string {
  return kieu === 'date' ? vietNgay(v) : kieu === 'time' ? vietGio(v) : vietNgayGio(v);
}

// ───────────────────────── Đọc (chữ gõ → giá trị) ─────────────────────────

const KHONG_HOP_LE = (loi: string): KetQuaDoc => ({ ok: false, loi });

/**
 * Đọc ngày người gõ: '01/12/2026', '1/12/2026', '1-12-2026', '1.12.2026', '01122026', dán '2026-12-01'.
 * `chot`: nhận thêm '1/12/26', '011226' (→ 2026), '1/12', '0112' (→ năm của `homNay`).
 */
export function docNgay(chu: string, opts: { chot?: boolean; homNay?: string } = {}): KetQuaDoc {
  const s = chu.trim();
  if (s === '') return { ok: true, value: '' };
  let d: number, m: number, y: number;
  let namChu: string | undefined;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const so = /^\d+$/.test(s) ? s : null;
  const tach = /^(\d{1,2})[/.\- ](\d{1,2})(?:[/.\- ](\d{1,4}))?$/.exec(s);
  if (iso) {
    y = +iso[1]!; m = +iso[2]!; d = +iso[3]!; namChu = iso[1];
  } else if (so && (so.length === 8 || (opts.chot && (so.length === 6 || so.length === 4)))) {
    d = +so.slice(0, 2); m = +so.slice(2, 4); namChu = so.length > 4 ? so.slice(4) : undefined; y = namChu ? +namChu : NaN;
  } else if (tach) {
    d = +tach[1]!; m = +tach[2]!; namChu = tach[3]; y = namChu ? +namChu : NaN;
  } else {
    return KHONG_HOP_LE('Ngày gõ theo dạng dd/mm/yyyy');
  }
  if (namChu === undefined) {
    if (!opts.chot) return KHONG_HOP_LE('Chưa gõ năm');
    y = +(opts.homNay ?? homNayIso()).slice(0, 4);
  } else if (namChu.length === 2) {
    if (!opts.chot) return KHONG_HOP_LE('Năm gõ đủ 4 chữ số');
    y = 2000 + y;
  } else if (namChu.length !== 4) {
    return KHONG_HOP_LE('Năm gõ đủ 4 chữ số');
  }
  if (y < 1000) return KHONG_HOP_LE('Năm không hợp lệ');
  if (m < 1 || m > 12) return KHONG_HOP_LE('Tháng từ 1 đến 12');
  const toiDa = soNgayCuaThang(y, m);
  if (d < 1 || d > toiDa) return KHONG_HOP_LE(`Tháng ${pad2(m)}/${y} có ${toiDa} ngày`);
  return { ok: true, value: isoNgay(y, m, d) };
}

/**
 * Đọc giờ 24 giờ: '08:30', '8:30', '0830', '8h30', '8h', '8.30'. `chot`: nhận thêm '8', '830' (→ 08:00, 08:30).
 * 'AM' / 'PM' không dùng — ô giờ luôn 24 giờ.
 */
export function docGio(chu: string, opts: { chot?: boolean } = {}): KetQuaDoc {
  const s = chu.trim().toLowerCase();
  if (s === '') return { ok: true, value: '' };
  let h: number, mi: number;
  const tach = /^(\d{1,2})[:h.](\d{2})?$/.exec(s);
  if (tach && (tach[2] !== undefined || opts.chot)) {
    h = +tach[1]!; mi = tach[2] !== undefined ? +tach[2] : 0;
  } else if (/^\d{4}$/.test(s)) {
    h = +s.slice(0, 2); mi = +s.slice(2);
  } else if (opts.chot && /^\d{1,3}$/.test(s)) {
    h = s.length === 3 ? +s.slice(0, 1) : +s; mi = s.length === 3 ? +s.slice(1) : 0;
  } else {
    return KHONG_HOP_LE('Giờ gõ theo dạng HH:mm (24 giờ)');
  }
  if (h > 23) return KHONG_HOP_LE('Giờ từ 00 đến 23');
  if (mi > 59) return KHONG_HOP_LE('Phút từ 00 đến 59');
  return { ok: true, value: `${pad2(h)}:${pad2(mi)}` };
}

/** Đọc ngày giờ 'dd/mm/yyyy HH:mm' (dán 'yyyy-mm-ddTHH:mm' cũng được). `chot`: thiếu giờ → 00:00. */
export function docNgayGio(chu: string, opts: { chot?: boolean; homNay?: string } = {}): KetQuaDoc {
  const s = chu.trim();
  if (s === '') return { ok: true, value: '' };
  const so = /^\d{12}$/.test(s) ? `${s.slice(0, 8)} ${s.slice(8)}` : s;
  const m = /^(\S+?)(?:[ T]+(\S+))?$/.exec(so);
  if (!m) return KHONG_HOP_LE('Ngày giờ gõ theo dạng dd/mm/yyyy HH:mm');
  const ngay = docNgay(m[1]!, opts);
  if (!ngay.ok) return ngay;
  if (m[2] === undefined) {
    if (!opts.chot) return KHONG_HOP_LE('Chưa gõ giờ');
    return { ok: true, value: `${ngay.value}T00:00` };
  }
  const gio = docGio(m[2], opts);
  if (!gio.ok) return gio;
  return { ok: true, value: `${ngay.value}T${gio.value}` };
}

export function docTheoKieu(kieu: KieuO, chu: string, opts: { chot?: boolean; homNay?: string } = {}): KetQuaDoc {
  return kieu === 'date' ? docNgay(chu, opts) : kieu === 'time' ? docGio(chu, opts) : docNgayGio(chu, opts);
}

/**
 * Kiểm giới hạn min / max (so sánh chuỗi ISO cùng khuôn — như ô gốc). Ngày giờ: min / max chỉ có ngày thì so phần ngày.
 * Trả câu lỗi hoặc null.
 */
export function kiemGioiHan(kieu: KieuO, value: string, min?: string | number, max?: string | number): string | null {
  if (!value) return null;
  const lo = min === undefined || min === '' ? '' : String(min);
  const hi = max === undefined || max === '' ? '' : String(max);
  const cat = (a: string, b: string) => (kieu === 'datetime-local' && b.length === 10 ? a.slice(0, 10) : a);
  const hien = (x: string) => vietTheoKieu(kieu, x);
  if (lo && cat(value, lo) < lo) return `Không trước ${hien(lo)}`;
  if (hi && cat(value, hi) > hi) return `Không sau ${hien(hi)}`;
  return null;
}

// ───────────────────────── Gõ (tự chèn dấu) ─────────────────────────

/**
 * Tự chèn dấu khi gõ tới (không chèn khi xoá): ngày '01' → '01/', '01/12' → '01/12/', gõ liền '01122026' → '01/12/2026';
 * giờ '08' → '08:', '0830' → '08:30'; ngày giờ: đủ ngày thì thêm dấu cách, rồi như giờ. Chỉ giữ chữ số và dấu phân cách.
 */
export function goTuChen(kieu: KieuO, truoc: string, sau: string): string {
  const loc = (kieu === 'time' ? sau.replace(/[^\d:hH.]/g, '') : kieu === 'date' ? sau.replace(/[^\d/.\-]/g, '') : sau.replace(/[^\d/.\-: T]/g, ''))
    .replace(/([/.\-:])[/.\-:]+/g, '$1').replace(/ {2,}/g, ' '); // dấu đã tự chèn, người gõ thêm lần nữa → giữ một
  if (loc.length <= truoc.length) return loc; // đang xoá / sửa giữa chừng — để nguyên
  if (kieu === 'date') return chenNgay(loc);
  if (kieu === 'time') return chenGio(loc);
  // ngày giờ
  const i = loc.search(/[ T]/);
  if (i < 0) {
    if (/^\d{9,12}$/.test(loc)) return `${chenNgay(loc.slice(0, 8))} ${chenGio(loc.slice(8))}`;
    const n = chenNgay(loc);
    return /^\d{2}\/\d{2}\/\d{4}$/.test(n) ? `${n} ` : n;
  }
  return `${loc.slice(0, i)} ${chenGio(loc.slice(i + 1).replace(/^[ T]+/, ''))}`;
}

function chenNgay(s: string): string {
  if (/^\d+$/.test(s)) {
    const d = s.slice(0, 8);
    if (d.length <= 1) return d;
    if (d.length === 2) return `${d}/`;
    if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}${d.length === 4 ? '/' : ''}`;
    return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
  }
  if (/^\d{1,2}[/.\-]\d{2}$/.test(s)) return `${s}${s.match(/[/.\-]/)![0]}`;
  return s.slice(0, 10);
}

function chenGio(s: string): string {
  if (/^\d+$/.test(s)) {
    const d = s.slice(0, 4);
    if (d.length === 2) return `${d}:`;
    if (d.length > 2) return `${d.slice(0, 2)}:${d.slice(2)}`;
    return d;
  }
  return s.slice(0, 5);
}

/** Chữ đã gõ đủ hình (đủ ngày tháng năm 4 chữ số / đủ giờ phút) — lúc này sai mới báo đỏ ngay khi đang gõ. */
export function duHinh(kieu: KieuO, chu: string): boolean {
  const s = chu.trim();
  const ngay = /^(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4}|\d{8})$/;
  const gio = /^(\d{1,2}[:h.]\d{2}|\d{4})$/i;
  if (kieu === 'date') return ngay.test(s);
  if (kieu === 'time') return gio.test(s);
  const [a = '', b = ''] = s.split(/[ T]+/);
  return ngay.test(a) && gio.test(b);
}

// ───────────────────────── Lịch tháng ─────────────────────────

export const THU_VN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

/** 42 ô (6 tuần) của lịch tháng, tuần bắt đầu thứ Hai. `trongThang` = ngày thuộc tháng đang xem. */
export function oLichThang(y: number, m: number): { iso: string; d: number; trongThang: boolean }[] {
  const dau = new Date(Date.UTC(y, m - 1, 1));
  const lui = (dau.getUTCDay() + 6) % 7; // T2 = 0 … CN = 6
  const out: { iso: string; d: number; trongThang: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const x = new Date(Date.UTC(y, m - 1, 1 - lui + i));
    out.push({ iso: isoNgay(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()), d: x.getUTCDate(), trongThang: x.getUTCMonth() === m - 1 });
  }
  return out;
}

/** Cộng ngày vào 'yyyy-mm-dd'. */
export function congNgay(iso: string, n: number): string {
  const p = tachIso(iso)!;
  const x = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
  return isoNgay(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate());
}

/** Cộng tháng, giữ ngày (31/01 + 1 tháng → 28 / 29/02). */
export function congThang(iso: string, n: number): string {
  const p = tachIso(iso)!;
  const t = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(t / 12), m = (t % 12) + 1;
  return isoNgay(y, m, Math.min(p.d, soNgayCuaThang(y, m)));
}

/** Ngày có nằm trong [min, max] (phần ngày) không. */
export function trongKhoang(iso: string, min?: string | number, max?: string | number): boolean {
  const lo = min ? String(min).slice(0, 10) : '';
  const hi = max ? String(max).slice(0, 10) : '';
  return (!lo || iso >= lo) && (!hi || iso <= hi);
}
