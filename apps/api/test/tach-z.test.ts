// [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Z đổi thành ô Xuất VAT — dòng bỏ tích (xuatVat: false) thay dòng tích Z; phiếu Z mọi dòng false (đóng góp)
// [2026-12-12 02:30 PM Nguyễn Văn Thủy] TACHZ — kịch bản thông luồng: dòng tích Z trên chứng từ → tách sang chứng từ Z (số + "Z", cùng đối tượng),
//   tồn theo loại (có hoá đơn / Z) trên từng dòng, kiểm tồn đúng loại khi xuất; mua → chuyển kho → bán (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

let t: TestCtx;
let nguoiDuyet: TestCtx;
let tid = '';
const NCC = 'NCC-TZ';
const SKU = '910700001';
const SKUZ = `${SKU}Z`; // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — hàng không hoá đơn dùng mã đuôi Z (docs/nghiep-vu/72) (đóng góp)
type Doc = { id: string; docNo: string; status: string; refIds?: string[]; invoicePlan?: { mode: string }; lines: { sku: string; qty: number; xuatVat?: boolean }[]; totals: { total: number } };
const dong = (o: Record<string, unknown>) => ({ lineKey: Math.random().toString(36).slice(2, 8), sku: SKU, name: 'Sữa thử Z', unit: 'Hộp', qty: 1, price: 100_000, taxCode: 'V08', lineType: 'buy', lotNo: 'TZ1', expDate: '2028-06-30', ...o });
const luu = async (b: Record<string, unknown>, id?: string) => {
  const r = await call(t, id ? 'PUT' : 'POST', id ? `/api/v1/purchase/documents/${id}` : '/api/v1/purchase/documents', b);
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300); return r.body.data as Doc;
};
const duyet = async (id: string) => { const r = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`); expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body.data as Doc; };
const coKho = async (docNo: string) => (await sql<{ hoa_don: string; qty: string }>`SELECT m.hoa_don, sum(m.qty)::text AS qty FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
  WHERE m.tenant_id = ${tid} AND e.doc_no = ${docNo} GROUP BY m.hoa_don`.execute(db)).rows.map((x) => [x.hoa_don, Number(x.qty)]);
const ton = async (branch: string) => (await call(t, 'GET', `/api/v1/kho/ton-theo-hoa-don?branchCodes=${branch}&skus=${SKU},${SKUZ}&date=2026-12-31`)).body.data as { tonCoHoaDon: number; tonZ: number; ton: number }[];
const tong = (rs: { tonCoHoaDon: number; tonZ: number }[]) => [rs.reduce((s, x) => s + x.tonCoHoaDon, 0), rs.reduce((s, x) => s + x.tonZ, 0)];

beforeAll(async () => {
  t = await setupTenant();
  // [2026-12-24 04:56 PM kiennt] BL-04 — người lập không tự duyệt xuất phiếu nháp: người thứ hai duyệt (đóng góp)
  //   Người duyệt xuất: Kế toán trưởng (giữ kho:transfer-approve-issue)
  nguoiDuyet = await nguoiViTri(t, VI_TRI.keToanTruong, 'duyet.bl04@example.test');
  const s = await call(t, 'POST', '/api/v1/purchase/demo/seed', { password: 'Thuy!@#' });
  expect(s.status, JSON.stringify(s.body)).toBe(200);
  expect((await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Sữa thử Z', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] })).status).toBe(200);
  expect((await call(t, 'PUT', `/api/v1/catalog/products/${SKUZ}?new=1`, { name: 'Sữa thử Z không hoá đơn', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] })).status).toBe(200);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC tách Z', kind: 'supplier', taxCode: '0109000072' });
  tid = (await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${t.tenantCode}`.execute(db)).rows[0]!.id;
}, 120_000);
afterAll(async () => { await t.app.close(); });

const goc = { kind: 'receipt', docDate: '2026-11-10', branchCode: 'CN-NA', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'Phép thử tách Z' }, invoice: { no: '77001', date: '2026-11-10' } };

