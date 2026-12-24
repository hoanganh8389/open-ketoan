// [2026-12-21 12:10 PM Johnny Chu - Chu Hoàng Anh] ERP-10000 lát B — UAT49: cùng docKey + cùng version mà NỘI DUNG khác. Test mong muốn, tách khỏi ca ghi hiện trạng ở bl-19.
/**
 * Hiện trạng (packages/kernel document.service.ts, nhánh `existing.version === doc.version`): trả `unchanged` mà KHÔNG so nội dung, nên bên gửi tưởng
 * bản mới đã vào sổ. Ca `[lỗ còn]` trong bl-19 khẳng định chính hiện trạng đó (xanh khi lỗi còn) — nó KHÔNG bảo vệ.
 *
 * Phân loại ở đây:
 *  - `it`        đối chứng: hành vi đúng đã có và phải giữ (gửi lại y hệt; version mới được nhận; đơn vị khác không dính nhau).
 *  - `it.fails`  ca MONG MUỐN, đỏ đúng nguyên nhân hôm nay. Chờ quyết định hợp đồng của Kernel (lane 1): mã lỗi + phong bì khi nội dung khác.
 *                Khi Kernel sửa: đổi `it.fails` → `it` ở CÙNG PR. Đừng đổi mã/ngữ nghĩa ở đây trước đó.
 * Chưa chốt (hỏi chủ lane 1): so theo gì (băm nội dung chuẩn hoá hay từng trường có nghĩa); chứng từ lịch sử chưa có dấu nội dung xử lý ra sao.
 * Tiền lệ cùng họ nhưng KHÁC cơ chế (không gắn ID): L-42, L-82 — đều ở tầng khoá `Idempotency-Key` của action, không phải docKey + version của cửa nạp.
 * Dữ liệu giả lập.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let a: TestCtx;
let b: TestCtx;
const ok = <T = any>(r: { status: number; body: any }): T => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data as T; };

async function boot(): Promise<TestCtx> {
  const c = await setupTenant();
  for (const code of ['K1', 'S1']) ok(await call(c, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}` }));
  for (const [w, br] of [['K1-1', 'K1'], ['S1-1', 'S1']]) ok(await call(c, 'POST', '/api/v1/warehouses', { code: w, branchCode: br, name: w, isDefault: true }));
  return c;
}
const leg = (c: TestCtx, key: string, qty: number, version?: number) => call(c, 'POST', '/api/v1/documents', {
  docType: 'transfer', leg: 'out', docKey: key, docNo: key, docDate: '2026-10-15', branchCode: 'K1', toBranchCode: 'S1', status: 'received', ...(version ? { version } : {}),
  lines: [{ lineKey: 'l1', sku: 'SUA', qty, amount: 0 }], totals: { total: 0 },
});
const outQty = async (c: TestCtx, key: string) =>
  ok<{ rows: any[] }>(await call(c, 'GET', '/api/v1/reports/stock-transfers?from=2026-10-15&to=2026-10-15')).rows.filter((x) => x.docNo === key).map((x) => x.outQty);

beforeAll(async () => { a = await boot(); b = await boot(); }, 300_000);
afterAll(async () => { await Promise.all([a?.app.close(), b?.app.close()]); });

describe('UAT49 — cùng mã chứng từ, cùng phiên bản: so nội dung', () => {
  it('đối chứng: gửi lại Y HỆT ⇒ nhận, không ghi hai lần', async () => {
    ok(await leg(a, 'U49-SAME', 5));
    expect((await leg(a, 'U49-SAME', 5)).status).toBeLessThan(300);
    expect(await outQty(a, 'U49-SAME')).toEqual([5]);
  });

  it('đối chứng: cùng mã, version CAO HƠN, nội dung khác ⇒ được nhận (đường sửa hợp lệ không bị chặn nhầm)', async () => {
    ok(await leg(a, 'U49-V2', 5));
    const r = await leg(a, 'U49-V2', 7, 2);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    expect(r.body.data.status).not.toBe('unchanged');
  });

  it('đối chứng: đơn vị khác dùng cùng mã + cùng version + nội dung khác ⇒ độc lập, không dính nhau', async () => {
    ok(await leg(a, 'U49-TENANT', 5));
    const r = await leg(b, 'U49-TENANT', 9);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBeLessThan(300);
    expect(r.body.data.status).not.toBe('unchanged');
    expect(await outQty(a, 'U49-TENANT')).toEqual([5]);
    expect(await outQty(b, 'U49-TENANT')).toEqual([9]);
  });

  // [2026-12-24 02:23 PM Johnny Chu - Chu Hoàng Anh] L-233 — Kernel đã sửa theo BIZCITY-DOCUMENT-v1 §7.3 (409 VERSION_CONTENT_MISMATCH): ba ca mong muốn đổi it.fails → it cùng PR; tính chất tổng quát ở l233-tinh-chat-cung-ma-cung-phien-ban.test.ts
  // ---- ca mong muốn (trước L-233 đỏ: cửa nạp trả `unchanged`, HTTP 2xx). ----
  it('MONG MUỐN: cùng mã + cùng version + nội dung KHÁC ⇒ xung đột có lý do (HTTP ≥ 400), không báo unchanged', async () => {
    ok(await leg(a, 'U49-DIFF', 5));
    const r = await leg(a, 'U49-DIFF', 7);
    expect(r.status, 'phải từ chối: nội dung khác với bản đã có ở cùng phiên bản').toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(r.body)).toMatch(/conflict|xung đột|khác nội dung|version/i);
  });

  it('MONG MUỐN: sau lần gửi nội dung khác bị từ chối, số lượng trong sổ vẫn là bản đầu (5), không đổi, không ghi thêm hàng', async () => {
    ok(await leg(a, 'U49-KEEP', 5));
    const r = await leg(a, 'U49-KEEP', 7);
    expect(r.status).toBeGreaterThanOrEqual(400); // đỏ ở đây hôm nay: kernel trả 2xx unchanged
    expect(await outQty(a, 'U49-KEEP')).toEqual([5]);
  });

  it('MONG MUỐN: hai lần gửi ĐỒNG THỜI cùng mã + version, nội dung khác nhau ⇒ đúng một lần thắng, lần kia xung đột', async () => {
    const [x, y] = await Promise.all([leg(a, 'U49-RACE', 5), leg(a, 'U49-RACE', 8)]);
    const codes = [x.status, y.status].sort((p, q) => p - q);
    expect(codes[0]).toBeLessThan(300);
    expect(codes[1]).toBeGreaterThanOrEqual(400);
    expect((await outQty(a, 'U49-RACE')).length).toBe(1);
  });
});
