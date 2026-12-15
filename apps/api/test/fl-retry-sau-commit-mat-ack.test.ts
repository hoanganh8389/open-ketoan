// [2026-12-06 05:10 PM Johnny Chu - Chu Hoàng Anh] FL-04 — test tổng hợp retry sau commit mất ACK, oracle trên sổ cái (Failure Ledger, FL-AT14); chỉ thêm test, không đổi hành vi
/**
 * FL-AT14 (Failure Ledger, PHASE-003 của bizcity-platform) — retry sau commit mất ACK. KỊCH BẢN TỔNG HỢP: không khẳng định sự cố production,
 * không dùng dữ liệu khách. Máy bán gửi đơn, máy chủ đã ghi sổ nhưng phản hồi mất ⇒ máy bán gửi lại (cùng khoá, hoặc sinh khoá mới), có khi nhiều lượt cùng lúc.
 *
 * ORACLE ĐỘC LẬP: kết quả của mọi lượt retry phải BẰNG kết quả của MỘT lần chạy bình thường một đơn tương đương (đối chứng chạy tuần tự, một lần),
 * đo trên SỔ CÁI (số bút toán, phát sinh Nợ / Có từng tài khoản), không đo bằng số cứng và không chỉ đo số chứng từ:
 *   - không nhân doanh thu / thuế / giá vốn / tiền thu; sổ luôn cân Nợ = Có;
 *   - cùng khoá, khác nội dung ⇒ từ chối (IDEMPOTENCY_CONFLICT), sổ không đổi;
 *   - không UPDATE / DELETE sổ để "sửa" — chỉ đọc.
 * Phần còn thiếu của các test sẵn có: actions.test.ts (song song, bảng yêu cầu thanh toán — chưa chạm sổ) và nt-bh-004 (lệch chuẩn 1c — đếm chứng từ, chưa so phát sinh sổ).
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { appForTest, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds']; // khớp nt-bh-077 (nt-bh-004 thiếu branch_prices)

const ID = (n: number) => `0193a1b2-0000-7000-8000-0000000fa${String(n).padStart(3, '0')}`;
const order = (id: string, over: Record<string, unknown> = {}) => ({
  id, branchCode: 'CN01', businessDate: '2026-11-09', shiftId: 'ngay-2026-11-09', exportReasonCode: 'XBA', customer: { retail: true },
  lines: [{ lineId: 'l1', productId: 'SUA400', sku: 'SUA400', unitName: 'Hộp', unitQty: 1, clientUnitPrice: 324_000 }],
  promotionSelections: [], payment: { mode: 'cash', cashGiven: 500_000 }, clientTotal: 324_000, coreVersion: '0.1.0', promotionsVersion: '', ...over,
});

type Snap = { entries: number; events: number; reversals: number; byAccount: Record<string, [number, number]>; debit: number; credit: number };

describe.skipIf(!HAS)('FL-AT14 (tổng hợp) — retry sau commit mất ACK: sổ cái chỉ có đúng một kết quả', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const post = (payload: unknown, key: string) =>
    app.inject({ method: 'POST', url: `${M}/orders`, payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': key } });

  /** Ảnh chụp sổ của đơn vị (chỉ đọc): số sự việc, bút toán, đảo, và phát sinh Nợ / Có từng tài khoản. */
  const snap = async (): Promise<Snap> => {
    const lines = (await sql<{ account: string; d: string; c: string }>`
      SELECT l.account_code AS account, SUM(l.debit) AS d, SUM(l.credit) AS c
        FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id JOIN ledger_lines l ON l.entry_id = e.id
       WHERE a.tenant_id = ${tenantId} AND e.status = 'posted' GROUP BY l.account_code ORDER BY l.account_code`.execute(db)).rows;
    const cnt = (await sql<{ events: string; entries: string; rev: string }>`
      SELECT (SELECT count(*) FROM accounting_events WHERE tenant_id = ${tenantId}) AS events,
             count(e.*) AS entries, count(e.*) FILTER (WHERE e.is_reversal) AS rev
        FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id WHERE a.tenant_id = ${tenantId}`.execute(db)).rows[0]!;
    const byAccount = Object.fromEntries(lines.map((r) => [r.account, [Number(r.d), Number(r.c)] as [number, number]]));
    const sum = (i: 0 | 1) => Object.values(byAccount).reduce((s, v) => s + v[i], 0);
    return { entries: Number(cnt.entries), events: Number(cnt.events), reversals: Number(cnt.rev), byAccount, debit: sum(0), credit: sum(1) };
  };
  /** Phần sổ tăng thêm giữa hai ảnh chụp. */
  const delta = (a: Snap, b: Snap) => {
    const acc: Record<string, [number, number]> = {};
    for (const key of new Set([...Object.keys(a.byAccount), ...Object.keys(b.byAccount)])) {
      const d = (b.byAccount[key]?.[0] ?? 0) - (a.byAccount[key]?.[0] ?? 0); const c = (b.byAccount[key]?.[1] ?? 0) - (a.byAccount[key]?.[1] ?? 0);
      if (d || c) acc[key] = [d, c];
    }
    return { events: b.events - a.events, entries: b.entries - a.entries, reversals: b.reversals - a.reversals, byAccount: acc };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:fl-at14', trx as never); });
    // [2026-12-10 05:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4c-3: dựng app theo đường chạy của lượt test (đường cũ / UAR), không gọi buildApp thẳng
    app = await appForTest();
    const hdr = (n: string) => ({ authorization: `Bearer ${ctx.token}`, 'idempotency-key': `fl-at14-${n}-${Date.now()}` });
    const put = await app.inject({ method: 'PUT', url: '/api/v1/products', headers: hdr('sp'),
      payload: { products: [{ sku: 'SUA400', name: 'Sữa bột 400g', unit: 'Hộp', taxOutCode: 'R08' }] } });
    expect(put.statusCode, put.body).toBeLessThan(300);
    const tax = await app.inject({ method: 'PUT', url: '/api/v1/products/SUA400', headers: hdr('thue'), payload: { taxOutCode: 'R08' } });
    expect(tax.statusCode, tax.body).toBe(200);
    await nhapTon(ctx, 'CN01', [['SUA400', 1000, 'Hộp']]);
    await khaiGia(tenantId, [['SUA400', 'Hộp', 324_000]]);
  });
  afterAll(async () => { await app?.close(); await ctx?.app.close(); });

  // Đối chứng: MỘT lần chạy bình thường, tuần tự. Mọi kịch bản retry phải ra đúng phần sổ này.
  let control: ReturnType<typeof delta>;
  it('đối chứng: một đơn chạy bình thường ghi đúng một sự việc, sổ cân Nợ = Có, có doanh thu và tiền thu', async () => {
    const before = await snap();
    const r = await post(order(ID(1)), `fl-at14-doi-chung-${++k}`);
    expect(r.statusCode, r.body).toBe(201);
    const after = await snap();
    control = delta(before, after);
    expect(control.events).toBe(1);
    expect(control.entries).toBeGreaterThanOrEqual(1);
    expect(control.reversals).toBe(0);
    expect(after.debit).toBeCloseTo(after.credit, 2);
    expect(Object.keys(control.byAccount).length, JSON.stringify(control.byAccount)).toBeGreaterThanOrEqual(3);
  });

  it('5 lượt retry ĐỒNG THỜI, cùng khoá, cùng đơn ⇒ mọi lượt cùng một kết quả; sổ tăng đúng bằng đối chứng (không nhân doanh thu / thuế / tiền)', async () => {
    const before = await snap();
    const key = `fl-at14-dong-thoi-${++k}`;
    const rs = await Promise.all(Array.from({ length: 5 }, () => post(order(ID(2)), key)));
    expect(rs.map((r) => r.statusCode), rs.map((r) => r.body).join(' | ')).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(rs.map((r) => r.json().data.order.code)).size, 'cùng một mã phiếu').toBe(1);
    const after = await snap();
    expect(delta(before, after)).toEqual(control);
    expect(after.debit).toBeCloseTo(after.credit, 2);
  });

  it('mất ACK: lần đầu đã ghi sổ, máy bán gửi lại 3 lần tuần tự cùng khoá ⇒ cùng phản hồi, sổ KHÔNG đổi thêm', async () => {
    const key = `fl-at14-mat-ack-${++k}`;
    const first = await post(order(ID(3)), key);
    expect(first.statusCode, first.body).toBe(201);
    const afterFirst = await snap();
    for (let i = 0; i < 3; i++) {
      const again = await post(order(ID(3)), key);
      expect(again.statusCode, again.body).toBe(201);
      expect(again.json().data.order.code).toBe(first.json().data.order.code);
    }
    expect(delta(afterFirst, await snap())).toEqual({ events: 0, entries: 0, reversals: 0, byAccount: {} });
  });

  it('mất ACK + máy bán sinh KHOÁ MỚI nhưng cùng đơn (cùng id) ⇒ trả đơn cũ, sổ KHÔNG đổi thêm', async () => {
    const first = await post(order(ID(4)), `fl-at14-khoa-a-${++k}`);
    expect(first.statusCode, first.body).toBe(201);
    const afterFirst = await snap();
    const again = await post(order(ID(4)), `fl-at14-khoa-b-${++k}`);
    expect(again.statusCode, again.body).toBe(201);
    expect(again.json().data.order.code).toBe(first.json().data.order.code);
    expect(delta(afterFirst, await snap())).toEqual({ events: 0, entries: 0, reversals: 0, byAccount: {} });
  });

  it('cùng khoá nhưng KHÁC nội dung ⇒ bị từ chối (409 IDEMPOTENCY_CONFLICT), sổ KHÔNG đổi', async () => {
    const key = `fl-at14-khac-noi-dung-${++k}`;
    expect((await post(order(ID(5)), key)).statusCode).toBe(201);
    const afterFirst = await snap();
    const other = await post(order(ID(5), { clientTotal: 648_000, lines: [{ lineId: 'l1', productId: 'SUA400', sku: 'SUA400', unitName: 'Hộp', unitQty: 2, clientUnitPrice: 324_000 }] }), key);
    expect(other.statusCode, other.body).toBe(409);
    expect(other.json().error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(delta(afterFirst, await snap())).toEqual({ events: 0, entries: 0, reversals: 0, byAccount: {} });
  });
});
