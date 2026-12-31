// [2026-12-15 Nguyễn Văn Thủy] CSTM — chính sách thương mại NCC (tài liệu docs/nghiep-vu/59) (đóng góp)
/**
 * CHÍNH SÁCH THƯƠNG MẠI NCC — phần tính dùng chung máy chủ + giao diện (không đụng sổ).
 *  - Danh mục 21 LOẠI (CS01–CS21) và 8 BẢN CHẤT kế toán (KT00–KT07); bản chất mặc định theo loại, kế toán đổi được.
 *  - Mọi chính sách hiện có (chiết khấu, thưởng, CKTT…) quy về một loại CS; loại mới (trưng bày, mặt kệ, tiếp thị, khai trương,
 *    vận chuyển, PG, bảo vệ giá…) là kind 'trade_support' — bộ máy áp phiếu nhập BỎ QUA, chỉ theo dõi thực hiện → đối soát.
 *  - Chấm trưng bày theo điểm, đếm thùng tính cước (trừ hàng khuyến mại), tính dự kiến; thiếu dữ liệu = null, KHÔNG BAO GIỜ 0.
 */
import { roundMoney } from '@ketoan/contracts';
import type { Policy, PolicyKind, RebateAs } from './engine.js';
import type { ProductUnit } from './gia-mua.js';

export type KtCode = 'KT00' | 'KT01' | 'KT02' | 'KT03' | 'KT04' | 'KT05' | 'KT06' | 'KT07';
export type CsCode = `CS${'01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10' | '11' | '12' | '13' | '14' | '15' | '16' | '17' | '18' | '19' | '20' | '21'}`;

/** Cách thực hiện / căn cứ tính của loại. */
export type TradeBasis = 'invoice' | 'period' | 'shop' | 'order' | 'sellout' | 'stock' | 'opening' | 'once' | 'none';

export interface KtInfo { code: KtCode; name: string; posting: string; note: string; blocks?: boolean }
export const KT_LIST: KtInfo[] = [
  { code: 'KT00', name: 'Chưa xác định bản chất', posting: 'Chặn ghi sổ', note: 'Chặn ghi nhận cho tới khi chọn bản chất', blocks: true },
  { code: 'KT01', name: 'Điều chỉnh giá trị hàng mua, tồn kho, giá vốn', posting: '151, 156, 632', note: 'Cấn trừ công nợ NCC' },
  { code: 'KT02', name: 'Doanh thu tài chính', posting: '515', note: 'Chiết khấu thanh toán, lãi ký quỹ' },
  { code: 'KT03', name: 'Doanh thu dịch vụ', posting: '511, 3331', note: 'Công ty xuất hoá đơn cho NCC' },
  { code: 'KT04', name: 'Hỗ trợ liên quan chi phí', posting: '641, 642 hoặc phù hợp', note: 'Giảm chi phí bán hàng' },
  { code: 'KT05', name: 'Thưởng, hỗ trợ độc lập', posting: '711 nếu đủ điều kiện', note: 'Thu nhập khác' },
  { code: 'KT06', name: 'Hỗ trợ hiện vật', posting: '152, 153, 156, 211', note: 'Nhận qua phiếu nhập' },
  { code: 'KT07', name: 'Điều kiện thương mại phi tiền tệ', posting: 'Theo giao dịch', note: 'Chỉ theo dõi đã thực hiện' },
];
export const KT_NAME: Record<KtCode, string> = Object.fromEntries(KT_LIST.map((k) => [k.code, k.name])) as Record<KtCode, string>;

