// @bizcity-layer K kernel/ledger
// [2026-10-30 12:10 PM Johnny Chu - Chu Hoàng Anh] ADR-0007 — chuẩn hoá mã lỗi, quan sát, bộ giám sát, cài nhanh, kiến trúc, đóng góp.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/ledger/ledger.metrics.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * Số đo sổ cái cho Prometheus (docs/ops/OBSERVABILITY.md §3) — Kernel đăng ký vào bộ thu của Platform lúc lắp ráp (app.ts).
 * Đếm trên MỌI đơn vị, không nhãn tenant (R-OBS-4). Chạy tối đa một lần / 60 giây khi Prometheus đọc /metrics.
 */
import { sql } from 'kysely';
import { db, type Db } from '@bizcity/platform/db/client';
import { metrics } from '@bizcity/platform/core/metrics';
import { registerSystemScopeReason, withSystemScope } from '@bizcity/platform/core/security/system-scope';

// [2026-12-29 10:25 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — lý do riêng của app cho số đo gộp mọi đơn vị
const SO_DO_SO_CAI = registerSystemScopeReason('app:ketoan.ledger-metrics');
const STATUSES = ['posted', 'pending', 'error', 'cancelled'];

// [2026-12-28 10:30 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — đếm trên mọi đơn vị là chủ ý ⇒ mở phạm vi hệ thống tường minh; RLS lõi đóng khi thiếu đơn vị (0039) nên không mở là mọi số đo lặng lẽ về 0
export function collectLedgerMetrics(): Promise<void> {
  return withSystemScope(db, SO_DO_SO_CAI, demSoCai);
}
async function demSoCai(tx: Db): Promise<void> {
  const byStatus = await sql<{ status: string; n: number }>`SELECT status, count(*)::int AS n FROM accounting_events GROUP BY status`.execute(tx);
  const counts = new Map(byStatus.rows.map((r) => [r.status, r.n]));
  for (const s of new Set([...STATUSES, ...counts.keys()])) metrics.ledgerEvents.set({ status: s }, counts.get(s) ?? 0);
  const oldest = await sql<{ age: number | null }>`
    SELECT extract(epoch FROM now() - min(received_at))::float AS age FROM accounting_events WHERE status IN ('pending', 'error')`.execute(tx);
  metrics.ledgerOldestPending.set({}, Number(oldest.rows[0]?.age ?? 0));
  const entries = await sql<{ n: number }>`SELECT count(*)::int AS n FROM ledger_entries WHERE created_at > now() - interval '24 hours'`.execute(tx);
  metrics.ledgerEntries24h.set({}, entries.rows[0]?.n ?? 0);
}
