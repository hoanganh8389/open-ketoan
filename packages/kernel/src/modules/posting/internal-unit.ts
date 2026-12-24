// @bizcity-layer K kernel/posting
// [2026-12-24 05:01 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt S048-20 trả nợ nội bộ (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-19 07:09 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: một hàm phân loại cặp đơn vị công nợ nội bộ same / different / unresolved, tách khỏi nhóm giá vốn (thiết kế 19)
/**
 * Hai chi nhánh của một nghiệp vụ nội bộ (chuyển kho, chuyển tiền) có cùng ĐƠN VỊ CÔNG NỢ NỘI BỘ không — quyết định ghi qua
 * hàng / tiền đang chuyển (cùng) hay phải thu / phải trả nội bộ (khác). Tách khỏi nhóm giá vốn (`accounting_unit_id`, GRP / CGRP):
 * hai shop cùng nhóm giá vốn vùng vẫn có thể khác đơn vị công nợ (Nghệ An ↔ Hà Tĩnh) và ngược lại.
 *
 * Chính sách theo ngày, có phiên bản: khoá `bizcity.ke_toan.internal_unit_boundary`
 *   - `cost_group` (mặc định, như trước 0260): so nhóm giá vốn; hai bên trống coi là cùng — giữ nguyên để đơn vị chưa bật không đổi một bút toán nào; căn cứ ghi rõ `legacy_*` để chẩn đoán thấy.
 *   - `mapping`: theo ánh xạ org_link_versions 'internal_unit' tại ngày (hàm SQL bizcity_internal_pair_classify, 0260). Thiếu ánh
 *     xạ, thiếu bên kia, vòng lặp → `unresolved`: KHÔNG ghi bút toán suy đoán; cửa nạp lưu sự việc ở trạng thái lỗi để định
 *     khoản lại sau khi khai ánh xạ, phiếu giá vốn tháng bỏ dòng đó và báo `unresolvedUnits` (khoá kỳ bị chặn bởi
 *     INTERNAL_UNIT_UNRESOLVED).
 *
 * Cửa nạp (document.service stockContext) gọi `transferUnitDecision`, giá vốn tháng gọi `classifyInternalPairs`: cùng chính sách, cùng ngày
 * quyết định, cùng hàm SQL (T07). Quyết định lưu ở accounting_events.unit_decision.
 *
 * Ngày quyết định của một phiếu chuyển = ngày đầu xuất của nhóm (transferGroup): lần nhận sau khi đổi cơ cấu vẫn theo cặp của lần
 * xuất gốc (T05, T06).
 */
import { sql } from 'kysely';
import type { Db } from '@bizcity/platform/db/client';
import { Errors } from '@bizcity/platform/core/errors';
import { getSetting } from '@bizcity/platform/core/settings';
import type { AccountResolver } from './account-resolver.js';

export const INTERNAL_UNIT_POLICY_KEY = 'bizcity.ke_toan.internal_unit_boundary';
export type InternalUnitPolicy = 'cost_group' | 'mapping';

export interface UnitDecision {
  state: 'same' | 'different' | 'unresolved';
  policy: InternalUnitPolicy;
  /** Phiên bản cấu hình của khoá chính sách đang áp (0 = mặc định / chưa ghi). */
  policyVersion: number;
  /** Căn cứ: legacy_cost_group | legacy_null_pair | same_branch | <basis bên đi>/<basis bên tới> | missing_counter | from_none | to_unmapped … */
  reason: string;
  fromUnit: string | null;
  toUnit: string | null;
  /** Dòng org_link_versions đã dùng cho hai bên (căn cứ mapping). */
  mappingVersions: [string | null, string | null];
  date: string;
  fromBranchId?: string;
  toBranchId?: string | null;
}

