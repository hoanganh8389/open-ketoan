// [2026-12-11 07:30 PM Nguyễn Văn Thủy] BGM — Bảng giá mua: so sánh giá mua giữa các NCC theo hợp đồng (đơn vị thực hiện, ngày áp dụng, SL dự kiến);
//   giá sau CK tính bằng chính bộ máy tính phiếu (computeDoc) trên một đơn đặt giả định — khớp giá khi lập đơn thật (đóng góp)
/**
 * SO SÁNH GIÁ MUA (màn Mua hàng › Bảng giá mua, tài liệu 55):
 *   - Mỗi (mặt hàng × NCC × hợp đồng) cho MỘT kết quả: có giá (đơn giá gốc chưa thuế, CK, đơn giá sau CK) hoặc lý do bị loại + cách xử lý.
 *   - Giá lấy từ bảng giá mua của hợp đồng (supplier_products có contractCode), đúng đơn vị: giá riêng đơn vị → cấp trên → Công ty (priceFor).
 *   - Giá gồm thuế quy về chưa thuế (chuẩn so sánh: giá TRƯỚC VAT); ĐVT quy theo tỉ lệ của mặt hàng.
 *   - CK (bảng CK theo mã, CK bậc số lượng, CK trên đơn ghi riêng mã) lấy từ chính sách đang áp cho đơn đặt giả định 1 dòng.
 *   - Một NCC có từ 2 hợp đồng cùng cho giá hợp lệ → không tự chọn: tách ra "Nhiều hợp đồng cùng thoả mãn" (cần xác nhận).
 */
import { computeDoc, TAX_RATE, type PDoc, type Policy } from './engine.js';
import { roundMoney } from '@ketoan/contracts';
import { priceFor, ratioOf, type ProductUnit, type SupplierProduct } from './gia-mua.js';

export interface HopDongSoSanh { code: string; name?: string; partnerCode: string; status: string; startDate: string | null; endDate: string | null; branchCodes: string[] }
export type MaKetQua = 'ok' | 'chua_co_gia' | 'khong_ap_dung_dv' | 'het_hieu_luc' | 'chua_hieu_luc' | 'chua_duyet' | 'gia_khong_hieu_luc' | 'nhieu_hop_dong' | 'chua_quy_doi_dvt' | 'khong_du_quyen';
export interface KetQuaGia {
  code: MaKetQua;
  /** Thông báo ngắn (ô ma trận / cột lý do) và cách xử lý (dòng chi tiết). */
  msg: string; fix: string;
  partnerCode: string; contractCode: string;
  /** Có giá: đơn giá gốc chưa thuế, % CK, đơn giá sau CK (cùng ĐVT hỏi), hiệu lực dòng giá. */
  base?: number; ckPct?: number; net?: number; validFrom?: string; validTo?: string; priceRowId?: string; taxCode?: string;
  /** Khoảng SL của bậc CK đang áp (vd "50 – 99", "≥ 200"); '' = không theo bậc. */
  khoangSL?: string;
  /** Dòng giá khai gồm thuế (đã quy về chưa thuế để so sánh). */
  gomThue?: boolean;
  /** Không áp dụng tại đơn vị: các đơn vị hợp đồng có khai giá (gợi ý "Đổi sang …"). */
  dvCo?: string[];
}
export interface BoiCanhSoSanh {
  rows: SupplierProduct[]; contracts: HopDongSoSanh[]; policies: Policy[]; units: Record<string, ProductUnit[]>;
  /** Đơn vị thực hiện và các cấp trên của nó (gần trước) — giá riêng đơn vị → cấp trên → Công ty. */
  branch: string; branchUp: string[];
  /** Ngày áp dụng giá. */
  date: string;
  /** Thuế đầu vào của mặt hàng (mã thuế) khi dòng giá không ghi. */
  taxOf?: (sku: string) => string | undefined;
  /** Tên đơn vị để ghi lý do. */
  tenDv?: (code: string) => string;
}

const dmy = (d?: string | null) => (d ? d.split('-').reverse().join('/') : '…');
const ngay = (d?: string | null) => (d ?? '').slice(0, 10);

