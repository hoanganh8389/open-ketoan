// @bizcity-layer K kernel/config
// [2026-11-23 09:01 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10f (R-SIG-1, R-SIG-7): chữ ký kiến trúc — chủ dự án duyệt tệp framework do người đóng góp tạo
// [2026-11-15 12:00 AM Nguyễn Văn Thủy] HT — API Quy tắc hạch toán: đọc khung + tài khoản, đổi tài khoản trong phạm vi, mục đích xuất, xem thử bút toán (đóng góp)
// [2026-12-04 11:33 AM Nguyễn Văn Thủy] HD — A3: mục đích MUA VÀO (direction purchase + vào kho / bước sau / bắt mã hàng / bắt khoản mục), gieo theo TT 99/2025; loại hàng chuẩn nhận mục đích mặc định (đóng góp)
// [2026-11-25 11:30 PM Võ Hoàng] NT-BH-042 — C3/C4: đọc + đổi cặp Nợ / Có của lý do journal ở ACC41 (Chênh lệch két máy bán), kiểm TK chi tiết + phạm vi đầu số (đóng góp)
/**
 * QUY TẮC HẠCH TOÁN (màn ACC41, docs/nghiep-vu/24-quy-tac-hach-toan.md, docs/api/17-quy-tac-hach-toan.md)
 *   GET  /api/v1/posting/scheme                 khung Nợ / Có từng nghiệp vụ + tài khoản đang dùng của mọi nguồn
 *   PUT  /api/v1/posting/scheme/accounts/:key   đổi tài khoản của quy tắc (chỉ tài khoản chi tiết, trong phạm vi)
 *   PUT  /api/v1/posting/scheme/reasons/:code   đổi cặp Nợ / Có của lý do journal có trên màn (REASON_KEYS; chưa có lý do → tạo)
 *   GET  /api/v1/posting/purposes               mục đích (mua vào + xuất / tăng kho)
 *   PUT  /api/v1/posting/purposes/:code         thêm / sửa mục đích (ngừng dùng bằng isActive=false, không xoá)
 *   POST /api/v1/posting/scheme/preview         xem thử bút toán của một chứng từ (không lưu gì)
 *   POST /api/v1/posting/goi-y-tai-khoan        TK Nợ / Có gợi ý cho từng dòng phiếu kho (mục đích, mặt hàng) — hiện ngay trên phiếu
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ingestDocumentSchema } from '@ketoan/contracts';
import { db, type Db } from '@bizcity/platform/db/client';
import { authOf, requirePermission } from '@bizcity/platform/core/auth';
import { ok } from '@bizcity/platform/core/http';
import { Errors } from '@bizcity/platform/core/errors';
import { defineAction, mountActions, type AnyActionDef } from '@bizcity/platform/core/actions';
import { PURCHASE_RANGE, PURPOSE_RANGE, REASON_KEYS, RULE_KEYS, SCHEME, inRange } from './scheme.js';
import { documentService } from '../documents/document.service.js';
import { postingConfigRepository } from './posting-config.repository.js';
import { AccountResolver } from '../posting/account-resolver.js';

const tags = ['Quy tắc hạch toán'];

/**
 * Mục đích xuất gốc — nạp mã còn thiếu khi mở màn (mã đã có, kể cả đã ngừng, giữ nguyên); tài khoản lấy ứng viên chi tiết đầu tiên có trong hệ thống tài khoản.
 * [2026-11-15 12:00 AM Nguyễn Văn Thủy] HT — thêm NQUA / XQUA (quà NCC không hoá đơn, xuất quà tặng khách — phân hệ Mua hàng) để kế toán cài trước khi có phiếu quà (đóng góp)
 */
