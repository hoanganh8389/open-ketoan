/**
 * Voucher (phiếu NT-BH-026) — hàm thuần (không đọc CSDL): khuôn đợt phát, chuẩn hoá SĐT / mã, hạn mã, kiểm một mã cho một đơn
 * (của khách nào, đã dùng chưa, hạn, đơn tối thiểu, giỏ có sản phẩm / nhãn áp dụng), điều kiện tự phát voucher lần mua sau, mã định
 * theo đơn. Tiền trừ thật (chia vào dòng / dòng thanh toán) do module bán (pos, phieu-ban) tính trên đơn của mình.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: hàm thuần voucher (đóng góp)
// [2026-11-27 09:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-050: giảm % có trần, lô mã không SĐT, mỗi khách tối đa N mã, cửa hàng áp dụng, thu hồi khi trả một phần (đóng góp)
import { createHash, randomBytes } from 'node:crypto';
import { roundMoney, z } from '@bizcity/module-sdk';

export type Kind = 'cash' | 'next_purchase';
export type DiscountType = 'amount' | 'percent';
export type Issuer = 'tgs' | 'brand';
export type CodeStatus = 'active' | 'used' | 'revoked';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const optDate = date.nullish().or(z.literal('').transform(() => null));
const codeList = z.array(z.string().trim().min(1).max(64)).max(500).default([]);

/** Khuôn đợt phát màn gửi (sản phẩm theo mã hàng — máy chủ đổi sang item_id lúc lưu). */
export const campaignInput = z.object({
  code: z.string().trim().min(1, 'Chưa nhập mã đợt').max(40).regex(/^[A-Za-z0-9_.-]+$/, 'Mã đợt chỉ gồm chữ không dấu, số, _ . -'),
  name: z.string().trim().min(1, 'Chưa nhập tên đợt').max(200),
  kind: z.enum(['cash', 'next_purchase']),
  issuer: z.enum(['tgs', 'brand']),
  issuerPartnerCode: z.string().trim().max(64).nullish(),
  paymentMethodCode: z.string().trim().max(32).nullish(),
  /** NT-BH-050 V1: amount = mệnh giá tiền; percent = giảm % (tối đa `maxDiscount`). */
  discountType: z.enum(['amount', 'percent']).default('amount'),
  faceValue: z.number().int('Mệnh giá là số nguyên đồng').positive('Mệnh giá phải lớn hơn 0').nullish(),
  // [2026-12-04 11:35 AM khanhtd] NGHIEM-THU — NT-BH-086: khoảng (0, 100] kiểm ở campaignProblems — lõi dịch lỗi khuôn kiểm thành câu chung kèm tên trường, mất câu tiếng Việt (đóng góp)
  discountPercent: z.number().nullish(),
  maxDiscount: z.number().int('Giảm tối đa là số nguyên đồng').positive('Giảm tối đa phải lớn hơn 0').nullish(),
  /** NT-BH-050 V2: mỗi khách dùng tối đa N mã của đợt (trống = không giới hạn). */
  perCustomer: z.number().int().positive('Mỗi khách tối đa phải lớn hơn 0').max(1000).nullish(),
  /** Cửa hàng dùng được (mã chi nhánh); trống = mọi cửa hàng. */
  branchCodes: codeList,
  minOrder: z.number().int().min(0).default(0),
  validFrom: date,
  validTo: optDate,
  validDays: z.number().int().positive().max(3650).nullish(),
  skus: codeList,
  brandCodes: codeList,
  issueMode: z.enum(['manual', 'auto']).default('manual'),
  autoRule: z.object({ skus: codeList, brandCodes: codeList, minQty: z.number().positive('Số lượng tối thiểu phải lớn hơn 0'), branches: codeList }).nullish(),
  note: z.string().trim().max(1000).nullish(),
});
export type CampaignInput = z.infer<typeof campaignInput>;

