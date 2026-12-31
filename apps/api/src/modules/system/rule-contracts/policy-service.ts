// @bizcity-layer P module-sdk
// [2026-11-08 02:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W3a (S031-13, chữ chốt PHASE-031 · 00 §9.3 / 9.6): liệt kê chính sách đang hiệu lực, tính theo chính sách, phát hành inline
/**
 * DỊCH VỤ CHÍNH SÁCH cho nguồn ngoài (POS, Woo, sàn): đọc từ sổ đăng ký (@bizcity/platform/core/policies), chạy Rule Contract.
 * Chỉ nội dung inline (store = inline) mới có `params` ở đây; chính sách mà nội dung ở bảng của module chủ (mua hàng) hiện ra
 * trong danh sách nhưng không có params và không tính được ở W3a.
 *
 * [2026-11-12 09:25 PM Võ Hoàng] POS-KM — PHASE-031 · 00 §17 mục 2–3 (đóng góp): bản `store = module` đọc được qua bộ đọc của module chủ (BH12 đăng ký, khớp băm);
 * evaluate nhận `lines[].price`, trả thêm `discounts[]`; chính sách của module có bộ kiểm áp được (hạn mức chi nhánh) thì lọc trước.
 */
import { createHash } from 'node:crypto';
import { kiemMaZ, laMaZ } from '@ketoan/contracts'; // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — quy tắc mã đuôi Z dùng chung (đóng góp)
import { sql } from 'kysely';
import type { Db } from '@bizcity/platform/db/client';
import { Errors } from '@bizcity/platform/core/errors';
import { settingsToday } from '@bizcity/platform/core/settings';
import { inlinePolicyId, listPublishedPolicies, publishInlinePolicy, type PolicyEnvelope } from '@bizcity/platform/core/policies';
import { getRuleContract, policyAvailability, policyContent, type Treatment } from './index.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KEY_RE = /^[A-Z0-9][A-Z0-9_.-]{0,63}$/;
/** Miền → module chủ khi phát hành inline. Chỉ miền có module chủ mới phát hành inline được. */
// [2026-12-29 08:53 PM Johnny Chu - Chu Hoàng Anh] TRINH-DUYET — miền approval (cấp duyệt chứng từ, approval.levels@1) do module phân quyền làm chủ: mỗi loại chứng từ một chính sách DUYET.<LOẠI>[.<CHI NHÁNH>] (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
const OWNER_OF_DOMAIN: Record<string, string> = { sale: 'ban-hang', approval: 'phan-quyen' };

export interface PolicyScope { branchCodes?: string[]; channels?: string[] }
const scopeOf = (e: PolicyEnvelope): PolicyScope => {
  const s = (e.scope ?? {}) as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0) : undefined);
  return { branchCodes: arr(s.branchCodes), channels: arr(s.channels) };
};
const coversWindow = (w: { from?: string; to?: string }, at: string) => (!w.from || w.from <= at) && (!w.to || w.to >= at);
const domainOf = (ruleContract: string) => ruleContract.split('.')[0] ?? '';

export interface PolicyView {
  policyKey: string; policyId: string; version: number; ruleContract: string; ownerModule: string; store: string;
  scope: PolicyScope; effectiveFrom: string | null; effectiveTo: string | null; contentHash: string;
  /** null khi nội dung không ở sổ đăng ký, hoặc không đọc được (xem `problem`). */
  params: unknown;
  problem?: string;
}

/**
 * Chính sách đang hiệu lực tại `at`: bản phủ ngày `at` VÀ (khi có) cửa sổ chiến dịch trong nội dung phủ ngày đó. `branch` / `channel`
 * lọc theo phạm vi khi người gọi nêu; không nêu thì không lọc. `etag` đổi khi và chỉ khi tập (chính sách, bản, băm) đổi.
 */