type FollowUp = 'none' | 'tool' | 'fixed_asset' | 'prepaid';
type SeedPurpose = {
  code: string; name: string; direction: 'increase' | 'decrease' | 'both' | 'purchase';
  /** Ứng viên tài khoản chi tiết (lấy cái đầu tiên có); null = mua vào có vào kho, tài khoản theo loại kho. */
  account: string | string[] | null;
  toStock?: boolean; followUp?: FollowUp; requireItem?: boolean; requireCost?: boolean;
  /** [2026-12-05 01:30 PM Nguyễn Văn Thủy] HD — nhập kho: đầu TK kho hợp lệ (nhiều nhóm cách dấu phẩy), phân kho phải thuộc nhóm (0210) (đóng góp) */
  stockGroup?: string;
};
const SEED_PURPOSES: SeedPurpose[] = [
  // Mua vào (0201) — hàng mua về dùng vào việc gì (TT 99/2025/TT-BTC; TSCĐ theo TT 45/2013 sửa bởi TT 30/2025)
  { code: 'MUA-HH', name: 'Hàng hóa', direction: 'purchase', account: null, toStock: true, requireItem: true, stockGroup: '156' },
  // [2026-12-04 06:22 PM Nguyễn Văn Thủy] HD — mục đích nhập kho không mang TK: Nợ = TK theo loại kho của kho nhập (một nguồn, khớp giá vốn khi xuất) (đóng góp)
  { code: 'MUA-VT', name: 'Nguyên vật liệu, bao bì', direction: 'purchase', account: null, toStock: true, requireItem: true, stockGroup: '152,1532' },
  { code: 'MUA-CCDC-KHO', name: 'Công cụ dụng cụ nhập kho', direction: 'purchase', account: null, toStock: true, requireItem: true, stockGroup: '1531' },
  { code: 'MUA-CCDC', name: 'Công cụ dụng cụ xuất dùng', direction: 'purchase', account: ['24218', '2421', '242'], followUp: 'tool' },
  { code: 'MUA-TSCD', name: 'Tài sản cố định', direction: 'purchase', account: ['2112', '2114', '2118', '211'], followUp: 'fixed_asset' },
  { code: 'MUA-CPTT', name: 'Chi phí chờ phân bổ', direction: 'purchase', account: ['24218', '242111', '2421', '242'], followUp: 'prepaid', requireCost: true },
  { code: 'MUA-DV-BH', name: 'Chi phí bán hàng', direction: 'purchase', account: ['64178', '6417'], requireCost: true },
  { code: 'MUA-DV-QL', name: 'Chi phí quản lý doanh nghiệp', direction: 'purchase', account: ['64278', '6427'], requireCost: true },
  // Xuất / tăng kho không bán (0140)
  { code: 'NQUA', name: 'Nhận quà NCC (Mua hàng)', direction: 'increase', account: ['71153', '7118'] },
  { code: 'XQUA', name: 'Xuất quà tặng khách (Mua hàng)', direction: 'decrease', account: ['64184', '64188'] },
  { code: 'HUY', name: 'Hủy hàng hỏng, hết hạn', direction: 'decrease', account: '6328' },
  { code: 'MAT', name: 'Mất, thất thoát hàng', direction: 'decrease', account: '8115' },
  // [2026-12-04 04:27 PM Nguyễn Văn Thủy] HD — theo bảng nghiệp vụ kho của kế toán (TT 99/2025): hàng thiếu đã có quyết định xử lý — cá nhân bồi thường (1388),
  // phần được tính vào giá vốn (632); chưa rõ nguyên nhân thì không chọn mục đích → 1381 (khoá stock_shortage) (đóng góp)
  { code: 'THIEU-BT', name: 'Hàng thiếu – cá nhân bồi thường', direction: 'decrease', account: ['13888', '1388'] },
  // [2026-12-04 10:20 PM Nguyễn Văn Thủy] HD — chuyển mục đích hàng trong kho (tài liệu 40 B6, Universal Item Master T03): xuất dùng làm CCDC (Nợ 242 / Có kho) — kế toán: "xuất CCDC từ kho Nợ 242 / Có 153";
  // chuyển hàng thành TSCĐ (Nợ 211 / Có kho). Sau khi ghi sổ, lập thẻ từ dòng xuất (cùng giá trị, một dòng một thẻ) (đóng góp)
  { code: 'XDUNG-CCDC', name: 'Xuất dùng làm công cụ dụng cụ', direction: 'decrease', account: ['24218', '2421', '242'] },
  { code: 'XDUNG-TSCD', name: 'Chuyển hàng thành tài sản cố định', direction: 'decrease', account: ['2112', '2118', '211'] },
  { code: 'THIEU-CP', name: 'Hàng thiếu – tính vào giá vốn', direction: 'decrease', account: ['6328', '632'] },
  { code: 'TANG-KH', name: 'Tặng khách dùng thử, marketing', direction: 'decrease', account: '64184' },
  { code: 'DUNG-BH', name: 'Dùng cho bộ phận bán hàng', direction: 'decrease', account: '64128' },
  { code: 'DUNG-QL', name: 'Dùng cho bộ phận quản lý', direction: 'decrease', account: '64232' },
  { code: 'DAO-TAO', name: 'Đào tạo bộ phận bán hàng', direction: 'decrease', account: '64185' },
  { code: 'THUONG-NV', name: 'Thưởng, tặng nhân viên bằng hàng', direction: 'decrease', account: '64118' },
  { code: 'NGOAI-GIAO', name: 'Ngoại giao, biếu tặng', direction: 'decrease', account: '64282' },
  { code: 'THUA-TN', name: 'Hàng thừa ghi thu nhập khác', direction: 'increase', account: '7118' },
];

