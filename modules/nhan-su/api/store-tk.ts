/**
 * Đọc / ghi các lần nộp tờ khai 05/KK-TNCN (mod_nhan_su.pit_declarations, PHASE-044 G08) và số thuế đã nộp 3335 của quý. Chạy trong ctx.data.module.
 */
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): kho dữ liệu tờ khai 05/KK-TNCN (đóng góp)
import { sql } from '@bizcity/module-sdk';
import type { AnnexCheck, Annexes } from './domain/phu-luc-qtt.js';
import type { AllocationRow, BranchTaxInfo, Figures } from './domain/to-khai.js';
import type { Tx } from './store.js';

export type DeclRowDb = {
  id: string; period: string; seq: number; figures: Record<string, number>; allocation: AllocationRow[]; submitted_date: string; note: string; status: 'submitted' | 'cancelled';
  cancelled_reason: string | null; created_by: string; created_at: Date; updated_by: string; updated_at: Date; row_version: number;
  has_annexes: boolean;
};
// Phụ lục 05/QTT có số giấy tờ và lương bảo mật: danh sách lần nộp chỉ trả cờ có / không, nội dung đọc bằng annexesOf.
const COLS = sql`id::text, period, seq, figures, allocation, (annexes IS NOT NULL) AS has_annexes, submitted_date::text, note, status, cancelled_reason, created_by, created_at, updated_by, updated_at, row_version`;

export const toDeclaration = (r: DeclRowDb) => ({
  id: r.id, period: r.period, seq: r.seq, figures: r.figures, allocation: r.allocation ?? [], submittedDate: r.submitted_date, note: r.note, status: r.status,
  cancelledReason: r.cancelled_reason, createdBy: r.created_by, createdAt: new Date(r.created_at).toISOString(), updatedBy: r.updated_by, rowVersion: r.row_version, hasAnnexes: r.has_annexes,
});

export async function listDeclarations(tx: Tx, period: string): Promise<DeclRowDb[]> {
  return (await sql<DeclRowDb>`SELECT ${COLS} FROM mod_nhan_su.pit_declarations WHERE period = ${period} ORDER BY seq DESC, pit_declarations.id DESC`.execute(tx)).rows;
}