/** Giá đơn vị gốc chưa thuế của một dòng giá, quy về ĐVT hỏi. */
function giaGoc(r: SupplierProduct, price: number, tax: string): number {
  const rate = TAX_RATE[tax] ?? 0;
  // [2026-12-12 10:40 PM Nguyễn Văn Thủy] BGM — giữ số lẻ đơn giá như phiếu (roundPrice 4 số lẻ): giá HĐ 16.666,67 trước bị làm tròn 16.667 → đơn tạo từ MH38 lệch giá HĐ, sau CK 15.000,3 thay vì 15.000 (đóng góp)
  const p4 = (n: number) => Math.round(n * 10000) / 10000;
  return r.priceIncludesVat ? p4(price / (1 + rate / 100)) : p4(price);
}

/** Kết quả từng hợp đồng của một NCC cho một mã (đơn vị, ngày, SL, ĐVT). */
export function soSanhMotNcc(ctx: BoiCanhSoSanh, sku: string, partnerCode: string, qty: number, unit: string): KetQuaGia[] {
  const tenDv = ctx.tenDv ?? ((c: string) => c);
  const ofNcc = ctx.rows.filter((r) => r.sku === sku && r.partnerCode === partnerCode && r.isActive && r.price !== null && r.price !== undefined && r.contractCode);
  const cts = [...new Set(ofNcc.map((r) => r.contractCode!))].sort();
  if (!cts.length) return [{ code: 'chua_co_gia', msg: 'Chưa có giá', fix: 'Nhà cung cấp chưa có hợp đồng khai báo giá cho mặt hàng này.', partnerCode, contractCode: '' }];
  const units = ctx.units[sku] ?? [];
  const out: KetQuaGia[] = cts.map((code): KetQuaGia => {
    const base = { partnerCode, contractCode: code };
    const hd = ctx.contracts.find((c) => c.code === code);
    const rowsHd = ofNcc.filter((r) => r.contractCode === code);
    // [2026-12-11 11:00 PM Nguyễn Văn Thủy] BGM — hợp đồng không có trong danh sách người xem được (không đủ quyền / đã gỡ): ẩn giá, không so sánh (đóng góp)
    if (!hd) return { ...base, code: 'khong_du_quyen', msg: 'Không đủ quyền xem hợp đồng', fix: `Bạn chưa được cấp quyền xem hợp đồng ${code}. Giá thuộc hợp đồng này không hiển thị và không tham gia so sánh — liên hệ quản trị hệ thống để được cấp quyền.` };
    if (hd.status !== 'active' && hd.status !== 'liquidated') return { ...base, code: 'chua_duyet', msg: 'Hợp đồng chưa hiệu lực', fix: `Hợp đồng ${code} đang ở trạng thái chưa duyệt / đã huỷ — giá chưa dùng để đặt hàng.` };
    if (hd.endDate && ngay(hd.endDate) < ctx.date) return { ...base, code: 'het_hieu_luc', msg: 'Hợp đồng hết hiệu lực', fix: `Hợp đồng hết hiệu lực từ ${dmy(hd.endDate)}, trước ngày áp dụng ${dmy(ctx.date)}. Mức giá thuộc hợp đồng này vẫn tra cứu được nhưng không đưa vào so sánh.` };
    if (hd.startDate && ngay(hd.startDate) > ctx.date) return { ...base, code: 'chua_hieu_luc', msg: 'Hợp đồng chưa hiệu lực', fix: `Hợp đồng có hiệu lực từ ${dmy(hd.startDate)}. Chọn ngày áp dụng từ ngày này.` };
    const hdDv = hd.branchCodes ?? [];
    const rowsDv = rowsHd.filter((r) => !r.branchCode || ctx.branchUp.includes(r.branchCode));
    if ((hdDv.length && !hdDv.some((b) => ctx.branchUp.includes(b))) || !rowsDv.length) {
      const dvs = [...new Set((rowsDv.length ? hdDv : rowsHd.map((r) => r.branchCode ?? '')).filter(Boolean))];
      return { ...base, dvCo: dvs, code: 'khong_ap_dung_dv', msg: `Không áp dụng tại ${tenDv(ctx.branch)}`, fix: `Hợp đồng chỉ khai báo giá cho: ${dvs.map(tenDv).join(', ') || 'đơn vị khác'}. Giá giữa các đơn vị không dùng thay cho nhau — đổi đơn vị thực hiện để xem giá.` };
    }
    const f = priceFor(rowsDv, { date: ctx.date, partnerCode, sku, unit, contractCode: code, branchCodes: ctx.branchUp }, units);
    if (!f) {
      const kh = rowsDv.map((r) => `${dmy(r.validFrom)} – ${r.validTo ? dmy(r.validTo) : 'không thời hạn'}`);
      return { ...base, code: 'gia_khong_hieu_luc', msg: 'Giá không hiệu lực tại ngày', fix: `Không có mức giá hiệu lực ngày ${dmy(ctx.date)}. Các khoảng đã khai: ${[...new Set(kh)].join('; ')}.` };
    }
    if (f.row.unit.trim().toLowerCase() !== unit.trim().toLowerCase() && !units.some((u) => u.unit.trim().toLowerCase() === f.row.unit.trim().toLowerCase())) {
      return { ...base, code: 'chua_quy_doi_dvt', msg: 'Khác đơn vị tính', fix: `Giá khai theo ${f.row.unit}, chưa có hệ số quy đổi sang ${unit} trong danh mục mặt hàng. Khai báo quy đổi ĐVT để so sánh.` };
    }
    const tax = f.row.taxCode || ctx.taxOf?.(sku) || 'V08';
    const goc = giaGoc(f.row, f.price, tax);
    // CK theo chính sách đang áp cho đơn đặt giả định: 1 dòng, đúng NCC / hợp đồng / đơn vị / ngày / SL.
    const doc: PDoc = { id: 'so-sanh', kind: 'order', status: 'draft', docNo: '', docDate: ctx.date, branchCode: ctx.branch, partnerCode, contractCode: code, priceIncludesVat: false,
      lines: [{ lineKey: 'x', sku, name: '', unit, qty, price: goc, taxCode: tax, lineType: 'buy' }] } as PDoc;
    let ck = 0;
    let khoangSL = '';
    try {
      const kq = computeDoc(doc, ctx.policies, { units: ctx.units });
      const l = kq.lines[0];
      if (l && l.gross > 0) ck = (l.lineDiscount + (l.orderDiscount ?? 0)) / l.gross;
      // Khoảng SL: bậc số lượng chính sách đã áp cho đơn giả định (bậc hiện tại → trước bậc kế tiếp).
      const bac = kq.trace.find((t) => t.kind === 'qty_tier');
      const tiers = (ctx.policies.find((p) => p.code === bac?.policy)?.rule.tiers as { from: number }[] | undefined) ?? [];
      const tu = [...tiers].map((t) => t.from).sort((a, b) => a - b).filter((x) => x <= qty).pop();
      if (bac && tu !== undefined) { const ke = tiers.map((t) => t.from).filter((x) => x > tu).sort((a, b) => a - b)[0]; khoangSL = ke !== undefined ? `${tu.toLocaleString('vi-VN')} – ${(ke - 1).toLocaleString('vi-VN')}` : `≥ ${tu.toLocaleString('vi-VN')}`; }
    } catch {
      // nuot-loi: chính sách lỗi khuôn không làm hỏng cả bảng — so sánh theo giá gốc (CK 0)
    }
    // [2026-12-12 10:40 PM Nguyễn Văn Thủy] BGM — đơn giá sau CK giữ số lẻ như lưới phiếu (trước làm tròn đồng: 22 × 93% hiện 20, nhân SL lệch thành tiền phiếu 20,46 × SL) (đóng góp)
    const net = Math.round(goc * (1 - ck) * 10000) / 10000;
    return { ...base, code: 'ok', msg: '', fix: '', base: goc, ckPct: roundMoney(ck * 10000) / 100, net, validFrom: f.row.validFrom, validTo: f.row.validTo, priceRowId: f.row.id, taxCode: tax, khoangSL, gomThue: Boolean(f.row.priceIncludesVat) };
  });
  const ok = out.filter((x) => x.code === 'ok');
  if (ok.length > 1) {
    const txt = ok.map((x) => `${x.net!.toLocaleString('vi-VN')} (HĐ ${x.contractCode}, CK ${String(x.ckPct).replace('.', ',')}%)`).join(' và ');
    return out.map((x) => (x.code === 'ok' ? { ...x, code: 'nhieu_hop_dong' as const, msg: 'Nhiều hợp đồng cùng thoả mãn', fix: `${txt} cùng thoả mãn. Phần mềm không tự chọn — xác nhận hợp đồng áp dụng (lọc theo hợp đồng ở Bộ lọc nâng cao).` } : x));
  }
  return out;
}

