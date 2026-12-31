/**
 * Nghiệp vụ phiếu bán / trả nhập tay (NT-BH-015): lưu nháp (tính lại ở máy chủ, cấp số theo cửa hàng, chặn trùng), duyệt (nộp sổ),
 * bỏ duyệt (huỷ chứng từ trong sổ = đảo bút toán), số còn trả được. Mọi action ghi chạy trong một giao dịch của runtime.
 * Duyệt / bỏ duyệt phát sự kiện cùng giao dịch (outbox) để website shop có bản sao phiếu — không cần plugin POS (NT-BH-017,
 * chữ chốt nghiep-vu/23): phieu-ban.doc.recorded (kèm TradeDoc đã tính, phiên bản sổ), phieu-ban.doc.cancelled.
 */
// [2026-11-14 11:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-017: phát sự kiện duyệt / bỏ duyệt cho bản sao website (đóng góp)
// [2026-11-13 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-015: nghiệp vụ phiếu bán / trả nhập tay (đóng góp)
import { randomUUID } from 'node:crypto';
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { findChannel, type ChannelItem } from './domain/doc.js';
// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: kiểm điều kiện kênh của khuyến mại trên phiếu (đóng góp)
import { DEFAULT_CHANNEL, promoChannelIssues, promoChannelMessage, type ChannelCond } from './domain/doc.js';
import { laPhieuZ } from './domain/doc.js';
import { kiemMaZ, laMaZ } from '@ketoan/contracts'; // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — quy tắc mã đuôi Z dùng chung (đóng góp)
// [2026-12-29 03:23 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1 (chủ duyệt 29/12): khuyến mại / chính sách / voucher áp theo ngày chứng từ; sổ, kỳ, số phiếu theo ngày hạch toán
import { ngayCTBan } from './domain/doc.js';
// [2026-12-15 12:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT trên dòng (thay cột Z) — kế thừa chính sách / Khai thuế, quyền, khoá (đóng góp)
import {
  MSG_KHONG_CO_HANG_XUAT_HD, coXuatVat, daXuatHoaDon, khongCoHangXuatHd,
  khongVatCuaChinhSach, tatCaKhongVat, type ChinhSachKhongVat,
} from './domain/xuat-vat.js';
import { computeDoc, docKeyOf, lockReturnLines, returnableByLine, returnableBySku, stockShortByWarehouse, stockShortOf, toLedgerDoc, withGiftWarehouse, type Body, type DocInput, type Kind } from './domain/doc.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: voucher TGS / hãng (đóng góp)
import { applyVouchers, stripVouchers, type QuotedVoucher, type VoucherBody } from './domain/voucher.js';
// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: bán buôn — quyền, loại đơn của khuyến mại, lý do xuất bán buôn (đóng góp)
import { BAN_BUON_DIEU_CHINH, BAN_BUON_GHI_SO, BAN_BUON_PERMISSION, WHOLESALE_REASON, needsWholesalePermission, orderTypeIssues, orderTypeMessage, orderTypeOf, saleTypeOf } from './domain/ban-buon.js';
import {
  activeMethods, approvedReturnsOf, approvedSales, lockVoucher, voucherHeldByOther, lockedStockTyped, serviceSkus, branchExists, catalogFor, getDoc, noTaken, partnerByCode, partnerContact, saleByNo, saveDoc, setStatus, takeNo, taxRates, toTradeDoc,
  type DocRow, type Tx,
} from './store.js';
import { LEDGER } from '@ketoan/ledger-port';
// [2026-12-16 08:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P1: nhân viên bán mặc định, ship thu hộ (đóng góp)
import { huyShipThuHo, nopShipThuHo, type ShipThuHo } from './ship-thu-ho.js';
// [2026-12-16 10:15 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P2: điểm thành viên (đóng góp)
import { apVoucherDiem, diemNetTra, dongQuaDiem, goVoucherDiem, hoiDiem, huyPhieuDiem, nopPhieuDiem, phieuVoucherDiem, quaDiemThieu, type DiemPhieu } from './diem.js';

type DongDiem = DocInput['lines'][number] & { loyaltyReward?: string };
/** Lúc Ghi phiếu bán: hỏi điểm (báo trước), thêm / bỏ dòng quà đổi điểm. Không khách, không voucher → bỏ dòng quà đổi điểm còn sót. */
export async function baoTruocDiem(ctx: ActionContext, input: DocInput, id?: string): Promise<DocInput> {
  const l0 = (input.loyalty ?? {}) as DiemPhieu;
  const redeem = l0.redeem ?? [];
  const voucher = l0.voucher?.trim() || undefined;
  const customer = input.partner?.code || undefined;
  const lines0 = input.lines as DongDiem[];
  if (!customer && !voucher) {
    if (redeem.length) throw Errors.validation('Đổi điểm phải chọn khách thành viên', { field: 'loyalty' });
    return { ...input, lines: lines0.filter((l) => !l.loyaltyReward) as DocInput['lines'] };
  }
  const base = lines0.filter((l) => !l.loyaltyReward);
  const pre = await ctx.data.module(async (tx) => prepare(tx, 'sale', { ...input, lines: base as DocInput['lines'] }, id));
  const q = await hoiDiem(ctx, {
    customer, branch: input.branchCode, refId: `phieu-ban:${id ?? 'nhap'}`, total: pre.body.totals.total,
    items: pre.body.lines.filter((l) => !l.isGift).map((l) => ({ sku: l.sku, qty: l.qty })), redeem, voucher, must: redeem.length > 0 || Boolean(voucher),
  });
  if (!q || (!q.enabled && !q.voucher)) return { ...input, lines: base as DocInput['lines'], loyalty: { ...l0, quote: undefined } as never };
  const balance = Number(q.balance ?? 0);
  const quote = { earned: q.earned ?? 0, redeemed: q.points ?? 0, tierName: q.tierName ?? '', balance, balanceAfter: balance - (q.points ?? 0) + (q.earned ?? 0), voucherAmount: q.voucher?.amount ?? 0 };
  return { ...input, lines: dongQuaDiem(lines0, q.rewards ?? []) as DocInput['lines'], loyalty: { ...l0, quote } as never };
}

/** Lúc Duyệt phiếu bán: hỏi lại điểm (chặn nếu không đổi được), kiểm dòng quà đổi điểm, áp voucher đổi điểm. Trả thân phiếu + phần sự kiện. */
async function apDiemLucDuyet(ctx: ActionContext, r: Pick<DocRow, 'doc_id' | 'branch_code'>, version: number, body: Body): Promise<Body> {
  const l0 = body.loyalty ?? {};
  const redeem = l0.redeem ?? [];
  const customer = body.partner?.code || undefined;
  if (!customer && !l0.voucher) return body;
  const q = await hoiDiem(ctx, {
    customer, branch: r.branch_code, refId: `phieu-ban:${r.doc_id}:v${version}`, total: body.totals.total,
    items: body.lines.filter((l) => !l.isGift).map((l) => ({ sku: l.sku, qty: l.qty })), redeem, voucher: l0.voucher, must: redeem.length > 0 || Boolean(l0.voucher),
  });
  if (!q || (!q.enabled && !q.voucher)) return body;
  const thieu = quaDiemThieu(body.lines, q.rewards ?? []);
  if (thieu.length) throw Errors.validation(`Phiếu thiếu dòng quà đổi điểm: ${thieu.join(', ')} — bấm Ghi để thêm dòng quà rồi duyệt lại`, { field: 'loyalty' });
  let out = body;
  let voucher: { code: string; amount: number; net: number } | undefined;
  if (q.voucher && q.voucher.amount > 0) {
    const rates = await ctx.data.module(async (tx) => taxRates(tx));
    const v = apVoucherDiem(body, q.voucher.amount, rates);
    if (v.used <= 0) throw Errors.validation(`Voucher đổi điểm ${q.voucher.code}: phiếu không còn tiền để trừ`, { field: 'loyalty' });
    out = v.body;
    voucher = { code: q.voucher.code, amount: v.used, net: v.net };
  }
  return { ...out, loyalty: { ...l0, applied: { rewards: q.rewards ?? [], ...(voucher ? { voucher } : {}) } } };
}
// [2026-12-16 11:30 PM Nguyễn Văn Thủy] DIEUCHINH — không bỏ duyệt: Lập điều chỉnh (phiếu mới) + Huỷ (đảo) (đóng góp)
import { keepTrailOnEdit, assertFinalReady } from './approval.js'; // [2026-12-30 02:06 PM Nguyễn Văn Thủy] APPROVAL-FLOW (đóng góp)
import { chanPhieuTra, chuanBiDieuChinh, datThan, dcCua, phieuSauCua, sauCua, type DieuChinhBan, type HuyBan, type PhieuSauBan } from './dieu-chinh.js';
import { khachBatBuocCua, khachThieuMessage, khachThieuPhieu, taiKhoanCuaChinhSach } from './domain/khach-bat-buoc.js';
import { chanHoaDon } from './hoa-don.js';

/** Nhân viên bán mặc định = người lập (tài khoản người dùng; khoá API / AI không phải nhân viên → không gán) — như máy bán NT-BH-105. */
export function nhanVienMacDinh(actor: { id: string; name?: string | null; kind?: string }): { code: string; name: string } | undefined {
  if (!actor.id || (actor.kind && actor.kind !== 'user')) return undefined;
  return { code: actor.id.slice(0, 64), name: (actor.name ?? '').trim().slice(0, 255) };
}

const fail = (problems: string[]): never => { throw Errors.validation(problems.join(' · '), { items: problems }); };

// [2026-11-16 06:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-021: công tắc riêng của phiếu bán (Q6), mặc định tắt = chỉ cảnh báo như trước
export const BLOCK_NEGATIVE_STOCK = 'bizcity.phieu_ban.block_negative_stock';
/** Khoá mã dịch vụ phí ship (NT-BH-032) — trùng hằng của order-service (không import vòng). */
const SHIP_FEE_SKU = 'bizcity.phieu_ban.ship_fee_sku';


// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: hạn mức lượt khuyến mại dùng chung với máy bán (đóng góp)
// [2026-12-04 03:41 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: hạn mức số lượng quà / hàng được giảm (tổng + cửa hàng) chặn lúc duyệt phiếu bán như hạn mức lượt — hỏi cùng
// action đọc pos.promo.quota (gửi dòng phiếu, module pos quy ĐVT nhỏ nhất theo bảng giá); vượt → PHIEU_BAN_PROMO_QUOTA { policyKey, kind, remaining } (đóng góp)
export type LimitShort = { policyKey: string; kind: 'gift' | 'discountQty'; remaining: number; need: number };
type QuotaState = { branch: string; items: { key: string; quota: number; used: number; left: number }[]; limits?: LimitShort[] };
type PromoLine = { policyRef?: { key: string }; sku?: string; unit?: string; qty?: number; isGift?: boolean; discount?: number };

/** Dòng phiếu có chương trình gửi module pos để đếm hạn mức số lượng: dòng quà và dòng được giảm (tiền giảm > 0). */
export function limitLinesOf(lines: readonly PromoLine[]) {
  return lines.filter((l) => l.policyRef?.key && l.sku && (l.qty ?? 0) > 0 && (l.isGift || (l.discount ?? 0) > 0))
    .map((l) => ({ key: l.policyRef!.key, sku: l.sku!, unit: l.unit ?? '', qty: l.qty!, ...(l.isGift ? { isGift: true } : {}), ...(l.discount ? { discount: l.discount } : {}) }));
}

const LIMIT_LABEL = { gift: 'SL quà tặng', discountQty: 'SL hàng được giảm' } as const;
/** Câu báo hết hạn mức số lượng ở phiếu bán: "KM-A — SL quà tặng còn 1, phiếu 2". */
export function limitShortMessage(short: readonly LimitShort[], branch: string): string {
  return `Chương trình khuyến mại hết hạn mức số lượng ở ${branch}: ${short.map((s) => `${s.policyKey} — ${LIMIT_LABEL[s.kind]} còn ${s.remaining.toLocaleString('vi-VN')}, phiếu ${s.need.toLocaleString('vi-VN')}`).join('; ')}`
    + ' — giảm số quà / số hàng được giảm tới phần còn lại hoặc bỏ khuyến mại đó rồi duyệt lại';
}

/**
 * Phiếu bán có dòng mang chương trình khuyến mại: hỏi lượt còn ở cửa hàng qua action đọc `pos.promo.quota` của module pos (đếm chung
 * đơn máy bán + phiếu bán đã duyệt; bỏ lượt của chính phiếu này khi duyệt lại). Hết lượt → PHIEU_BAN_PROMO_QUOTA. Module pos chưa bật
 * (NOT_FOUND) → không có hạn mức, bỏ qua. Lượt của phiếu được module pos ghi khi nhận sự kiện phieu-ban.doc.recorded.
 * NT-BH-088: kèm dòng phiếu → module pos trả chương trình vượt hạn mức số lượng → PHIEU_BAN_PROMO_QUOTA { policyKey, kind, remaining, items }.
 */
async function checkPromoQuota(ctx: ActionContext, branch: string, lines: readonly PromoLine[], docId: string, priorId?: string) {
  const keys = [...new Set(lines.map((l) => l.policyRef?.key).filter((k): k is string => Boolean(k)))];
  if (!keys.length) return;
  const limitLines = limitLinesOf(lines);
  let st: QuotaState;
  try {
    st = await ctx.actions.call<QuotaState>('pos.promo.quota', { branch, keys: keys.join(','), exclude: docId, ...(priorId ? { excludePrior: priorId } : {}), ...(limitLines.length ? { lines: JSON.stringify(limitLines) } : {}) });
  } catch (e) {
    if ((e as { code?: string }).code === 'NOT_FOUND') return;
    throw e;
  }
  const short = st.items.filter((x) => x.left <= 0).map(({ key, quota, used }) => ({ key, quota, used }));
  if (short.length) {
    throw Errors.validation(`Chương trình khuyến mại hết lượt ở ${branch}: ${short.map((s) => `${s.key} (đã dùng ${s.used}/${s.quota})`).join('; ')} — bỏ khuyến mại đó khỏi phiếu rồi duyệt lại`,
      { reason: 'PHIEU_BAN_PROMO_QUOTA', items: short });
  }
  const over = st.limits ?? [];
  if (over.length) {
    const first = over[0]!;
    throw Errors.validation(limitShortMessage(over, branch), { reason: 'PHIEU_BAN_PROMO_QUOTA', policyKey: first.policyKey, kind: first.kind, remaining: first.remaining, items: over });
  }
}

// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D2, D3): phiếu bán — kiểm tặng thừa / dòng giá 0 qua action đọc pos.promo.gift-check; chỉ cảnh báo (đóng góp)
export type GiftCheckResult = { giftOver: { key: string; sku: string; sent: number; entitled: number; why: string }[] | null; zeroPrice: { lineKey: string; sku: string; qty: number; why: string }[]; warnings: string[] };
type CheckDocLine = { lineKey: string; sku: string; unit?: string; qty: number; unitPrice?: number; isGift?: boolean; policyRef?: { key: string } };
/**
 * Kết quả kiểm tặng thừa / dòng giá 0 của phiếu bán (module pos tính lại quà theo Core). Không bao giờ chặn: module pos chưa bật / lỗi → null.
 * Gửi kèm sự kiện duyệt để BH18 Tổng quan có cảnh báo "Tặng thừa" / "Dòng giá 0 không có chương trình". Gọi NGOÀI ctx.data.module.
 */
export async function giftCheckOf(ctx: ActionContext, d: { date: string; branch: string; channel?: string | null | undefined; saleType?: string | null | undefined;
  lines: readonly CheckDocLine[]; policyRefs?: readonly { key: string; version: number }[] | undefined }): Promise<GiftCheckResult | null> {
  const lines = d.lines.filter((l) => l.sku && l.qty > 0).map((l) => ({
    lineKey: l.lineKey, sku: l.sku, unit: l.unit ?? '', qty: l.qty, price: Math.max(0, l.unitPrice ?? 0), ...(l.isGift ? { isGift: true } : {}), ...(l.policyRef?.key ? { key: l.policyRef.key } : {}),
  }));
  if (!lines.length) return null;
  try {
    return await ctx.actions.call<GiftCheckResult>('pos.promo.gift-check', {
      date: d.date, branch: d.branch, ...(d.channel ? { channel: d.channel } : {}), orderType: saleTypeOf(d.saleType ?? undefined) === 'wholesale' ? 'wholesale' : 'retail',
      ...(d.policyRefs?.length ? { versions: d.policyRefs.map((r) => `${r.key}@${r.version}`).join(',') } : {}), lines: JSON.stringify(lines),
    });
  } catch {
    return null; // nuot-loi: kiểm tặng thừa chỉ để cảnh báo — module pos chưa bật / Core không trả lời thì bỏ qua, không chặn duyệt phiếu
  }
}

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028: dòng quà của phiếu bán tự vào kho quà (KKM) của cửa hàng — khoá bizcity.pos.gift_warehouses dùng chung với máy bán (đóng góp)
type GiftWarehouse = { branch: string; saleWarehouse: string; giftWarehouse: string | null; issue: string | null };
/**
 * Kho quà của cửa hàng cho phiếu bán / phiếu trả (NT-BH-035) có dòng quà: hỏi action đọc `pos.gift-warehouse.get` của module pos (khoá cài đặt thuộc module pos;
 * ctx.settings.get của module này chỉ đọc khoá bizcity.phieu_ban.*). Module pos chưa bật (NOT_FOUND) / cửa hàng chưa khai → null (như cũ:
 * quà ở kho của phiếu). Khai sai (không thuộc cửa hàng, ngừng dùng, không phải KKM) → POS_GIFT_WAREHOUSE. Gọi NGOÀI ctx.data.module.
 */
// [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-035 Q2: phiếu trả BH11 — quà khách trả về kho quà KKM của cửa hàng nhận (loại kho "Khách trả" có KKM từ 0178) (đóng góp)
export async function giftWarehouseOf(ctx: ActionContext, _kind: Kind, branch: string, lines: readonly { isGift?: boolean }[]): Promise<string | null> {
  if (!lines.some((l) => l.isGift)) return null;
  let g: GiftWarehouse;
  try {
    g = await ctx.actions.call<GiftWarehouse>('pos.gift-warehouse.get', { branch });
  } catch (e) {
    if ((e as { code?: string }).code === 'NOT_FOUND') return null;
    throw e;
  }
  if (g.issue) {
    throw Errors.validation(`Kho quà của cửa hàng ${branch} không dùng được: ${g.issue} — kế toán chọn lại kho khuyến mại (KKM) ở Cài đặt bán hàng (BH17)`,
      { reason: 'POS_GIFT_WAREHOUSE', branchCode: branch });
  }
  return g.giftWarehouse;
}

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: kênh bán của phiếu chọn từ danh mục Kênh bán hàng của module pos (đóng góp)
/**
 * Kênh bán trên phiếu: hỏi action đọc `pos.channel.list` của module pos (chủ danh mục; module này không đọc bảng của pos) — gọi NGOÀI
 * ctx.data.module. Nhận mã hoặc tên; kênh phải có và đang dùng (giữ nguyên kênh phiếu đang mang dù kênh đã ngừng). Sai → POS_SALE_SOURCE.
 * Trống → không ghi kênh (lọc / báo cáo tính vào kênh mặc định). Trả đầu vào đã thay mã + tên chuẩn.
 */
export async function withChannel(ctx: ActionContext, input: DocInput, id?: string): Promise<DocInput> {
  const { saleChannelName: _n, ...rest } = input as DocInput & { saleChannelName?: string };
  const raw = (input.saleChannel ?? '').trim();
  if (!raw) return { ...rest, saleChannel: undefined } as DocInput;
  let list: ChannelItem[];
  try {
    list = (await ctx.actions.call<{ items: ChannelItem[] }>('pos.channel.list', {})).items;
  } catch (e) {
    if ((e as { code?: string }).code !== 'NOT_FOUND') throw e;
    throw Errors.validation('Chưa chọn kênh được: module Máy bán POS (chủ danh mục Kênh bán hàng) chưa bật — để trống ô Kênh', { reason: 'POS_SALE_SOURCE', field: 'saleChannel', saleSource: raw });
  }
  const c = findChannel(list, raw);
  const kept = c && id ? (await ctx.data.module(async (tx) => getDoc(tx, id))).body.saleChannel === c.code : false;
  if (!c || (!c.active && !kept)) {
    throw Errors.validation(c ? `Kênh bán "${c.name}" đã ngừng dùng — chọn kênh khác` : `Không có kênh bán "${raw}" trong danh mục Kênh bán hàng`,
      { reason: 'POS_SALE_SOURCE', field: 'saleChannel', saleSource: raw, cause: c ? 'inactive' : 'unknown' });
  }
  return { ...rest, saleChannel: c.code, saleChannelName: c.name } as DocInput;
}

// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C1, C3): loại kênh của phiếu / đơn cho khuyến mại theo kênh; máy chủ kiểm lại điều kiện kênh
// của chương trình trên phiếu bán khi Ghi và khi Duyệt (đóng góp)
/**
 * Mã + loại kênh của phiếu / đơn: trống → kênh mặc định (Gần shop). Loại đọc ở danh mục Kênh bán hàng (action đọc `pos.channel.list`, gọi NGOÀI
 * ctx.data.module); module pos chưa bật → loại null (chương trình theo loại kênh không áp — NT-BH-065 C7).
 */
export async function channelInfo(ctx: ActionContext, raw: string | undefined | null): Promise<{ code: string; kind: 'online' | 'offline' | null }> {
  const code = (raw ?? '').trim() ? (raw ?? '').trim().toUpperCase() : DEFAULT_CHANNEL;
  try {
    const list = (await ctx.actions.call<{ items: ChannelItem[] }>('pos.channel.list', {})).items;
    return { code, kind: findChannel(list, code)?.kind ?? null };
  } catch (e) {
    if ((e as { code?: string }).code !== 'NOT_FOUND') throw e;
    return { code, kind: null };
  }
}

/**
 * Phiếu bán mang dòng khuyến mại (policyRef) của chương trình có điều kiện kênh (BH18 "Kênh bán") mà kênh của phiếu không khớp → không ghi /
 * không duyệt (lỗi kiểm dữ liệu, field saleChannel). Điều kiện đọc ở `core.policy.list` tại ngày phiếu; Core không trả lời → bỏ qua (cửa nạp còn kiểm bản chính sách).
 */
// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: kiểm thêm điều kiện Loại đơn (BH18 "Loại đơn": lẻ / sỉ / đặt hàng) của chương trình
// theo Loại bán của chứng từ — cùng một lần đọc core.policy.list (đóng góp)
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092 (E6): trả bản chương trình hiệu lực ngày phiếu của các chương trình trên phiếu (cùng lần đọc) — lúc duyệt gửi kèm
// sự kiện phieu-ban.doc.recorded để module pos hậu kiểm phiếu, sinh cảnh báo khuyến mại; Core không trả lời → null (đóng góp)
export type PromoPolicyView = { policyKey: string; ruleContract?: string; params: ({ conditions?: ChannelCond & { orderTypes?: string[] } } & Record<string, unknown>) | null;
  scope?: { branchCodes?: string[] }; effectiveFrom?: string | null; effectiveTo?: string | null };
export async function checkPromoChannel(ctx: ActionContext, docDate: string, saleChannel: string | undefined | null, lines: readonly { policyRef?: { key: string } }[],
  sale: { source: 'doc' | 'order'; saleType: unknown } = { source: 'doc', saleType: undefined }): Promise<PromoPolicyView[] | null> {
  const keys = [...new Set(lines.map((l) => l.policyRef?.key).filter((k): k is string => Boolean(k)))];
  if (!keys.length) return [];
  let items: PromoPolicyView[];
  try {
    items = (await ctx.actions.call<{ items: typeof items }>('core.policy.list', { domain: 'sale', at: docDate })).items;
  } catch { return null; } // nuot-loi: Core không trả lời → bỏ qua, cửa nạp còn kiểm bản chính sách (như NT-BH-067)
  const mine = items.filter((i) => keys.includes(i.policyKey));
  const conds = new Map(mine.map((i) => [i.policyKey, i.params?.conditions ?? null] as const));
  const ot = orderTypeIssues(keys, conds, orderTypeOf(sale.source, sale.saleType));
  if (ot.length) throw Errors.validation(orderTypeMessage(ot, saleTypeOf(sale.saleType)), { field: 'saleType', items: ot });
  if (![...conds.values()].some((c) => c?.channelKinds?.length || c?.channels?.length)) return mine;
  const ch = await channelInfo(ctx, saleChannel);
  const issues = promoChannelIssues(keys, conds, ch.code, ch.kind);
  if (issues.length) throw Errors.validation(promoChannelMessage(issues), { field: 'saleChannel', items: issues });
  return mine;
}

// [2026-12-18 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: phiếu có dòng của chương trình bắt buộc thông tin khách mà khách thiếu → lỗi kiểm dữ liệu (field partner) (đóng góp)
export async function checkKhachBatBuoc(ctx: ActionContext, policies: readonly { policyKey: string; params: unknown }[], lines: readonly { policyRef?: { key: string } | null }[], partnerCode: string | undefined | null) {
  if (!policies.some((p) => khachBatBuocCua(p.params).length)) return;
  const khach = partnerCode ? await ctx.data.module(async (tx) => partnerContact(tx, partnerCode)) : null;
  const thieu = khachThieuPhieu(policies, lines, khach);
  if (thieu.length) throw Errors.validation(khachThieuMessage(thieu), { field: 'partner', items: thieu });
}

// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079 §2.5: Lập / sửa chứng từ Bán buôn cần quyền phieu-ban:wholesale (máy chủ kiểm, màn chỉ khoá ô) (đóng góp)
/** Chứng từ sau khi lưu là Bán buôn, hoặc đang Bán buôn mà đổi về Bán lẻ → cần quyền Lập phiếu bán buôn; thiếu → 403. */
export function checkWholesale(ctx: ActionContext, before: unknown, after: unknown) {
  if (needsWholesalePermission(before, after) && !ctx.can(BAN_BUON_PERMISSION)) {
    throw Errors.forbidden('Cần quyền Lập phiếu bán buôn (phieu-ban:wholesale) để lập / sửa phiếu bán, đơn đặt hàng Bán buôn — nhờ quản trị gán ở Phân quyền (HT12), hoặc chọn Loại bán = Bán lẻ');
  }
}

// [2026-12-24 09:30 PM Nguyễn Văn Thủy] BAN-BUON — quyền riêng của chứng từ Bán buôn (BH32): Ghi sổ (phieu-ban:wholesale-approve), Lập điều chỉnh / Huỷ (phieu-ban:wholesale-adjust) (đóng góp)
/** Phiếu bán Bán buôn: ghi sổ / điều chỉnh, huỷ cần quyền riêng của màn Bán buôn; thiếu → 403. Phiếu bán lẻ, phiếu trả không đổi. */
export function checkBanBuon(ctx: ActionContext, row: { kind: Kind; body: Pick<Body, 'saleType'> }, viec: 'approve' | 'adjust') {
  if (row.kind !== 'sale' || saleTypeOf(row.body.saleType) !== 'wholesale') return;
  const quyen = viec === 'approve' ? BAN_BUON_GHI_SO : BAN_BUON_DIEU_CHINH;
  if (!ctx.can(quyen)) {
    throw Errors.forbidden(`Cần quyền ${viec === 'approve' ? 'Ghi sổ phiếu bán buôn' : 'Lập điều chỉnh, huỷ phiếu bán buôn'} (${quyen}) — nhờ quản trị gán ở Phân quyền (HT12)`);
  }
}

/** Loại bán đang lưu của phiếu (sửa phiếu); phiếu mới → undefined. */
export async function savedSaleType(ctx: ActionContext, id: string | undefined): Promise<unknown> {
  if (!id) return undefined;
  return ctx.data.module(async (tx) => (await getDoc(tx, id)).body.saleType);
}

/** Mã lý do xuất của phiếu bán Bán buôn (cài đặt bizcity.phieu_ban.wholesale_reason); trống = lý do mặc định. Đọc ngoài giao dịch module. */
export async function wholesaleReason(ctx: ActionContext): Promise<string> {
  return String((await ctx.settings.get<unknown>(WHOLESALE_REASON)) ?? '').trim().toUpperCase();
}

// [2026-11-26 07:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-046: phiếu trả BẮT BUỘC nối phiếu bán gốc đã duyệt của module (cùng cửa hàng); dòng trả khoá
// theo dòng gốc (giá, thuế, chiết khấu theo tỉ lệ), kiểm còn trả TỪNG DÒNG ở cả lúc Ghi và lúc Duyệt (trước: chỉ lúc duyệt, cộng theo mã) (đóng góp)
/** Kiểm + tính một phiếu (nháp hoặc lúc duyệt). Phiếu trả: phải nối phiếu bán gốc của module theo số (cùng cửa hàng), dòng trả theo dòng gốc. */
async function prepare(tx: Tx, kind: Kind, input0: DocInput, selfId?: string) {
  if (!(await branchExists(tx, input0.branchCode))) fail([`Chi nhánh ${input0.branchCode} không có / ngừng dùng`]);
  let input = input0;
  let original: DocRow | null = null;
  const returnProblems: string[] = [];
  if (kind === 'sale_return') {
    const no = input.originalDocNo?.trim();
    original = no ? await saleByNo(tx, input.branchCode, no) : null;
    // [2026-12-31 11:35 AM Nguyễn Văn Thủy] CHUYEN-DOI — nhập chuyển đổi không có phiếu gốc: trả theo dòng gửi lên (đóng góp)
    if (!no) { if (!input.chuyenDoi) returnProblems.push('Phiếu trả phải chọn phiếu bán gốc (ô Phiếu gốc) — trả theo dòng của phiếu đã bán'); }
    else if (!original) returnProblems.push(`Không có phiếu bán ${no} ở cửa hàng ${input.branchCode}`);
    else if (original.status !== 'approved') returnProblems.push(`Phiếu bán gốc ${original.doc_no} chưa duyệt`);
    else {
      const done = (await approvedReturnsOf(tx, original.doc_id, selfId)).flatMap((x) => x.body.lines);
      const locked = lockReturnLines(input.lines, original.body.lines, returnableByLine(original.body.lines, done), original.doc_no);
      returnProblems.push(...locked.problems);
      input = { ...input, lines: locked.lines as DocInput['lines'] };
    }
  }
  const catalog = await catalogFor(tx, input.lines.map((l) => l.sku));
  const partner = input.partner?.code ? await partnerByCode(tx, input.partner.code) : null;
  const { body, problems } = computeDoc(input, { catalog, taxRates: await taxRates(tx), methods: await activeMethods(tx), partner });
  // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — phiếu Z / dòng bỏ tích Xuất VAT (tách sang phiếu Z) chỉ mã đuôi Z; dòng có hoá đơn không được mã Z; phiếu trả theo phiếu gốc (docs/nghiep-vu/72) (đóng góp)
  const zTra = kind === 'sale_return' && (laPhieuZ(input.docNo) || laPhieuZ(original?.doc_no));
  const laZ = (l: DocInput['lines'][number]) => (kind === 'sale' ? laPhieuZ(input.docNo) || !coXuatVat(l) : zTra);
  if (!input.chuyenDoi && input.lines.some((l) => laMaZ(l.sku) !== laZ(l))) { // [2026-12-31 11:35 AM Nguyễn Văn Thủy] CHUYEN-DOI — nhập chuyển đổi giữ đúng dòng của chứng từ gốc (đóng góp)
    const coZ = await catalogFor(tx, input.lines.map((l) => `${l.sku}Z`));
    for (const z of [true, false]) { const m = kiemMaZ(input.lines.filter((l) => laZ(l) === z).map((l) => l.sku), z, (s) => coZ.has(s)); if (m) problems.push(m); }
  }
  return { body, problems: [...returnProblems, ...problems], catalog, original };
}