// Ngữ cảnh chi nhánh của luật định khoản mang quyết định này (cửa nạp điền khi đọc chi nhánh hai đầu). Khai bằng bổ sung khai báo để
// không đổi dòng của sale.rule.ts (dấu vân baseline gắn số dòng).
declare module './rules/sale.rule.js' {
  interface StockContext {
    /** Quyết định cùng / khác đơn vị công nợ nội bộ (P0, PHASE-048); có thì ưu tiên hơn sameAccountingUnit. */
    unitDecision?: UnitDecision;
  }
}

export interface PairInput {
  fromBranchId: string;
  toBranchId: string | null;
  /** Ngày nghiệp vụ dùng để quyết định (YYYY-MM-DD). */
  date: string;
  /** Nhóm giá vốn hai bên (branches.accounting_unit_id) — chỉ dùng cho chính sách cost_group. */
  fromCostGroup?: string | null;
  toCostGroup?: string | null;
}

/** Chính sách tại ngày + phiên bản (đọc qua registry cài đặt có ngày hiệu lực). */
export async function internalUnitPolicy(trx: Db, tenantId: string, date: string): Promise<{ policy: InternalUnitPolicy; version: number; validFrom: string }> {
  const r = await getSetting(trx, tenantId, INTERNAL_UNIT_POLICY_KEY, { date });
  const validFrom = typeof r.source === 'object' ? r.source.validFrom : '1900-01-01';
  return { policy: r.value === 'mapping' ? 'mapping' : 'cost_group', version: r.configVersion, validFrom };
}

/**
 * Quyết định theo nhóm giá vốn — y nguyên cách cũ (document.service stockContext, costing.service baseGroup), trừ một chỗ: không xác định
 * được chi nhánh bên kia là `unresolved`, không mặc định cùng đơn vị (D048-9 = c, S048-12b — áp cho mọi chính sách).
 */
export function legacyDecision(p: PairInput, version = 0): UnitDecision {
  const from = p.fromCostGroup ?? null;
  const to = p.toCostGroup ?? null;
  const base = { policy: 'cost_group' as const, policyVersion: version, fromUnit: from, toUnit: to, mappingVersions: [null, null] as [null, null], date: p.date };
  if (!p.toBranchId) return { ...base, state: 'unresolved', reason: 'missing_counter' };
  if (p.toBranchId === p.fromBranchId) return { ...base, state: 'same', reason: 'same_branch' };
  if (from === null && to === null) return { ...base, state: 'same', reason: 'legacy_null_pair' };
  return { ...base, state: from === to ? 'same' : 'different', reason: 'legacy_cost_group' };
}

/** Phân loại nhiều cặp một lần (giá vốn tháng); khoá kết quả = `key` của từng cặp. */
export async function classifyInternalPairs(trx: Db, tenantId: string, pairs: (PairInput & { key: string })[]): Promise<Map<string, UnitDecision>> {
  const out = new Map<string, UnitDecision>();
  const policyAt = new Map<string, { policy: InternalUnitPolicy; version: number }>();
  for (const d of new Set(pairs.map((p) => p.date))) policyAt.set(d, await internalUnitPolicy(trx, tenantId, d));
  const mapped = pairs.filter((p) => policyAt.get(p.date)!.policy === 'mapping');
  for (const p of pairs) if (!mapped.includes(p)) out.set(p.key, legacyDecision(p, policyAt.get(p.date)!.version));
  if (!mapped.length) return out;
  const rows = (await sql<{ k: string; state: UnitDecision['state']; reason: string; fu: string | null; tu: string | null; fv: string | null; tv: string | null }>`
    SELECT x.k, c.state, c.reason, fb.code AS fu, tb.code AS tu, c.from_version::text AS fv, c.to_version::text AS tv
      FROM unnest(${sql.val(mapped.map((p) => p.key))}::text[], ${sql.val(mapped.map((p) => p.fromBranchId))}::bigint[],
                  ${sql.val(mapped.map((p) => p.toBranchId))}::bigint[], ${sql.val(mapped.map((p) => p.date))}::date[]) AS x(k, f, t, d)
      CROSS JOIN LATERAL bizcity_internal_pair_classify(${tenantId}, x.f, x.t, x.d) c
      LEFT JOIN branches fb ON fb.id = c.from_unit
      LEFT JOIN branches tb ON tb.id = c.to_unit`.execute(trx)).rows;
  const byKey = new Map(mapped.map((p) => [p.key, p]));
  for (const r of rows) {
    const p = byKey.get(r.k)!;
    out.set(r.k, { state: r.state, reason: r.reason, policy: 'mapping', policyVersion: policyAt.get(p.date)!.version, fromUnit: r.fu, toUnit: r.tu, mappingVersions: [r.fv, r.tv], date: p.date });
  }
  return out;
}