/** Thứ tự lý do khi một NCC không có giá nào (ô ma trận hiện lý do gần "có giá" nhất). */
export const UU_TIEN_LY_DO: MaKetQua[] = ['nhieu_hop_dong', 'khong_du_quyen', 'chua_quy_doi_dvt', 'gia_khong_hieu_luc', 'het_hieu_luc', 'chua_hieu_luc', 'chua_duyet', 'khong_ap_dung_dv', 'chua_co_gia'];
/** Một ô (mã × NCC): giá hợp lệ duy nhất, hoặc lý do ưu tiên nhất. */
export function oSoSanh(kq: KetQuaGia[]): KetQuaGia {
  return kq.find((x) => x.code === 'ok') ?? [...kq].sort((a, b) => UU_TIEN_LY_DO.indexOf(a.code) - UU_TIEN_LY_DO.indexOf(b.code))[0]!;
}
/** Tỉ lệ ĐVT về ĐVT nhỏ nhất (dùng khi gom SL). */
export const tiLeDvt = (units: ProductUnit[], unit: string) => ratioOf(units, unit);

/** Gom các ô đã chọn thành đơn đặt nháp: mỗi (NCC, hợp đồng) một đơn — cùng đơn vị thực hiện. */
export function gomDonDat<T extends { partnerCode: string; contractCode: string }>(chon: T[]): { partnerCode: string; contractCode: string; dong: T[] }[] {
  const m = new Map<string, { partnerCode: string; contractCode: string; dong: T[] }>();
  for (const c of chon) {
    const k = `${c.partnerCode}|${c.contractCode}`;
    if (!m.has(k)) m.set(k, { partnerCode: c.partnerCode, contractCode: c.contractCode, dong: [] });
    m.get(k)!.dong.push(c);
  }
  return [...m.values()];
}