/** Lưu nháp: thêm (id trống) hoặc sửa phiếu nháp. Số trống → cấp theo cửa hàng; số gõ tay → không trùng trong cửa hàng + loại. */
export async function saveDraft(ctx: ActionContext, kind: Kind, input0: DocInput, id?: string) {
  // [2026-12-31 11:35 AM Nguyễn Văn Thủy] CHUYEN-DOI — nhập chuyển đổi chỉ cho người được Duyệt cuối phiếu bán (đóng góp)
  if (input0.chuyenDoi && !ctx.can('phieu-ban:doc-approve')) throw Errors.forbidden('Nhập chuyển đổi chứng từ cần quyền Duyệt cuối phiếu bán');
  const input = await withChannel(ctx, input0, id);
  checkWholesale(ctx, await savedSaleType(ctx, id), input.saleType);
  // NT-BH-067 (C3): dòng khuyến mại theo kênh phải khớp kênh của phiếu ngay khi Ghi. NT-BH-079: và khớp Loại bán.
  const policies = kind === 'sale' ? await checkPromoChannel(ctx, ngayCTBan(input), input.saleChannel, input.lines, { source: 'doc', saleType: input.saleType }) : null;
  // NT-BH-133: chương trình bắt buộc thông tin khách — kiểm ngay khi Ghi.
  if (policies?.length) await checkKhachBatBuoc(ctx, policies, input.lines, input.partner?.code);
  const xuatVat = kind === 'sale' ? { chinhSach: await chinhSachKhongVatOf(ctx, ngayCTBan(input), policyKeysOf(input)), kiemQuyen: true } : undefined;
  // NT-BH-130 P2: điểm — báo trước, dòng quà đổi điểm (phiếu bán).
  const input2 = kind === 'sale' ? await baoTruocDiem(ctx, input, id) : input;
  const giftWarehouse = await giftWarehouseOf(ctx, kind, input2.branchCode, input2.lines);
  return ctx.data.module(async (tx) => saveDraftIn(tx, ctx, kind, input2, id, { giftWarehouse, ...(xuatVat ? { xuatVat } : {}) }));
}

// [2026-12-15 12:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: kế thừa Xuất VAT từ chính sách bán (BH18) — đọc ô Xuất VAT của dòng chính sách (đóng góp)
/** Mã chương trình trên chứng từ: căn cứ của phiếu (`policyRefs`) và chương trình của từng dòng. */
export const policyKeysOf = (d: { policyRefs?: readonly { key: string }[] | undefined; lines: readonly { policyRef?: { key: string } | null | undefined }[] }) =>
  [...new Set([...(d.policyRefs ?? []).map((r) => r.key), ...d.lines.flatMap((l) => (l.policyRef?.key ? [l.policyRef.key] : []))])];

/**
 * Mã hàng bỏ tích Xuất VAT của các chính sách bán trên chứng từ, đọc ở `core.policy.list` tại ngày chứng từ (bản hiệu lực — sửa chính sách
 * sau đó không đổi chứng từ đã lưu, BR-05). Core không trả lời → rỗng (dòng mới mặc định theo Khai thuế / có tích). Gọi NGOÀI ctx.data.module.
 */
export async function chinhSachKhongVatOf(ctx: ActionContext, date: string, keys: readonly string[]): Promise<Map<string, ChinhSachKhongVat>> {
  if (!keys.length) return new Map();
  let items: { policyKey: string; params: unknown }[];
  try {
    items = (await ctx.actions.call<{ items: typeof items }>('core.policy.list', { domain: 'sale', at: date })).items;
  } catch { return new Map(); } // nuot-loi: Core không trả lời — dòng mới mặc định theo Khai thuế, người dùng sửa tay được
  return new Map(items.filter((i) => keys.includes(i.policyKey)).map((i) => [i.policyKey, khongVatCuaChinhSach(i.params)] as const));
}

/** Tuỳ chọn Xuất VAT khi lưu từ màn / API: chính sách của chứng từ (kế thừa) và có kiểm quyền / khoá không (đường nội bộ như giao đơn thì không). */
export type XuatVatOpts = { chinhSach: ReadonlyMap<string, ChinhSachKhongVat>; kiemQuyen: boolean };

/**
 * Điền ô Xuất VAT cho dòng phiếu bán / đơn đặt hàng theo mã hàng (31/12): mã đuôi Z = không xuất VAT, mã thường = xuất VAT; người dùng
 * không chỉnh tay, giá trị gửi lên bị bỏ qua. Phiếu số đuôi Z: mọi dòng bỏ tích (phiếu không hoá đơn).
 */
export async function xuatVatLines<L extends DocInput['lines'][number]>(tx: Tx, ctx: ActionContext, d: {
  lines: readonly L[]; truoc: readonly { lineKey: string; sku: string; xuatVat?: boolean | null; policyRef?: { key: string } | null }[] | null; policyRefs?: readonly { key: string }[] | undefined;
  khoa: boolean; laZ?: boolean; opts?: XuatVatOpts | undefined;
}): Promise<L[]> {
  if (d.laZ) return tatCaKhongVat(d.lines);
  // [2026-12-31 09:11 AM Nguyễn Văn Thủy] MA-Z — Xuất VAT không chỉnh tay nữa: theo mã hàng (mã đuôi Z = không xuất VAT, mã thường = xuất VAT); phiếu thường có mã Z thì tách phiếu / bill Z (đóng góp)
  return d.lines.map((l) => { const { xuatVat: _x, ...rest } = l; return (laMaZ(l.sku) ? { ...rest, xuatVat: false } : rest) as L; });
}

/**
 * Tách hàng không xuất VAT (NT-BH-124, cơ chế TACHZ): dòng bỏ tích Xuất VAT của phiếu bán nháp sang phiếu nháp mới số = số chính + "Z" (cùng
 * khách, ngày, cửa hàng, kho, kênh, loại bán), không hoá đơn; sổ kho tự gắn cờ không hoá đơn theo số đuôi Z (0231). Hoá đơn của phiếu chính chỉ
 * còn dòng có Xuất VAT. Tiền thu giữ ở phiếu chính tới đủ tổng, phần dư sang phiếu Z. Mọi dòng bỏ tích → đổi số phiếu thành số + "Z".
 */
export async function tachKhongXuatVat(ctx: ActionContext, id: string) {
  const head = await ctx.data.module(async (tx) => getDoc(tx, id));
  if (head.kind !== 'sale') throw Errors.validation('Chỉ phiếu bán tách hàng không xuất VAT');
  const giftWarehouse = await giftWarehouseOf(ctx, head.kind, head.branch_code, head.body.lines);
  return ctx.data.module(async (tx) => {
    const r = await getDoc(tx, id, true);
    if (r.status !== 'draft') throw Errors.conflict(r.status === 'cancelled' ? 'Phiếu đã huỷ' : 'Phiếu đã ghi sổ — Lập điều chỉnh rồi mới tách hàng không xuất VAT');
    if (laPhieuZ(r.doc_no)) throw Errors.validation(`Phiếu ${r.doc_no} đã là phiếu không hoá đơn (số đuôi Z)`);
    const input = asInput(r);
    const zLines = input.lines.filter((l) => !coXuatVat(l));
    if (!zLines.length) throw Errors.validation('Phiếu không có dòng bỏ tích Xuất VAT');
    const zNo = `${r.doc_no}Z`;
    if (await noTaken(tx, r.branch_code, 'sale', zNo, r.doc_id)) throw Errors.conflict(`Số ${zNo} đã có — sửa số phiếu chính rồi tách lại`);
    const { invoice: _i, ...noInvoice } = input;
    if (zLines.length === input.lines.length) {
      const doc = await saveDraftIn(tx, ctx, 'sale', { ...noInvoice, docNo: zNo }, id, { giftWarehouse });
      return { main: null, z: doc };
    }
    const mainLines = input.lines.filter((l) => coXuatVat(l));
    const pre = await prepare(tx, 'sale', { ...input, lines: mainLines, payments: [] }, r.doc_id);
    let room = pre.body.totals.total;
    const mainPay: NonNullable<DocInput['payments']> = []; const zPay: NonNullable<DocInput['payments']> = [];
    for (const pm of input.payments ?? []) {
      const take = Math.min(pm.amount, Math.max(0, room)); room -= take;
      if (take > 0) mainPay.push({ ...pm, amount: take });
      if (pm.amount - take > 0) zPay.push({ ...pm, amount: pm.amount - take });
    }
    const { order: _o, vouchers: _v, ...zBase } = noInvoice as DocInput & { order?: unknown };
    const z = await saveDraftIn(tx, ctx, 'sale', {
      ...zBase, docNo: zNo, lines: zLines, payments: zPay,
      note: [`Dòng không hoá đơn tách từ ${r.doc_no}`, input.note].filter(Boolean).join(' — '),
    } as DocInput, undefined, { giftWarehouse });
    const main = await saveDraftIn(tx, ctx, 'sale', { ...input, lines: mainLines, payments: mainPay }, id, { giftWarehouse });
    return { main, z };
  });
}

