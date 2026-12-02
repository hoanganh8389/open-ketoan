/**
 * [2026-12-02 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 33: BẢNG GIÁ MUA CÓ PHIÊN BẢN — giá mua vào sổ chứng từ pricing.price_list, mỗi lần nội dung đổi
 * một bản ở document_versions (một lần lưu nhiều dòng = một bản; ghi lại y nguyên không thêm bản; xoá vẫn giữ bản cũ), liên kết applies → hợp đồng (đóng góp)
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { soHaiBan } from '../src/phan-he/mua-hang/bang-gia-phien-ban.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let tid: string;
const q = <T>(f: (trx: typeof db) => Promise<T>) => db.transaction().execute(async (trx) => { await sql`SELECT set_config('bizcity.tenant_id', ${tid}, true)`.execute(trx); return f(trx as unknown as typeof db); });
const ban = (contractCode = '') => call(t, 'GET', `/api/v1/purchase/price-lists/versions?partnerCode=NCC-BG${contractCode ? `&contractCode=${contractCode}` : ''}`);
const luu = (rows: Record<string, unknown>[]) => call(t, 'POST', '/api/v1/purchase/supplier-products', { rows });
const dong = (sku: string, price: number, extra: Record<string, unknown> = {}) => ({ partnerCode: 'NCC-BG', sku, unit: 'Hộp', price, ...extra });

describe('So hai bản (thuần)', () => {
  it('thêm / bỏ / đổi theo mã × ĐVT × đơn vị khai × hiệu lực từ; nêu trường đổi', () => {
    const d = soHaiBan(
      [{ sku: 'A', unit: 'Hộp', price: 100 }, { sku: 'B', unit: 'Hộp', price: 200 }, { sku: 'C', unit: 'Hộp', price: 1, branchCode: 'CN1' }],
      [{ sku: 'A', unit: 'hộp', price: 110 }, { sku: 'C', unit: 'Hộp', price: 1, branchCode: 'CN1' }, { sku: 'D', unit: 'Hộp', price: 5 }],
    );
    expect(d.map((x) => `${x.kieu}:${x.sku}`)).toEqual(['doi:A', 'bo:B', 'them:D']);
    expect(d[0]!.truong).toContain('price');
  });
});

describe('Bảng giá mua có phiên bản (qua API)', () => {
  beforeAll(async () => {
    t = await setupTenant();
    tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
    expect((await call(t, 'PUT', '/api/v1/partners/NCC-BG', { name: 'NCC bảng giá', kind: 'supplier' })).status).toBe(200);
    for (const s of ['SP-BG1', 'SP-BG2', 'SP-BG3']) expect((await call(t, 'PUT', `/api/v1/catalog/products/${s}?new=1`, { name: `Hàng ${s}`, unit: 'Hộp', taxInCode: 'V08' })).status).toBe(200);
  });

  it('lưu 3 dòng một lần → một chứng từ pricing.price_list bản 1, có người tạo bản', async () => {
    expect((await luu([dong('SP-BG1', 10000), dong('SP-BG2', 20000), dong('SP-BG3', 30000)])).status).toBe(200);
    const r = (await ban()).body.data;
    expect(r.dau).toMatchObject({ banHienTai: 1, trangThai: 'in_progress' });
    expect(r.ban).toHaveLength(1);
    expect(r.ban[0]).toMatchObject({ version: 1, soDong: 3, them: 3 });
    expect(r.ban[0].nguoi).toBeTruthy();
    expect(r.ban[0].nguoi).not.toBe('system');
    const bd = await q((trx) => trx.selectFrom('business_documents').select(['doc_type', 'module', 'partner_ref']).where('doc_ref', '=', r.ref).executeTakeFirstOrThrow());
    expect(bd).toMatchObject({ doc_type: 'pricing.price_list', module: 'mua-hang', partner_ref: 'NCC-BG' });
  });

  it('ghi lại y nguyên → không thêm bản; đổi một giá → bản 2 chỉ nêu dòng đó', async () => {
    expect((await luu([dong('SP-BG1', 10000), dong('SP-BG2', 20000)])).status).toBe(200);
    expect((await ban()).body.data.ban).toHaveLength(1);
    expect((await luu([dong('SP-BG2', 21000)])).status).toBe(200);
    const r = (await ban()).body.data;
    expect(r.dau.banHienTai).toBe(2);
    expect(r.ban[0]).toMatchObject({ version: 2, soDong: 3, them: 0, bo: 0, doi: 1 });
    const ct = (await call(t, 'GET', '/api/v1/purchase/price-lists/version?partnerCode=NCC-BG&version=2')).body.data;
    expect(ct.doi).toHaveLength(1);
    expect(ct.doi[0]).toMatchObject({ kieu: 'doi', sku: 'SP-BG2', truong: ['price'] });
    expect(Number(ct.doi[0].truoc.price)).toBe(20000);
    expect(Number(ct.doi[0].sau.price)).toBe(21000);
    // bản cũ vẫn đọc được nguyên vẹn
    const b1 = (await call(t, 'GET', '/api/v1/purchase/price-lists/version?partnerCode=NCC-BG&version=1')).body.data;
    expect(Number(b1.dong.find((x: { sku: string }) => x.sku === 'SP-BG2').price)).toBe(20000);
  });

  it('xoá một dòng → bản mới ghi "bỏ", bản trước vẫn giữ dòng đó', async () => {
    const rows = (await call(t, 'GET', '/api/v1/purchase/supplier-products?partnerCode=NCC-BG')).body.data.rows;
    const id = rows.find((x: { sku: string }) => x.sku === 'SP-BG3').id;
    expect((await call(t, 'DELETE', `/api/v1/purchase/supplier-products/${id}`)).status).toBe(200);
    const r = (await ban()).body.data;
    expect(r.ban[0]).toMatchObject({ version: 3, soDong: 2, bo: 1 });
    const b2 = (await call(t, 'GET', '/api/v1/purchase/price-lists/version?partnerCode=NCC-BG&version=2')).body.data;
    expect(b2.dong.some((x: { sku: string }) => x.sku === 'SP-BG3')).toBe(true);
  });

  it('giá theo hợp đồng: bảng giá riêng của hợp đồng, liên kết applies → hợp đồng; đưa giá vào hợp đồng ghi bản ở cả hai bảng', async () => {
    expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-BG-01', isNew: true, contract: { partnerCode: 'NCC-BG', status: 'draft', signedDate: '2026-12-01', startDate: '2026-12-01' } })).status).toBe(200);
    expect((await luu([dong('SP-BG3', 33000, { contractCode: 'HD-BG-01' })])).status).toBe(200);
    const r = (await ban('HD-BG-01')).body.data;
    expect(r.ban).toHaveLength(1);
    expect(r.dau.so).toBe('HD-BG-01');
    const lk = await q((trx) => trx.selectFrom('document_links').select(['to_ref', 'role']).where('from_ref', '=', r.ref).execute());
    expect(lk).toContainEqual({ to_ref: 'hop-dong.contract:HD-BG-01', role: 'applies' });
    // đưa giá ngoài hợp đồng vào hợp đồng: bảng ngoài hợp đồng còn 0 dòng (bản mới, trạng thái huỷ), bảng hợp đồng thêm 2 dòng
    expect((await call(t, 'POST', '/api/v1/purchase/contracts/adopt-prices', { code: 'HD-BG-01' })).status).toBe(200);
    const ngoai = (await ban()).body.data;
    expect(ngoai.ban[0]).toMatchObject({ version: 4, soDong: 0, bo: 2 });
    expect(ngoai.dau.trangThai).toBe('cancelled');
    expect((await ban('HD-BG-01')).body.data.ban[0]).toMatchObject({ version: 2, soDong: 3, them: 2 });
  });
});