// [2026-12-12 10:00 AM Nguyễn Văn Thủy] BGM — giá mua nội bộ so với NCC (yêu cầu 20) (đóng góp)
/** Giá nhập gần nhất từ đơn vị nội bộ (API /purchase/internal-prices). */
export interface LanNhapNoiBo { sku: string; partnerCode: string; branchCode: string; unit: string; price: number; docNo: string; docDate: string }
export interface GiaNoiBo {
  /** Đơn giá chưa thuế theo ĐVT hỏi. */
  gia: number;
  /** Nguồn: bảng giá của đơn vị nội bộ, hay giá trên phiếu nhập nội bộ gần nhất. */
  nguon: 'bang_gia' | 'phieu_nhap';
  partnerCode: string; docNo?: string; docDate?: string; branchCode?: string;
}
/**
 * Giá mua nội bộ của một mã tại đơn vị / ngày đang so sánh: bảng giá của đơn vị nội bộ (thấp nhất, giá riêng đơn vị → cấp trên → Công ty)
 * trước; chưa có thì giá trên phiếu nhập nội bộ gần nhất (≤ ngày áp dụng; chi nhánh nhận gần đơn vị đang xem trước, không có thì mọi chi nhánh).
 * Không có → null. Giá nội bộ là THAM KHẢO để so — không vào "giá thấp nhất" của NCC, không lập đơn đặt.
 */
export function giaNoiBo(ctx: Pick<BoiCanhSoSanh, 'units' | 'branchUp' | 'date' | 'taxOf'>, sku: string, unit: string,
  nb: { partners: string[]; rows: SupplierProduct[]; last: LanNhapNoiBo[] }): GiaNoiBo | null {
  const units = ctx.units[sku] ?? [];
  const tuBang = nb.partners.flatMap((p): GiaNoiBo[] => {
    const f = priceFor(nb.rows.filter((r) => r.partnerCode === p), { date: ctx.date, partnerCode: p, sku, unit, branchCodes: ctx.branchUp }, units);
    if (!f) return [];
    return [{ gia: giaGoc(f.row, f.price, f.row.taxCode || ctx.taxOf?.(sku) || 'V08'), nguon: 'bang_gia', partnerCode: p, branchCode: f.row.branchCode }];
  }).sort((a, b) => a.gia - b.gia)[0];
  if (tuBang) return tuBang;
  const ds = nb.last.filter((x) => x.sku === sku && nb.partners.includes(x.partnerCode) && x.docDate <= ctx.date);
  const gan = (x: LanNhapNoiBo) => { const i = ctx.branchUp.indexOf(x.branchCode); return i < 0 ? 999 : i; };
  const x = ds.sort((a, b) => gan(a) - gan(b) || b.docDate.localeCompare(a.docDate))[0];
  if (!x) return null;
  const gia = roundMoney((x.price / ratioOf(units, x.unit)) * ratioOf(units, unit));
  return { gia, nguon: 'phieu_nhap', partnerCode: x.partnerCode, docNo: x.docNo, docDate: x.docDate, branchCode: x.branchCode };
}