describe('Mua hàng — dòng Z tách sang phiếu Z', () => {
  let main: Doc; let z: Doc;
  it('M1 lưu phiếu có 2 dòng tích Z: cờ Z giữ trên dòng, chưa tách thì chặn duyệt', async () => {
    main = await luu({ ...goc, lines: [dong({ qty: 10 }), dong({ qty: 3, xuatVat: false, sku: SKUZ }), dong({ qty: 2, xuatVat: false, sku: SKUZ, lineType: 'gift_consumer', price: 0, taxCode: 'KKKN' })] });
    expect(main.lines.filter((l) => l.xuatVat === false).length).toBe(2);
    expect(main.lines.filter((l) => l.xuatVat === true).length).toBe(1);
    const a = await call(t, 'POST', `/api/v1/purchase/documents/${main.id}/approve`);
    expect(a.status).toBe(409); expect(a.body.error.message).toMatch(/chưa tách/);
  });
  it('M2 tách: phiếu Z số = số chính + "Z", cùng NCC / ngày, ô Hoá đơn Z, gắn phiếu chính; phiếu chính còn dòng có hoá đơn', async () => {
    const r = await call(t, 'POST', `/api/v1/purchase/documents/${main.id}/split-z`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    z = r.body.data.z; main = r.body.data.main;
    expect(z.docNo).toBe(`${main.docNo}Z`);
    expect(z.invoicePlan?.mode).toBe('none');
    expect(z.refIds).toContain(main.id);
    expect(z.lines.map((l) => l.qty).sort()).toEqual([2, 3]);
    expect(z.lines.every((l) => l.xuatVat === false)).toBe(true);
    expect(main.lines.map((l) => l.qty)).toEqual([10]);
    expect(main.lines.every((l) => l.xuatVat === true)).toBe(true);
  });
  it('M3 duyệt cả hai: sổ kho phiếu chính có hoá đơn 10, phiếu Z không hoá đơn 5; KHO11 tồn có HĐ 10 / Z 5', async () => {
    await duyet(main.id); await duyet(z.id);
    expect(await coKho(main.docNo)).toEqual([['co_hoa_don', 10]]);
    expect(await coKho(z.docNo)).toEqual([['khong_hoa_don', 5]]);
    expect(tong(await ton('CN-NA'))).toEqual([10, 5]);
  });
  it('M4 sổ chứng từ: phiếu Z nối phiếu chính (cha – con)', async () => {
    const n = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM document_links WHERE tenant_id = ${tid} AND role <> 'ledger'
      AND ((from_ref = ${'mua-hang.document:' + z.id} AND to_ref = ${'mua-hang.document:' + main.id}) OR (to_ref = ${'mua-hang.document:' + z.id} AND from_ref = ${'mua-hang.document:' + main.id}))`.execute(db)).rows[0]!.n;
    expect(Number(n)).toBeGreaterThan(0);
  });
  it('M5 mọi dòng đều Z: tách thì chính phiếu thành phiếu Z (số + "Z"), không sinh phiếu thứ hai', async () => {
    const p = await luu({ ...goc, docDate: '2026-11-11', invoice: { no: '77002', date: '2026-11-11' }, lines: [dong({ qty: 4, xuatVat: false, sku: SKUZ })] });
    const r = await call(t, 'POST', `/api/v1/purchase/documents/${p.id}/split-z`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.main).toBeNull();
    expect(r.body.data.z).toMatchObject({ id: p.id, docNo: `${p.docNo}Z`, invoicePlan: { mode: 'none' } });
  });
  it('M6 phiếu đã duyệt không tách được', async () => {
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${main.id}/split-z`)).status).toBe(409);
  });
});