/** Loại hàng chuẩn (bizcity_seed_variant_kinds) → tính chất + mục đích gợi ý; cùng bảng với migration 0201 (cho đơn vị tạo sau 0201). */
const TYPE_DEFAULTS: Record<string, { nature: 'goods' | 'service'; buy: string; issue: string | null }> = {
  'HANG-BAN': { nature: 'goods', buy: 'MUA-HH', issue: null },
  QUA: { nature: 'goods', buy: 'MUA-HH', issue: 'XQUA' },
  'VAT-TU': { nature: 'goods', buy: 'MUA-VT', issue: 'DUNG-BH' },
  'TRUNG-BAY': { nature: 'goods', buy: 'MUA-CCDC', issue: null },
  CCDC: { nature: 'goods', buy: 'MUA-CCDC', issue: null },
  'TAI-SAN': { nature: 'goods', buy: 'MUA-TSCD', issue: null },
  'DICH-VU': { nature: 'service', buy: 'MUA-DV-BH', issue: null },
};

async function ensurePurposes(trx: Db, tenantId: string): Promise<void> {
  // Loại hàng chuẩn chưa có tính chất (đơn vị tạo sau 0201) → điền mặc định; loại đã khai giữ nguyên.
  const bare = await trx.selectFrom('item_classes').select('code').where('tenant_id', '=', tenantId).where('kind', '=', 'type').where('nature', 'is', null)
    .where('code', 'in', Object.keys(TYPE_DEFAULTS)).execute();
  for (const t of bare) {
    const d = TYPE_DEFAULTS[t.code]!;
    await trx.updateTable('item_classes').set({ nature: d.nature, purchase_purpose_code: d.buy, issue_purpose_code: d.issue })
      .where('tenant_id', '=', tenantId).where('kind', '=', 'type').where('code', '=', t.code).where('nature', 'is', null).execute();
  }
  const have = new Set((await trx.selectFrom('stock_purposes').select('code').where('tenant_id', '=', tenantId).execute()).map((r) => r.code));
  const missing = SEED_PURPOSES.filter((p) => !have.has(p.code));
  if (!missing.length) return;
  const cands = (p: SeedPurpose) => (p.account === null ? [] : Array.isArray(p.account) ? p.account : [p.account]);
  const all = missing.flatMap(cands);
  const posting = new Set(all.length ? (await trx.selectFrom('accounts').select('code').where('tenant_id', '=', tenantId).where('is_posting', '=', true).where('is_active', '=', true)
    .where('code', 'in', all).execute()).map((a) => a.code) : []);
  const rows = missing.flatMap((p) => {
    const acc = p.account === null ? null : cands(p).find((c) => posting.has(c));
    if (acc === undefined) return [];
    return [{ tenant_id: tenantId, code: p.code, name: p.name, direction: p.direction, account_code: acc, sort_order: SEED_PURPOSES.indexOf(p) + 1, updated_by: 'system',
      to_stock: p.toStock ?? false, follow_up: p.followUp ?? 'none', require_item: p.requireItem ?? false, require_cost: p.requireCost ?? false, stock_account_group: p.stockGroup ?? null }];
  });
  if (rows.length) await trx.insertInto('stock_purposes').values(rows).onConflict((oc) => oc.columns(['tenant_id', 'code']).doNothing()).execute();
  await ensurePrepaidType(trx, tenantId);
}