// [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-023: lưu nháp trong giao dịch module có sẵn (đơn đặt hàng sinh phiếu bán nháp khi giao) (đóng góp)
/**
 * Lưu nháp trong giao dịch module của người gọi. `order`: chỉ máy chủ gắn (nút Giao của đơn đặt hàng) — số đơn do màn gửi lên bị bỏ;
 * sửa phiếu đã nối đơn thì giữ nối đơn và báo đơn số lượng mới của lần giao (onLinkedEdit).
 */
export async function saveDraftIn(tx: Tx, ctx: ActionContext, kind: Kind, input: DocInput, id?: string, opts: {
  order?: { id: string; no: string };
  /** NT-BH-028: kho quà của cửa hàng (đã hỏi module pos) — dòng quà tự vào kho này; không có thì gán lúc duyệt. */
  giftWarehouse?: string | null;
  onLinkedEdit?: (tx: Tx, doc: { docId: string; orderId: string; lines: { lineKey: string; sku: string; qty: number }[] }) => Promise<void>;
  /** NT-BH-124: lưu từ màn / API — chính sách (kế thừa Xuất VAT) và kiểm quyền / khoá. Vắng = đường nội bộ (giao đơn, tách phiếu Z). */
  xuatVat?: XuatVatOpts;
} = {}) {
  const cur = id ? await getDoc(tx, id, true) : null;
  if (cur && cur.kind !== kind) throw Errors.validation('Sai loại phiếu');
  if (cur?.status === 'cancelled') throw Errors.conflict(`Phiếu ${cur.doc_no} đã huỷ — không sửa được`);
  // DIEUCHINH: phiếu mới có adjustOf = phiếu điều chỉnh của phiếu đã ghi sổ (số mới); sửa nháp giữ tham chiếu đã lưu.
  const dcYc = (input as { adjustOf?: { id?: string; reason?: string } }).adjustOf;
  // [2026-12-30 02:49 PM Nguyễn Văn Thủy] APPROVAL-FLOW — phiếu bán đã Duyệt cuối là chốt: không lập điều chỉnh (chỉ phiếu nhập mua được) (đóng góp)
  if (!cur && dcYc?.id) throw Errors.conflict('Phiếu đã duyệt cuối là chốt, không lập điều chỉnh');
  const dc: DieuChinhBan | undefined = cur ? dcCua(cur.body) : dcYc?.id ? await chuanBiDieuChinh(tx, kind, { id: dcYc.id, ...(dcYc.reason ? { reason: dcYc.reason } : {}) }) : undefined;
  // [2026-12-24 09:30 PM Nguyễn Văn Thủy] BAN-BUON — lập điều chỉnh phiếu Bán buôn cần quyền Điều chỉnh, huỷ phiếu bán buôn (đóng góp)
  if (dc && !cur && kind === 'sale' && saleTypeOf(input.saleType) === 'wholesale') checkBanBuon(ctx, { kind, body: { saleType: 'wholesale' } as Body }, 'adjust');
  if (dc && !cur && (!input.docNo?.trim() || input.docNo.trim() === dc.docNo)) { const { docNo: _bo, ...conLai } = input; input = conLai as DocInput; }
  // NT-BH-124: ô Xuất VAT — phiếu bán điền / kiểm (phiếu số đuôi Z: mọi dòng bỏ tích); phiếu trả không mang ô.
  if (kind === 'sale') {
    const no0 = input.docNo?.trim() || (cur && cur.branch_code === input.branchCode ? cur.doc_no : '');
    // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh giữ số hoá đơn đã xuất của phiếu trước: khoá Xuất VAT như phiếu trước, so dòng với phiếu trước (đóng góp)
    const truocDc = !cur && dc ? (await getDoc(tx, dc.id)).body.lines : null;
    const lines = await xuatVatLines(tx, ctx, { lines: input.lines, truoc: cur?.body.lines ?? truocDc, policyRefs: input.policyRefs, khoa: dc?.hoaDon && !(cur && (cur.status === 'approved' || Number(cur.ledger_version ?? 0) > 0)) ? dc.hoaDon === input.invoice?.no : Boolean(cur && daXuatHoaDon(cur)), laZ: laPhieuZ(no0) || Boolean(!no0 && dc && laPhieuZ(dc.docNo)), opts: opts.xuatVat });
    if (input.invoice?.no && khongCoHangXuatHd(lines)) throw Errors.validation(MSG_KHONG_CO_HANG_XUAT_HD, { field: 'invoice' });
    input = { ...input, lines };
  } else input = { ...input, lines: input.lines.map(({ xuatVat: _x, ...l }) => l) };
  if (cur && cur.status !== 'draft') throw Errors.conflict(`Phiếu ${cur.doc_no} đã ghi sổ — bấm Lập điều chỉnh để sửa (phiếu mới tham chiếu phiếu này)`);
  // NT-BH-130 P1: phiếu bán chưa chọn nhân viên bán → người lập (giữ nhân viên đã lưu khi sửa).
  if (kind === 'sale' && !input.employee) {
    const nv = cur?.body.employee ?? nhanVienMacDinh(ctx.actor);
    if (nv) input = { ...input, employee: nv };
  }
  const order = opts.order ?? cur?.body.order;
  const prepared = await prepare(tx, kind, { ...input, order }, cur?.doc_id);
  if (prepared.problems.length) fail(prepared.problems);
  const body = { ...withGiftWarehouse(prepared.body, opts.giftWarehouse ?? null), ...(dc ? { adjustOf: dc } : {}) } as Body;
  if (cur && order && opts.onLinkedEdit) {
    await opts.onLinkedEdit(tx, { docId: cur.doc_id, orderId: order.id, lines: body.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, qty: l.qty })) });
  }
  const sameBranch = cur && cur.branch_code === input.branchCode;
  let docNo = input.docNo?.trim() || (sameBranch ? cur.doc_no : '');
  if (docNo && await noTaken(tx, input.branchCode, kind, docNo, cur?.doc_id)) {
    fail([`Số phiếu ${docNo} đã có ở chi nhánh ${input.branchCode} — để trống để phần mềm tự cấp số mới`]);
  }
  // [2026-12-24 09:30 PM Nguyễn Văn Thủy] BAN-BUON — phiếu Bán buôn cấp số dải riêng BB (đóng góp)
  docNo ||= await takeNo(tx, ctx.tenant.id, input.branchCode, kind, input.docDate, saleTypeOf(body.saleType) === 'wholesale');
  // DIEUCHINH: điều chỉnh phiếu không hoá đơn (số đuôi Z) giữ đuôi Z.
  if (dc && !cur && laPhieuZ(dc.docNo) && !laPhieuZ(docNo)) docNo = `${docNo}Z`;
  const docId = cur?.doc_id ?? randomUUID();
  await saveDoc(tx, {
    docId, tenantId: ctx.tenant.id, kind, branchCode: input.branchCode, warehouseCode: input.warehouseCode || null, docNo, docDate: input.docDate,
    partnerCode: body.partner?.code ?? null, originalDocId: null, body, actor: ctx.actor.id, insert: !cur,
  });
  if (dc && !cur) await datThan(tx, dc.id, { adjustedBy: { id: docId, docNo, posted: false } satisfies PhieuSauBan });
  // [2026-12-30 01:30 PM Nguyễn Văn Thủy] VONG-DOI — lưu đè thân: giữ vết trình duyệt; phiếu đang trình thì về chưa trình (Gửi lại trình duyệt) (đóng góp)
  if (cur) await keepTrailOnEdit(tx, ctx, docId, cur.body);
  return toTradeDoc(await getDoc(tx, docId));
}

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: duyệt lại tính từ phiếu đã gỡ phần voucher; mã voucher của nháp đi lại vào đầu vào (đóng góp)
const asInput = (r: DocRow): DocInput => {
  const b = stripVouchers(r.body as VoucherBody);
  return { docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code, ...(b as Body), ...(b.voucherCodes ? { vouchers: b.voucherCodes } : {}), warehouseCode: r.warehouse_code ?? undefined } as DocInput;
};

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: voucher TGS / hãng lúc duyệt phiếu bán (đóng góp)
type VoucherQuote = { vouchers: QuotedVoucher[]; problems: { code: string; reason: string; message: string }[] };
/**
 * Phiếu bán có mã voucher: khoá theo từng mã (pg_advisory_xact_lock(hashtext('voucher:'||mã)) — cùng khoá máy bán lấy khi nhận đơn) tới hết
 * giao dịch duyệt; mã đang nằm ở phiếu bán khác đã duyệt → VOUCHER_USED; hỏi action đọc `voucher.order.quote` (của khách phiếu, chưa dùng,
 * còn hạn, đơn tối thiểu, giỏ có sản phẩm / nhãn) rồi áp: TGS = chiết khấu trên dòng, hãng = dòng thanh toán. Module voucher đánh dấu đã
 * dùng khi nhận phieu-ban.doc.recorded. Cửa sổ rủi ro: mã vừa dùng ở máy bán mà module voucher chưa nhận sự kiện đơn (outbox) thì quote
 * chưa thấy — module voucher ghi "dùng trùng" vào nhật ký mã khi nhận sự kiện thứ hai.
 */