export interface CsInfo { code: CsCode; name: string; group: string; basis: TradeBasis; kt: KtCode; settle: string }
export const CS_LIST: CsInfo[] = [
  { code: 'CS01', name: 'Chiết khấu trực tiếp', group: 'Giảm giá mua', basis: 'invoice', kt: 'KT01', settle: 'Trừ ngay trên phiếu' },
  { code: 'CS02', name: 'Chiết khấu doanh số nhập', group: 'Giảm giá mua', basis: 'period', kt: 'KT01', settle: 'Cấn trừ công nợ' },
  { code: 'CS03', name: 'Thưởng doanh số bán ra', group: 'Giảm giá mua', basis: 'sellout', kt: 'KT01', settle: 'Cấn trừ công nợ' },
  { code: 'CS04', name: 'Thưởng sản lượng', group: 'Giảm giá mua', basis: 'period', kt: 'KT01', settle: 'Cấn trừ công nợ' },
  { code: 'CS05', name: 'Hỗ trợ giá bán', group: 'Giảm giá mua', basis: 'sellout', kt: 'KT01', settle: 'Cấn trừ công nợ' },
  { code: 'CS06', name: 'Bảo vệ giá', group: 'Giảm giá mua', basis: 'stock', kt: 'KT01', settle: 'Cấn trừ công nợ' },
  { code: 'CS07', name: 'Hàng cận date', group: 'Giảm giá mua', basis: 'stock', kt: 'KT01', settle: 'Cấn trừ công nợ' },
  { code: 'CS08', name: 'Xả tồn', group: 'Giảm giá mua', basis: 'sellout', kt: 'KT01', settle: 'Cấn trừ công nợ' },
  { code: 'CS09', name: 'Trưng bày', group: 'Hỗ trợ tại cửa hàng', basis: 'shop', kt: 'KT03', settle: 'Xuất hoá đơn → NCC cấn trừ' },
  { code: 'CS10', name: 'Mặt kệ', group: 'Hỗ trợ tại cửa hàng', basis: 'shop', kt: 'KT03', settle: 'Hoá đơn hoặc chiết khấu đơn sau' },
  { code: 'CS11', name: 'Marketing', group: 'Hỗ trợ tại cửa hàng', basis: 'sellout', kt: 'KT03', settle: 'NCC chuyển khoản' },
  { code: 'CS12', name: 'Khai trương', group: 'Hỗ trợ tại cửa hàng', basis: 'opening', kt: 'KT07', settle: 'Tiền / hàng / nhân sự' },
  { code: 'CS13', name: 'Vận chuyển', group: 'Giảm giá mua', basis: 'order', kt: 'KT01', settle: 'NCC chịu cước / cấn trừ' },
  { code: 'CS14', name: 'Nhân viên bán hàng', group: 'Hỗ trợ tại cửa hàng', basis: 'sellout', kt: 'KT04', settle: 'NCC chuyển khoản' },
  { code: 'CS15', name: 'Chiết khấu thanh toán', group: 'Tài chính', basis: 'period', kt: 'KT02', settle: 'Cấn trừ công nợ' },
  { code: 'CS16', name: 'Hàng thưởng', group: 'Hiện vật', basis: 'period', kt: 'KT06', settle: 'Nhận hàng' },
  { code: 'CS17', name: 'Hàng khuyến mại', group: 'Hiện vật', basis: 'invoice', kt: 'KT06', settle: 'Nhận hàng' },
  { code: 'CS18', name: 'Listing', group: 'Hỗ trợ tại cửa hàng', basis: 'once', kt: 'KT03', settle: 'Cấn trừ công nợ' },
  { code: 'CS19', name: 'Thưởng tăng trưởng', group: 'Tài chính', basis: 'period', kt: 'KT05', settle: 'Thu tiền / cấn trừ' },
  { code: 'CS20', name: 'Hỗ trợ cố định', group: 'Tài chính', basis: 'period', kt: 'KT05', settle: 'Thu tiền / cấn trừ' },
  { code: 'CS21', name: 'Gia hạn công nợ', group: 'Phi tiền tệ', basis: 'none', kt: 'KT07', settle: '—' },
];
export const CS_INFO: Record<CsCode, CsInfo> = Object.fromEntries(CS_LIST.map((c) => [c.code, c])) as Record<CsCode, CsInfo>;
export const isCs = (v: unknown): v is CsCode => typeof v === 'string' && v in CS_INFO;
export const isKt = (v: unknown): v is KtCode => typeof v === 'string' && KT_LIST.some((k) => k.code === v);