/** [2026-12-05 09:10 AM Nguyễn Văn Thủy] HD — KHAI MỘT CHỖ: chi phí chờ phân bổ (thuê nhà, bảo hiểm, phần mềm…) cũng là MẶT HÀNG
 *  trong bảng mặt hàng chung, như CCDC / tài sản — nên cần một loại hàng mang mục đích "chờ phân bổ" (MUA-CPTT). Đơn vị đã có
 *  mục đích này mà chưa loại nào trỏ tới → thêm loại CP-TRA-TRUOC; đã có (kể cả loại tự khai trỏ MUA-CPTT) thì để nguyên. (đóng góp) */
async function ensurePrepaidType(trx: Db, tenantId: string): Promise<void> {
  const hasPurpose = await trx.selectFrom('stock_purposes').select('code').where('tenant_id', '=', tenantId).where('code', '=', 'MUA-CPTT').executeTakeFirst();
  if (!hasPurpose) return;
  const mapped = await trx.selectFrom('item_classes').select('code').where('tenant_id', '=', tenantId).where('kind', '=', 'type')
    .where((eb) => eb.or([eb('purchase_purpose_code', '=', 'MUA-CPTT'), eb('code', '=', 'CP-TRA-TRUOC')])).executeTakeFirst();
  if (mapped) return;
  await trx.insertInto('item_classes').values({ tenant_id: tenantId, kind: 'type', code: 'CP-TRA-TRUOC', name: 'Chi phí chờ phân bổ', nature: 'service',
    purchase_purpose_code: 'MUA-CPTT', created_by: 'system', updated_by: 'system' })
    .onConflict((oc) => oc.columns(['tenant_id', 'kind', 'code']).doNothing()).execute();
}

/** Tài khoản phải có, đang dùng, là tài khoản chi tiết và trong phạm vi. */
async function assertAccount(trx: Db, tenantId: string, code: string, range: string[], label: string): Promise<void> {
  const a = await trx.selectFrom('accounts').select(['code', 'is_active', 'is_posting']).where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!a || !a.is_active) throw Errors.validation(`${label}: tài khoản ${code} không có hoặc đã ngừng dùng`);
  if (!a.is_posting) throw Errors.validation(`${label}: ${code} là tài khoản tổng hợp — chọn tài khoản chi tiết`);
  if (!inRange(code, range)) throw Errors.validation(`${label}: ${code} ngoài phạm vi được chọn (${range.join(', ')})`);
}

/**
 * Cặp tài khoản của lý do journal: mỗi ô kiểm phạm vi đầu số trước (câu "ngoài phạm vi" chỉ đúng ô), rồi có / đang dùng / chi tiết;
 * Nợ khác Có. Trả mọi lỗi một lần (details.findings có field → error.fields, màn tô đỏ đúng ô).
 */
async function assertReasonPair(trx: Db, tenantId: string, code: string, debit: string, credit: string): Promise<void> {
  const spec = REASON_KEYS[code]!;
  const accs = await trx.selectFrom('accounts').select(['code', 'is_active', 'is_posting']).where('tenant_id', '=', tenantId).where('code', 'in', [debit, credit]).execute();
  const findings: { code: string; field: string; title: string }[] = [];
  for (const [field, acc, range, side] of [['debitAccount', debit, spec.debitRange, 'Nợ'], ['creditAccount', credit, spec.creditRange, 'Có']] as const) {
    const a = accs.find((x) => x.code === acc);
    const title = !inRange(acc, range) ? `TK ${side} ${acc} ngoài phạm vi (${range.join(', ')})`
      : !a || !a.is_active ? `TK ${side} ${acc} không có hoặc đã ngừng dùng`
        : !a.is_posting ? `TK ${side} ${acc} là tài khoản tổng hợp — chọn tài khoản chi tiết` : null;
    if (title) findings.push({ code: 'VALIDATION_ERROR', field, title });
  }
  if (!findings.length && debit === credit) findings.push({ code: 'VALIDATION_ERROR', field: 'creditAccount', title: 'TK Nợ và TK Có phải khác nhau' });
  if (findings.length) throw Errors.validation(`${spec.label} (${code}): ${findings.map((f) => f.title).join('; ')}`, { findings });
}