async function applyDocVouchers(ctx: ActionContext, r: Pick<DocRow, 'kind' | 'doc_id' | 'branch_code' | 'doc_date'>, body: Body): Promise<Body> {
  const codes = (body as VoucherBody).voucherCodes ?? [];
  if (r.kind !== 'sale' || !codes.length) return body;
  if (!body.partner?.code) throw Errors.validation('Phiếu dùng voucher phải chọn khách (voucher gắn SĐT khách, chỉ khách đó dùng)', { reason: 'VOUCHER_NEED_CUSTOMER', field: 'partner' });
  const { held, rates, methods } = await ctx.data.module(async (tx) => {
    for (const code of [...codes].sort()) await lockVoucher(tx, code);
    return { held: await voucherHeldByOther(tx, codes, r.doc_id), rates: await taxRates(tx), methods: await activeMethods(tx) };
  });
  if (held.length) {
    throw Errors.validation(held.map((h) => `Voucher ${h.code} đã dùng ở phiếu ${h.docNo} ngày ${h.docDate}`).join('; '),
      { reason: 'VOUCHER_USED', field: 'vouchers', items: held.map((h) => ({ code: h.code, usedIn: { source: 'phieu-ban', refCode: h.docNo, date: h.docDate } })) });
  }
  let q: VoucherQuote;
  try {
    q = await ctx.actions.call<VoucherQuote>('voucher.order.quote', {
      customer: body.partner.code, branch: r.branch_code, refId: r.doc_id, date: r.doc_date, orderTotal: body.totals.total, codes, issue: false,
      // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh giữ mã của phiếu trước (phiếu trước vừa đảo, module voucher chưa nhận sự kiện trả mã) (đóng góp)
      ...(dcCua(body)?.id ? { priorRefIds: [dcCua(body)!.id] } : {}),
      items: body.lines.filter((l) => !l.isGift).map((l) => ({ sku: l.sku, qty: l.qty, amount: l.amountBeforeTax + l.taxAmount })),
    });
  } catch (e) {
    throw Errors.validation(`Chưa dùng voucher được: ${(e as Error).message}`, { reason: 'VOUCHER_UNAVAILABLE', field: 'vouchers' });
  }
  if (q.problems.length) throw Errors.validation(q.problems.map((p) => p.message).join('; '), { reason: q.problems[0]!.reason, field: 'vouchers', items: q.problems });
  const ordered = codes.map((c) => q.vouchers.find((v) => v.code === c)).filter((v): v is QuotedVoucher => Boolean(v));
  const res = applyVouchers(body as VoucherBody, ordered, rates);
  if ('problem' in res) throw Errors.validation(res.problem.message, { reason: res.problem.reason, field: 'vouchers', code: res.problem.code });
  const bad = res.body.payments.find((p) => p.voucherCode && !methods.has(p.methodCode));
  if (bad) {
    throw Errors.validation(`Hình thức thanh toán ${bad.methodCode} của voucher hãng ${bad.voucherCode} không có / ngừng dùng — kế toán khai lại ở đợt phát`, { reason: 'VOUCHER_PAYMENT_METHOD', method: bad.methodCode });
  }
  const paid = res.body.payments.reduce((s, p) => s + p.amount, 0);
  if (paid > res.body.totals.total) fail([`Tiền thu (${paid.toLocaleString('vi-VN')}) lớn hơn tổng phiếu sau voucher (${res.body.totals.total.toLocaleString('vi-VN')}) — giảm tiền thu`]);
  return res.body as Body;
}

// [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-035 §3.1: ô Mã voucher BH10 — kiểm trước khi ghi / duyệt, hiện số được giảm (đóng góp)
/**
 * Kiểm voucher của phiếu bán đang lập (chưa ghi, không giữ mã): tính phiếu như lúc duyệt rồi áp voucher y hệt applyDocVouchers (cùng
 * voucher.order.quote, cùng luật trừ). Mã sai / hết lượt / đã dùng → lỗi rõ như lúc duyệt. Không ghi gì; lúc duyệt vẫn kiểm lại (khoá mã).
 */
export async function checkVouchers(ctx: ActionContext, input0: DocInput & { id?: string }) {
  const { id, ...rest } = input0;
  const input = await withChannel(ctx, rest as DocInput, id);
  const prepared = await ctx.data.module(async (tx) => prepare(tx, 'sale', input));
  if (prepared.problems.length) fail(prepared.problems);
  const before = prepared.body.totals;
  const body = await applyDocVouchers(ctx, { kind: 'sale', doc_id: id ?? randomUUID(), branch_code: input.branchCode, doc_date: ngayCTBan(input) }, prepared.body) as VoucherBody;
  const applied = body.vouchers ?? [];
  const discount = applied.filter((v) => v.kind === 'discount').reduce((s, v) => s + v.amount, 0);
  const payment = applied.filter((v) => v.kind === 'payment').reduce((s, v) => s + v.amount, 0);
  return { vouchers: applied, before, after: body.totals, discount, payment };
}

