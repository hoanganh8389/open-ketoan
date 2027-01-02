// [2027-01-02 02:18 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — tiền kiểm báo đúng lý do cửa nạp sẽ từ chối (R-INTAKE-4); cần lời gọi ở preflight.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthContext } from '@bizcity/platform/core/auth';
import { preflight } from '@ketoan/kernel/modules/intake/preflight';
import { registerHeldSourceWindows, type SourceWindow } from '@ketoan/kernel/modules/store-day/sources';
import { db } from '../src/db/client.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';

let c: TestCtx; let auth: AuthContext; let cua: SourceWindow[] | null = null;
const don = (o: Record<string, unknown> = {}) => saleDoc({ sourceSystem: 'cake', docKey: 'cake.order:TK1', docNo: 'COTK1', docDate: '2026-10-05', ...o });
const thay = async (doc: unknown) => (await db.transaction().execute((trx) => preflight(trx as never, auth, doc as never, {}))).findings
  .filter((f) => f.code === 'IN-BIZ-003').map((f) => [f.path, JSON.stringify(f)] as const);

beforeAll(async () => {
  c = await setupTenant();
  const tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', c.tenantCode).executeTakeFirstOrThrow()).id;
  auth = { tenantId, actor: 'system:test', actorName: 'Thử tiền kiểm', kind: 'user', role: 'owner', permissions: new Set(['documents:write', 'documents:read']) } as AuthContext;
  registerHeldSourceWindows('cake', async () => cua);
});
afterAll(async () => { registerHeldSourceWindows('cake', undefined); await c.app.close(); });

describe('NGUON-CRM tiền kiểm', () => {
  it('chưa bật, sai chi nhánh, ngoài ngày, sai tiền tố: báo đúng trường; cửa nạp cũng từ chối', async () => {
    const ca: [SourceWindow[] | null, Record<string, unknown>, string, string, number][] = [
      [null, {}, 'sourceSystem', 'RETAIL_SOURCE_NOT_ACTIVE: off', 409],
      [[{ branchCode: 'CN99', from: '2026-10-01', until: null }], {}, 'branchCode', 'RETAIL_SOURCE_NOT_ACTIVE: branch', 409],
      [[{ branchCode: 'CN01', from: '2026-11-01', until: null }], {}, 'docDate', 'RETAIL_SOURCE_NOT_ACTIVE: before', 409],
      [null, { docKey: 'cake.quote:1' }, 'docKey', 'cake.order:', 400],
    ];
    for (const [w, o, truong, chu, http] of ca) {
      cua = w;
      const f = await thay(don(o));
      expect(f.map((x) => x[0])).toEqual([truong]);
      expect(f[0]![1]).toContain(chu);
      expect((await call(c, 'POST', '/api/v1/documents', don(o))).status).toBe(http);
    }
  });
  it('đang bật, và chứng từ của nguồn khác: không báo gì thêm', async () => {
    cua = [{ branchCode: 'CN01', from: '2026-10-01', until: null }];
    expect(await thay(don())).toEqual([]);
    cua = null;
    expect(await thay(saleDoc({ docKey: 'pos:CN01:TK2', docNo: 'TK2' }))).toEqual([]);
  });
});
