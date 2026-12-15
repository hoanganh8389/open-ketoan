/**
 * Định dạng hiển thị: tiền (dấu chấm hàng nghìn kiểu Việt Nam), ngày dd/mm/yyyy.
 */
const moneyFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const moneyFmt2 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

/** 1234567 → "1.234.567"; 0 → "" khi blankZero (bảng số liệu kế toán thường để trống ô 0). */
export function money(v: number | null | undefined, opts: { blankZero?: boolean; decimals?: boolean } = {}): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  if (v === 0 && opts.blankZero) return '';
  return (opts.decimals ? moneyFmt2 : moneyFmt).format(v);
}

/** Đơn giá: giữ số lẻ (tới 4 chữ số, bỏ số 0 thừa) — 506018.52 → "506.018,52". Thành tiền vẫn tròn đồng (money). */
const priceFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });
export function price(v: number | null | undefined, opts: { blankZero?: boolean } = {}): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  if (v === 0 && opts.blankZero) return '';
  return priceFmt.format(v);
}

/** Làm tròn đơn giá sau khi quy đổi (gồm / chưa thuế, đổi ĐVT): giữ 4 chữ số lẻ, không ép về đồng. */
export const roundPrice = (n: number) => Math.round(n * 10000) / 10000;

/**
 * Đọc số người dùng gõ / dán theo kiểu Việt Nam: dấu chấm hàng nghìn, dấu phẩy thập phân ("506.018,52").
 * Không có dấu phẩy: "506.019" (nhóm 3 chữ số) là hàng nghìn, còn "506018.52" (dán từ Excel) là thập phân.
 * Trống → null. Làm tròn tới `decimals` chữ số lẻ.
 */
export function parseNum(s: string, decimals = 4): number | null {
  let t = String(s).replace(/[\s ]/g, '').replace(/[^\d.,-]/g, '');
  if (t === '' || t === '-') return null;
  if (t.includes(',')) {
    t = t.replace(/\./g, '');
    const i = t.lastIndexOf(',');
    t = `${t.slice(0, i).replace(/,/g, '')}.${t.slice(i + 1)}`;
  } else {
    const parts = t.split('.');
    if (parts.length > 1 && !(parts.length === 2 && parts[1]!.length !== 3)) t = parts.join('');
  }
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  const k = 10 ** decimals;
  return Math.round(n * k) / k;
}

// [2026-12-07 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T1: ngày / ngày giờ một kiểu dd/mm/yyyy, dd/mm/yyyy HH:mm theo giờ Việt Nam (không theo múi giờ máy, không cắt chuỗi UTC) (đóng góp)
/** Phần ngày giờ theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè). */
export type NgayGio = { y: number; m: number; d: number; hh: number; mi: number; coGio: boolean };
const VN_MS = 7 * 3600 * 1000;
const ISO_NGAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Chuỗi có giờ nhưng không ghi múi giờ (giờ ghi sẵn theo Việt Nam): lấy đúng chữ số, không đổi múi. */
const ISO_KHONG_MUI = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;
const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Đọc giá trị ngày / thời điểm → phần ngày giờ giờ Việt Nam. `YYYY-MM-DD` giữ nguyên ngày (không giờ);
 * thời điểm có múi giờ (`…Z`, `…+07:00`) hoặc đối tượng Date đổi về giờ Việt Nam; không đọc được → null.
 */
export function ngayGioVN(v: string | Date | number | null | undefined): NgayGio | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string') {
    const s = v.trim();
    const a = ISO_NGAY.exec(s);
    if (a) return { y: +a[1]!, m: +a[2]!, d: +a[3]!, hh: 0, mi: 0, coGio: false };
    const b = ISO_KHONG_MUI.exec(s);
    if (b) return { y: +b[1]!, m: +b[2]!, d: +b[3]!, hh: +b[4]!, mi: +b[5]!, coGio: true };
    if (!/^\d{4}-\d{2}-\d{2}T/.test(s)) return null;
  }
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  if (!Number.isFinite(t)) return null;
  const x = new Date(t + VN_MS);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate(), hh: x.getUTCHours(), mi: x.getUTCMinutes(), coGio: true };
}