/** Duyệt: tính lại theo danh mục hiện tại, kiểm số còn trả (phiếu trả nối phiếu của module), nộp sổ phiên bản kế tiếp. */
export async function approve(ctx: ActionContext, id: string) {
  // Cài đặt đọc ngoài giao dịch của module (vai trò module không đọc bảng cấu hình của Core).
  const blockStock = (await ctx.settings.get<unknown>(BLOCK_NEGATIVE_STOCK)) === true;
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: dòng phí ship (mã dịch vụ khai ở BH17) không kiểm tồn — Core chưa có loại mặt hàng dịch vụ (đóng góp)
  // NT-BH-035: nay Core có (dịch vụ không ghi kho) — mã phí ship chỉ còn là lối lùi khi mặt hàng phí ship chưa phân loại dịch vụ.
  const feeSku = blockStock ? String((await ctx.settings.get<unknown>(SHIP_FEE_SKU)) ?? '').trim() : '';
  // NT-BH-130 P2: mã phí ship gửi kèm sự kiện cho module loyalty (dòng phí ship không tính điểm).
  const shipFee = String((await ctx.settings.get<unknown>(SHIP_FEE_SKU)) ?? '').trim();
  const head = await ctx.data.module(async (tx) => getDoc(tx, id));
  checkBanBuon(ctx, head, 'approve');
  await assertFinalReady(ctx, head); // [2026-12-30 01:30 PM Nguyễn Văn Thủy] VONG-DOI — có khâu đang áp: phải trình và qua hết khâu (đóng góp)
  const giftWh = await giftWarehouseOf(ctx, head.kind, head.branch_code, head.body.lines);
  const prepared = await ctx.data.module(async (tx) => {
    const r = await getDoc(tx, id, true);
    if (r.status === 'approved') throw Errors.conflict('Phiếu đã duyệt');
    if (r.status === 'cancelled') throw Errors.conflict(`Phiếu ${r.doc_no} đã huỷ`);
    const p0 = await prepare(tx, r.kind, asInput(r), r.doc_id);
    if (p0.problems.length) fail(p0.problems);
    if (r.kind === 'sale' && !laPhieuZ(r.doc_no) && p0.body.lines.some((l) => !coXuatVat(l))) {
      throw Errors.validation('Phiếu còn dòng bỏ tích Xuất VAT (không hoá đơn) — bấm Tách hàng không xuất VAT (phiếu số + Z) trước khi duyệt');
    }
    const dcR = dcCua(r.body);
    const p = { ...p0, body: { ...withGiftWarehouse(p0.body, r.branch_code === head.branch_code ? giftWh : null), ...(dcR ? { adjustOf: dcR } : {}) } as Body };
    // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030 Q4: phiếu trả này trả hết hàng bán (không kể quà) của phiếu gốc → báo module pos trả lượt khuyến mại (đóng góp)
    let originalFullyReturned = false;
    if (r.kind === 'sale_return' && p.original) {
      // NT-BH-046: còn trả từng dòng đã kiểm trong prepare (phiếu trả khoá FOR UPDATE; hai phiếu trả nháp cùng dòng → duyệt sau bị chặn).
      const done = (await approvedReturnsOf(tx, p.original.doc_id, r.doc_id)).flatMap((x) => x.body.lines);
      const sold = p.original.body.lines.filter((l) => !l.isGift);
      originalFullyReturned = [...returnableBySku(sold, [...done, ...p.body.lines].filter((l) => !l.isGift)).values()].every((q) => q <= 1e-9);
    }
    if (r.kind === 'sale' && blockStock) {
      // Phiếu đang sửa đã bỏ duyệt (chứng từ trong sổ đã huỷ) nên tồn đọc được không còn trừ chính nó.
      // [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-035 §3.3: dòng mặt hàng dịch vụ (Kernel không ghi thẻ kho) không kiểm tồn — áp chung theo
      // phân loại, không riêng mã phí ship. Mã phí ship CHƯA phân loại dịch vụ vẫn bỏ qua như NT-BH-032 (chuyến giao không bị chặn); BH17 nhắc. (đóng góp)
      const svc = await serviceSkus(tx, p.body.lines.map((l) => l.sku), r.doc_date);
      const goods = p.body.lines.filter((l) => !svc.has(l.sku) && (!feeSku || l.sku !== feeSku));
      // TACHZ: bill Z kiểm tồn không hoá đơn, phiếu thường kiểm tồn có hoá đơn (0235).
      const zDoc = laPhieuZ(r.doc_no);
      const lockedStock = async (b: string, w: string | null, skus: string[]) =>
        new Map([...(await lockedStockTyped(tx, b, w, skus))].map(([k, v]) => [k, zDoc ? v.z : v.hd] as const));
      const have = await lockedStock(r.branch_code, r.warehouse_code, goods.filter((l) => !l.warehouseCode).map((l) => l.sku));
      // DIEUCHINH: phiếu điều chỉnh — phiếu trước (còn ghi sổ) sẽ bị đảo, hàng của nó trả lại tồn trước khi kiểm.
      if (dcR) {
        const truoc = await getDoc(tx, dcR.id);
        if (truoc.status === 'approved' && truoc.warehouse_code === r.warehouse_code) for (const l of truoc.body.lines) if (!l.warehouseCode) have.set(l.sku, (have.get(l.sku) ?? 0) + l.qty);
      }
      // NT-BH-028: dòng quà ở kho quà kiểm tồn kho quà, không cộng chung với kho của phiếu.
      const giftLines = goods.filter((l) => l.warehouseCode);
      const short = giftLines.length && giftWh
        ? stockShortByWarehouse(goods, new Map([[r.warehouse_code ?? '', have], [giftWh, await lockedStock(r.branch_code, giftWh, giftLines.map((l) => l.sku))]]), r.warehouse_code ?? '')
        : stockShortOf(goods, have);
      if (short.length) {
        const where = r.warehouse_code || r.branch_code;
        throw Errors.validation(`Bán quá tồn${zDoc ? ' không hoá đơn (Z)' : ' có hoá đơn'}: ${short.map((s) => `${s.sku} cần ${s.need}, tồn ${s.have}`).join('; ')} ở ${where} — tắt công tắc "Chặn bán quá tồn ở phiếu bán nhập tay" ở BH17 nếu muốn chỉ cảnh báo`,
          { reason: 'PHIEU_BAN_STOCK_SHORT', items: short });
      }
    }
    return { r, ...p, originalFullyReturned };
  });
  // DIEUCHINH: phiếu điều chỉnh — đảo phiếu trước (chứng từ trong sổ, voucher, lượt khuyến mại, ship thu hộ) rồi mới kiểm lượt / voucher và nộp sổ.
  //   Duyệt lỗi sau bước này: phiếu trước giữ 'cancelled' + adjustedBy.posted = false (chờ ghi sổ phiếu điều chỉnh), duyệt lại không đảo lần hai.
  const dcP = dcCua(prepared.r.body);
  if (dcP) await daoPhieuTruoc(ctx, dcP, prepared.r);
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: chương trình khuyến mại có hạn mức lượt theo cửa hàng — hỏi lượt còn ở module pos (đóng góp)
  // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh: lượt của phiếu trước (vừa đảo) không tính (đóng góp)
  if (prepared.r.kind === 'sale') await checkPromoQuota(ctx, prepared.r.branch_code, prepared.body.lines, id, dcP?.id);
  // NT-BH-067 (C3): phiếu sinh từ đơn đặt hàng (giao) không qua bước Ghi — kiểm kênh lần cuối lúc duyệt.
  // NT-BH-136 Q1: ngày áp khuyến mại / voucher lúc duyệt = ngày chứng từ của phiếu (vắng = ngày hạch toán).
  const ngayAp = ngayCTBan({ docDate: prepared.r.doc_date, ngayChungTu: prepared.body.ngayChungTu });
  const promoPolicies = prepared.r.kind === 'sale' ? await checkPromoChannel(ctx, ngayAp, prepared.body.saleChannel, prepared.body.lines, { source: 'doc', saleType: prepared.body.saleType }) : null;
  // NT-BH-133: thông tin khách bắt buộc của chương trình (phiếu giao từ đơn không qua Ghi) — kiểm lần cuối lúc duyệt.
  if (promoPolicies?.length) await checkKhachBatBuoc(ctx, promoPolicies, prepared.body.lines, prepared.body.partner?.code);
  // NT-BH-100 (D2, D3): kiểm tặng thừa / dòng giá 0 lúc duyệt — chỉ gửi kèm sự kiện cho cảnh báo BH18, không chặn.
  const promoCheck = prepared.r.kind === 'sale' ? await giftCheckOf(ctx, {
    date: ngayAp, branch: prepared.r.branch_code, channel: prepared.body.saleChannel, saleType: prepared.body.saleType, lines: prepared.body.lines,
    policyRefs: prepared.body.policyRefs,
  }) : null;
  // NT-BH-130 P2: điểm áp sau voucher TGS / hãng (như máy bán: khuyến mại → voucher → voucher đổi điểm).
  const version0 = prepared.r.ledger_version + 1;
  const bodyV = await applyDocVouchers(ctx, { ...prepared.r, doc_date: ngayAp }, prepared.body);
  const body = prepared.r.kind === 'sale' ? await apDiemLucDuyet(ctx, prepared.r, version0, bodyV) : bodyV;
  // NT-BH-079 §2.3: phiếu bán Bán buôn nộp sổ kèm lý do xuất bán buôn (bút toán hàng ghi lý do; tài khoản doanh thu theo lý do chờ lõi mở); chưa khai → lý do mặc định.
  // [2026-12-24 09:30 PM Nguyễn Văn Thủy] BAN-BUON — lý do chọn trên phiếu Bán buôn (BH32) trước, không có thì lý do bán buôn mặc định của cài đặt; TK theo ACC41 (lý do có cờ bán nội bộ → nhóm TK nội bộ) (đóng góp)
  const reasonCode = prepared.r.kind === 'sale' && saleTypeOf(body.saleType) === 'wholesale' ? body.reasonCode || (await wholesaleReason(ctx)) || null : null;
  // Đã từng nộp rồi bỏ duyệt: chứng từ trong sổ phải đã huỷ xong (chế độ chờ duyệt: kế toán duyệt huỷ ở ACC14) mới nộp lại.
  if (prepared.r.ledger_version > 0) {
    const st = await ctx.port(LEDGER).get(docKeyOf(id));
    if (st && st.status !== 'cancelled') throw Errors.conflict(`Chứng từ trong sổ đang ở trạng thái "${st.status}" — chờ huỷ xong ở Trạm chứng từ ACC14 rồi duyệt lại`);
  }
  const version = prepared.r.ledger_version + 1;
  // NT-BH-130 P1: phiếu bán cũ / phiếu giao từ đơn chưa có nhân viên bán → người duyệt.
  const nv = prepared.r.kind === 'sale' && !body.employee ? nhanVienMacDinh(ctx.actor) : undefined;
  const body1: Body = nv ? { ...body, employee: nv } : body;
  const submitted = await ctx.port(LEDGER).submit(toLedgerDoc({
    docId: id, kind: prepared.r.kind, branchCode: prepared.r.branch_code, docNo: prepared.r.doc_no, docDate: prepared.r.doc_date, body: body1,
    version, originalDocId: prepared.original?.doc_id ?? null, catalog: prepared.catalog, reasonCode,
    // NT-BH-133: TK hạch toán thủ công của chương trình trên phiếu.
    ...(promoPolicies?.length ? { policyAccounts: taiKhoanCuaChinhSach(promoPolicies) } : {}),
  }));
  // NT-BH-130 P1: ship thu hộ — phiếu thu + phiếu kế toán 1311 / 33888 (lỗi sổ không chặn duyệt, trạng thái lưu trên phiếu).
  const ship = prepared.r.kind === 'sale' ? await nopShipThuHo(ctx, {
    docId: id, branchCode: prepared.r.branch_code, docNo: prepared.r.doc_no, docDate: prepared.r.doc_date, version, partner: body1.partner ?? null,
  }, body1.shipCollect) : undefined;
  const bodyS: Body = ship ? { ...body1, shipCollect: ship } : body1;
  // NT-BH-130 P2: voucher đổi điểm → Nợ 5211 / Có 511 (phần chưa thuế); phiếu trả của phiếu có voucher đổi điểm → đảo phần tương ứng.
  const pMeta = { docId: id, branchCode: prepared.r.branch_code, docNo: prepared.r.doc_no, docDate: prepared.r.doc_date, version, partnerCode: body1.partner?.code ?? null };
  let bodyOut: Body = bodyS;
  const vd = bodyS.loyalty?.applied?.voucher;
  if (prepared.r.kind === 'sale' && vd && vd.net > 0) {
    const journal = await nopPhieuDiem(ctx, phieuVoucherDiem(pMeta, vd.net, false, vd.code));
    bodyOut = { ...bodyS, loyalty: { ...bodyS.loyalty, applied: { ...bodyS.loyalty!.applied!, journal } } };
  } else if (prepared.r.kind === 'sale_return' && prepared.original?.body.loyalty?.applied?.voucher) {
    const net = diemNetTra(prepared.original.body.lines as never, bodyS.lines);
    if (net > 0) {
      const journal = await nopPhieuDiem(ctx, phieuVoucherDiem(pMeta, net, true, prepared.original.body.loyalty.applied.voucher.code));
      bodyOut = { ...bodyS, loyalty: { applied: { rewards: [], journal } } };
    }
  }
  return ctx.data.module(async (tx) => {
    await saveDoc(tx, {
      docId: id, tenantId: ctx.tenant.id, kind: prepared.r.kind, branchCode: prepared.r.branch_code, warehouseCode: prepared.r.warehouse_code, docNo: prepared.r.doc_no,
      docDate: prepared.r.doc_date, partnerCode: prepared.body.partner?.code ?? null, originalDocId: prepared.original?.doc_id ?? null, body: bodyOut, actor: ctx.actor.id, insert: false,
    });
    await setStatus(tx, id, { status: 'approved', ledgerVersion: version, ledgerStatus: submitted.status, actor: ctx.actor.id });
    if (dcP) await datThan(tx, dcP.id, { adjustedBy: { id, docNo: prepared.r.doc_no, posted: true, at: new Date().toISOString(), by: ctx.actor.name } satisfies PhieuSauBan });
    return toTradeDoc(await getDoc(tx, id));
  }).then(async (doc) => {
    // NT-BH-130 P2: phần điểm cho module loyalty (khách theo mã đối tượng; dòng phí ship không tính điểm).
    const ap = bodyOut.loyalty?.applied;
    const loyalty = prepared.r.kind === 'sale' && (bodyOut.partner?.code || ap?.voucher) ? {
      ...(bodyOut.partner?.code ? { customer: bodyOut.partner.code } : {}), rewards: ap?.rewards ?? [], ...(ap?.voucher ? { voucher: ap.voucher.code } : {}),
      ...(shipFee ? { feeSku: shipFee } : {}),
    } : null;
    await ctx.events.emit('phieu-ban.doc.recorded', {
      ...(loyalty ? { loyalty } : {}),
      docId: id, docKey: docKeyOf(id), version, kind: prepared.r.kind, branchCode: prepared.r.branch_code, cashier: { name: ctx.actor.name },
      doc, ...(promoPolicies ? { promoPolicies } : {}), ...(promoCheck ? { promoCheck } : {}), ...(prepared.original ? {
        originalDocKey: docKeyOf(prepared.original.doc_id), originalDocId: prepared.original.doc_id, originalFullyReturned: prepared.originalFullyReturned,
      } : {}),
    }, { subject: `phieu-ban.doc:${id}`, dedupeKey: `phieu-ban.doc.recorded:${id}:${version}` });
    return doc;
  });
}

