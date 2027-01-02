// @bizcity-layer K kernel/store-day
// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — bản ghi ngày Store Day (đọc / ghi theo khuôn DayRecord của mô hình BL-30) và mốc dữ liệu
/**
 * Kernel chỉ cất bản ghi ngày; LUẬT đóng / mở lại là mô hình thuần BL-30 ở app (apps/api/src/phan-he/ke-toan/dong-ngay/store-day.ts).
 * Lịch sử lần kiểm và quyết định chỉ thêm, không ghi đè (L1-C23, L1-C24).
 */
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import type { Db } from '@bizcity/platform/db/client';
import { storeDayScopeOf, type DayRow } from './gate.js';
import { prefixesOfDayPart } from './sources.js'; // [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — phần ngày

export interface DayRecordRow {
  id: string; branchId: string; businessDate: string;
  state: DayRow['trang_thai']; rev: number; needsReevaluation: boolean;
  checks: { no: number; cause: string; at?: string; docNo?: string }[];
  decisions: Record<string, unknown>[];
}

// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — dayPart '' = ngày của quầy như cũ
export async function readDay(trx: Db, tenantId: string, branchId: string, date: string, dayPart = ''): Promise<DayRecordRow | null> {
  const r = (await sql<{ id: string; trang_thai: DayRow['trang_thai']; rev: number; can_kiem_lai: boolean; lan_kiem: DayRecordRow['checks']; quyet_dinh: DayRecordRow['decisions'] }>`
    SELECT id::text AS id, trang_thai, rev, can_kiem_lai, lan_kiem, quyet_dinh FROM store_days
     WHERE tenant_id = ${tenantId} AND branch_id = ${branchId} AND business_date = ${date} AND phan_ngay = ${dayPart}`.execute(trx)).rows[0];
  return r ? { id: r.id, branchId, businessDate: date, state: r.trang_thai, rev: r.rev, needsReevaluation: r.can_kiem_lai, checks: r.lan_kiem, decisions: r.quyet_dinh } : null;
}

/** Ghi bản ghi sau khi mô hình chuyển trạng thái. Gọi trong cùng giao dịch đã `lockDay` và so `expectedRev`. */
export async function saveDay(trx: Db, dayId: string, rec: { state: DayRow['trang_thai']; rev: number; needsReevaluation: boolean; checks: unknown[]; decisions: unknown[] }): Promise<void> {
  await sql`UPDATE store_days SET trang_thai = ${rec.state}, rev = ${rec.rev}, can_kiem_lai = ${rec.needsReevaluation},
              lan_kiem = ${JSON.stringify(rec.checks)}::jsonb, quyet_dinh = ${JSON.stringify(rec.decisions)}::jsonb, updated_at = now()
            WHERE id = ${dayId}`.execute(trx);
}

// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — tiền tố chứng từ của một phần ngày
/** '' = phạm vi quầy do app đăng ký (như cũ); khác '' = tiền tố của nguồn giữ phần ngày đó, không hỏi cấu hình. */
export async function dayPrefixes(trx: Db, tenantId: string, dayPart = ''): Promise<string[]> {
  return dayPart ? prefixesOfDayPart(dayPart) : (await storeDayScopeOf(trx, tenantId))?.prefixes ?? [];
}

/**
 * Mốc dữ liệu của ngày: băm (mã, phiên bản, trạng thái sổ) của mọi chứng từ trong phạm vi. Đổi một bill, thêm một bill ⇒ mốc đổi ⇒ ký với
 * mốc cũ bị từ chối EVIDENCE_STALE (U30-11). `extra` = mốc của nguồn ngoài (cổng nguồn của app).
 */
// [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — mốc của một phần ngày chỉ gồm chứng từ của phần đó
export async function dayWatermark(trx: Db, tenantId: string, branchId: string, date: string, extra = '', dayPart = ''): Promise<string> {
  const prefixes = await dayPrefixes(trx, tenantId, dayPart);
  const rows = prefixes.length
    ? (await sql<{ k: string }>`SELECT doc_key || '@' || version || ':' || status AS k FROM accounting_events
        WHERE tenant_id = ${tenantId} AND branch_id = ${branchId} AND doc_date = ${date}
          AND (${sql.join(prefixes.map((p) => sql`doc_key LIKE ${`${p.replace(/[\\%_]/g, (m) => `\\${m}`)}%`}`), sql` OR `)}) ORDER BY doc_key`.execute(trx)).rows
    : [];
  return 'w1:' + createHash('sha256').update(JSON.stringify([rows.map((r) => r.k), extra])).digest('hex').slice(0, 24);
}
