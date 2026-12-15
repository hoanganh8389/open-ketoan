// [2026-12-06 04:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-12a / 12b: sửa số dư đầu kỳ cũ là thao tác bảo trì (dry-run, người duyệt, chữ ký kế hoạch, audit); khởi động không ghi sổ
/**
 * Thiết kế: docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/S045-12-BAO-TRI-SO-DU-DAU-KY.md (§5 phép thử 1–6).
 * Phiếu "cũ" dựng bằng cách lập phiếu số dư thường rồi gắn lại balancingAccount trong payload (như so-du-dau-ky.test.ts).
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { closeDb, db } from '../src/db/client.js';
import { applyOpeningRepair, openingRepairCli, OpeningRepairError, planOpeningRepair } from '../src/phan-he/ke-toan/sua-so-du-cu.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tid: string;
let userId: string;
const noop = { info: () => {}, warn: () => {} };

beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${ctx.tenantCode}`.execute(db)).rows[0]!.id);
  userId = String((await sql<{ id: string }>`SELECT id FROM users WHERE tenant_id = ${tid} AND role = 'owner' ORDER BY id LIMIT 1`.execute(db)).rows[0]!.id);
});
afterAll(async () => {
  await closeDb();
});

let seq = 0;
/** Phiếu cũ: Dư Nợ 1111 mà phần lệch từng ghi Có 1111 (balancingAccount còn trong payload). */
async function legacyOpening(amount: number): Promise<string> {
  seq += 1;
  const code = `CN-BT${seq}`;
  await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh bảo trì ${seq}` });
  const r = await call(ctx, 'POST', '/api/v1/opening-balances', { branchCode: code, docDate: '2026-10-31', lines: [{ accountCode: '1111', debit: amount }] });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  await sql`UPDATE accounting_events SET payload = payload || '{"balancingAccount":"1111"}'::jsonb WHERE id = ${r.body.data.id}`.execute(db);
  return String(r.body.data.id);
}

const counts = async () => {
  const q = await sql<{ ev: number; le: number; au: number }>`SELECT
    (SELECT count(*)::int FROM accounting_events WHERE tenant_id = ${tid}) AS ev,
    (SELECT count(*)::int FROM ledger_entries WHERE tenant_id = ${tid}) AS le,
    (SELECT count(*)::int FROM audit_logs WHERE tenant_id = ${tid}) AS au`.execute(db);
  return q.rows[0]!;
};

describe('S045-12 · sửa số dư đầu kỳ cũ là thao tác bảo trì', () => {
  it('dry-run (mặc định): liệt kê đúng, không đổi sự việc, sổ cái, nhật ký', async () => {
    const id = await legacyOpening(300_000);
    const before = await counts();
    const lines: string[] = [];
    const code = await openingRepairCli(['opening-repair', '--tenant', tid], (m) => lines.push(m), (m) => lines.push(m));
    expect(code).toBe(0);
    expect(lines.join('\n')).toContain('DRY-RUN');
    const plan = await planOpeningRepair(tid);
    expect(plan.items.map((i) => i.eventId)).toContain(id);
    expect(plan.items.find((i) => i.eventId === id)).toMatchObject({ debitCents: 30_000_000, creditCents: 0, diffCents: 30_000_000, balancingAccount: '1111' });
    expect(lines.join('\n')).toContain(plan.digest);
    expect(await counts()).toEqual(before);
  });

  it('chữ ký kế hoạch đổi khi thêm phiếu; cùng dữ liệu thì cùng chữ ký', async () => {
    const a = await planOpeningRepair(tid);
    expect((await planOpeningRepair(tid)).digest).toBe(a.digest);
    await legacyOpening(70_000);
    expect((await planOpeningRepair(tid)).digest).not.toBe(a.digest);
  });

  it('apply bị từ chối khi thiếu lý do, thiếu đơn vị, sai người duyệt, kế hoạch đã đổi — và không ghi gì', async () => {
    const plan = await planOpeningRepair(tid);
    const before = await counts();
    const ok = { tenantId: tid, approvedBy: userId, reason: 'kiểm thử', planDigest: plan.digest };
    const code = async (o: Parameters<typeof applyOpeningRepair>[1]) => {
      try { await applyOpeningRepair(noop, o); return 'OK'; } catch (e) { return e instanceof OpeningRepairError ? e.code : `LỖI ${(e as Error).message}`; }
    };
    expect(await code({ ...ok, reason: '  ' })).toBe('REASON_REQUIRED');
    expect(await code({ ...ok, tenantId: '' })).toBe('TENANT_REQUIRED');
    expect(await code({ ...ok, approvedBy: '999999999' })).toBe('APPROVER_INVALID');
    expect(await code({ ...ok, planDigest: 'khong-phai-chu-ky' })).toBe('PLAN_CHANGED');
    await sql`UPDATE users SET role = 'viewer' WHERE id = ${userId}`.execute(db);
    try { expect(await code(ok)).toBe('APPROVER_INVALID'); } finally { await sql`UPDATE users SET role = 'owner' WHERE id = ${userId}`.execute(db); }
    expect(await counts()).toEqual(before);
  });

  it('apply đúng: sửa mọi phiếu, ghi một dòng nhật ký cấp lô, chạy lại không còn gì để sửa', async () => {
    const plan = await planOpeningRepair(tid);
    expect(plan.items.length).toBeGreaterThanOrEqual(2);
    const before = await counts();
    const r = await applyOpeningRepair(noop, { tenantId: tid, approvedBy: userId, reason: 'kiểm thử bảo trì', planDigest: plan.digest });
    expect(r.failed, JSON.stringify(r.failed)).toEqual([]);
    expect(r.fixed).toHaveLength(plan.items.length);
    const after = await counts();
    expect(after.au).toBeGreaterThan(before.au);
    const audit = await sql<{ actor: string; after: any }>`SELECT actor, after_data AS after FROM audit_logs WHERE tenant_id = ${tid} AND action = 'maintenance.opening_repair' ORDER BY id DESC LIMIT 1`.execute(db);
    expect(audit.rows[0]?.actor).toBe(`user:${userId}`);
    expect(audit.rows[0]?.after).toMatchObject({ reason: 'kiểm thử bảo trì', planDigest: plan.digest, planned: plan.items.length, fixed: plan.items.length, failed: 0 });
    const left = await planOpeningRepair(tid);
    expect(left.items).toHaveLength(0);
    await expect(applyOpeningRepair(noop, { tenantId: tid, approvedBy: userId, reason: 'lần hai', planDigest: left.digest })).rejects.toMatchObject({ code: 'PLAN_EMPTY' });
    const tb = await call(ctx, 'GET', '/api/v1/reports/trial-balance?from=2026-11-01&to=2026-11-30');
    expect(tb.status).toBe(200);
  });

  it('khởi động không còn gọi sửa số dư đầu kỳ (không ghi sổ khi start)', () => {
    const main = readFileSync(new URL('../src/main-uar.ts', import.meta.url), 'utf8');
    const code = main.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    expect(code).not.toMatch(/sua-so-du|suaSoDuDauKyCu|applyOpeningRepair/);
  });
});