/** Đảo phiếu trước khi duyệt phiếu điều chỉnh; duyệt lại sau lần lỗi (phiếu trước đã đảo cho chính phiếu này) thì bỏ qua. */
async function daoPhieuTruoc(ctx: ActionContext, dc: DieuChinhBan, moi: DocRow) {
  const truoc = await ctx.data.module(async (tx) => getDoc(tx, dc.id));
  if (truoc.status === 'cancelled' && sauCua(truoc.body)?.id === moi.doc_id) return;
  if (truoc.status !== 'approved') throw Errors.conflict(`Phiếu ${truoc.doc_no} không còn ở trạng thái đã ghi sổ — huỷ phiếu điều chỉnh ${moi.doc_no}`);
  await daoPhieuBan(ctx, dc.id, `Điều chỉnh bởi ${moi.doc_no}: ${dc.reason}`, { adjustedBy: { id: moi.doc_id, docNo: moi.doc_no, posted: false } satisfies PhieuSauBan });
}

/** Huỷ phiếu: nháp → 'cancelled'; đã ghi sổ → đảo chứng từ trong sổ rồi 'cancelled'. Đang có phiếu điều chỉnh nháp → chặn. */
export async function huyPhieu(ctx: ActionContext, id: string, reason: string) {
  if (!reason.trim()) throw Errors.validation('Nhập lý do huỷ', { field: 'reason' });
  const huy: HuyBan = { reason: reason.trim(), at: new Date().toISOString(), by: ctx.actor.id, byName: ctx.actor.name };
  const r = await ctx.data.module(async (tx) => {
    const row = await getDoc(tx, id, true);
    checkBanBuon(ctx, row, 'adjust');
    if (row.status === 'cancelled') throw Errors.conflict(`Phiếu ${row.doc_no} đã huỷ`);
    // [2026-12-30 02:49 PM Nguyễn Văn Thủy] APPROVAL-FLOW — đã Duyệt cuối là chốt: không huỷ, không đảo (đóng góp)
    if (row.status === 'approved') throw Errors.conflict(`Phiếu ${row.doc_no} đã duyệt cuối là chốt, không huỷ`);
    // [2026-12-17 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-130 P3: hoá đơn đang / đã phát hành → không huỷ (đóng góp)
    chanHoaDon(row, 'huỷ');
    const sau = await phieuSauCua(tx, row.doc_id);
    if (sau) throw Errors.conflict(`Phiếu ${row.doc_no} đang có phiếu điều chỉnh ${sau.doc_no} — huỷ hoặc ghi sổ phiếu đó trước`);
    if (row.status === 'draft') {
      await setStatus(tx, id, { status: 'cancelled', ledgerStatus: row.ledger_status, actor: ctx.actor.id });
      await datThan(tx, id, { huy });
      // Nháp điều chỉnh bị huỷ: phiếu trước hết "Đang điều chỉnh"; phiếu trước đã đảo dở (duyệt lỗi) thì ở lại Đã huỷ.
      const dc = dcCua(row.body);
      if (dc) {
        const truoc = await getDoc(tx, dc.id, true);
        if (sauCua(truoc.body)?.id === id) {
          if (truoc.status === 'approved') await datThan(tx, dc.id, {}, ['adjustedBy']);
          else await datThan(tx, dc.id, { huy: { ...huy, reason: `Phiếu điều chỉnh ${row.doc_no} đã huỷ: ${huy.reason}` } }, ['adjustedBy']);
        }
      }
    }
    return row;
  });
  if (r.status === 'draft') return ctx.data.module(async (tx) => toTradeDoc(await getDoc(tx, id)));
  return daoPhieuBan(ctx, id, `Huỷ: ${huy.reason}`, { huy });
}

/** Đảo phiếu đã duyệt: huỷ chứng từ trong sổ (ghi ngay → đảo bút toán; chờ duyệt → chờ huỷ ở ACC14), phiếu 'cancelled' + khoá thân patch. Phiếu bán còn phiếu trả đã duyệt → chặn. */
async function daoPhieuBan(ctx: ActionContext, id: string, reason: string, patch: Record<string, unknown>) {
  const r = await ctx.data.module(async (tx) => {
    const row = await getDoc(tx, id, true);
    if (row.status !== 'approved') throw Errors.conflict('Phiếu chưa ghi sổ');
    await chanPhieuTra(tx, row, 'đảo phiếu bán');
    return row;
  });
  const res = await ctx.port(LEDGER).cancel(docKeyOf(id), reason);
  // NT-BH-130 P1: bỏ duyệt → huỷ phiếu thu tiền ship + phiếu kế toán 33888; phiếu giữ số tiền / hình thức để duyệt lại nộp lại.
  const ship = (r.body as Body).shipCollect;
  if (ship?.docs?.length) await huyShipThuHo(ctx, ship, reason);
  // NT-BH-130 P2: huỷ phiếu kế toán voucher đổi điểm (5211); thân phiếu gỡ phần voucher đổi điểm đã áp. Điểm do module loyalty đảo theo sự kiện.
  const diem = (r.body as Body).loyalty?.applied;
  if (diem?.journal) await huyPhieuDiem(ctx, diem.journal, reason);
  return ctx.data.module(async (tx) => {
    await setStatus(tx, id, { status: 'cancelled', ledgerStatus: res.cancelled ? 'cancelled' : res.requested ? 'cancel_requested' : r.ledger_status, actor: ctx.actor.id });
    if (ship?.docs?.length || diem) {
      const fresh = await getDoc(tx, id, true);
      let b = fresh.body as Body;
      if (ship?.docs?.length) { const { docs: _d, ...giu } = ship as ShipThuHo; b = { ...b, shipCollect: giu }; }
      if (diem) b = r.kind === 'sale' ? goVoucherDiem(b) : (() => { const { loyalty: _l, ...rest } = b; return rest as Body; })();
      await saveDoc(tx, {
        docId: id, tenantId: ctx.tenant.id, kind: fresh.kind, branchCode: fresh.branch_code, warehouseCode: fresh.warehouse_code, docNo: fresh.doc_no, docDate: fresh.doc_date,
        partnerCode: fresh.partner_code, originalDocId: fresh.original_doc_id, body: b, actor: ctx.actor.id, insert: false,
      });
    }
    // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: phiếu về nháp → gỡ phần voucher đã áp (giữ mã ở nháp); module voucher trả mã theo sự kiện (đóng góp)
    if ((r.body as VoucherBody).vouchers?.length) {
      // NT-BH-130 P1: đọc thân phiếu mới (đã gỡ phiếu ship ở trên) rồi gỡ voucher.
      const cur = await getDoc(tx, id, true);
      await saveDoc(tx, {
        docId: id, tenantId: ctx.tenant.id, kind: r.kind, branchCode: r.branch_code, warehouseCode: r.warehouse_code, docNo: r.doc_no, docDate: r.doc_date,
        partnerCode: r.partner_code, originalDocId: r.original_doc_id, body: stripVouchers(cur.body as VoucherBody) as Body, actor: ctx.actor.id, insert: false,
      });
    }
    await datThan(tx, id, patch);
    return { ...toTradeDoc(await getDoc(tx, id)), reversed: res.reversed };
  }).then(async (doc) => {
    // NT-BH-030 Q4: phiếu trả bỏ duyệt mang phiếu gốc — module pos lấy lại lượt khuyến mại đã trả theo phiếu trả này.
    await ctx.events.emit('phieu-ban.doc.cancelled', {
      docId: id, docKey: docKeyOf(id), version: r.ledger_version, kind: r.kind, branchCode: r.branch_code,
      ...(r.kind === 'sale_return' && r.original_doc_id ? { originalDocId: r.original_doc_id } : {}),
    },
      { subject: `phieu-ban.doc:${id}`, dedupeKey: `phieu-ban.doc.cancelled:${id}:${r.ledger_version}` });
    return doc;
  });
}

/** Số còn trả được của một phiếu bán đã duyệt, theo dòng (quà không trả riêng). */
export async function returnable(ctx: ActionContext, id: string) {
  return ctx.data.module(async (tx) => {
    const r = await getDoc(tx, id);
    if (r.kind !== 'sale') throw Errors.validation('Chỉ phiếu bán mới có số còn trả được');
    // NT-BH-046: còn trả theo TỪNG DÒNG (cả dòng quà — khách trả quà về kho quà, NT-BH-035), kèm giá / thuế / chiết khấu của dòng gốc.
    return returnableOf(r, (await approvedReturnsOf(tx, r.doc_id)).flatMap((x) => x.body.lines));
  });
}

// [2026-11-26 07:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-046: còn trả theo dòng + danh sách phiếu gốc để chọn ở BH11 (đóng góp)
/** Còn trả từng dòng của một phiếu bán (đã trừ các phiếu trả đã duyệt). */
function returnableOf(r: DocRow, returned: Body['lines']) {
  const left = returnableByLine(r.body.lines, returned);
  return {
    id: r.doc_id, docNo: r.doc_no, docDate: r.doc_date, status: r.status, branchCode: r.branch_code, warehouseCode: r.warehouse_code ?? undefined,
    partner: r.body.partner, totals: r.body.totals,
    lines: r.body.lines.map((l) => ({
      lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, unitPrice: l.unitPrice, discount: l.discount, taxCode: l.taxCode,
      isGift: l.isGift, ...(l.warehouseCode ? { warehouseCode: l.warehouseCode } : {}),
      returned: Math.max(0, Math.round((l.qty - (left.get(l.lineKey)?.qty ?? 0)) * 10_000) / 10_000),
      returnable: Math.max(0, left.get(l.lineKey)?.qty ?? 0),
    })),
  };
}

/**
 * Phiếu bán ĐÃ DUYỆT để chọn làm phiếu gốc ở BH11: của một cửa hàng, theo khách (mã) hoặc tìm theo số phiếu (khách lẻ), mới trước;
 * mỗi phiếu kèm còn trả từng dòng. `open` = chỉ phiếu còn dòng trả được.
 */
export async function returnSources(ctx: ActionContext, f: { branch: string; partnerCode?: string; search?: string; from?: string; to?: string; open?: boolean; limit?: number }) {
  return ctx.data.module(async (tx) => {
    const rows = await approvedSales(tx, {
      branch: f.branch, limit: f.limit ?? 50, ...(f.partnerCode ? { partnerCode: f.partnerCode } : {}), ...(f.search ? { search: f.search } : {}),
      ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}),
    });
    const out = [];
    for (const r of rows) {
      const x = returnableOf(r, (await approvedReturnsOf(tx, r.doc_id)).flatMap((y) => y.body.lines));
      if (f.open && !x.lines.some((l) => l.returnable > 0)) continue;
      out.push(x);
    }
    return { items: out };
  });
}