/** Loại CS của các kind bộ máy đang áp trên phiếu (khi rule không ghi cs). */
export const CS_OF_KIND: Record<Exclude<PolicyKind, 'trade_support'>, CsCode> = {
  trade_discount: 'CS01', item_discount: 'CS01', qty_tier: 'CS01', payment_discount: 'CS15', promo_gift: 'CS17',
  period_rebate: 'CS02', target_rebate: 'CS04', stage_rebate: 'CS02', credit_limit: 'CS21', payment_term: 'CS21',
  supply_target: 'CS04', lot_tracking: 'CS21', gift_budget: 'CS16',
};

/** Nội dung chính sách thương mại (kind = trade_support). Trống / 0 = không xét. */
export interface TradeRule {
  cs: CsCode;
  /** Bản chất kế toán; trống = mặc định theo loại. */
  kt?: KtCode;
  /** Kỳ thực hiện / đối soát. */
  cadence?: 'month' | 'quarter' | 'once' | 'order';
  /** Mức tiền mỗi cửa hàng mỗi kỳ (trưng bày, mặt kệ, hỗ trợ cố định), chưa VAT. */
  amount?: number;
  /** Bảng mức theo nhóm hàng (tiếp thị / PG theo sản lượng bán ra; bảo vệ giá: đ/đơn vị). */
  rates?: { label: string; unit: string; rate: number }[];
  /** Chấm điểm trưng bày (100 điểm) → % thưởng theo bậc. */
  scoring?: boolean;
  tiers?: { minScore: number; pct: number }[];
  /** Hạn nộp ảnh hằng tháng (ngày trong tháng). */
  photoDueDay?: number;
  /** Ngưỡng vận chuyển: từ N đơn vị (thùng) mỗi đơn; trừ hàng khuyến mại. */
  threshold?: number;
  unit?: string;
  excludePromo?: boolean;
  /** Mức hỗ trợ cước (đ/đơn vị); trống = chưa xác minh. */
  freightRate?: number;
  /** Quyền lợi khai trương: mỗi dòng một cam kết của NCC. */
  items?: { name: string; promised: string; kt?: KtCode }[];
  /** NCC trả lời đối soát trong N ngày làm việc, im lặng = đồng ý. */
  silenceDays?: number;
  /** Hoá đơn tới NCC trước ngày X → cấn trừ sau ngày Y cùng tháng; trễ → tháng sau. */
  invoiceCutoffDay?: number;
  offsetDay?: number;
  /** NCC thanh toán trước ngày (tháng sau). */
  payDueDay?: number;
  /** Điều khoản chưa rõ — chính sách chỉ được ghi nháp. */
  needsVerify?: boolean;
  note?: string;
}

export const DEFAULT_TIERS = [{ minScore: 100, pct: 100 }, { minScore: 90, pct: 90 }, { minScore: 80, pct: 50 }];

/** Loại CS + bản chất KT thực tế của một chính sách bất kỳ. */
export function csOf(p: Pick<Policy, 'kind' | 'rule'>): CsCode {
  const r = p.rule as { cs?: unknown };
  if (isCs(r.cs)) return r.cs;
  return p.kind === 'trade_support' ? 'CS20' : CS_OF_KIND[p.kind];
}
export function ktOf(p: Pick<Policy, 'kind' | 'rule'>): KtCode {
  const r = p.rule as { kt?: unknown };
  return isKt(r.kt) ? r.kt : CS_INFO[csOf(p)].kt;
}

/** % thưởng trưng bày theo điểm; null = chưa chấm. */
export function payoutPct(score: number | null | undefined, tiers = DEFAULT_TIERS): number | null {
  if (score === null || score === undefined || !Number.isFinite(score)) return null;
  const t = [...tiers].sort((a, b) => b.minScore - a.minScore).find((x) => score >= x.minScore);
  return t ? t.pct : 0;
}