const purposeBody = z.object({
  name: z.string().trim().min(1).max(200),
  direction: z.enum(['increase', 'decrease', 'both', 'purchase']).default('decrease'),
  /** Trống chỉ được khi mua vào có vào kho (tài khoản kho theo loại kho). */
  accountCode: z.string().trim().regex(/^[0-9]{3,20}$/).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  /** Cờ mua vào (chỉ chiều purchase; chiều khác bỏ qua). */
  toStock: z.boolean().default(false),
  followUp: z.enum(['none', 'tool', 'fixed_asset', 'prepaid']).default('none'),
  requireItem: z.boolean().default(false),
  requireCost: z.boolean().default(false),
  /** Mua vào nhập kho: đầu TK kho hợp lệ, nhiều nhóm cách dấu phẩy (156 / 152,1532 / 1531); trống = không kiểm phân kho (0210). */
  stockGroup: z.string().trim().regex(/^[0-9]{3,8}(,[0-9]{3,8})*$/, 'Nhóm TK kho: đầu số TK, nhiều nhóm cách dấu phẩy (vd 152,1532)').nullable().optional(),
});

export const schemeActions: AnyActionDef[] = [
  defineAction({
    id: 'core.posting-scheme.set-account', title: 'Đổi tài khoản của quy tắc hạch toán', tags,
    permission: 'settings:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({ key: z.string(), accountCode: z.string().trim().regex(/^[0-9]{3,20}$/) }),
    output: z.object({ key: z.string(), accountCode: z.string(), before: z.string().nullable() }),
    expose: { http: { method: 'PUT', path: '/api/v1/posting/scheme/accounts/:key' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'posting_defaults', objectId: (i) => i.key },
    handler: async (ctx, b) => {
      const spec = RULE_KEYS[b.key];
      if (!spec) throw Errors.validation(`Khoá ${b.key} không có trong Quy tắc hạch toán`);
      const trx = ctx.data.tx;
      await assertAccount(trx, ctx.tenant.id, b.accountCode, spec.range, spec.label);
      const before = await trx.selectFrom('posting_defaults').select('account_code').where('tenant_id', '=', ctx.tenant.id).where('key', '=', b.key).executeTakeFirst();
      await trx.insertInto('posting_defaults').values({ tenant_id: ctx.tenant.id, key: b.key, account_code: b.accountCode })
        .onConflict((oc) => oc.columns(['tenant_id', 'key']).doUpdateSet({ account_code: b.accountCode })).execute();
      return { key: b.key, accountCode: b.accountCode, before: before?.account_code ?? null };
    },
  }),
  defineAction({
    id: 'core.posting-scheme.set-reason-accounts', title: 'Đổi cặp Nợ / Có của lý do phiếu kế toán (Quy tắc hạch toán)', tags,
    permission: 'settings:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({
      code: z.string().trim().toUpperCase(),
      debitAccount: z.string().trim().regex(/^[0-9]{3,20}$/),
      creditAccount: z.string().trim().regex(/^[0-9]{3,20}$/),
      /** Cặp đang thấy trên màn lúc mở hộp thoại — người khác đã đổi trước thì chặn (CONFLICT), không ghi đè. */
      expected: z.object({ debitAccount: z.string().nullable(), creditAccount: z.string().nullable() }).optional(),
    }),
    output: z.object({ code: z.string(), debitAccount: z.string(), creditAccount: z.string(), created: z.boolean(),
      before: z.object({ debitAccount: z.string().nullable(), creditAccount: z.string().nullable() }).nullable() }),
    expose: { http: { method: 'PUT', path: '/api/v1/posting/scheme/reasons/:code' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'posting_reason', objectId: (i) => i.code },
    handler: async (ctx, b) => {
      const spec = REASON_KEYS[b.code];
      if (!spec) throw Errors.validation(`Lý do ${b.code} không có trên màn Quy tắc hạch toán — lý do khác sửa qua API lý do`);
      const trx = ctx.data.tx;
      const cur = await trx.selectFrom('posting_reasons').select(['kind', 'debit_account', 'credit_account']).where('tenant_id', '=', ctx.tenant.id).where('code', '=', b.code).forUpdate().executeTakeFirst();
      if (cur && cur.kind !== 'journal') throw Errors.validation(`Lý do ${b.code} đang là loại "${cur.kind}", không phải lý do phiếu kế toán (journal) — đổi mã lý do ở cài đặt bán hàng`);
      const before = cur ? { debitAccount: cur.debit_account, creditAccount: cur.credit_account } : null;
      if (b.expected && (b.expected.debitAccount !== (before?.debitAccount ?? null) || b.expected.creditAccount !== (before?.creditAccount ?? null))) {
        throw Errors.conflict(`Lý do ${b.code} vừa được người khác đổi thành Nợ ${before?.debitAccount ?? '—'} / Có ${before?.creditAccount ?? '—'} — tải lại rồi sửa`);
      }
      await assertReasonPair(trx, ctx.tenant.id, b.code, b.debitAccount, b.creditAccount);
      if (cur) {
        await trx.updateTable('posting_reasons').set({ debit_account: b.debitAccount, credit_account: b.creditAccount, is_active: true })
          .where('tenant_id', '=', ctx.tenant.id).where('code', '=', b.code).execute();
      } else {
        await trx.insertInto('posting_reasons').values({ tenant_id: ctx.tenant.id, code: b.code, name: spec.name, kind: 'journal', debit_account: b.debitAccount, credit_account: b.creditAccount,
          flags: JSON.stringify(spec.flags), is_active: true }).execute();
      }
      return { code: b.code, debitAccount: b.debitAccount, creditAccount: b.creditAccount, created: !cur, before };
    },
  }),
  defineAction({
    id: 'core.stock-purpose.upsert', title: 'Thêm / sửa mục đích (mua vào, xuất / tăng kho)', tags,
    permission: 'settings:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: purposeBody.extend({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{0,31}$/) }),
    output: z.object({ code: z.string() }),
    expose: { http: { method: 'PUT', path: '/api/v1/posting/purposes/:code' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_purpose', objectId: (i) => i.code },
    handler: async (ctx, b) => {
      const trx = ctx.data.tx;
      const buy = b.direction === 'purchase';
      // [2026-12-04 06:22 PM Nguyễn Văn Thủy] HD — mua vào có nhập kho: bỏ TK gửi lên, luôn lấy TK theo loại kho (đóng góp)
      const account = buy && b.toStock ? null : b.accountCode || null;
      if (!account && !(buy && b.toStock)) {
        throw Errors.validation(`Mục đích ${b.code}: chọn tài khoản (chỉ mục đích mua vào có vào kho mới được để trống — lấy tài khoản kho theo loại kho)`,
          { findings: [{ code: 'VALIDATION_ERROR', field: 'accountCode', title: 'Chọn tài khoản' }] });
      }
      if (account) await assertAccount(trx, ctx.tenant.id, account, buy ? PURCHASE_RANGE : PURPOSE_RANGE, `Mục đích ${b.code}`);
      const flags = buy ? { to_stock: b.toStock, follow_up: b.followUp, require_item: b.requireItem, require_cost: b.requireCost, ...(b.stockGroup !== undefined ? { stock_account_group: b.toStock ? b.stockGroup || null : null } : {}) }
        : { to_stock: false, follow_up: 'none', require_item: false, require_cost: false, stock_account_group: null };
      const values = { name: b.name, direction: b.direction, account_code: account, is_active: b.isActive, ...flags, updated_by: ctx.actor.id, updated_at: new Date(), ...(b.sortOrder !== undefined ? { sort_order: b.sortOrder } : {}) };
      await trx.insertInto('stock_purposes').values({ tenant_id: ctx.tenant.id, code: b.code, ...values })
        .onConflict((oc) => oc.columns(['tenant_id', 'code']).doUpdateSet(values)).execute();
      return { code: b.code };
    },
  }),
];

export async function schemeRoutes(app: FastifyInstance): Promise<void> {
  mountActions(app, schemeActions);
  const r = app.withTypeProvider<ZodTypeProvider>();
  const read = requirePermission('catalog:read');

  r.get('/api/v1/posting/scheme', {
    preHandler: read,
    schema: { tags, summary: 'Quy tắc hạch toán: khung Nợ / Có từng nghiệp vụ và tài khoản của mọi nguồn' },
    handler: async (req) => {
      const tenantId = authOf(req).tenantId;
      await db.transaction().execute((trx) => ensurePurposes(trx, tenantId));
      const [defaults, accounts, methods, whTypes, taxes, purposes, reasons] = await Promise.all([
        db.selectFrom('posting_defaults').select(['key', 'account_code']).where('tenant_id', '=', tenantId).execute(),
        db.selectFrom('accounts').select(['code', 'name', 'is_posting', 'is_active']).where('tenant_id', '=', tenantId).execute(),
        db.selectFrom('payment_methods').select(['code', 'name', 'account_code', 'bank_account_code', 'is_receivable', 'partner_code']).where('tenant_id', '=', tenantId).where('is_active', '=', true).orderBy('sort_order').orderBy('code').execute(),
        db.selectFrom('warehouse_types').select(['code', 'name', 'account_prefix', 'owned', 'can_sell']).where('tenant_id', '=', tenantId).where('deleted_at', 'is', null).where('is_active', '=', true).orderBy('sort_order').execute(),
        db.selectFrom('tax_codes').select(['code', 'name', 'rate', 'direction', 'account_code']).where('tenant_id', '=', tenantId).where('is_active', '=', true).orderBy('code').execute(),
        db.selectFrom('stock_purposes').selectAll().where('tenant_id', '=', tenantId).orderBy('sort_order').orderBy('code').execute(),
        db.selectFrom('posting_reasons').select(['code', 'name', 'kind', 'debit_account', 'credit_account', 'is_active']).where('tenant_id', '=', tenantId).where('code', 'in', Object.keys(REASON_KEYS)).execute(),
      ]);
      const acc = new Map(accounts.map((a) => [a.code, a]));
      const name = (c: string | null | undefined) => (c ? acc.get(c)?.name ?? null : null);
      const status = (c: string | null | undefined) => (!c ? 'missing' : !acc.get(c) || !acc.get(c)!.is_active ? 'unknown' : !acc.get(c)!.is_posting ? 'summary' : 'ok');
      const def = new Map(defaults.map((d) => [d.key, d.account_code]));
      return ok({
        businesses: SCHEME,
        keys: Object.entries(RULE_KEYS).map(([key, k]) => ({ key, label: k.label, range: k.range, help: k.help, suggest: k.suggest, accountCode: def.get(key) ?? null, accountName: name(def.get(key)), status: status(def.get(key)) })),
        sources: {
          paymentMethods: methods.map((m) => ({ code: m.code, name: m.name, accountCode: m.account_code, accountName: name(m.account_code), bankAccountCode: m.bank_account_code, isReceivable: m.is_receivable, partnerCode: m.partner_code, status: status(m.account_code) })),
          warehouseTypes: whTypes.map((w) => ({ code: w.code, name: w.name, accountCode: w.account_prefix || null, accountName: name(w.account_prefix), owned: w.owned, canSell: w.can_sell, status: w.account_prefix ? status(w.account_prefix) : 'fallback' })),
          taxCodes: taxes.map((t) => ({ code: t.code, name: t.name, rate: Number(t.rate), direction: t.direction, accountCode: t.account_code, accountName: name(t.account_code), status: t.account_code ? status(t.account_code) : 'fallback' })),
          purposes: purposes.map((p) => ({ code: p.code, name: p.name, direction: p.direction, accountCode: p.account_code, accountName: name(p.account_code), isActive: p.is_active, sortOrder: p.sort_order,
            toStock: p.to_stock, followUp: p.follow_up, requireItem: p.require_item, requireCost: p.require_cost, stockGroup: p.stock_account_group,
            status: !p.account_code && p.direction === 'purchase' && p.to_stock ? 'fallback' : status(p.account_code) })),
        },
        purposeRange: PURPOSE_RANGE,
        purchaseRange: PURCHASE_RANGE,
        // Lý do journal có trên màn: chưa có mã / không phải journal → 'missing' ("Chưa khai tài khoản"); TK ngoài phạm vi → 'range'.
        reasons: Object.entries(REASON_KEYS).map(([code, k]) => {
          const r = reasons.find((x) => x.code === code);
          const j = r && r.kind === 'journal' ? r : null;
          const st = (c: string | null | undefined, range: string[]) => (!j ? 'missing' : status(c) !== 'ok' ? status(c) : !inRange(c!, range) ? 'range' : 'ok');
          return { code, label: k.label, help: k.help, name: r?.name ?? k.name, exists: Boolean(j), isActive: j?.is_active ?? false, debitRange: k.debitRange, creditRange: k.creditRange,
            debitAccount: j?.debit_account ?? null, debitName: name(j?.debit_account), debitStatus: st(j?.debit_account, k.debitRange),
            creditAccount: j?.credit_account ?? null, creditName: name(j?.credit_account), creditStatus: st(j?.credit_account, k.creditRange) };
        }),
      });
    },
  });

  r.get('/api/v1/posting/purposes', {
    preHandler: read,
    schema: { tags, summary: 'Mục đích: mua vào (purchase) + xuất / tăng kho không bán' },
    handler: async (req) => {
      const tenantId = authOf(req).tenantId;
      await db.transaction().execute((trx) => ensurePurposes(trx, tenantId));
      const rows = await db.selectFrom('stock_purposes').selectAll().where('tenant_id', '=', tenantId).orderBy('sort_order').orderBy('code').execute();
      return ok(rows.map((p) => ({ code: p.code, name: p.name, direction: p.direction, accountCode: p.account_code, isActive: p.is_active, toStock: p.to_stock, followUp: p.follow_up, requireItem: p.require_item, requireCost: p.require_cost, stockGroup: p.stock_account_group })));
    },
  });

  // [2026-12-07 06:00 PM Nguyễn Văn Thủy] HT — kế toán NHÌN THẤY Nợ / Có trên từng dòng phiếu kho: TK kho theo Quy tắc hạch toán (ACC41 — kho không quyết định TK),
  // TK đối ứng theo TK chọn trên phiếu → mục đích → thừa / thiếu chờ xử lý. Đổi mục đích là gọi lại, không lưu gì (đóng góp)
  // @bizcity-route: chỉ đọc — tra tài khoản theo cấu hình hiện tại, không lưu
  r.post('/api/v1/posting/goi-y-tai-khoan', {
    preHandler: read,
    schema: { tags, summary: 'TK Nợ / Có gợi ý cho từng dòng phiếu nhập / xuất kho (không lưu)',
      body: z.object({ direction: z.enum(['increase', 'decrease']), purposeCode: z.string().max(32).optional(), counterAccount: z.string().max(20).optional(),
        skus: z.array(z.string().max(64)).max(2000).default([]), docDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }) },
    handler: async (req) => {
      const tenantId = authOf(req).tenantId;
      const b = req.body;
      const skus = [...new Set(b.skus.filter(Boolean))];
      const cfg = await postingConfigRepository.loadPostingConfig(db, tenantId, skus, b.docDate ? { asOf: b.docDate } : {});
      const rs = new AccountResolver(cfg);
      const inc = b.direction === 'increase';
      const counter = b.counterAccount ? rs.chosenAccount(b.counterAccount, 'TK đối ứng')
        : b.purposeCode ? rs.purposeAccount(b.purposeCode, inc)
        : rs.counterOr(undefined, inc ? 'stock_surplus' : 'stock_shortage', inc ? 'tài khoản hàng thừa chờ xử lý' : 'tài khoản hàng thiếu chờ xử lý');
      const nguon = b.counterAccount ? 'Kế toán chọn' : b.purposeCode ? 'Theo mục đích' : inc ? 'Hàng thừa chờ xử lý' : 'Hàng thiếu chờ xử lý';
      const lines = skus.map((sku) => {
        const kho = rs.groupForSku(sku).inventory_account;
        return { sku, debit: inc ? kho : counter, credit: inc ? counter : kho };
      });
      const name = (c: string) => cfg.accounts.get(c)?.name ?? '';
      let errors: string[] = [];
      try { rs.assertComplete(); } catch (e) { errors = [e instanceof Error ? e.message : String(e)]; } // nuot-loi: thiếu TK trả về để hiện ngay trên phiếu, không chặn gợi ý
      return ok({ counter: { code: counter, name: name(counter), source: nguon }, lines: lines.map((l) => ({ ...l, debitName: name(l.debit), creditName: name(l.credit) })), errors });
    },
  });

  // @bizcity-route: chỉ đọc — dựng thử bút toán theo quy tắc hiện tại, không lưu; quyền documents:write vì xem thử bút toán của chứng từ sắp lập
  r.post('/api/v1/posting/scheme/preview', {
    preHandler: requirePermission('documents:write'),
    schema: { tags, summary: 'Xem thử bút toán của một chứng từ theo quy tắc hiện tại (không lưu gì)', body: z.object({ document: ingestDocumentSchema }) },
    handler: async (req) => ok(await documentService.previewIngest(authOf(req), req.body.document)),
  });
}