export async function classifyInternalPair(trx: Db, tenantId: string, p: PairInput): Promise<UnitDecision> {
  return (await classifyInternalPairs(trx, tenantId, [{ ...p, key: '0' }])).get('0')!;
}

// [2026-12-19 10:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: cửa nạp — ngày quyết định và chi nhánh bên kia của phiếu chuyển, tách khỏi document.service.ts
export interface TransferSide { id: string; accounting_unit_id: string | null }

/**
 * Quyết định của phiếu chuyển kho / chuyển tiền đang nạp. Ngày quyết định giống TRANSFER_REF_DATE của giá vốn tháng: ngày đầu xuất sớm nhất
 * cùng extra.transferGroup (bản đang nạp chưa nằm trong CSDL nên tính riêng), không có nhóm thì ngày chứng từ.
 */
export async function transferUnitDecision(
  trx: Db, tenantId: string,
  doc: { docKey: string; docDate: string; leg?: string; extra?: Record<string, unknown> },
  from: TransferSide, to: TransferSide | null,
): Promise<UnitDecision> {
  const own = doc.docDate.slice(0, 10);
  const group = typeof doc.extra?.transferGroup === 'string' ? doc.extra.transferGroup : '';
  let date = own;
  if (group) {
    const r = await sql<{ d: string | null }>`SELECT to_char(min(e.doc_date), 'YYYY-MM-DD') AS d FROM accounting_events e
      WHERE e.tenant_id = ${tenantId} AND e.doc_type = 'transfer' AND e.status <> 'cancelled' AND e.doc_key <> ${doc.docKey}
        AND e.payload #>> '{extra,transferGroup}' = ${group} AND COALESCE(e.payload ->> 'leg', '') <> 'in'`.execute(trx);
    const other = r.rows[0]?.d ?? null;
    if (other && (doc.leg === 'in' || other < own)) date = other;
  }
  const d = await classifyInternalPair(trx, tenantId, { fromBranchId: from.id, toBranchId: to?.id ?? null, date, fromCostGroup: from.accounting_unit_id, toCostGroup: to?.accounting_unit_id });
  return { ...d, fromBranchId: from.id, toBranchId: to?.id ?? null };
}

/** Chi nhánh của đầu kia cùng transferGroup — cùng bậc tra cuối của TRANSFER_COUNTER_JOIN, dùng khi mã bên kia không có trong danh mục. */
export async function transferPairBranchId(trx: Db, tenantId: string, doc: { docKey: string; extra?: Record<string, unknown> }, ownBranchId: string): Promise<string | null> {
  const group = typeof doc.extra?.transferGroup === 'string' ? doc.extra.transferGroup : '';
  if (!group) return null;
  const r = await sql<{ id: string }>`SELECT e.branch_id::text AS id FROM accounting_events e
    WHERE e.tenant_id = ${tenantId} AND e.doc_type = 'transfer' AND e.status = 'posted' AND e.doc_key <> ${doc.docKey} AND e.branch_id <> ${ownBranchId}
      AND e.payload #>> '{extra,transferGroup}' = ${group} ORDER BY e.id LIMIT 1`.execute(trx);
  return r.rows[0]?.id ?? null;
}