/** "2026-10-05" → "05/10/2026"; thời điểm có múi giờ lấy ngày theo giờ Việt Nam ("2026-12-03T18:00:00Z" → "04/12/2026"). Không phải ngày → giữ nguyên chữ. */
export function date(v: string | null | undefined): string {
  if (!v) return '';
  const p = ngayGioVN(v);
  return p ? `${pad2(p.d)}/${pad2(p.m)}/${p.y}` : String(v);
}

/** Thời điểm → "dd/mm/yyyy HH:mm" giờ Việt Nam, 24 giờ, không giây. Chỉ có ngày → "dd/mm/yyyy". Không phải ngày → giữ nguyên chữ. */
export function dateTime(v: string | Date | null | undefined): string {
  if (!v) return '';
  const p = ngayGioVN(v);
  if (!p) return String(v);
  const ngay = `${pad2(p.d)}/${pad2(p.m)}/${p.y}`;
  return p.coGio ? `${ngay} ${pad2(p.hh)}:${pad2(p.mi)}` : ngay;
}

/** Kỳ "2026-12-01" – "2026-12-07" → "01/12/2026 – 07/12/2026" (tiêu đề Excel, dòng chú thích); thiếu một đầu thì chỉ ghi đầu có. */
export function kyNgay(from?: string | null, to?: string | null): string {
  return [from, to].filter(Boolean).map((x) => date(x)).join(' – ');
}

/** Giá trị ô Excel ngày thật (ExcelJS ghi Date theo UTC → dựng từ phần giờ Việt Nam để Excel hiện đúng giờ Việt Nam). Không phải ngày → null. */
export function ngayExcel(v: string | Date | number | null | undefined, coGio = false): Date | null {
  const p = ngayGioVN(v);
  if (!p) return null;
  return new Date(Date.UTC(p.y, p.m - 1, p.d, coGio ? p.hh : 0, coGio ? p.mi : 0));
}

/** Ngày hôm nay dạng YYYY-MM-DD (giờ máy). */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function firstDayOfMonth(): string {
  return `${today().slice(0, 7)}-01`;
}

/* ---------------------------------------------------------------------------
 * Kỳ xem báo cáo.
 * - PERIOD_PRESETS: các kỳ chọn nhanh ở ô lọc (tháng này, tháng trước, quý, năm…).
 * - Kỳ người dùng chọn gần nhất được nhớ trong phiên làm việc (sessionStorage), để mở
 *   báo cáo khác vẫn đúng kỳ đang xem, không phải chọn lại ngày.
 * ------------------------------------------------------------------------- */
const iso = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthRange = (y: number, m: number, months = 1): [string, string] => [iso(new Date(y, m, 1)), iso(new Date(y, m + months, 0))];