/** Lỗi khuôn đợt phát (câu tiếng Việt) — rỗng = được. */
export function campaignProblems(c: CampaignInput): string[] {
  const p: string[] = [];
  if (c.discountType === 'amount' && !(c.faceValue && c.faceValue > 0)) p.push('Chưa nhập mệnh giá (đồng)');
  if (c.discountType === 'percent' && !(c.discountPercent && c.discountPercent > 0)) p.push('Voucher giảm % phải nhập phần trăm giảm (lớn hơn 0, tối đa 100)');
  else if (c.discountType === 'percent' && c.discountPercent! > 100) p.push('Phần trăm giảm tối đa 100 (vd 10 = giảm 10 %)');
  if (c.issuer === 'brand' && !c.issuerPartnerCode) p.push('Voucher hãng phải chọn hãng / NCC phát');
  if (c.issuer === 'brand' && !c.paymentMethodCode) p.push('Voucher hãng phải chọn hình thức thanh toán (kế toán khai tài khoản phải thu hãng ở hình thức)');
  if (c.kind === 'next_purchase' && !c.skus.length && !c.brandCodes.length) p.push('Voucher lần mua sau phải chọn sản phẩm hoặc nhãn áp dụng');
  if (c.validTo && c.validTo < c.validFrom) p.push('Ngày hết hạn trước ngày bắt đầu');
  if (c.issueMode === 'auto') {
    if (!c.autoRule) p.push('Đợt tự phát phải khai điều kiện (mua sản phẩm / nhãn ≥ số lượng)');
    else if (!c.autoRule.skus.length && !c.autoRule.brandCodes.length) p.push('Điều kiện tự phát phải chọn sản phẩm hoặc nhãn');
  }
  return p;
}

/** SĐT chuẩn hoá: chỉ chữ số, +84 / 84 đầu → 0. Trả '' khi không đủ 10 số bắt đầu bằng 0. */
export function normalizePhone(raw: string | null | undefined): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  const p = d.startsWith('84') && d.length === 11 ? `0${d.slice(2)}` : d;
  return /^0\d{9}$/.test(p) ? p : '';
}

export const normalizeCode = (raw: string) => raw.trim().toUpperCase();

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const encode = (bytes: Uint8Array, n: number) => [...bytes].slice(0, n).map((b) => ALPHABET[b % ALPHABET.length]).join('');

/** Mã ngẫu nhiên 10 ký tự (không có 0 / O / 1 / I để khỏi đọc nhầm). */
export const randomCode = (prefix = 'V') => `${prefix}${encode(randomBytes(16), 9)}`;

/** Mã tự phát định theo đơn × đợt: hỏi lại / giao lại sự kiện ra cùng mã, in trên bill trước khi lưu. */
export const autoCode = (orderId: string, campaignId: string) => `L${encode(createHash('sha256').update(`${orderId}|${campaignId}`).digest(), 9)}`;

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Hạn của mã phát ngày `issuedOn`: sớm hơn giữa (ngày phát + hạn − 1) và ngày hết hạn của đợt. */
export function expiryOf(c: { validTo: string | null; validDays: number | null }, issuedOn: string): string | null {
  const byDays = c.validDays ? addDays(issuedOn, c.validDays - 1) : null;
  if (byDays && c.validTo) return byDays < c.validTo ? byDays : c.validTo;
  return byDays ?? c.validTo;
}

export type Campaign = {
  id: string; code: string; name: string; kind: Kind; issuer: Issuer; issuerPartnerCode: string | null; paymentMethodCode: string | null;
  faceValue: number; discountType: DiscountType; discountPercent: number | null; maxDiscount: number | null; perCustomer: number | null; branchCodes: string[];
  minOrder: number; validFrom: string; validTo: string | null; validDays: number | null; itemIds: string[]; brandCodes: string[];
  issueMode: 'manual' | 'auto'; autoRule: { itemIds: string[]; brandCodes: string[]; minQty: number; branches: string[] } | null; status: 'active' | 'stopped';
};
export type CodeRow = {
  /** phone null = mã lô không gắn khách (NT-BH-050 V2). */
  code: string; campaignId: string; phone: string | null; partnerCode: string | null; status: CodeStatus; expiresOn: string | null;
  usedSource: string | null; usedRefId: string | null; usedRefCode: string | null; usedBranch: string | null; usedOn: string | null; revokeReason: string | null;
};
/** Dòng giỏ đã tra danh mục (item_id, nhãn) — số lượng theo đơn vị nhỏ nhất, tiền gồm thuế sau khuyến mại. */
export type CartLine = { sku: string; itemId: string | null; brandCode: string | null; qty: number; amount: number };

export type Problem = { code: string; reason: string; message: string; usedIn?: { source: string; refCode: string; branch: string | null; date: string | null } };

