// [2027-01-02 04:00 PM Nguyễn Văn Thủy] CK-2DAU — test phiếu chuyển kho kiêm xuất / kiêm nhập: duyệt nhận cộng đủ số phiếu, thực nhận ghi chú, phiếu chuyển bù một lần (đóng góp)
/**
 * Chuyển TK → SH 8 lon (L1 5 + L2 3).
 *   Duyệt nhận, thực nhận 6 → SH nhập ĐỦ 8, phiếu received, dòng ghi actualQty 6; gợi ý bù thiếu 2.
 *   Lập phiếu bù → phiếu nháp SH → TK 2 (lô xuất sau cùng trả trước: L2), nối hai chiều; lập lần hai → chặn.
 *   Phiếu khác nhận thừa (thực nhận 10 / 8) → phiếu bù TK → SH 2, dòng `<dòng>+1`.
 *   Sổ thuế: cùng / khác MST.
 * Hàng đang chuyển quá hạn (TRANSFER_IN_TRANSIT_STALE): đã duyệt xuất, chưa duyệt nhận quá N ngày → cảnh báo; duyệt nhận xong → hết.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { INVENTORY_DIAGNOSTICS } from '@ketoan/kernel/modules/inventory/inventory.diagnostics';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId = '';
const ok = <T>(r: { status: number; body: unknown }) => { expect([200, 201], JSON.stringify(r.body)).toContain(r.status); return (r.body as { data: T }).data; };
const lots = async (branch: string) => Object.fromEntries((await sql<{ lot_no: string; q: string }>`
  SELECT l.lot_no, sum(m.qty)::text AS q FROM inventory_lot_moves m JOIN item_lots l ON l.id = m.lot_id JOIN branches b ON b.id = m.branch_id
   WHERE m.tenant_id = ${tenantId} AND b.code = ${branch} AND m.sku = 'BU-SUA' GROUP BY l.lot_no HAVING sum(m.qty) <> 0`.execute(db)).rows.map((r) => [r.lot_no, Number(r.q)]));
type Line = { lineKey: string; sku: string; qty: number; lotNo?: string; actualQty?: number };
type GoiY = { thieu: { sku: string; qty: number }[]; thua: { sku: string; qty: number }[]; daLap: { id: string; docNo: string; kind: string }[]; dung: boolean };
type Doc = { id: string; docNo: string; status: string; fromBranchCode: string; toBranchCode: string; lines: Line[]; returns: { id: string; docNo: string }[]; returnOf?: { id: string }; goiYBu: GoiY };

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  for (const b of [{ code: 'TK', name: 'Kho tổng' }, { code: 'SH', name: 'Cửa hàng' }]) await call(ctx, 'POST', '/api/v1/branches', b);
  for (const w of [{ code: 'TK-1', branchCode: 'TK', name: 'Kho hàng', isDefault: true }, { code: 'SH-1', branchCode: 'SH', name: 'Kho cửa hàng', isDefault: true }]) ok(await call(ctx, 'POST', '/api/v1/warehouses', w));
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NM-BU1', branchCode: 'TK', docNo: 'NM-BU1', docDate: '2026-10-01', partner: { code: 'NCC-BU', name: 'NCC' },
    lines: [
      { lineKey: 'l1', sku: 'BU-SUA', name: 'Sữa bù', unit: 'Lon', qty: 5, lotNo: 'L1', expDate: '2027-03-01', amountBeforeTax: 500000, taxCode: 'V08', taxAmount: 0 },
      { lineKey: 'l2', sku: 'BU-SUA', name: 'Sữa bù', unit: 'Lon', qty: 13, lotNo: 'L2', expDate: '2027-06-01', amountBeforeTax: 1300000, taxCode: 'V08', taxAmount: 0 },
    ],
    totals: { beforeTax: 1800000, tax: 0, total: 1800000 },
  }));
});
afterAll(async () => { await ctx.app.close(); });

describe('CK-2DAU — duyệt nhận đủ số phiếu, phiếu chuyển bù theo thực nhận', () => {
  let goc: Doc;
  it('thực nhận 6/8: tồn SH cộng đủ 8, phiếu đã nhận, thực nhận giữ làm ghi chú, gợi ý bù thiếu 2', async () => {
    goc = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-05', fromBranchCode: 'TK', toBranchCode: 'SH', lines: [{ lineKey: 'a', sku: 'BU-SUA', name: 'Sữa bù', unit: 'Lon', qty: 8 }] }));
    goc = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/receive`, { receivedDate: '2026-10-06', lines: [{ lineKey: 'a', receivedQty: 6 }], note: 'Thiếu 2' }));
    expect(goc.status).toBe('received');
    expect(goc.lines[0]).toMatchObject({ qty: 8, receivedQty: 8, actualQty: 6 });
    expect(await lots('SH')).toEqual({ L1: 5, L2: 3 });
    expect(goc.goiYBu).toMatchObject({ thieu: [{ sku: 'BU-SUA', qty: 2 }], thua: [], daLap: [], dung: true });
  });

  it('lập phiếu bù: phiếu nháp SH → TK 2 (lô xuất sau cùng trả trước), nối hai chiều; lập lần hai bị chặn', async () => {
    const g = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/goi-y-bu`, {}));
    expect(g.goiYBu.dung).toBe(false);
    expect(g.goiYBu.daLap).toHaveLength(1);
    expect(g.returns.map((x) => x.id)).toEqual([g.goiYBu.daLap[0]!.id]);
    const bu = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${g.goiYBu.daLap[0]!.id}`));
    expect(bu).toMatchObject({ status: 'draft', fromBranchCode: 'SH', toBranchCode: 'TK', returnOf: { id: goc.id } });
    expect(bu.lines.map((l) => [l.qty, l.lotNo])).toEqual([[2, 'L2']]);
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/goi-y-bu`, {})).status).toBe(409);
  });

  it('thực nhận 10/8: phiếu bù TK → SH 2 (dòng "+1"), không tính là phiếu trả', async () => {
    let d = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-07', fromBranchCode: 'TK', toBranchCode: 'SH', lines: [{ lineKey: 'b', sku: 'BU-SUA', name: 'Sữa bù', unit: 'Lon', qty: 8 }] }));
    d = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/receive`, { receivedDate: '2026-10-07', lines: [{ lineKey: 'b', receivedQty: 10 }] }));
    expect(d.goiYBu).toMatchObject({ thieu: [], thua: [{ qty: 2 }], dung: true });
    d = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/goi-y-bu`, {}));
    const bu = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${d.goiYBu.daLap[0]!.id}`));
    expect(bu).toMatchObject({ status: 'draft', fromBranchCode: 'TK', toBranchCode: 'SH', returnOf: { id: d.id } });
    expect(bu.lines.map((l) => [l.lineKey, l.qty])).toEqual([['b+1', 2]]);
  });

  it('thực nhận khớp: không gợi ý, gọi lập bù bị chặn', async () => {
    let d = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-08', fromBranchCode: 'TK', toBranchCode: 'SH', lines: [{ lineKey: 'c', sku: 'BU-SUA', name: 'Sữa bù', unit: 'Lon', qty: 1 }] }));
    d = ok<Doc>(await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/receive`, { receivedDate: '2026-10-08' }));
    expect(d.goiYBu.dung).toBe(false);
    expect((await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/goi-y-bu`, {})).status).toBe(409);
  });

  it('TRANSFER_IN_TRANSIT_STALE: duyệt xuất chưa duyệt nhận quá N ngày → cảnh báo; chưa quá hạn hoặc đã nhận → không', async () => {
    const check = INVENTORY_DIAGNOSTICS.find((c) => c.code === 'TRANSFER_IN_TRANSIT_STALE')!;
    expect(check).toMatchObject({ layer: 'L3', level: 'warn', closeRef: 'PC-008' });
    const d = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-10', fromBranchCode: 'TK', toBranchCode: 'SH', lines: [{ lineKey: 'f', sku: 'BU-SUA', name: 'Sữa bù', unit: 'Lon', qty: 1 }] }));
    const run = (to: string) => db.transaction().execute((trx) => check.run(trx as never, { tenantId, to } as never)) as Promise<{ count: number; sample: string[] }>;
    const cua = (r: { sample: string[] }) => r.sample.filter((k) => k.includes(`:erp:ck:${d.id}:`));
    expect(cua(await run('2026-12-31'))).toHaveLength(1);
    expect(cua(await run('2026-10-12'))).toHaveLength(0);
    ok(await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/receive`, { receivedDate: '2026-10-12' }));
    expect(cua(await run('2026-12-31'))).toHaveLength(0);
  });

  it('mã lỗi hộp Duyệt nhận / lập bù: CONFLICT lập lần hai, VALIDATION_ERROR số âm, FORBIDDEN người không quyền', async () => {
    const lai = await call(ctx, 'POST', `/api/v1/kho/transfers/${goc.id}/goi-y-bu`, {});
    expect(lai.body.error.code).toBe('CONFLICT');
    let d = ok<Doc>(await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-10-09', fromBranchCode: 'TK', toBranchCode: 'SH', lines: [{ lineKey: 'e', sku: 'BU-SUA', name: 'Sữa bù', unit: 'Lon', qty: 1 }] }));
    const am = await call(ctx, 'POST', `/api/v1/kho/transfers/${d.id}/receive`, { receivedDate: '2026-10-09', lines: [{ lineKey: 'e', receivedQty: -1 }] });
    expect(am.body.error.code).toBe('VALIDATION_ERROR');
    const khach = await nguoiViTri(ctx, 'staff');
    const cam = await call(khach, 'POST', `/api/v1/kho/transfers/${d.id}/receive`, { receivedDate: '2026-10-09' });
    expect(cam.body.error.code).toBe('FORBIDDEN');
    d = ok<Doc>(await call(ctx, 'GET', `/api/v1/kho/transfers/${d.id}`));
    expect(d.status).not.toBe('received');
  });

  it('sổ thuế: chưa khai MST → không lên thuế; cùng MST → nội bộ hai đầu; khác MST → bán buôn + nhập mua', async () => {
    const thue = async () => ok<{ cach: string; chungTu: { ben: string; loai: string }[] }>(await call(ctx, 'GET', `/api/v1/kho/transfers/${goc.id}/thue`));
    expect((await thue()).cach).toBe('khong-len-thue');
    await sql`UPDATE branches SET tax_code = '0106933743' WHERE tenant_id = ${tenantId} AND code IN ('TK', 'SH')`.execute(db);
    expect(await thue()).toMatchObject({ cach: 'noi-bo', chungTu: [{ ben: 'xuat', loai: 'xuat-kho-van-chuyen-noi-bo' }, { ben: 'nhap', loai: 'nhap-kho-noi-bo' }] });
    await sql`UPDATE branches SET tax_code = '0106933743-013' WHERE tenant_id = ${tenantId} AND code = 'SH'`.execute(db);
    expect(await thue()).toMatchObject({ cach: 'ban-buon', chungTu: [{ ben: 'xuat', loai: 'hoa-don-ban-buon' }, { ben: 'nhap', loai: 'phieu-nhap-mua' }] });
  });
});