/** Lời giải thích cho người dùng khi chưa phân loại được — dùng chung cửa nạp và giá vốn tháng. */
// [2026-12-20 09:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-19 (Q2): bên nhận hàng ghi phải trả nội bộ khi chính sách = mapping; một hàm cho cửa nạp và giá vốn tháng
/**
 * Tài khoản bên NHẬN hàng của phiếu chuyển kho (phía Có). Khác đơn vị công nợ theo chính sách `mapping` → phải trả nội bộ; các trường hợp
 * khác (cùng đơn vị, `cost_group`) giữ tài khoản trung gian của bên xuất như trước. Đối soát 0260 đọc được cả hai cách ghi.
 */
export function receivingCounterAccount(resolver: AccountResolver, d: UnitDecision | undefined, sendingAccount: string): string {
  return d?.policy === 'mapping' && d.state === 'different' ? resolver.defaultAccount('internal_payable', 'tài khoản phải trả nội bộ') : sendingAccount;
}

// [2026-12-24 05:01 AM Nguyễn Văn Thủy] S048-20 — cặp tài khoản phiếu chuyển tiền khác đơn vị theo mục đích: cấp tiền (mặc định) / trả nợ nội bộ (đóng góp)
/**
 * [bên chuyển ghi Nợ, bên nhận ghi Có] của phiếu chuyển tiền giữa hai đơn vị công nợ khác nhau (PHASE-048 · 24 §2, phương án A).
 * `funding` hoặc không gửi = cấp tiền, mở công nợ mới: [phải thu nội bộ, phải trả nội bộ] — như trước.
 * `settlement` = trả nợ nội bộ đang có: [phải trả nội bộ, phải thu nội bộ] — bên trả giảm phải trả, bên nhận giảm phải thu.
 * Lý do trên chứng từ không đổi tài khoản.
 */
export function internalTransferPair(resolver: AccountResolver, purpose: 'funding' | 'settlement' | undefined): [string, string] {
  const ir = resolver.defaultAccount('internal_receivable', 'tài khoản phải thu nội bộ');
  const ip = resolver.defaultAccount('internal_payable', 'tài khoản phải trả nội bộ');
  return purpose === 'settlement' ? [ip, ir] : [ir, ip];
}

// [2026-12-24 05:01 AM Nguyễn Văn Thủy] S048-20 — câu lỗi thiếu ánh xạ đơn vị công nợ trỏ sang màn TI16 thay DM02 (Q4b) (đóng góp)
export function unresolvedMessage(d: UnitDecision, from: string, to: string | null | undefined): string {
  if (d.reason === 'missing_counter') return `Chưa xác định được chi nhánh bên kia (${to || 'không ghi mã'}) của phiếu có giá trị. Thêm chi nhánh hoặc khai mã tham chiếu ở DM02 rồi định khoản lại; hệ thống không tự coi là cùng đơn vị.`;
  const who = d.reason.startsWith('to_') ? (to ?? 'bên kia') : d.reason.startsWith('from_') ? from : `${from} ↔ ${to ?? '?'}`;
  return `Chưa xác định được đơn vị công nợ nội bộ của ${who} tại ngày ${d.date} (${d.reason}). Khai đơn vị công nợ nội bộ ở màn Đơn vị công nợ nội bộ (TI16) rồi định khoản lại; hệ thống không tự coi là cùng đơn vị.`;
}

/** Chặn ghi bút toán suy đoán khi chưa phân loại được (cửa nạp: sự việc lưu ở trạng thái lỗi, định khoản lại được). */
export function assertUnitResolved(d: UnitDecision | undefined, from: string, to: string | null | undefined): void {
  if (d?.state === 'unresolved') throw Errors.posting(unresolvedMessage(d, from, to), { code: d.reason === 'missing_counter' ? 'TRANSFER_COUNTER_UNRESOLVED' : 'INTERNAL_UNIT_UNRESOLVED', reason: d.reason, policyVersion: d.policyVersion });
}