/** Ba ảnh nghiệm thu của cửa hàng. */
export const PHOTO_SLOTS = [{ key: 'front', label: 'Mặt tiền' }, { key: 'overview', label: 'Toàn cảnh' }, { key: 'detail', label: 'Chi tiết' }] as const;
export type PhotoKey = typeof PHOTO_SLOTS[number]['key'];
export type Photos = Partial<Record<PhotoKey, string | null>>;
export const photosComplete = (ph: Photos | undefined) => PHOTO_SLOTS.every((s) => Boolean(ph?.[s.key]));

/** Trạng thái một dòng thực hiện. */
export type ExecStatus = 'missing' | 'pending' | 'passed' | 'failed' | 'done';
export const EXEC_STATUS_NAME: Record<ExecStatus, string> = { missing: 'Thiếu dữ liệu', pending: 'Chờ duyệt', passed: 'Đạt', failed: 'Không đạt', done: 'Đã nhận' };

/** Trưng bày / mặt kệ của một cửa hàng: trạng thái + dự kiến (null khi chưa đủ dữ liệu). */
export function displayResult(rule: Pick<TradeRule, 'amount' | 'scoring' | 'tiers'>, x: { photos?: Photos; score?: number | null; approved?: boolean; rejected?: boolean; late?: boolean }): { status: ExecStatus; pct: number | null; expected: number | null } {
  if (x.rejected || x.late) return { status: 'failed', pct: 0, expected: 0 };
  if (!photosComplete(x.photos)) return { status: 'missing', pct: null, expected: null };
  const pct = rule.scoring ? payoutPct(x.score, rule.tiers?.length ? rule.tiers : DEFAULT_TIERS) : 100;
  if (pct === null) return { status: 'pending', pct: null, expected: null };
  const expected = rule.amount ? roundMoney(rule.amount * pct / 100) : null;
  if (!x.approved) return { status: 'pending', pct, expected };
  return { status: pct > 0 ? 'passed' : 'failed', pct, expected };
}

/** Đếm thùng tính cước của một đơn: quy về ĐVT "thùng" theo bảng ĐVT; hàng KM bỏ khi excludePromo. */
export function countCartons(lines: { sku: string; unit: string; qty: number; lineType: string }[], units: Record<string, ProductUnit[]>, opts: { unit?: string; excludePromo?: boolean } = {}): { total: number; promo: number; counted: number; unknown: string[] } {
  const want = (opts.unit || 'thùng').toLowerCase();
  let total = 0, promo = 0;
  const unknown: string[] = [];
  for (const l of lines) {
    if (!l.sku || !(l.qty > 0)) continue;
    const us = units[l.sku] ?? [];
    const from = us.find((u) => u.unit.toLowerCase() === l.unit.toLowerCase());
    const to = us.find((u) => u.unit.toLowerCase() === want);
    let n: number | null = null;
    if (l.unit.toLowerCase() === want) n = l.qty;
    else if (from && to && to.ratio > 0) n = (l.qty * from.ratio) / to.ratio;
    if (n === null) { if (!unknown.includes(l.sku)) unknown.push(l.sku); continue; }
    total += n;
    if (l.lineType !== 'buy') promo += n;
  }
  const r = (v: number) => roundMoney(v * 100) / 100;
  return { total: r(total), promo: r(promo), counted: r(opts.excludePromo === false ? total : total - promo), unknown };
}

/** Kết quả vận chuyển của một đơn. */
export function freightResult(rule: Pick<TradeRule, 'threshold' | 'freightRate'>, counted: number): { reached: boolean; missing: number; support: number | null } {
  const th = rule.threshold ?? 0;
  const reached = th > 0 ? counted >= th : true;
  const thieu = reached ? 0 : Math.ceil(th - counted); // số lượng còn thiếu, không phải tiền
  return { reached, missing: reached ? 0 : thieu, support: reached ? (rule.freightRate ? roundMoney(rule.freightRate * counted) : null) : 0 };
}