// [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M1): `key` — chỉ mã đó (bản phủ ngày at theo hiệu lực sổ), BỎ QUA kiểm thời gian Từ / Đến
// trong nội dung: màn BH18 đọc nội dung bản mới nhất của chương trình đã ngừng / hết hạn để mở form. Không có `key` → y như cũ (đóng góp)
export async function listPolicies(trx: Db, tenantId: string, q: { at?: string; domain?: string; branch?: string; channel?: string; key?: string }) {
  const at = q.at ?? settingsToday();
  const rows = await listPublishedPolicies(trx, tenantId, { at, ruleContractPrefix: q.domain ? `${q.domain}.` : undefined });
  const items: PolicyView[] = [];
  for (const e of rows) {
    if (q.key !== undefined && e.policyKey !== q.key) continue;
    const scope = scopeOf(e);
    if (q.branch && scope.branchCodes?.length && !scope.branchCodes.includes(q.branch)) continue;
    if (q.channel && scope.channels?.length && !scope.channels.includes(q.channel)) continue;
    const view: PolicyView = {
      policyKey: e.policyKey, policyId: e.policyId, version: e.version, ruleContract: e.ruleContract, ownerModule: e.ownerModule, store: e.store,
      scope, effectiveFrom: e.effectiveFrom, effectiveTo: e.effectiveTo, contentHash: e.contentHash, params: null,
    };
    const contract = getRuleContract(e.ruleContract);
    if (contract) {
      const content = await policyContent(trx, tenantId, e, e.content);
      if (content === null) {
        // Bản module không đọc được (module chủ chưa có bộ đọc, hoặc bản đã bị sửa đè): giữ trong danh sách, params null — như W3a.
        if (e.store === 'inline') view.problem = 'bản không có nội dung';
      } else {
        const parsed = contract.params.safeParse(content);
        if (!parsed.success) view.problem = 'nội dung không đúng khuôn của Rule Contract';
        else {
          if (q.key === undefined && !coversWindow(contract.window(parsed.data), at)) continue;
          view.params = parsed.data;
        }
      }
    } else if (e.store === 'inline') view.problem = `chưa có Rule Contract ${e.ruleContract}`;
    items.push(view);
  }
  const etag = createHash('sha256').update(items.map((i) => `${i.policyId}@${i.version}#${i.contentHash}`).sort().join('|')).digest('hex').slice(0, 32);
  return { asOf: at, etag, items };
}

/** `price`: đơn giá trọn (gồm thuế, trước giảm) trên một đơn vị nhỏ nhất — cần cho chương trình giảm giá. */
export interface EvalLine {
  lineKey: string; sku: string; qty: number; itemId?: string; price?: number; groupCodes?: string[]; brandCode?: string | null;
  /** NT-BH-064: lô dự kiến xuất — bộ tính tự điền (dự phân lô hạn gần trước) khi có chương trình lọc lô / HSD; nguồn bán không gửi. */
  lots?: { lotNo: string; expDate: string | null; qty: number }[];
}
/** [2026-11-13 10:20 AM Võ Hoàng] POS-KM2 — 00 §18 mục 3: ngữ cảnh cho điều kiện của khuôn khuyến mại (giờ / thứ, khách, mã giảm giá). */
export interface EvaluateRequest {
  docDate: string; branchCode?: string; channel?: string; lines: EvalLine[]; policies?: { key: string; version?: number }[];
  at?: { time?: string; weekday?: number }; customer?: { birthday?: string; memberLevel?: string }; coupons?: string[];
  // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049: quà lựa chọn theo chương trình (khuôn @2) và loại đơn (lẻ / sỉ / đơn đặt hàng) (đóng góp)
  /** Mã quà người bán đã chọn, theo mã chương trình: { "KM-QUA": ["Q2"] }. */
  giftChoice?: Record<string, string[]>;
  /** Loại đơn: retail (bán lẻ, mặc định máy bán), wholesale (bán sỉ), so (đơn đặt hàng). */
  orderType?: string;
  // [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-065: loại của kênh bán (`channel`) do nguồn bán tra ở danh mục kênh — online / offline (đóng góp)
  channelKind?: 'online' | 'offline';
}