describe('Chuyển kho — dòng Z tách sang phiếu chuyển kho Z, kiểm tồn đúng loại', () => {
  type Ck = { id: string; docNo: string; status: string; reasonCode?: string; lines: { sku: string; qty: number; xuatVat?: boolean }[] };
  const ck = (lines: Record<string, unknown>[]) => ({ docDate: '2026-11-20', fromBranchCode: 'CN-NA', toBranchCode: 'CN-ND', mode: 'draft', lines: lines.map((l, i) => ({ lineKey: `k${i}`, sku: SKU, name: 'Sữa thử Z', unit: 'Hộp', ...l })) });
  let main: Ck; let z: Ck;
  beforeAll(async () => {
    expect((await call(t, 'PUT', '/api/v1/settings/values/bizcity.kho.negative_stock', { key: 'bizcity.kho.negative_stock', value: 'block', validFrom: '2026-01-01', reason: 'Phép thử tách Z' })).status).toBeLessThan(300);
  });
  it('K1 phiếu nháp 6 hộp thường + 4 hộp Z: lưu giữ cờ Z trên dòng', async () => {
    const r = await call(t, 'POST', '/api/v1/kho/transfers', ck([{ qty: 6 }, { qty: 4, xuatVat: false, sku: SKUZ }]));
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    main = r.body.data;
    expect(main.lines.map((l) => l.xuatVat === false)).toEqual([false, true]);
  });
  it('K2 tách: phiếu CK…Z số = số chính + "Z", lý do không hoá đơn, 4 hộp; phiếu chính còn 6 hộp', async () => {
    const r = await call(t, 'POST', `/api/v1/kho/transfers/${main.id}/split-z`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    z = r.body.data.z; main = r.body.data.main;
    expect(z.docNo).toBe(`${main.docNo}Z`);
    expect(z.reasonCode).toBe('KHONG-HD');
    expect(z.lines.map((l) => l.qty)).toEqual([4]);
    expect(z.lines.every((l) => l.xuatVat === false)).toBe(true);
    expect(main.lines.map((l) => l.qty)).toEqual([6]);
  });
  it('K3 duyệt xuất + nhận: sổ kho CN-NA còn có HĐ 4 / Z 1, CN-ND có HĐ 6 / Z 4', async () => {
    for (const x of [main, z]) expect((await call(nguoiDuyet, 'POST', `/api/v1/kho/transfers/${x.id}/ship`, { receiveNow: true })).status).toBe(200);
    expect(tong(await ton('CN-NA'))).toEqual([4, 1]);
    expect(tong(await ton('CN-ND'))).toEqual([6, 4]);
  });
  it('K4 kiểm tồn đúng loại: chuyển 2 hộp Z khi tồn Z chỉ 1 → chặn (dù tổng tồn 5); 3 hộp thường (tồn có HĐ 4) → được', async () => {
    const r0 = await call(t, 'POST', '/api/v1/kho/transfers', { ...ck([{ qty: 2, sku: SKUZ }]), reasonCode: 'KHONG-HD' });
    expect(r0.status, JSON.stringify(r0.body)).toBeLessThan(300);
    const qua = r0.body.data as Ck;
    const a = await call(nguoiDuyet, 'POST', `/api/v1/kho/transfers/${qua.id}/ship`, { receiveNow: true });
    expect(a.status).toBe(400); expect(a.body.error.message).toMatch(/không hoá đơn \(Z\) 1/);
    const ok = (await call(t, 'POST', '/api/v1/kho/transfers', ck([{ qty: 3 }]))).body.data as Ck;
    expect((await call(nguoiDuyet, 'POST', `/api/v1/kho/transfers/${ok.id}/ship`, { receiveNow: true })).status).toBe(200);
  });
  it('K5 dòng thường vượt tồn có HĐ (còn 1) bị chặn dù tồn Z vẫn còn', async () => {
    const x = (await call(t, 'POST', '/api/v1/kho/transfers', ck([{ qty: 2 }]))).body.data as Ck;
    const a = await call(nguoiDuyet, 'POST', `/api/v1/kho/transfers/${x.id}/ship`, { receiveNow: true });
    expect(a.status).toBeGreaterThanOrEqual(400); expect(a.body.error.message).toMatch(/có hoá đơn 1/);
  });
  it('K6 sổ chứng từ: phiếu chuyển kho Z nối phiếu chính', async () => {
    const n = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM document_links WHERE tenant_id = ${tid} AND from_ref = ${'kho.transfer:' + z.id} AND to_ref = ${'kho.transfer:' + main.id}`.execute(db)).rows[0]!.n;
    expect(Number(n)).toBe(1);
  });
});

describe('Chuyển kho — chưa tách dòng Z thì không duyệt xuất', () => {
  it('K7 phiếu thường còn dòng Z: "Ghi và duyệt xuất" bị từ chối, nhắc Tách bill Z', async () => {
    const r = await call(t, 'POST', '/api/v1/kho/transfers', { docDate: '2026-11-21', fromBranchCode: 'CN-NA', toBranchCode: 'CN-ND', lines: [{ lineKey: 'a', sku: SKUZ, name: 'x', unit: 'Hộp', qty: 1, xuatVat: false }] });
    expect(r.status).toBe(400); expect(r.body.error.message).toMatch(/chưa tách/);
  });
});
