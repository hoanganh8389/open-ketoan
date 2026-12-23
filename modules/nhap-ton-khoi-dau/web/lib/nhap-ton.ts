// [2026-12-21 07:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: logic thuần của màn nhập tồn khởi đầu từ tệp tồn bán lẻ 8 cột (đọc số, dòng bỏ, tồn âm, giá vốn 0, CCDC theo ngưỡng, gộp ĐVT, cây nhóm, lô ghi) (đóng góp)
/**
 * Màn Nhập tồn khởi đầu (TI17) — logic thuần, không gọi API, không React: test ở `test/nhap-ton.test.ts`.
 *
 * Tệp vào (sheet tổng hợp, 8 cột): Loại hàng · Nhóm hàng · Mã hàng · Mã vạch · Tên hàng · Giá bán · Giá vốn · Tồn kho.
 * Luật (phiếu NT-KHO-018, sợi `inventory.opening-stock-import`):
 *   R02 Loại hàng = nhóm cấp 1, Nhóm hàng = nhóm cấp 2 (cây DM11).
 *   R04 Tồn âm ghi 0 kèm cảnh báo; giá vốn 0 / trống thì không ghi giá vốn đầu kỳ, cảnh báo; nhóm dòng giả "Chạy Pot" bỏ.
 *   R05 Trùng tên → gợi ý gộp một mặt hàng hai ĐVT (tỉ lệ từ giá bán), người nhập PHẢI xác nhận; tồn, giá vốn quy về ĐVT nhỏ.
 *   R06 Vật tư tiêu hao, hàng ghi là tài sản có giá vốn dưới ngưỡng TSCĐ (30 triệu) → nhóm CCDC; đổi được từng dòng.
 * Giá vốn giữ 2 chữ số thập phân (Q3).
 */

/** Ngưỡng nguyên giá TSCĐ (Q1, NT-KHO-018): dưới ngưỡng thì vào CCDC. */
export const NGUONG_TSCD = 30_000_000;
/** Tên hàng tối đa (ITEM-BLOCK-004 của danh mục). */
export const TEN_TOI_DA = 50;
/** Số mặt hàng mỗi lần gọi core.catalog.import. */
export const LO_GHI = 100;

/** Các cột của tệp, theo thứ tự; `aliases` là tên khác hay gặp (không dấu, không phân biệt hoa thường). */
export const COT_TEP = [
  { key: 'loai', header: 'Loại hàng', aliases: ['loai hang', 'loai'] },
  { key: 'nhom', header: 'Nhóm hàng', aliases: ['nhom hang(3 cap)', 'nhom hang (3 cap)', 'nhom hang', 'nhom'] },
  { key: 'ma', header: 'Mã hàng', aliases: ['ma hang', 'ma sp', 'ma'] },
  { key: 'maVach', header: 'Mã vạch', aliases: ['ma vach', 'barcode'] },
  { key: 'ten', header: 'Tên hàng', aliases: ['ten hang', 'ten'] },
  { key: 'giaBan', header: 'Giá bán', aliases: ['gia ban'] },
  { key: 'giaVon', header: 'Giá vốn', aliases: ['gia von'] },
  { key: 'ton', header: 'Tồn kho', aliases: ['ton kho', 'ton', 'so luong ton'] },
  // [2026-12-21 11:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: cột thứ 9 (không bắt buộc) — ĐVT bán của dòng; có thì điền sẵn ĐVT, không phải chọn tay (đóng góp)
  { key: 'dvt', header: 'ĐVT bán', aliases: ['dvt ban', 'dvt', 'don vi tinh', 'don vi'] },
] as const;
export type KhoaCot = (typeof COT_TEP)[number]['key'];

/** Bỏ dấu, gộp khoảng trắng, chữ thường — để so tên nhóm / tên hàng. */
export const chuanTen = (s: string | null | undefined): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Đọc số từ ô Excel đã định dạng ("13,000", "53,448.27", "0.25", "-8") hoặc gõ tay kiểu Việt ("13.000", "0,25").
 * Trống / không phải số → null.
 */