/** Dự kiến theo sản lượng: Σ SL × mức; thiếu SL dòng nào thì null. */
export function rateTotal(rates: { rate: number }[], qty: (number | null | undefined)[]): number | null {
  if (!rates.length) return null;
  let s = 0;
  for (let i = 0; i < rates.length; i++) { const q = qty[i]; if (q === null || q === undefined || !Number.isFinite(q)) return null; s += q * rates[i]!.rate; }
  return roundMoney(s);
}

/** Ngày dự kiến NCC cấn trừ: hoá đơn tới NCC trước ngày cutoff → ngày offset cùng tháng; trễ → ngày offset tháng sau. */
export function offsetDate(invoiceDate: string, cutoffDay = 13, offsetDay = 16): string {
  const [y, m, d] = invoiceDate.split('-').map(Number) as [number, number, number];
  const next = d >= cutoffDay;
  const yy = next && m === 12 ? y + 1 : y, mm = next ? (m % 12) + 1 : m;
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${yy}-${String(mm).padStart(2, '0')}-${String(Math.min(offsetDay, last)).padStart(2, '0')}`;
}

/** Chênh lệch đối soát: null khi một trong hai số chưa có. */
export const diffOf = (expected: number | null | undefined, supplier: number | null | undefined) =>
  expected === null || expected === undefined || supplier === null || supplier === undefined ? null : roundMoney(expected - supplier);

/** Định khoản đề xuất của một khoản ghi nhận (tài khoản tham khảo — quy tắc hạch toán quyết cuối). */
export function proposeEntries(kt: KtCode, amount: number, opts: { vatRate?: number; soldRatio?: number } = {}): { debit: string; credit: string; label: string; amount: number }[] {
  const a = roundMoney(amount);
  switch (kt) {
    case 'KT01': {
      const sold = roundMoney(a * Math.min(1, Math.max(0, opts.soldRatio ?? 0)));
      return [{ debit: '331', credit: '156', label: 'Hàng còn tồn', amount: a - sold }, ...(sold ? [{ debit: '331', credit: '632', label: 'Hàng đã bán', amount: sold }] : [])].filter((e) => e.amount);
    }
    case 'KT02': return [{ debit: '331', credit: '515', label: 'Doanh thu tài chính', amount: a }];
    case 'KT03': { const vat = roundMoney(a * (opts.vatRate ?? 0) / 100); return [{ debit: '131', credit: '511', label: 'Doanh thu dịch vụ', amount: a }, ...(vat ? [{ debit: '131', credit: '3331', label: 'Thuế GTGT', amount: vat }] : [])]; }
    case 'KT04': return [{ debit: '1388', credit: '641', label: 'Giảm chi phí bán hàng', amount: a }];
    case 'KT05': return [{ debit: '1388', credit: '711', label: 'Thu nhập khác', amount: a }];
    case 'KT06': return [{ debit: '156', credit: '711', label: 'Hàng nhận (qua phiếu nhập)', amount: a }];
    default: return [];
  }
}

/** Ba con số của chuỗi giá trị từ các khoản ghi nhận. */
export function valueChain(rows: { expected: number | null; confirmed: number | null; recognized: number; settled: number }[]) {
  const sum = (f: (r: typeof rows[number]) => number | null) => rows.reduce((s, r) => s + (f(r) ?? 0), 0);
  const expected = sum((r) => r.expected), confirmed = sum((r) => r.confirmed), recognized = sum((r) => r.recognized), settled = sum((r) => r.settled);
  return { expected, confirmed, diff: expected - confirmed, recognized, settled, outstanding: recognized - settled };
}

// [2026-12-15 Nguyễn Văn Thủy] CSTM — phiếu thưởng / hỗ trợ ghi sổ theo nhóm KT; KT00 chặn, KT06 nhận qua phiếu nhập hàng, KT07 không sinh bút toán (đóng góp)
/** Cách ghi sổ phiếu thưởng / hỗ trợ theo nhóm KT — null = không lập phiếu thưởng / hỗ trợ (xem lyDoKhongLapPhieu). */
export const REBATE_AS_OF_KT: Record<KtCode, RebateAs | null> = { KT00: null, KT01: 'goods', KT02: 'fin_income', KT03: 'service', KT04: 'expense_offset', KT05: 'other_income', KT06: null, KT07: null };
/** Vì sao nhóm KT này không lập phiếu thưởng / hỗ trợ; '' = lập được. */
export function lyDoKhongLapPhieu(kt: KtCode): string {
  if (kt === 'KT00') return 'Chưa xác định bản chất kế toán (KT00) — chặn ghi sổ. Chọn nhóm KT cho chính sách trước.';
  if (kt === 'KT06') return 'Hỗ trợ hiện vật (KT06) — nhận hàng qua phiếu nhập hàng tặng ở Chứng từ mua hàng, không lập phiếu tiền.';
  if (kt === 'KT07') return 'Điều kiện thương mại phi tiền tệ (KT07) — chỉ theo dõi, không sinh bút toán.';
  return '';
}
/** Chênh lệch đối soát: dự kiến − NCC xác nhận (đặc tả V1.1). Thiếu một trong hai → null (không coi là 0). */
export const chenhDoiSoat = (expected?: number | null, confirmed?: number | null) => (expected === undefined || expected === null || confirmed === undefined || confirmed === null ? null : roundMoney(expected - confirmed));

// [2026-12-16 Nguyễn Văn Thủy] CSTM — phê duyệt nhiều cấp (mockup trang 4): Trưởng phòng mua hàng → Kế toán trưởng → (Giám đốc khi giá trị dự kiến từ 100 triệu).
//   Bước đang ở lưu rule.duyet.buoc (0 = chờ bước đầu); duyệt bước cuối mới thành Đã duyệt và áp vào chứng từ (đóng góp)
export const NGUONG_DUYET_GIAM_DOC = 100_000_000;
export interface BuocDuyet { ten: string; vaiTro: string; key?: string; quyen?: string }
// [2026-12-30 01:20 PM Nguyễn Văn Thủy] VONG-DOI — bước duyệt lấy từ vòng đời chung (HT12): máy chủ chụp vào rule.duyet.khau lúc trình;
//   chưa trình (hay bản cũ chưa chụp) mới dùng bộ bước mặc định dưới đây (đóng góp)
export function cacBuocDuyet(p: { rule: Record<string, unknown> }): BuocDuyet[] {
  const chup = (p.rule.duyet as { khau?: BuocDuyet[] } | undefined)?.khau;
  if (Array.isArray(chup) && chup.length) return chup;
  const est = Number((p.rule.estimate as { value?: number } | undefined)?.value ?? 0);
  return [
    { key: 'cap1', ten: 'Duyệt cấp 1', vaiTro: 'Trưởng phòng mua hàng' },
    ...(est >= NGUONG_DUYET_GIAM_DOC ? [{ key: 'gd', ten: 'Phê duyệt', vaiTro: 'Giám đốc' }] : []),
    { key: 'final', ten: 'Duyệt cuối, áp dụng', vaiTro: 'Kế toán trưởng' },
  ];
}
export interface DuyetTrangThai { buoc: number; lich: { buoc: number; ai: string; luc: string }[] }
export const duyetOf = (p: { rule: Record<string, unknown> }): DuyetTrangThai => {
  const d = p.rule.duyet as Partial<DuyetTrangThai> | undefined;
  return { buoc: Number(d?.buoc ?? 0), lich: Array.isArray(d?.lich) ? d!.lich! : [] };
};

/** Đơn đặt CHỈ gồm hàng NCC hứa tặng theo chính sách (hỗ trợ khai trương…): mọi dòng có mã hàng đều là hàng tặng mang mã chính sách, không phải quà máy tự thêm. */
export function donQuaChinhSach(d: { kind: string; lines: { sku: string; qty: number; lineType: string; program?: string; autoGift?: boolean }[] }): boolean {
  const co = d.lines.filter((l) => l.sku && l.qty > 0);
  return d.kind === 'order' && co.length > 0 && co.every((l) => l.lineType !== 'buy' && Boolean(l.program) && !l.autoGift);
}