// [2026-11-11 Nguyễn Văn Thủy] thêm kỳ hôm qua, tuần này, cả tháng / quý / năm (đóng góp)
export const PERIOD_PRESETS: { key: string; label: string; range: () => [string, string] }[] = [
  { key: 'today', label: 'Hôm nay', range: () => [today(), today()] },
  { key: 'yesterday', label: 'Hôm qua', range: () => { const d = new Date(); d.setDate(d.getDate() - 1); return [iso(d), iso(d)]; } },
  { key: 'this-week', label: 'Tuần này', range: () => { const n = new Date(); const d = new Date(n); d.setDate(n.getDate() - ((n.getDay() + 6) % 7)); return [iso(d), today()]; } },
  { key: 'this-month', label: 'Đầu tháng đến nay', range: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), today()]; } },
  { key: 'full-month', label: 'Cả tháng này', range: () => { const n = new Date(); return monthRange(n.getFullYear(), n.getMonth()); } },
  { key: 'last-month', label: 'Tháng trước', range: () => { const n = new Date(); return monthRange(n.getFullYear(), n.getMonth() - 1); } },
  { key: 'this-quarter', label: 'Đầu quý đến nay', range: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), Math.floor(n.getMonth() / 3) * 3, 1)), today()]; } },
  { key: 'full-quarter', label: 'Cả quý này', range: () => { const n = new Date(); return monthRange(n.getFullYear(), Math.floor(n.getMonth() / 3) * 3, 3); } },
  { key: 'last-quarter', label: 'Quý trước', range: () => { const n = new Date(); return monthRange(n.getFullYear(), Math.floor(n.getMonth() / 3) * 3 - 3, 3); } },
  { key: 'this-year', label: 'Đầu năm đến nay', range: () => [`${new Date().getFullYear()}-01-01`, today()] },
  { key: 'full-year', label: 'Cả năm nay', range: () => { const y = new Date().getFullYear(); return [`${y}-01-01`, `${y}-12-31`]; } },
  { key: 'last-year', label: 'Năm trước', range: () => { const y = new Date().getFullYear() - 1; return [`${y}-01-01`, `${y}-12-31`]; } },
];
/** Kỳ có sẵn khớp đúng khoảng ngày (để ô Kỳ hiện tên); không khớp → '' (Tuỳ chọn). */
export const presetOf = (from: string, to: string) => PERIOD_PRESETS.find((p) => { const [a, b] = p.range(); return a === from && b === to; })?.key ?? '';

const PERIOD_KEY = 'ketoan.period';
function storedPeriod(): { from: string; to: string } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(PERIOD_KEY) ?? 'null');
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v.from) && /^\d{4}-\d{2}-\d{2}$/.test(v.to) ? v : null;
  } catch {
    return null;
  }
}
/** Nhớ kỳ vừa chọn cho các màn mở sau. */
export function rememberPeriod(from: string, to: string): void {
  try { sessionStorage.setItem(PERIOD_KEY, JSON.stringify({ from, to })); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện (chế độ riêng tư: bỏ qua) */ }
}
/**
 * Ngày bắt đầu mặc định của ô lọc: kỳ đã chọn gần nhất trong phiên, chưa chọn thì HÔM NAY — màn danh sách, nhật ký
 * mở ra chỉ tải số liệu trong ngày cho nhẹ, đỡ rối. Báo cáo theo kỳ (báo cáo tài chính, cân đối, thuế, nhập xuất tồn…)
 * dùng periodFrom().
 */
export const defaultFrom = (): string => storedPeriod()?.from ?? today();
/** Ngày bắt đầu mặc định của báo cáo theo kỳ: kỳ đã chọn gần nhất, chưa chọn thì đầu tháng này. */
export const periodFrom = (): string => storedPeriod()?.from ?? firstDayOfMonth();
/** Ngày kết thúc mặc định của ô lọc: kỳ đã chọn gần nhất, chưa chọn thì hôm nay. */
export const defaultTo = (): string => storedPeriod()?.to ?? today();

/** Kỳ của sổ, báo cáo: "Tháng 11 năm 2026", "Quý 4 năm 2026", "Năm 2026", còn lại "Từ ngày … đến ngày …". */
export function kyText(from: string, to: string): string {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const lastDay = new Date(ty!, tm!, 0).getDate();
  if (fd === 1 && td === lastDay && fy === ty) {
    if (fm === tm) return `Tháng ${fm} năm ${fy}`;
    if (fm === 1 && tm === 12) return `Năm ${fy}`;
    if ((fm! - 1) % 3 === 0 && tm === fm! + 2) return `Quý ${(fm! + 2) / 3} năm ${fy}`;
  }
  return `Từ ngày ${date(from)} đến ngày ${date(to)}`;
}