export function docSo(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = v.replace(/\s/g, '').replace(/^\((.*)\)$/, '-$1');
  if (!s) return null;
  const phay = s.lastIndexOf(','); const cham = s.lastIndexOf('.');
  if (phay >= 0 && cham >= 0) s = phay > cham ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (phay >= 0) s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (cham >= 0 && /^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Làm tròn 2 chữ số (giá vốn — Q3). */
export const tron2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** Một dòng đọc từ tệp. `row` = số dòng Excel thật. */
export interface DongTep { row: number; loai: string; nhom: string; ma: string; maVach: string; ten: string; giaBan: number | null; giaVon: number | null; ton: number | null; /** ĐVT bán đọc từ tệp; trống = chọn trên màn. */ dvt?: string }

/** Mã cảnh báo của một dòng (màn dịch qua `canh_bao.<mã>`). */
export type CanhBao = 'ton_am' | 'gia_von_0' | 'ten_dai' | 'ton_le' | 'trung_ten' | 'tscd_lon';
/** Nơi một dòng đi vào: hàng hoá (kho hàng), CCDC (kho vật tư), hoặc không nhập (khai ở phân hệ tài sản). */
export type Dich = 'hang' | 'ccdc' | 'khong';

export interface DongNhap extends DongTep {
  /** Tên sẽ ghi (≤ 50 ký tự; người nhập sửa được). */
  tenGhi: string;
  /** Tồn sẽ ghi (tồn âm → 0; người nhập sửa được, không âm). */
  tonGhi: number;
  /** Giá vốn đầu kỳ sẽ ghi; null = không ghi (giá vốn 0 / trống). */
  giaVonGhi: number | null;
  dich: Dich;
  canhBao: CanhBao[];
  /** ĐVT nhỏ nhất của mặt hàng: lấy từ cột ĐVT bán nếu có, sửa được; trống = chưa chọn (không ghi được). */
  dvt: string;
}

/** Dòng phải bỏ ngay từ đầu (R04): nhóm dòng giả bán chạy chương trình. */
export const laDongBo = (d: Pick<DongTep, 'nhom'>): boolean => chuanTen(d.nhom) === 'chay pot';
const laVatTu = (nhom: string) => chuanTen(nhom).includes('vat tu');
const laTaiSan = (nhom: string) => /^tai san/.test(chuanTen(nhom));

/** Đọc một dòng đã ghép cột (giá trị chuỗi như trình nhập Excel trả). Dòng trống trả null. */
export function docDong(raw: Partial<Record<KhoaCot, string>>, row: number): DongTep | null {
  const s = (k: KhoaCot) => (raw[k] ?? '').toString().trim();
  if (!s('ma') && !s('ten')) return null;
  return { row, loai: s('loai'), nhom: s('nhom'), ma: s('ma'), maVach: s('maVach'), ten: s('ten').replace(/\s+/g, ' '), giaBan: docSo(s('giaBan')), giaVon: docSo(s('giaVon')), ton: docSo(s('ton')), dvt: s('dvt').replace(/\s+/g, ' ') };
}

/** Kiểm lỗi chặn của dòng tệp (thiếu mã, mã có khoảng trắng / dài, thiếu tên, thiếu nhóm, tồn không phải số). */
export function loiDong(d: DongTep): string[] {
  const e: string[] = [];
  if (!d.ma) e.push('thieu_ma');
  else if (/\s/.test(d.ma)) e.push('ma_khoang_trang');
  else if (d.ma.length > 64) e.push('ma_dai');
  if (!d.ten) e.push('thieu_ten');
  if (!d.loai || !d.nhom) e.push('thieu_nhom');
  if (d.ton === null) e.push('ton_khong_so');
  return e;
}

/** Chuẩn hoá các dòng đã đọc theo R04 / R06; dòng bỏ (Chạy Pot) không có trong kết quả. */
export function chuanHoa(dongs: DongTep[], nguong = NGUONG_TSCD): DongNhap[] {
  const out: DongNhap[] = [];
  const demTen = new Map<string, number>();
  for (const d of dongs) if (!laDongBo(d)) demTen.set(chuanTen(d.ten), (demTen.get(chuanTen(d.ten)) ?? 0) + 1);
  for (const d of dongs) {
    if (laDongBo(d)) continue;
    const cb: CanhBao[] = [];
    const ton = d.ton ?? 0;
    if (ton < 0) cb.push('ton_am');
    if (ton > 0 && !(d.giaVon && d.giaVon > 0)) cb.push('gia_von_0');
    if (!Number.isInteger(ton)) cb.push('ton_le');
    if (d.ten.length > TEN_TOI_DA) cb.push('ten_dai');
    if ((demTen.get(chuanTen(d.ten)) ?? 0) > 1) cb.push('trung_ten');
    let dich: Dich = 'hang';
    if (laVatTu(d.nhom)) dich = 'ccdc';
    else if (laTaiSan(d.nhom)) {
      if ((d.giaVon ?? 0) < nguong) dich = 'ccdc';
      else { dich = 'khong'; cb.push('tscd_lon'); }
    }
    out.push({ ...d, tenGhi: d.ten.slice(0, TEN_TOI_DA).trim(), tonGhi: Math.max(0, ton), giaVonGhi: d.giaVon && d.giaVon > 0 ? tron2(d.giaVon) : null, dich, canhBao: cb, dvt: d.dvt ?? '' });
  }
  return out;
}

/** Cặp trùng tên đề xuất gộp: `nho` = ĐVT nhỏ (giá bán thấp), `lon` = ĐVT lớn. Trạng thái do người nhập chọn (Q2: bắt buộc xác nhận). */
export interface CapGop { khoa: string; nho: string; lon: string; tiLeGoiY: number | null; tiLe: number | null; trangThai: 'cho' | 'gop' | 'tach'; dvtLon: string }

/** Tìm cặp trùng tên (đúng 2 dòng cùng tên); nhóm 3 dòng trở lên không gợi ý, để người nhập sửa tên. Mã của dòng (`ma`) làm khoá. */
export function timCapGop(dongs: DongNhap[]): CapGop[] {
  const theoTen = new Map<string, DongNhap[]>();
  for (const d of dongs) { const k = chuanTen(d.ten); theoTen.set(k, [...(theoTen.get(k) ?? []), d]); }
  const out: CapGop[] = [];
  for (const [k, ds] of theoTen) {
    if (ds.length !== 2) continue;
    const [a, b] = [...ds].sort((x, y) => (x.giaBan ?? 0) - (y.giaBan ?? 0)) as [DongNhap, DongNhap];
    // Gợi ý tỉ lệ: ưu tiên từ tồn (tệp ghi cùng lượng tồn ở hai ĐVT: 1656 lon / 69 thùng = 24), không ra số nguyên khớp thì từ giá bán.
    const tlTon = a.tonGhi > 0 && b.tonGhi > 0 ? Math.round(a.tonGhi / b.tonGhi) : 0;
    const tl = tlTon > 1 && Math.floor(a.tonGhi / tlTon + 1e-9) === Math.floor(b.tonGhi + 1e-9) ? tlTon
      : a.giaBan && b.giaBan && b.giaBan > a.giaBan ? Math.round(b.giaBan / a.giaBan) : null;
    out.push({ khoa: k, nho: a.ma, lon: b.ma, tiLeGoiY: tl && tl > 1 ? tl : null, tiLe: null, trangThai: 'cho', dvtLon: b.dvt && b.dvt.toLowerCase() !== a.dvt.toLowerCase() ? b.dvt : '' });
  }
  return out;
}

// [2026-12-22 11:30 AM Võ Hoàng] NGHIEM-THU — NT-KHO-018: tệp bán lẻ ghi CÙNG một lượng tồn ở mọi ĐVT (69 thùng = 1656 lon); gộp lấy tồn dòng ĐVT nhỏ, không cộng dòng lớn (đóng góp)
/**
 * Tồn hai dòng của cặp gộp có khớp nhau không: tệp bán lẻ ghi cùng một lượng tồn ở mọi ĐVT, dòng ĐVT lớn là phần nguyên
 * của tồn ĐVT nhỏ chia tỉ lệ (1657 lon → 69 thùng). Không khớp thì vẫn lấy tồn ĐVT nhỏ, màn cảnh báo để người nhập xem lại.
 */
export function tonCapKhop(nho: Pick<DongNhap, 'tonGhi'>, lon: Pick<DongNhap, 'tonGhi'>, tiLe: number | null): boolean {
  if (!tiLe || tiLe <= 1) return true;
  return Math.floor(nho.tonGhi / tiLe + 1e-9) === Math.floor(lon.tonGhi + 1e-9);
}

/** Nhóm hàng đang có (GET /api/v1/item-classes/group). */
export interface NhomCo { code: string; name: string; parentCode: string | null; skuCode?: string | null; role?: string | null; isActive?: boolean }
/** Nhóm cần tạo, theo thứ tự (cha trước con). */
export interface NhomMoi { code: string; name: string; parentCode: string | null; skuCode?: string }
export interface KetQuaCay { tao: NhomMoi[]; /** "loai|nhom" (đã chuẩn) hoặc "ccdc|nhom" → mã nhóm. */ maNhom: Map<string, string>; loi: string[] }

/** Mã nhóm mới: tiền tố TK (tồn khởi đầu) + tên không dấu. */
export function maNhomTuTen(ten: string, daCo: Set<string>): string {
  const goc = `TK-${chuanTen(ten).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '')}`.slice(0, 40) || 'TK-NHOM';
  let ma = goc; let i = 2;
  while (daCo.has(ma)) ma = `${goc}-${i++}`;
  daCo.add(ma);
  return ma;
}

/**
 * Dựng cây nhóm 2 cấp (R02) trên cây đang có: tìm theo TÊN ở đúng cấp, không có thì tạo.
 * Mã ngắn (skuCode) theo luật nhóm của danh mục: cấp 1 = 2 chữ số không bắt đầu bằng 0, cấp 2 = 3 ký tự, chọn số còn trống.
 * Dòng CCDC đi dưới nhóm cố định vai trò `tool` (mã linh động, nhóm con không mang mã ngắn).
 */
export function dungCay(dongs: DongNhap[], co: NhomCo[]): KetQuaCay {
  const tao: NhomMoi[] = [];
  const maNhom = new Map<string, string>();
  const loi: string[] = [];
  const daCo = new Set(co.map((c) => c.code));
  const tat = [...co.map((c) => ({ code: c.code, name: c.name, parentCode: c.parentCode ?? null, skuCode: c.skuCode ?? '' }))];
  const con = (cha: string | null) => tat.filter((c) => (c.parentCode ?? null) === cha);
  const timTen = (cha: string | null, ten: string) => con(cha).find((c) => chuanTen(c.name) === chuanTen(ten));
  const maNganTrong = (cha: string | null): string => {
    const dung = new Set(con(cha).map((c) => (c.skuCode ?? '').toUpperCase()));
    if (!cha) { for (let n = 10; n <= 99; n++) if (!dung.has(String(n))) return String(n); return ''; }
    for (let n = 1; n <= 999; n++) { const s = String(n).padStart(3, '0'); if (!dung.has(s)) return s; }
    return '';
  };
  const lay = (cha: string | null, ten: string, coMaNgan: boolean): string | null => {
    const c = timTen(cha, ten);
    if (c) return c.code;
    const skuCode = coMaNgan ? maNganTrong(cha) : '';
    if (coMaNgan && !skuCode) { loi.push(`het_ma_ngan:${ten}`); return null; }
    const moi = { code: maNhomTuTen(ten, daCo), name: ten, parentCode: cha, ...(coMaNgan ? { skuCode } : {}) };
    tao.push(moi); tat.push({ ...moi, skuCode });
    return moi.code;
  };
  const ccdc = co.find((c) => c.role === 'tool' && !c.parentCode);
  for (const d of dongs) {
    if (d.dich === 'khong') continue;
    if (d.dich === 'ccdc') {
      const k = `ccdc|${chuanTen(d.nhom)}`;
      if (maNhom.has(k)) continue;
      if (!ccdc) { if (!loi.includes('thieu_nhom_ccdc')) loi.push('thieu_nhom_ccdc'); continue; }
      const m = lay(ccdc.code, d.nhom, false);
      if (m) maNhom.set(k, m);
      continue;
    }
    const k = `${chuanTen(d.loai)}|${chuanTen(d.nhom)}`;
    if (maNhom.has(k)) continue;
    const cap1 = lay(null, d.loai, true);
    const cap2 = cap1 ? lay(cap1, d.nhom, true) : null;
    if (cap2) maNhom.set(k, cap2);
  }
  return { tao, maNhom, loi };
}

export const khoaNhom = (d: DongNhap): string => (d.dich === 'ccdc' ? `ccdc|${chuanTen(d.nhom)}` : `${chuanTen(d.loai)}|${chuanTen(d.nhom)}`);

/** Một mặt hàng gửi core.catalog.import. */
export interface HangGhi { sku: string; name: string; unit: string; groupCode: string; barcode?: string; description?: string; note?: string; units: { unit: string; ratio: number; isDefault?: boolean; isPurchaseDefault?: boolean }[] }
/** Kế hoạch ghi: mặt hàng, giá bán, dòng cân tồn, giá vốn đầu kỳ, và lý do chưa ghi được. */
export interface KeHoach {
  hang: HangGhi[];
  gia: { sku: string; unit: string; price: number }[];
  ton: { row: number; kho: string; sku: string; name: string; qty: number }[];
  giaVon: { sku: string; unitCost: number }[];
  chan: string[];
  /** Cặp gộp có tồn dòng ĐVT lớn không khớp tồn dòng ĐVT nhỏ (mã dòng nhỏ) — chỉ cảnh báo, không chặn. */
  lech: string[];
  tongGiaTri: number;
}

/**
 * Dựng kế hoạch ghi từ các dòng đã chuẩn hoá, cặp gộp đã quyết, cây nhóm, kho hàng / kho vật tư.
 * Chặn khi: còn cặp trùng tên chưa quyết (Q2), dòng chưa chọn ĐVT, cặp gộp thiếu ĐVT lớn / tỉ lệ, nhóm chưa dựng được.
 */
export function lapKeHoach(dongs: DongNhap[], caps: CapGop[], cay: Pick<KetQuaCay, 'maNhom'>, kho: { hang: string; ccdc: string }): KeHoach {
  const kh: KeHoach = { hang: [], gia: [], ton: [], giaVon: [], chan: [], lech: [], tongGiaTri: 0 };
  const theoMa = new Map(dongs.map((d) => [d.ma, d]));
  const capCua = new Map<string, CapGop>();
  for (const c of caps) { capCua.set(c.nho, c); capCua.set(c.lon, c); if (c.trangThai === 'cho') kh.chan.push(`cap_cho:${c.nho}`); }
  for (const d of dongs) {
    if (d.dich === 'khong') continue;
    const cap = capCua.get(d.ma);
    if (cap?.trangThai === 'gop' && cap.lon === d.ma) continue; // dòng ĐVT lớn đã gộp vào dòng ĐVT nhỏ
    const groupCode = cay.maNhom.get(khoaNhom(d));
    if (!groupCode) { kh.chan.push(`thieu_nhom:${d.ma}`); continue; }
    if (!d.dvt) { kh.chan.push(`thieu_dvt:${d.ma}`); continue; }
    const units: HangGhi['units'] = [{ unit: d.dvt, ratio: 1, isDefault: true, isPurchaseDefault: true }];
    let ton = d.tonGhi; let giaVon = d.giaVonGhi; let ten = d.tenGhi;
    let note: string | undefined;
    if (cap?.trangThai === 'gop') {
      const lon = theoMa.get(cap.lon)!;
      if (!cap.dvtLon || !cap.tiLe || cap.tiLe <= 1 || cap.dvtLon.toLowerCase() === d.dvt.toLowerCase()) { kh.chan.push(`cap_thieu:${d.ma}`); continue; }
      units.push({ unit: cap.dvtLon, ratio: cap.tiLe });
      // Hai dòng là CÙNG một lượng tồn ghi theo hai ĐVT: lấy tồn và giá vốn của dòng ĐVT nhỏ; dòng nhỏ thiếu giá vốn thì quy từ dòng lớn.
      ton = d.tonGhi;
      giaVon = d.giaVonGhi ?? (lon.giaVonGhi === null ? null : tron2(lon.giaVonGhi / cap.tiLe));
      if (!tonCapKhop(d, lon, cap.tiLe)) kh.lech.push(d.ma);
      note = `Mã cũ ĐVT ${cap.dvtLon}: ${lon.ma}${lon.maVach ? ` (mã vạch ${lon.maVach})` : ''}`;
      if (lon.giaBan) kh.gia.push({ sku: d.ma, unit: cap.dvtLon, price: lon.giaBan });
    } else if (cap?.trangThai === 'tach' && cap.lon === d.ma) {
      ten = `${d.tenGhi.slice(0, TEN_TOI_DA - 3 - (cap.dvtLon || 'lớn').length)} (${cap.dvtLon || 'lớn'})`;
    }
    kh.hang.push({ sku: d.ma, name: ten, unit: d.dvt, groupCode, units, ...(d.maVach ? { barcode: d.maVach } : {}), ...(d.ten.length > TEN_TOI_DA ? { description: d.ten } : {}), ...(note ? { note } : {}) });
    if (d.giaBan) kh.gia.push({ sku: d.ma, unit: d.dvt, price: d.giaBan });
    if (ton > 0) kh.ton.push({ row: d.row, kho: d.dich === 'ccdc' ? kho.ccdc : kho.hang, sku: d.ma, name: ten, qty: ton });
    if (giaVon !== null && ton > 0) { kh.giaVon.push({ sku: d.ma, unitCost: giaVon }); if (d.dich === 'hang') kh.tongGiaTri += ton * giaVon; }
  }
  kh.tongGiaTri = tron2(kh.tongGiaTri);
  if (!kho.hang) kh.chan.push('thieu_kho');
  if (!kho.ccdc && dongs.some((d) => d.dich === 'ccdc')) kh.chan.push('thieu_kho_ccdc');
  return kh;
}

/** Tên ĐVT theo cách viết trong danh mục ĐVT ("hộp" → "Hộp"); tên chưa có giữ nguyên (danh mục tự thêm khi ghi mặt hàng). */
export function dvtTheoDanhMuc(dvt: string, coSan: string[]): string {
  const k = chuanTen(dvt);
  return coSan.find((x) => chuanTen(x) === k) ?? dvt.trim();
}

/** Tồn người nhập gõ lại: không âm, giữ tối đa 3 chữ số thập phân (hàng cân ký); không phải số → null (giữ giá trị cũ). */
export function tonNhapTay(v: string): number | null {
  // Gõ tay kiểu Việt: một dấu phẩy là dấu thập phân ("0,385" = 0.385), không phải phân cách nghìn như ô Excel đã định dạng.
  const t = v.trim();
  const n = docSo(/^-?\d+,\d+$/.test(t) ? t.replace(',', '.') : t);
  if (n === null) return v.trim() === '' ? 0 : null;
  return Math.max(0, Math.round(n * 1000) / 1000);
}

// [2026-12-22 12:20 AM Võ Hoàng] NGHIEM-THU — NT-KHO-018: vết sửa tay tồn ghi vào diễn giải phiếu cân tồn; lịch sử nhập đọc từ khoá chứng từ (đóng góp)
/** Độ dài tối đa diễn giải phiếu cân tồn (`note` của POST /api/v1/stock/init/reconcile/import). */
export const GHI_CHU_TOI_DA = 500;
/** Tồn ghi mặc định của dòng khi chưa sửa tay (tồn âm → 0). */
export const tonMacDinh = (d: Pick<DongTep, 'ton'>): number => Math.max(0, d.ton ?? 0);
/** Dòng người nhập đã gõ lại tồn (khác tồn mặc định). */
export const daSuaTon = (d: Pick<DongNhap, 'ton' | 'tonGhi'>): boolean => d.tonGhi !== tonMacDinh(d);

/**
 * Diễn giải phiếu cân tồn: nguồn, ngày cân tồn, và các dòng đã sửa tay "mã: tệp X → Y".
 * Dài quá 500 ký tự thì dừng và ghi "… và N dòng khác". `dinhDangSo` để màn hiển thị số theo ngôn ngữ.
 */
export function ghiChuCanTon(dongs: DongNhap[], ngay: string, nhan: { dau: string; sua: (n: number) => string; con: (n: number) => string }, dinhDangSo: (n: number) => string = String): string {
  const sua = dongs.filter((d) => d.dich !== 'khong' && daSuaTon(d));
  const dau = nhan.dau.replace('{ngay}', ngay.split('-').reverse().join('/'));
  if (!sua.length) return dau.slice(0, GHI_CHU_TOI_DA);
  let out = `${dau} ${nhan.sua(sua.length)}`;
  for (const [i, d] of sua.entries()) {
    const muc = `${i ? '; ' : ' '}${d.ma}: ${dinhDangSo(d.ton ?? 0)} → ${dinhDangSo(d.tonGhi)}`;
    const duoi = i < sua.length - 1 ? `; ${nhan.con(sua.length - i)}` : '';
    if ((out + muc + duoi).length > GHI_CHU_TOI_DA) return `${out}; ${nhan.con(sua.length - i)}`.slice(0, GHI_CHU_TOI_DA);
    out += muc;
  }
  return out;
}

/** Một phiếu cân tồn của màn này, đọc từ khoá `khoi-dau:can-ton:<chi nhánh>:<kho>:<yymmddhhmmss UTC>:<phần>`. */
export interface PhieuKhoiDau { branchCode: string; kho: string; luc: string }
export const TIEN_TO_KHOA = 'khoi-dau:can-ton:';
export function docKhoaPhieu(docKey: string): PhieuKhoiDau | null {
  if (!docKey.startsWith(TIEN_TO_KHOA)) return null;
  const [branchCode = '', kho = '', st = ''] = docKey.slice(TIEN_TO_KHOA.length).split(':');
  const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(st);
  return { branchCode, kho, luc: m ? `20${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : '' };
}

/** Cắt danh sách thành từng lô (để gọi API theo lô; không phải chia tiền). */
export const theoLo = <T>(xs: T[], n = LO_GHI): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Kỳ giá vốn đầu kỳ: tháng ngay sau ngày cân tồn ("2026-10-31" → "2026-11"). */
export function kyGiaVon(ngay: string): string {
  const [y, m] = ngay.split('-').map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}
