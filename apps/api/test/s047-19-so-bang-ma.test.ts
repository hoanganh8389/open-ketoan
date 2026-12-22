// [2026-12-22 04:35 PM Võ Hoàng] S047-19 — lát B: máy chủ gửi thêm mã (tình trạng hợp đồng, mã cảnh báo hoá đơn); phiếu đổi hàng bù trừ theo liên kết vừa tạo — bút toán và bù trừ công nợ giữ nguyên (đóng góp)
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { statusKey, statusText } from '../src/phan-he/mua-hang/hop-dong.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

// Cách tính chữ tình trạng trước S047-19 (chép nguyên để so)
function statusTextCu(status: string, endDate: string | null, asOf: string): string {
  if (status === 'draft') return 'Nháp';
  if (status === 'pending') return 'Chờ duyệt';
  if (status === 'cancelled') return 'Đã huỷ';
  if (status === 'liquidated') return 'Đã thanh lý';
  if (endDate && endDate < asOf) return 'Hết hiệu lực';
  return 'Đang hiệu lực';
}

describe('S047-19 lát B — tình trạng hợp đồng có mã', () => {
  it('chữ giữ nguyên ở mọi trạng thái × ngày; mã khớp chữ', () => {
    const asOf = '2026-12-22';
    const ma: Record<string, string> = { 'Nháp': 'draft', 'Chờ duyệt': 'pending', 'Đã huỷ': 'cancelled', 'Đã thanh lý': 'liquidated', 'Hết hiệu lực': 'expired', 'Đang hiệu lực': 'active' };
    for (const s of ['draft', 'pending', 'active', 'liquidated', 'cancelled']) for (const end of [null, '2026-12-21', asOf, '2027-01-01']) {
      expect(statusText(s, end, asOf), `${s} ${end}`).toBe(statusTextCu(s, end, asOf));
      expect(statusKey(s, end, asOf), `${s} ${end}`).toBe(ma[statusTextCu(s, end, asOf)]);
    }
  });
});

let t: TestCtx;
const NCC = 'NCC-S04719';
beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử S047-19', kind: 'supplier' });
  await call(t, 'POST', '/api/v1/warehouses', { code: 'S19-K', branchCode: 'CN01', name: 'Kho thử S047-19', isDefault: true });
  for (const sku of ['S19-A', 'S19-B']) await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=true`, { name: `Hàng thử ${sku}`, unit: 'Hộp', taxInCode: 'V08' });
}, 120_000);
afterAll(async () => { await t.app.close(); });

describe('S047-19 lát B — API', () => {
  it('danh sách hợp đồng gửi statusKey cạnh statusText', async () => {
    const r = await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-S04719', isNew: true, contract: { name: 'HĐ thử S047-19', partnerCode: NCC, status: 'draft', startDate: '2026-01-01', endDate: '2026-06-30' } });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const ds = (await call(t, 'GET', `/api/v1/purchase/contracts?partnerCode=${NCC}&asOf=2026-12-22`)).body.data as { code: string; statusKey: string; statusText: string }[];
    expect(ds.find((c) => c.code === 'HD-S04719')).toMatchObject({ statusKey: 'draft', statusText: 'Nháp' });
  });

  it('xem trước hoá đơn: mỗi cảnh báo có mã cùng thứ tự; thiếu ngày → thieu-ngay', async () => {
    const r = await call(t, 'POST', '/api/v1/purchase/invoices/prepare', { partnerCode: NCC, invoices: [{ series: 'C26TAB', no: '0000777', lines: [{ nccSku: 'X', nccName: 'Hàng X', nccUnit: 'HOP', qty: 1, price: 100_000, amount: 100_000, taxRate: 8, taxAmount: 8_000 }] }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const [p] = r.body.data as { warnings: string[]; warningCodes: string[] }[];
    expect(p!.warningCodes).toHaveLength(p!.warnings.length);
    expect(p!.warningCodes[0]).toBe('thieu-ngay');
    expect(p!.warnings[0]).toBe('Thiếu ngày hoá đơn');
  });

  it('phiếu đổi hàng: hai liên kết, bút toán và bù trừ công nợ như trước', async () => {
    const dong = (sku: string, qty: number, price: number, o: Record<string, unknown> = {}) => ({ lineKey: `${sku}-${o.dir ?? 'in'}`, sku, name: sku, unit: 'Hộp', qty, price, taxCode: 'V08', lineType: 'buy', ...o });
    const base = { docDate: '2026-10-05', branchCode: 'CN01', warehouseCode: 'S19-K', partnerCode: NCC, priceIncludesVat: false };
    const nhap = await call(t, 'POST', '/api/v1/purchase/documents', { ...base, kind: 'receipt', outsideOrder: { reason: 'Phép thử S047-19' }, lines: [dong('S19-A', 10, 100_000)] });
    expect(nhap.status, JSON.stringify(nhap.body)).toBe(201);
    const duyet = await call(t, 'POST', `/api/v1/purchase/documents/${nhap.body.data.id}/approve`);
    expect(duyet.status, JSON.stringify(duyet.body)).toBe(200);
    const doi = await call(t, 'POST', '/api/v1/purchase/documents', { ...base, kind: 'exchange', docDate: '2026-10-07', refIds: [nhap.body.data.id], settle: 'offset', reason: 'Phép thử S047-19', lines: [dong('S19-A', 2, 100_000, { dir: 'out' }), dong('S19-B', 1, 150_000, { dir: 'in' })] });
    expect(doi.status, JSON.stringify(doi.body)).toBe(201);
    const ok = await call(t, 'POST', `/api/v1/purchase/documents/${doi.body.data.id}/approve`);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const d = ok.body.data as { links: { role: string; eventId: string; docNo: string }[] };
    const vai = d.links.map((l) => l.role);
    expect(vai.slice(0, 2)).toEqual(['Hàng trả đi', 'Hàng nhận về']);
    const ev = d.links.slice(0, 2).map((l) => l.eventId);
    const tenant = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    const no = await db.selectFrom('debt_items').select(['side', 'account_code', 'amount', 'settled_amount']).where('tenant_id', '=', tenant).where('event_id', 'in', ev).orderBy('side').orderBy('amount').execute();
    // trả đi 2 × 100.000 + 8% = 216.000 (Nợ 331); nhận về 150.000 + 8% = 162.000 (Có 331); bù trừ 162.000
    const gon = no.map((i) => ({ side: i.side, tk: i.account_code.slice(0, 3), so: Number(i.amount), da: Number(i.settled_amount) }));
    expect(gon).toEqual([{ side: 'credit', tk: '331', so: 162_000, da: 162_000 }, { side: 'debit', tk: '331', so: 216_000, da: 162_000 }]);
    const butToan = [];
    for (const l of d.links) butToan.push({ role: l.role, entries: (await call(t, 'GET', `/api/v1/documents/${l.eventId}`)).body.data.entries.map((e: Record<string, unknown>) => ({ ...e, id: undefined, entryId: undefined, eventId: undefined, createdAt: undefined, postedAt: undefined })) });
    // So trước / sau: S04719_SNAPSHOT=<tệp> ghi ảnh chụp bút toán để so hai lần chạy (mã cũ / mã mới)
    if (process.env.S04719_SNAPSHOT) writeFileSync(process.env.S04719_SNAPSHOT, JSON.stringify({ vai, gon, butToan }, null, 1));
    expect(butToan.length).toBe(d.links.length);
  });
});