/**
 * NT-BH-049: điền nhóm hàng (kèm mọi nhóm cha) và nhãn hàng của từng dòng từ danh mục — khuôn @2 có phạm vi nhóm / nhãn cần, nguồn
 * bán không phải gửi. Mã không có ở danh mục → mảng rỗng / null (đã biết là không thuộc nhóm nào), không để `undefined`.
 */
async function withClasses(trx: Db, tenantId: string, lines: EvalLine[]): Promise<EvalLine[]> {
  const skus = [...new Set(lines.map((l) => l.sku))];
  if (!skus.length) return lines;
  const prods = await trx.selectFrom('products').select(['sku', 'group_code', 'brand_code']).where('tenant_id', '=', tenantId).where('sku', 'in', skus).execute();
  const groups = await trx.selectFrom('item_classes').select(['code', 'parent_code']).where('tenant_id', '=', tenantId).where('kind', '=', 'group').execute();
  const parent = new Map(groups.map((g) => [g.code, g.parent_code]));
  const chain = (g: string | null) => { const out: string[] = []; let c = g; while (c && !out.includes(c) && out.length < 20) { out.push(c); c = parent.get(c) ?? null; } return out; };
  const by = new Map(prods.map((x) => [x.sku, x]));
  return lines.map((l) => ({ ...l, groupCodes: l.groupCodes ?? chain(by.get(l.sku)?.group_code ?? null), brandCode: l.brandCode !== undefined ? l.brandCode : (by.get(l.sku)?.brand_code ?? null) }));
}
// [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064 (C2): dự phân lô cho dòng giỏ — lô còn tồn ở kho mặc định của chi nhánh, hạn dùng sớm trước,
// cùng hạn thì nhập trước: đúng thứ tự Kernel tự phân lô khi phiếu không ghi lô (lot.service availableLots, GET /api/v1/lots/suggest). Nhiều dòng
// cùng mã lấy nối tiếp nhau. Phần thiếu tồn lô = lô trống (không khớp lọc lô nào). Không có chi nhánh → không điền (khuôn báo chưa biết lô) (đóng góp)
async function withLots(trx: Db, tenantId: string, branchCode: string | undefined, docDate: string, lines: EvalLine[]): Promise<EvalLine[]> {
  if (!branchCode) return lines;
  const branch = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${branchCode}`.execute(trx)).rows[0];
  if (!branch) return lines;
  const wh = (await sql<{ code: string }>`SELECT code FROM warehouses WHERE tenant_id = ${tenantId} AND branch_id = ${branch.id} AND is_default ORDER BY id LIMIT 1`.execute(trx)).rows[0]?.code ?? '';
  const pool = new Map<string, { lotNo: string; expDate: string | null; avail: number }[]>();
  for (const sku of [...new Set(lines.map((l) => l.sku))]) {
    const key = (await sql<{ k: string }>`SELECT COALESCE(bizcity_item_at(${tenantId}::bigint, ${sku}, ${docDate}::date), 'sku:' || ${sku}) AS k`.execute(trx)).rows[0]!.k;
    pool.set(sku, (await sql<{ lot_no: string; exp_date: string | null; avail: string }>`
      SELECT l.lot_no, l.exp_date::text, sum(m.qty)::text AS avail
        FROM item_lots l JOIN inventory_lot_moves m ON m.lot_id = l.id
       WHERE l.tenant_id = ${tenantId} AND l.item_key = ${key} AND m.branch_id = ${branch.id} AND m.warehouse_code = ${wh} AND m.doc_date <= ${docDate}::date
       GROUP BY l.id, l.lot_no, l.exp_date, l.first_date
      HAVING sum(m.qty) > 0
       ORDER BY l.exp_date NULLS LAST, l.first_date NULLS LAST, l.id`.execute(trx)).rows.map((r) => ({ lotNo: r.lot_no, expDate: r.exp_date, avail: Number(r.avail) })));
  }
  const r4 = (n: number) => Math.round(n * 10_000) / 10_000;
  return lines.map((l) => {
    if (l.lots) return l;
    const lots: { lotNo: string; expDate: string | null; qty: number }[] = [];
    let left = l.qty;
    for (const a of pool.get(l.sku) ?? []) {
      if (left <= 0) break;
      const take = r4(Math.min(left, a.avail));
      if (take <= 0) continue;
      lots.push({ lotNo: a.lotNo, expDate: a.expDate, qty: take });
      a.avail = r4(a.avail - take); left = r4(left - take);
    }
    if (left > 0) lots.push({ lotNo: '', expDate: null, qty: left });
    return { ...l, lots };
  });
}
// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (K3): dự phân lô khi chương trình có lọc lô ở BẤT KỲ chỗ nào — dòng giá (price_lines@2),
// mã hàng mua / combo (buy_x_get_y@2), hàng tính tổng đơn (order_gift@2) (đóng góp)
const hasLotFilter = (params: unknown): boolean => {
  if (!params || typeof params !== 'object') return false;
  if (Array.isArray(params)) return params.some(hasLotFilter);
  return Object.entries(params as Record<string, unknown>).some(([k, v]) => (k === 'lotFilter' ? Boolean(v) : hasLotFilter(v)));
};

export interface PolicyRefOut { key: string; version: number; hash: string; policyId: string }

/**
 * Tính theo chính sách. Mỗi chính sách áp ĐỘC LẬP trên các dòng gốc (cộng dồn, chưa có "áp riêng"). Chính sách không áp được nằm
 * ở `skipped` kèm lý do — không im lặng. `policyRefs` chỉ gồm chính sách đã tạo ra kết quả: đúng mảng nguồn gắn vào chứng từ nạp
 * (bizcity_ledger_intake@1 §3.1, W2a kiểm lại ở IN-POL-001..003).
 */
export async function evaluatePolicies(trx: Db, tenantId: string, req: EvaluateRequest) {
  if (!DAY.test(req.docDate)) throw Errors.validation(`docDate "${req.docDate}" sai khuôn YYYY-MM-DD`);
  const { items } = await listPolicies(trx, tenantId, { at: req.docDate, domain: 'sale' });
  const wanted = req.policies?.length ? req.policies : null;
  // [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: `requireCustomer` = trường khách bắt buộc của chương trình (máy bán chặn thanh toán khi khách thiếu) (đóng góp)
  const applied: { policyRef: PolicyRefOut; ruleContract: string; result: unknown; explain: string; treatment: Treatment[]; quota?: unknown; requireCustomer?: string[] }[] = [];
  const skipped: { key: string; version?: number; reason: string }[] = [];
  // [2026-12-12 10:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-121: `z: true` = quà tách sang bill Z (mã nằm trong `zGifts` của chương trình); vắng = quà lên hoá đơn (đóng góp)
  // [2026-12-15 12:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: `xuatVat: false` = dòng quà / dòng được giảm bỏ tích Xuất VAT ở chính sách (noVatGifts / noVatItems;
  // zGifts cũ = quà bỏ tích) — đơn / phiếu bán kế thừa. Quà bỏ tích vẫn mang `z: true` cho máy bán đang đọc cờ này (NT-BH-121) (đóng góp)
  const gifts: { sku: string; itemId?: string; qty: number; isGift: true; z?: true; xuatVat?: false; policyRef: { key: string; version: number; line: 'gift' } }[] = [];
  const discounts: { lineKey: string; sku: string; qty: number; amount: number; xuatVat?: false; lots?: { lotNo: string; expDate: string | null; qty: number }[]; plan?: { lotNo: string; expDate: string | null; qty: number }[]; policyRef: { key: string; version: number; line: 'discount' } }[] = [];
  const envelopes = new Map((await listPublishedPolicies(trx, tenantId, { at: req.docDate, ruleContractPrefix: 'sale.' })).map((e) => [`${e.policyId}@${e.version}`, e]));

  if (wanted) {
    for (const w of wanted) {
      const hit = items.find((i) => i.policyKey === w.key);
      if (!hit) skipped.push({ key: w.key, version: w.version, reason: 'không có chính sách đang hiệu lực mang mã này tại ngày chứng từ' });
      else if (w.version !== undefined && hit.version !== w.version) skipped.push({ key: w.key, version: w.version, reason: `bản ${w.version} không phủ ngày chứng từ; bản hiệu lực là ${hit.version}` });
    }
  }
  // [2026-11-13 10:20 AM Võ Hoàng] POS-KM2 — 00 §18 mục 3: thứ tự theo ưu tiên (lớn trước) rồi mã; chương trình áp riêng giữ các dòng nó đã dùng.
  const context = { docDate: req.docDate, ...(req.at ? { at: req.at } : {}), ...(req.customer ? { customer: req.customer } : {}), ...(req.coupons ? { coupons: req.coupons } : {}), ...(req.orderType ? { orderType: req.orderType } : {}), ...(req.channel ? { channel: req.channel } : {}), ...(req.channelKind ? { channelKind: req.channelKind } : {}) };
  // NT-BH-049: chương trình @2 có phạm vi nhóm / nhãn → điền nhóm / nhãn của dòng trước khi tính.
  const needClasses = items.some((i) => i.ruleContract.endsWith('@2') && i.params && typeof i.params === 'object'
    && (((i.params as { scope?: { groupCodes?: unknown[]; brandCodes?: unknown[] } }).scope?.groupCodes?.length ?? 0) + ((i.params as { scope?: { brandCodes?: unknown[] } }).scope?.brandCodes?.length ?? 0)) > 0);
  const classed = needClasses ? await withClasses(trx, tenantId, req.lines) : req.lines;
  // NT-BH-064: có chương trình lọc lô / HSD → dự phân lô cho các dòng (một lần cho cả giỏ).
  const lines = items.some((i) => i.ruleContract.endsWith('@2') && hasLotFilter(i.params)) ? await withLots(trx, tenantId, req.branchCode, req.docDate, classed) : classed;
  const pendingChoices: { key: string; version: number; choose: number; times: number; options: { sku: string; qty: number }[]; problem?: string }[] = [];
  const paramOf = (i: PolicyView) => (i.params && typeof i.params === 'object' ? (i.params as { priority?: number; exclusive?: boolean; legalCapPct?: number | null }) : {});
  const ordered = [...items].sort((a, b) => Number(paramOf(b).priority ?? 0) - Number(paramOf(a).priority ?? 0) || a.policyKey.localeCompare(b.policyKey));
  const taken = new Map<string, string>();
  const capOf = new Map<string, number | null>();
  // [2026-12-25 08:48 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 (chốt 25/12 B3): combo@2 in lý do "Thiếu 0,02 kg Thịt ba chỉ để thành bộ …" — tên + ĐVT gốc của các mã
  // trong bộ tra một lần ở danh mục, chỉ đưa vào context của khuôn combo@2 (khuôn thuần, thiếu thì in mã) (đóng góp)
  const comboSkus = [...new Set(items.filter((i) => i.ruleContract === 'sale.promo.combo@2' && i.params && typeof i.params === 'object')
    .flatMap((i) => ((i.params as { bundles?: { items?: { sku?: unknown }[] }[] }).bundles ?? []).flatMap((b) => (b.items ?? []).map((t) => String(t.sku)))))];
  const itemNames = comboSkus.length
    ? Object.fromEntries((await trx.selectFrom('products').select(['sku', 'name', 'unit']).where('tenant_id', '=', tenantId).where('sku', 'in', comboSkus).execute())
      .map((x) => [x.sku, { name: x.name, unit: x.unit }]))
    : null;
  for (const i of ordered) {
    if (wanted && !wanted.some((w) => w.key === i.policyKey && (w.version === undefined || w.version === i.version))) continue;
    const reason = (() => {
      if (i.problem) return i.problem;
      if (i.params === null) return 'nội dung không có ở sổ đăng ký (ở module chủ) — chưa tính được';
      if (i.scope.branchCodes?.length && !req.branchCode) return 'chính sách giới hạn chi nhánh — cần branchCode';
      if (i.scope.branchCodes?.length && !i.scope.branchCodes.includes(req.branchCode!)) return 'ngoài phạm vi chi nhánh';
      if (i.scope.channels?.length && !req.channel) return 'chính sách giới hạn kênh — cần channel';
      if (i.scope.channels?.length && !i.scope.channels.includes(req.channel!)) return 'ngoài phạm vi kênh';
      return null;
    })();
    if (reason) { skipped.push({ key: i.policyKey, version: i.version, reason }); continue; }
    // Bộ kiểm của module chủ (BH12: hạn mức của chi nhánh) — trước khi tính, để chương trình hết suất không gợi ý quà.
    const env = envelopes.get(`${i.policyId}@${i.version}`);
    const avail: { skip?: string; info?: Record<string, unknown> } = env ? await policyAvailability(trx, tenantId, env, { branchCode: req.branchCode, docDate: req.docDate }) : {};
    if (avail.skip) { skipped.push({ key: i.policyKey, version: i.version, reason: avail.skip }); continue; }
    const contract = getRuleContract(i.ruleContract)!;
    const free = lines.filter((l) => !taken.has(l.lineKey));
    const choice = req.giftChoice?.[i.policyKey];
    const ctxOf = { ...context, ...(choice ? { giftChoice: choice } : {}), ...(itemNames && i.ruleContract === 'sale.promo.combo@2' ? { itemNames } : {}) };
    const result = contract.evaluate(i.params, { lines: free, context: ctxOf });
    // Quà lựa chọn chưa chọn / chọn sai: báo máy bán hiện hộp "Chọn quà tặng" (không im lặng bỏ qua).
    const pc = (result as { pendingChoice?: { choose: number; times: number; options: { sku: string; qty: number }[]; problem?: string } }).pendingChoice;
    if (pc) { pendingChoices.push({ key: i.policyKey, version: i.version, ...pc }); skipped.push({ key: i.policyKey, version: i.version, reason: pc.problem ?? `chờ chọn ${pc.choose} món quà` }); continue; }
    if ((result as { indeterminate?: boolean }).indeterminate) { skipped.push({ key: i.policyKey, version: i.version, reason: contract.explain(i.params, result) }); continue; }
    const gift = (result as { gifts?: { sku: string; itemId?: string; qty: number }[] }).gifts ?? [];
    const disc = (result as { discounts?: { lineKey: string; sku: string; qty: number; amount: number; lots?: { lotNo: string; expDate: string | null; qty: number }[] }[] }).discounts ?? [];
    if (!gift.length && !disc.length) {
      const by = [...new Set(req.lines.filter((l) => taken.has(l.lineKey)).map((l) => taken.get(l.lineKey)!))];
      skipped.push({ key: i.policyKey, version: i.version, reason: contract.explain(i.params, result) + (by.length ? ` (dòng đã được chương trình áp riêng ${by.join(', ')} dùng)` : '') });
      continue;
    }
    const pp = paramOf(i);
    if (pp.exclusive) for (const lk of (result as { touched?: string[] }).touched ?? disc.map((d) => d.lineKey)) taken.set(lk, i.policyKey);
    if ('legalCapPct' in pp && !(result as { selfCapped?: boolean }).selfCapped) capOf.set(i.policyKey, pp.legalCapPct ?? null);
    const policyRef = { key: i.policyKey, version: i.version, hash: i.contentHash, policyId: i.policyId };
    const rc = (i.params as { requireCustomer?: unknown }).requireCustomer;
    applied.push({ policyRef, ruleContract: i.ruleContract, result, explain: contract.explain(i.params, result), treatment: contract.treatment(result), ...(avail.info?.quota ? { quota: avail.info.quota } : {}),
      ...(Array.isArray(rc) && rc.length ? { requireCustomer: rc.map(String) } : {}) });
    const listOf = (k: 'zGifts' | 'noVatGifts' | 'noVatItems') => { const v = (i.params as Record<string, unknown>)[k]; return Array.isArray(v) ? v.map(String) : []; };
    const noVatGifts = new Set([...listOf('zGifts'), ...listOf('noVatGifts')]);
    const noVatItems = new Set(listOf('noVatItems'));
    for (const g of gift) gifts.push({ ...g, isGift: true, ...(noVatGifts.has(g.sku) ? { z: true as const, xuatVat: false as const } : {}), policyRef: { key: i.policyKey, version: i.version, line: 'gift' } });
    // NT-BH-064: dòng giảm theo lô mang thêm kế hoạch lô CẢ dòng (`plan`) — phiếu bán ghi lô từng phần, kể cả phần không được giảm, để Kernel
    // không tự chọn lại đúng lô cận date đã ghi cho phần được giảm (phân lô trong cùng chứng từ không trừ lẫn nhau).
    const planOf = new Map(lines.map((l) => [l.lineKey, l.lots]));
    for (const x of disc) discounts.push({ ...x, ...(x.lots && planOf.get(x.lineKey) ? { plan: planOf.get(x.lineKey)! } : {}), ...(noVatItems.has(x.sku) ? { xuatVat: false as const } : {}), policyRef: { key: i.policyKey, version: i.version, line: 'discount' } });
  }
  // Trần NĐ81 (00 §18 mục 3): tổng giảm của các chương trình có trần trên một dòng ≤ trần % tiền dòng; kẹp chương trình tính sau trước.
  const capped: { lineKey: string; key: string; before: number; after: number; capPct: number }[] = [];
  const grossOf = new Map(req.lines.map((l) => [l.lineKey, l.price !== undefined ? Math.round(l.qty * l.price) : null]));
  for (const lk of [...new Set(discounts.map((d) => d.lineKey))]) {
    const list = discounts.filter((d) => d.lineKey === lk && capOf.has(d.policyRef.key) && capOf.get(d.policyRef.key) !== null);
    const g = grossOf.get(lk);
    if (!list.length || g == null) continue;
    const pct = Math.min(...list.map((d) => capOf.get(d.policyRef.key)!));
    let over = list.reduce((s, d) => s + d.amount, 0) - Math.floor((g * pct) / 100);
    for (const d of [...list].reverse()) {
      if (over <= 0) break;
      const cut = Math.min(d.amount, over);
      capped.push({ lineKey: lk, key: d.policyRef.key, before: d.amount, after: d.amount - cut, capPct: pct });
      d.amount -= cut; over -= cut;
    }
  }
  const finalDiscounts = discounts.filter((d) => d.amount > 0);
  return {
    docDate: req.docDate, applied, skipped, policyRefs: applied.map((a) => ({ key: a.policyRef.key, version: a.policyRef.version, hash: a.policyRef.hash, policyId: a.policyRef.policyId })),
    gifts, discounts: finalDiscounts, ...(capped.length ? { capped } : {}), ...(pendingChoices.length ? { pendingChoices } : {}),
  };
}

export interface PublishRequest { key: string; ruleContract: string; params?: unknown; scope?: PolicyScope; effectiveFrom: string; reason?: string; legalRef?: string }

/**
 * Phát hành một bản chính sách inline. Kiểm: mã đúng khuôn; Rule Contract có thật và miền có module chủ; nội dung đúng khuôn zod;
 * kiểm chéo trường của Rule Contract; lùi về trước hôm nay cần lý do. Trần pháp lý (NĐ81): kẹp lúc tính (evaluate, 00 §18), không chặn phát hành.
 */
export async function publishPolicy(trx: Db, who: { tenantId: string; actor: string }, req: PublishRequest) {
  if (!KEY_RE.test(req.key)) throw Errors.validation(`Mã chính sách "${req.key}" sai khuôn: chữ hoa, số, _ . - ; tối đa 64 ký tự, bắt đầu bằng chữ hoặc số`);
  const contract = getRuleContract(req.ruleContract);
  if (!contract) throw Errors.validation(`Chưa có Rule Contract ${req.ruleContract}`);
  // [2026-11-21 09:20 AM Võ Hoàng] PHASE-031 — S031-11 (30-S031-11 §2.3): chặn phát hành inline khuôn mua hàng — module mua hàng làm chủ chính sách mua
  if (contract.domain === 'purchase') throw Errors.validation(`${contract.id}: chính sách mua hàng do module mua hàng làm chủ (mua-hang.policy:<id>) — không phát hành inline; sửa ở Mua hàng → Chính sách`);
  const owner = OWNER_OF_DOMAIN[domainOf(contract.id)];
  if (!owner) throw Errors.validation(`Miền ${domainOf(contract.id)} chưa có module chủ — chưa phát hành inline được`);
  if (!DAY.test(req.effectiveFrom)) throw Errors.validation(`effectiveFrom "${req.effectiveFrom}" sai khuôn YYYY-MM-DD`);
  const parsed = contract.params.safeParse(req.params);
  if (!parsed.success) throw Errors.validation('Nội dung chính sách chưa đúng', parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  const issues = contract.publishChecks(parsed.data);
  if (issues.length) throw Errors.validation('Nội dung chính sách chưa đạt kiểm phát hành', issues);
  // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — quà / hàng bỏ tích Xuất VAT của chính sách bán (zGifts / noVatGifts / noVatItems) phải là mã đuôi Z (docs/nghiep-vu/72) (đóng góp)
  const maKhongVat = (['zGifts', 'noVatGifts', 'noVatItems'] as const).flatMap((k) => { const v = (parsed.data as Record<string, unknown>)[k]; return Array.isArray(v) ? v.map(String) : []; });
  if (maKhongVat.some((s) => !laMaZ(s))) {
    const coZ = new Set((await sql<{ sku: string }>`SELECT sku FROM products WHERE tenant_id = ${who.tenantId} AND sku = ANY(${maKhongVat.map((s) => `${s}Z`)}::text[])`.execute(trx)).rows.map((r) => r.sku));
    throw Errors.validation(`Hàng bỏ tích Xuất VAT của chính sách: ${kiemMaZ(maKhongVat, true, (s) => coZ.has(s))}`);
  }
  const reason = req.reason?.trim() || null;
  if (req.effectiveFrom < settingsToday() && (!reason || reason.length < 3)) throw Errors.validation('Áp lùi về trước hôm nay — cần lý do (≥ 3 ký tự)');
  const env = await publishInlinePolicy(trx, {
    tenantId: who.tenantId, ownerModule: owner, policyKey: req.key, ruleContract: contract.id, scope: { ...(req.scope ?? {}) },
    effectiveFrom: req.effectiveFrom, content: parsed.data, actor: who.actor, reason, legalRef: req.legalRef ?? null,
  });
  return { policyKey: env.policyKey, policyId: inlinePolicyId(owner, req.key), version: env.version, effectiveFrom: env.effectiveFrom, contentHash: env.contentHash, ruleContract: env.ruleContract };
}