export async function getDeclaration(tx: Tx, id: string, lock = false): Promise<DeclRowDb | null> {
  return (await sql<DeclRowDb>`SELECT ${COLS} FROM mod_nhan_su.pit_declarations WHERE id = ${id}::bigint ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

/** Bản đã nộp mới nhất của quý (khoá dòng để hai người nộp cùng lúc không trùng lần). */
export async function lastSubmitted(tx: Tx, period: string, lock = false): Promise<DeclRowDb | null> {
  return (await sql<DeclRowDb>`
    SELECT ${COLS} FROM mod_nhan_su.pit_declarations WHERE period = ${period} AND status = 'submitted'
     ORDER BY seq DESC LIMIT 1 ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

// [2026-12-21 11:09 AM khanhtd] PHASE-044 — G18 / NT-NS-012: phụ lục 05/QTT lưu cùng lần nộp (đóng góp)
export type StoredAnnexes = Annexes & { checks: AnnexCheck[] };

export async function insertDeclaration(tx: Tx, tenantId: string, v: {
  period: string; seq: number; figures: Figures | Record<string, number>; allocation: AllocationRow[]; submittedDate: string; note: string; annexes?: StoredAnnexes;
}, actor: string): Promise<string> {
  return (await sql<{ id: string }>`
    INSERT INTO mod_nhan_su.pit_declarations (tenant_id, period, seq, figures, allocation, annexes, submitted_date, note, created_by, updated_by)
    VALUES (${tenantId}, ${v.period}, ${v.seq}, ${JSON.stringify(v.figures)}::jsonb, ${JSON.stringify(v.allocation)}::jsonb,
      ${v.annexes ? JSON.stringify(v.annexes) : null}::jsonb, ${v.submittedDate}::date, ${v.note}, ${actor}, ${actor})
    RETURNING id::text`.execute(tx)).rows[0]!.id;
}

/** Phụ lục lưu lúc nộp của một lần khai năm; null = bản ghi không có phụ lục. */
export async function annexesOf(tx: Tx, id: string): Promise<StoredAnnexes | null> {
  return (await sql<{ annexes: StoredAnnexes | null }>`SELECT annexes FROM mod_nhan_su.pit_declarations WHERE id = ${id}::bigint`.execute(tx)).rows[0]?.annexes ?? null;
}

export async function cancelDeclaration(tx: Tx, id: string, version: number, reason: string, actor: string): Promise<boolean> {
  const r = await sql`
    UPDATE mod_nhan_su.pit_declarations SET status = 'cancelled', cancelled_reason = ${reason}, updated_by = ${actor}, updated_at = now(), row_version = row_version + 1
     WHERE id = ${id}::bigint AND status = 'submitted' AND row_version = ${version}`.execute(tx);
  return Number(r.numAffectedRows ?? 0) > 0;
}

/** Số thuế TNCN đã nộp (phiếu nộp 3335 còn hiệu lực) của các bảng có kỳ trong [from, to]. */
export async function pitPaid(tx: Tx, from: string, to: string): Promise<number> {
  return Number((await sql<{ s: string }>`
    SELECT COALESCE(SUM(amount), 0)::text AS s FROM mod_nhan_su.payroll_payments
     WHERE kind = 'pit' AND status = 'active' AND period BETWEEN ${from} AND ${to}`.execute(tx)).rows[0]!.s);
}

/** Quý của kỳ đã có tờ khai đã nộp — dùng để chặn bỏ ghi sổ bảng lương / đợt thưởng (NS_TK_DA_NOP). */
export async function submittedFor(tx: Tx, quarter: string): Promise<{ seq: number; submitted_date: string } | null> {
  return (await sql<{ seq: number; submitted_date: string }>`
    SELECT seq, submitted_date::text FROM mod_nhan_su.pit_declarations WHERE period = ${quarter} AND status = 'submitted'
     ORDER BY seq DESC LIMIT 1`.execute(tx)).rows[0] ?? null;
}

// [2026-12-18 08:22 AM khanhtd] PHASE-044 — G10 / NT-NS-007: lần mở khai bổ sung của quý (đóng góp)
export type OpeningRow = {
  id: string; period: string; declaration_id: string; reason: string; status: 'open' | 'filed' | 'closed'; filed_declaration_id: string | null;
  closed_reason: string | null; opened_by: string; opened_at: Date; closed_by: string | null; closed_at: Date | null; row_version: number;
};
const OPEN_COLS = sql`id::text, period, declaration_id::text, reason, status, filed_declaration_id::text, closed_reason, opened_by, opened_at, closed_by, closed_at, row_version`;

export const toOpening = (r: OpeningRow) => ({
  id: r.id, period: r.period, declarationId: r.declaration_id, reason: r.reason, status: r.status, filedDeclarationId: r.filed_declaration_id,
  closedReason: r.closed_reason, openedBy: r.opened_by, openedAt: new Date(r.opened_at).toISOString(), closedBy: r.closed_by,
  closedAt: r.closed_at ? new Date(r.closed_at).toISOString() : null, rowVersion: r.row_version,
});

/** Lần mở đang hiệu lực của quý. */
export async function openingFor(tx: Tx, period: string, lock = false): Promise<OpeningRow | null> {
  return (await sql<OpeningRow>`SELECT ${OPEN_COLS} FROM mod_nhan_su.pit_declaration_openings WHERE period = ${period} AND status = 'open'
    ${lock ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0] ?? null;
}

export async function listOpenings(tx: Tx, period: string): Promise<OpeningRow[]> {
  return (await sql<OpeningRow>`SELECT ${OPEN_COLS} FROM mod_nhan_su.pit_declaration_openings WHERE period = ${period} ORDER BY pit_declaration_openings.id DESC`.execute(tx)).rows;
}

export async function insertOpening(tx: Tx, tenantId: string, v: { period: string; declarationId: string; reason: string }, actor: string): Promise<void> {
  await sql`INSERT INTO mod_nhan_su.pit_declaration_openings (tenant_id, period, declaration_id, reason, opened_by)
    VALUES (${tenantId}, ${v.period}, ${v.declarationId}::bigint, ${v.reason}, ${actor})`.execute(tx);
}

/** Đóng lần mở: filed (kèm lần nộp bổ sung) hoặc closed (kèm lý do). */
export async function closeOpening(tx: Tx, id: string, v: { status: 'filed'; declarationId: string } | { status: 'closed'; reason: string }, actor: string): Promise<number> {
  const r = await sql`UPDATE mod_nhan_su.pit_declaration_openings SET status = ${v.status},
      filed_declaration_id = ${v.status === 'filed' ? v.declarationId : null}::bigint, closed_reason = ${v.status === 'closed' ? v.reason : null},
      closed_by = ${actor}, closed_at = now(), row_version = row_version + 1
    WHERE id = ${id}::bigint AND status = 'open'`.execute(tx);
  return Number(r.numAffectedRows ?? 0);
}

// [2026-12-18 08:38 PM khanhtd] PHASE-044 — G09 / NT-NS-015: chi nhánh → tỉnh (đơn vị BHXH), MST (danh mục chi nhánh), cơ quan thuế quản lý (đóng góp)
/** Mọi chi nhánh của sổ kèm tỉnh của đơn vị BHXH đang gắn (null khi chưa gắn) và cơ quan thuế quản lý khai ở đơn vị đó. */
export async function branchTaxInfo(tx: Tx): Promise<Map<string, BranchTaxInfo>> {
  const rows = (await sql<{ code: string; name: string; tax_code: string | null; province: string | null; tax_authority: string | null }>`
    SELECT b.code, b.name, b.tax_code, u.province, u.tax_authority
      FROM bizcity_read.branches b
      LEFT JOIN mod_nhan_su.insurance_unit_branches ub ON ub.branch_code = b.code
      LEFT JOIN mod_nhan_su.insurance_units u ON u.id = ub.unit_id
     ORDER BY b.code`.execute(tx)).rows;
  return new Map(rows.map((r) => [r.code, { code: r.code, name: r.name, taxCode: r.tax_code ?? '', province: r.province, taxAuthority: r.tax_authority ?? '' }]));
}
