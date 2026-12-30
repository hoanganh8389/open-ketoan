// [2026-12-26 03:22 PM Nguyễn Văn Thủy] PHAN-QUYEN — khai là phải dùng: mọi dòng gác trỏ lệnh có thật + mã đã khai; vị trí chỉ giữ mã chi tiết mở đúng báo cáo của mình (đóng góp)
/**
 * Kiểm bảng gác lệnh (route-guards.ts):
 * - mọi dòng gác trỏ đúng lệnh đã đăng ký và mã quyền đã khai ở tệp quyền;
 * - Kế toán quỹ (không giữ quyền gốc reports:read) mở được sổ quỹ / nhật ký thu chi / số dư tiền bằng mã chi tiết của màn,
 *   nhưng không mở được Bảng cân đối kế toán, sổ chi tiết tài khoản khác (331) hay nhật ký chung.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, nguoiViTri, VI_TRI, type TestCtx } from './helpers.js';
import { ROUTE_GUARDS } from '../src/modules/access/route-guards.js';
import { permissionDef } from '../src/modules/access/permissions.js';

let ctx: TestCtx;
let quy: TestCtx;
const KY = 'from=2026-01-01&to=2026-12-31';
const as = (url: string) => call(quy, 'GET', url);

beforeAll(async () => {
  ctx = await setupTenant();
  quy = await nguoiViTri(ctx, VI_TRI.keToanQuy);
});

describe('Bảng gác lệnh — khai là phải dùng', () => {
  it('mọi dòng gác trỏ lệnh có thật và mã quyền đã khai', () => {
    const sai = ROUTE_GUARDS.filter((g) => !ctx.app.hasRoute({ method: g.method, url: g.path }) || !permissionDef(g.permission))
      .map((g) => `${g.method} ${g.path} ${g.permission}`);
    expect(sai).toEqual([]);
  });

  it('Kế toán quỹ mở được báo cáo quỹ bằng mã chi tiết', async () => {
    for (const url of [
      `/api/v1/reports/account-ledger?account=111&kind=cash&${KY}`,
      `/api/v1/reports/account-ledger?account=112&kind=cash&${KY}`,
      `/api/v1/reports/cash-journal?direction=in&account=111&${KY}`,
      `/api/v1/reports/cash-journal?direction=out&account=111&${KY}`,
      `/api/v1/reports/cash-balances?accounts=111,112,113&${KY}`,
    ]) { const r = await as(url); expect(r.status, url + JSON.stringify(r.body).slice(0, 300)).not.toBe(403); }
  });

  it('Kế toán quỹ không mở được báo cáo ngoài phần việc', async () => {
    for (const url of [
      `/api/v1/reports/balance-sheet?${KY}`,
      `/api/v1/reports/account-ledger?account=331&kind=partner&${KY}`,
      `/api/v1/reports/journal?${KY}`,
    ]) expect((await as(url)).status, url).toBe(403);
  });
});