const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`;

/** Dòng giỏ thuộc phạm vi (item_id hoặc nhãn). */
export const inScope = (scope: { itemIds: string[]; brandCodes: string[] }, l: CartLine) =>
  (l.itemId !== null && scope.itemIds.includes(l.itemId)) || (l.brandCode !== null && scope.brandCodes.includes(l.brandCode));

/**
 * Kiểm một mã cho một đơn. `phones`: SĐT của khách đơn này (khách theo mã: SĐT ở danh mục + mã nếu là SĐT). `refId`: đơn / phiếu đang
 * dùng — mã đã dùng ở chính đơn đó (gửi lại, duyệt lại) vẫn được. Đúng → mã hàng áp dụng trong giỏ (null = cả đơn).
 */
export function checkCode(code: string, row: CodeRow | null, c: Campaign | null, o: {
  phones: ReadonlySet<string>; customerCode: string | null; refId: string; date: string; orderTotal: number; cart: readonly CartLine[];
  /** Cửa hàng của đơn / phiếu (kiểm cửa hàng áp dụng của đợt); không gửi = không kiểm. */
  branch?: string;
  /** Số mã khác của đợt khách này đã dùng (đơn / phiếu khác) + đã chọn trước trong chính đơn này — kiểm giới hạn mỗi khách. */
  customerUsed?: number;
  /** Trong `customerUsed`: số mã cùng đợt đã chọn trước trong chính đơn này — chỉ để chọn câu báo (NT-BH-086). */
  inOrder?: number;
}): { problem: Problem } | { applicableSkus: string[] | null } {
  const bad = (reason: string, message: string, extra: Partial<Problem> = {}) => ({ problem: { code, reason, message, ...extra } });
  if (!row || !c) return bad('VOUCHER_NOT_FOUND', `Không có voucher ${code}`);
  // Mã lô không gắn khách (phone null): ai cầm mã cũng dùng — vẫn đếm giới hạn mỗi khách bên dưới.
  const owner = row.phone === null || o.phones.has(row.phone) || (row.partnerCode !== null && row.partnerCode === o.customerCode);
  if (!owner) return bad('VOUCHER_NOT_OWNER', `Voucher ${code} không thuộc khách này (gắn SĐT ${maskPhone(row.phone ?? '')}) — chỉ khách được phát mới dùng được`);
  if (row.status === 'used' && row.usedRefId !== o.refId) {
    return bad('VOUCHER_USED', `Voucher ${code} đã dùng ở ${row.usedSource === 'phieu-ban' ? 'phiếu' : 'đơn'} ${row.usedRefCode ?? '?'}${row.usedOn ? ` ngày ${row.usedOn}` : ''}${row.usedBranch ? ` (${row.usedBranch})` : ''}`,
      { usedIn: { source: row.usedSource ?? '', refCode: row.usedRefCode ?? '', branch: row.usedBranch, date: row.usedOn } });
  }
  if (row.status === 'revoked') return bad('VOUCHER_REVOKED', `Voucher ${code} đã thu hồi${row.revokeReason ? ` (${row.revokeReason})` : ''}`);
  if (c.status === 'stopped') return bad('VOUCHER_REVOKED', `Đợt ${c.name} đã ngừng — voucher ${code} không dùng được`);
  if (o.date < c.validFrom) return bad('VOUCHER_EXPIRED', `Voucher ${code} dùng từ ngày ${c.validFrom}`);
  if (row.expiresOn && o.date > row.expiresOn) return bad('VOUCHER_EXPIRED', `Voucher ${code} hết hạn ngày ${row.expiresOn}`);
  if (c.branchCodes.length && o.branch && !c.branchCodes.includes(o.branch)) {
    return bad('VOUCHER_NOT_APPLICABLE', `Voucher ${code} (${c.name}) chỉ dùng ở cửa hàng ${c.branchCodes.join(', ')} — không dùng ở ${o.branch}`);
  }
  if (c.perCustomer && (o.customerUsed ?? 0) >= c.perCustomer && !(row.status === 'used' && row.usedRefId === o.refId)) {
    // [2026-12-04 11:35 AM khanhtd] NGHIEM-THU — NT-BH-086: câu báo tách "đã dùng ở đơn trước" khỏi "đơn này đã có mã cùng đợt" (đóng góp)
    const inOrder = Math.max(0, o.inOrder ?? 0);
    const before = Math.max(0, (o.customerUsed ?? 0) - inOrder);
    const cap = `mỗi khách tối đa ${c.perCustomer}`;
    if (inOrder > 0 && before === 0) return bad('VOUCHER_USED', `Đơn này đã có ${inOrder} mã của đợt ${c.name} — ${cap}, bỏ bớt mã ${code}`);
    if (inOrder > 0) return bad('VOUCHER_USED', `Khách đã dùng ${before} voucher của đợt ${c.name} ở đơn trước, đơn này đã có ${inOrder} mã — ${cap}, bỏ bớt mã ${code}`);
    return bad('VOUCHER_USED', `Khách đã dùng ${before} voucher của đợt ${c.name} — ${cap}`);
  }
  if (c.minOrder > 0 && o.orderTotal < c.minOrder) return bad('VOUCHER_MIN_ORDER', `Voucher ${code} cần đơn tối thiểu ${vnd(c.minOrder)} (đơn ${vnd(o.orderTotal)})`);
  if (c.kind === 'cash') return { applicableSkus: null };
  const skus = [...new Set(o.cart.filter((l) => l.amount > 0 && inScope(c, l)).map((l) => l.sku))];
  if (!skus.length) return bad('VOUCHER_NOT_APPLICABLE', `Voucher ${code} (${c.name}) chỉ dùng khi giỏ có sản phẩm / nhãn áp dụng — giỏ này không có`);
  return { applicableSkus: skus };
}

export const maskPhone = (p: string) => (p.length >= 7 ? `${p.slice(0, 3)}****${p.slice(-3)}` : p);

/** Đợt tự phát đủ điều kiện với giỏ này (đang dùng, trong hạn, đúng cửa hàng, mua sản phẩm / nhãn ≥ số lượng). */
export function autoEligible(campaigns: readonly Campaign[], o: { branch: string; date: string; cart: readonly CartLine[] }): Campaign[] {
  return campaigns.filter((c) => {
    const r = c.autoRule;
    if (c.issueMode !== 'auto' || c.status !== 'active' || !r) return false;
    if (o.date < c.validFrom || (c.validTo && o.date > c.validTo)) return false;
    if (r.branches.length && !r.branches.includes(o.branch)) return false;
    const qty = o.cart.filter((l) => l.amount > 0 && inScope(r, l)).reduce((t, l) => t + l.qty, 0);
    return qty + 1e-9 >= r.minQty;
  });
}

/** Trạng thái hiển thị: còn / đã dùng / hết hạn / thu hồi. */
export function displayStatus(r: { status: CodeStatus; expiresOn: string | null }, today: string): 'active' | 'used' | 'expired' | 'revoked' {
  if (r.status !== 'active') return r.status;
  return r.expiresOn && today > r.expiresOn ? 'expired' : 'active';
}

/**
 * NT-BH-050 V1: tiền một voucher trừ được trên đơn — mệnh giá (amount) hoặc phần trăm × tiền áp dụng, làm tròn đồng (roundMoney — nửa xa số 0), tối đa trần (percent).
 * `base`: tổng đơn sau khuyến mại (tương đương tiền) hoặc tiền các dòng áp dụng (lần mua sau). Bên bán vẫn lấy tối đa phần còn phải trả.
 */
export function voucherValue(c: Pick<Campaign, 'discountType' | 'faceValue' | 'discountPercent' | 'maxDiscount'>, base: number): number {
  if (c.discountType !== 'percent') return c.faceValue;
  const raw = roundMoney((Math.max(0, base) * (c.discountPercent ?? 0)) / 100);
  return c.maxDiscount ? Math.min(raw, c.maxDiscount) : raw;
}

/** Tiền áp dụng của voucher trong giỏ: cả đơn (applicableSkus null) hoặc tổng tiền các dòng mã áp dụng. */
export const voucherBase = (applicableSkus: readonly string[] | null, orderTotal: number, cart: readonly CartLine[]) =>
  applicableSkus === null ? orderTotal : cart.filter((l) => l.amount > 0 && applicableSkus.includes(l.sku)).reduce((t, l) => t + l.amount, 0);

/** Nhãn giá trị cho màn / bill: "50.000đ" hoặc "Giảm 10%, tối đa 50.000đ". */
export function valueLabel(c: Pick<Campaign, 'discountType' | 'faceValue' | 'discountPercent' | 'maxDiscount'>): string {
  if (c.discountType !== 'percent') return vnd(c.faceValue);
  return `Giảm ${(c.discountPercent ?? 0).toLocaleString('vi-VN')}%${c.maxDiscount ? `, tối đa ${vnd(c.maxDiscount)}` : ''}`;
}

/** Số lượng đủ điều kiện tự phát của một giỏ (đơn vị nhỏ nhất) — lưu lúc phát để trả một phần biết còn đủ ngưỡng không (V5). */
export const qualifyingQty = (rule: { itemIds: string[]; brandCodes: string[] }, cart: readonly CartLine[]) =>
  cart.filter((l) => inScope(rule, l)).reduce((t, l) => t + l.qty, 0);

/** V5: mã tự phát còn giữ sau khi trả? Không biết số lượng lúc phát (mã cũ) → giữ (chỉ thu hồi khi trả hết đơn như trước). */
export const keepAfterReturn = (basisQty: number | null, returnedQty: number, minQty: number) =>
  basisQty === null || basisQty - returnedQty + 1e-9 >= minQty;
