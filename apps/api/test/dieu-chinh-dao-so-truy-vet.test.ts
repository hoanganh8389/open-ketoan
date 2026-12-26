// [2026-12-20 12:55 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — ca kiểm chứng cho quy tắc chưa có ca nào của hai Silk:
//   accounting.document-adjustment (R02, R03, R04, R06, R07, R08) và accounting.posting-traceability (R01, phần chiều phân tích)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, khaiKho, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
let kt: TestCtx; // người duyệt phiếu kho, khác người lập
let tid = '';
const NCC = 'NCC-DCTV';
const SKU = 'DCTV1';
type Doc = { id: string; docNo: string; status: string; refIds?: string[]; adjustOf?: { id: string; rootId: string }; adjustedBy?: { id: string; docNo: string; posted?: boolean } };
const line = (qty: number) => ({ lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty, price: 100_000, taxCode: 'V08', lineType: 'buy' });
const luu = async (b: Record<string, unknown>): Promise<Doc> => {
  const r = await call(t, 'POST', '/api/v1/purchase/documents', { branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, ...b });
  expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(201);
  return r.body.data;
};
const ghiSo = async (id: string): Promise<Doc> => {
  const r = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
  expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(200);
  return r.body.data;
};
const nhap = async (qty: number, docDate: string, them: Record<string, unknown> = {}) =>
  ghiSo((await luu({ kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate, lines: [line(qty)], ...them })).id);
const lapDc = (id: string, reason: string) => call(t, 'POST', `/api/v1/purchase/documents/${id}/adjust`, { reason });
const huy = (id: string, reason = 'Lập nhầm') => call(t, 'POST', `/api/v1/purchase/documents/${id}/cancel`, { reason });
const xem = async (id: string): Promise<Doc> => (await call(t, 'GET', `/api/v1/purchase/documents/${id}`)).body.data.doc;
const suaSl = async (id: string, qty: number) => {
  const cur = (await xem(id)) as Doc & { lines: Record<string, unknown>[] };
  const r = await call(t, 'PUT', `/api/v1/purchase/documents/${id}`, { ...cur, lines: cur.lines.map((l) => ({ ...l, qty })) });
  expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBe(200);
};

beforeAll(async () => {
  t = await setupTenant();
  await khaiKho(t);
  kt = await nguoiViTri(t);
  tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC điều chỉnh', kind: 'supplier' });
  await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=true`, { name: 'Hàng thử', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
}, 120_000);
afterAll(async () => { await t.app.close(); });

describe('Điều chỉnh chứng từ mua: chuỗi phiếu', () => {
  it('phiếu đang có phiếu điều chỉnh nháp: không lập thêm, không huỷ được; huỷ phiếu nháp thì phiếu trước vẫn ghi sổ và điều chỉnh lại được', async () => {
    const p = await nhap(10, '2026-11-03');
    const a = await lapDc(p.id, 'Kiểm lại số lượng');
    expect(a.status, JSON.stringify(a.body).slice(0, 400)).toBe(200);
    const them = await lapDc(p.id, 'Lập thêm phiếu nữa');
    expect(them.status).toBe(409);
    expect(JSON.stringify(them.body)).toContain(a.body.data.docNo);
    const h = await huy(p.id);
    expect(h.status).toBe(409);
    expect(JSON.stringify(h.body)).toContain(a.body.data.docNo);

    expect((await huy(a.body.data.id)).status).toBe(200);
    const sau = await xem(p.id);
    expect([sau.status, sau.adjustedBy]).toEqual(['approved', undefined]);
    expect((await lapDc(p.id, 'Điều chỉnh lại')).status).toBe(200);
  });

  it('lịch sử điều chỉnh: từ phiếu nào cũng ra cả chuỗi theo thứ tự lập, kèm trạng thái và lý do', async () => {
    const p1 = await nhap(5, '2026-11-04');
    const d1 = (await lapDc(p1.id, 'Giao thêm 1 hộp')).body.data as Doc;
    const p2 = await ghiSo(d1.id);
    const d2 = (await lapDc(p2.id, 'Kiểm lại lần hai')).body.data as Doc;
    const doc = async (id: string) => (await call(t, 'GET', `/api/v1/purchase/documents/${id}/lich-su-dieu-chinh`)).body.data as { rootId: string; rows: { id: string; trangThai: string; reason?: string; truoc?: { id: string } }[] };
    const tuGoc = await doc(p1.id);
    expect(tuGoc.rootId).toBe(p1.id);
    expect(tuGoc.rows.map((x) => [x.id, x.trangThai, x.reason ?? '', x.truoc?.id ?? ''])).toEqual([
      [p1.id, 'adjusted', '', ''], [p2.id, 'adjusting', 'Giao thêm 1 hộp', p1.id], [d2.id, 'draft', 'Kiểm lại lần hai', p2.id]]);
    expect(await doc(d2.id)).toEqual(tuGoc);
  });

  it('phiếu trả tiền của phiếu cũ chuyển sang phiếu điều chỉnh khi ghi sổ, không chuyển khi còn nháp', async () => {
    const p = await nhap(4, '2026-11-05');
    const tra = await ghiSo((await luu({ kind: 'payment', docDate: '2026-11-06', amount: 100_000, method: 'bank', refIds: [p.id], lines: [] })).id);
    const d = (await lapDc(p.id, 'Giao thêm 1 hộp')).body.data as Doc;
    await suaSl(d.id, 5);
    expect((await xem(tra.id)).refIds).toEqual([p.id]);
    await ghiSo(d.id);
    const sau = await xem(tra.id);
    expect([sau.status, sau.refIds]).toEqual(['approved', [d.id]]);
  });

  it('còn phiếu trả hàng đã ghi sổ dựa trên phiếu: không huỷ, không ghi sổ điều chỉnh được; huỷ phiếu trả hàng rồi thì được', async () => {
    const p = await nhap(6, '2026-11-07');
    const tra = await ghiSo((await luu({ kind: 'return', docDate: '2026-11-08', refIds: [p.id], lines: [line(1)] })).id);
    const h = await huy(p.id);
    expect(h.status).toBe(409);
    expect(JSON.stringify(h.body)).toContain(tra.docNo);
    const d = (await lapDc(p.id, 'Thử khi còn phiếu trả')).body.data as Doc;
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${d.id}/approve`, {})).status).toBe(409);
    expect((await xem(p.id)).status).toBe('approved');

    expect((await huy(d.id)).status).toBe(200);
    expect((await huy(tra.id)).status).toBe(200);
    expect((await huy(p.id)).status).toBe(200);
    expect((await xem(p.id)).status).toBe('cancelled');
  });

  it('số đã nhận của đơn đặt không cộng phiếu điều chỉnh còn nháp; ghi sổ rồi thì chỉ tính phiếu cuối', async () => {
    const don = await ghiSo((await luu({ kind: 'order', docDate: '2026-12-01', lines: [line(20)] })).id);
    const p = await ghiSo((await luu({ kind: 'receipt', docDate: '2026-12-02', refIds: [don.id], lines: [line(8)] })).id);
    const nhan = async () => {
      const r = await call(t, 'GET', `/api/v1/purchase/order-reconcile?from=2026-12-01&to=2026-12-31&partnerCode=${NCC}`);
      const x = (r.body.data.rows as { orderNo: string; received: number; pending: number }[]).find((y) => y.orderNo === don.docNo)!;
      return [x.received, x.pending];
    };
    expect(await nhan()).toEqual([8, 0]);
    const d = (await lapDc(p.id, 'Thực nhận 12 hộp')).body.data as Doc;
    await suaSl(d.id, 12);
    expect(await nhan()).toEqual([8, 0]);
    await ghiSo(d.id);
    expect(await nhan()).toEqual([12, 0]);
  });
});

describe('Phiếu nhập kho đã có chứng từ mua', () => {
  it('điều chỉnh từ Kho bị từ chối và chỉ sang chứng từ mua; phiếu nhập và tồn giữ nguyên', async () => {
    const than = { docDate: '2026-11-10', branchCode: 'CN01', purposeCode: 'NHAP-CHO-MUA', partnerCode: NCC, lines: [{ lineKey: '1', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 90_000 }] };
    const nk = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { key: 'dctv-nk-0001', ...than });
    expect(nk.status, JSON.stringify(nk.body)).toBe(200);
    const docKey = nk.body.data.docKey as string;
    const duyet = await call(kt, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey });
    expect(duyet.status, JSON.stringify(duyet.body)).toBe(200);
    const mua = await ghiSo((await luu({ kind: 'receipt', stockReceiptKey: docKey, outsideOrder: { reason: 'Hàng về trước' }, docDate: '2026-11-11', lines: [line(10)] })).id);
    const ton = async () => Number((await sql<{ q: string }>`SELECT COALESCE(SUM(qty), 0)::text AS q FROM inventory_movements WHERE tenant_id = ${tid} AND sku = ${SKU}`.execute(db)).rows[0]!.q);
    const truoc = await ton();
    const dc = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { key: 'dctv-nk-0001-dc', ...than, adjustOf: { docKey, reason: 'Kiểm lại' }, lines: [{ ...than.lines[0], qty: 9 }] });
    expect(dc.status, JSON.stringify(dc.body)).toBe(409);
    expect(JSON.stringify(dc.body)).toContain(`đã có chứng từ mua ${mua.docNo}`);
    expect(await ton()).toBe(truoc);
  });

  it('trước khi huỷ phiếu nhập kho: hàng đã xuất thì báo tồn âm, còn đủ hàng thì không báo', async () => {
    await call(t, 'PUT', '/api/v1/catalog/products/DCTV2?new=true', { name: 'Hàng thử hai', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
    const nk = await call(t, 'POST', '/api/v1/kho/phieu-nhap', { key: 'dctv-nk-0002', docDate: '2026-11-12', branchCode: 'CN01', purposeCode: 'NHAP-CHO-MUA', partnerCode: NCC, lines: [{ lineKey: '1', sku: 'DCTV2', name: 'Hàng thử hai', unit: 'Hộp', qty: 10, price: 90_000 }] });
    expect(nk.status, JSON.stringify(nk.body)).toBe(200);
    const docKey = nk.body.data.docKey as string;
    expect((await call(kt, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey })).status).toBe(200);
    const hoi = async () => { const r = await call(t, 'GET', `/api/v1/kho/phieu/ton-am?viec=huy&docKey=${encodeURIComponent(docKey)}`);
      expect(r.status, JSON.stringify(r.body)).toBe(200); return JSON.stringify(r.body.data); };
    expect(await hoi()).not.toContain('DCTV2');
    // hàng đã bán 4 hộp (dòng xuất kho giả lập cùng kho của phiếu nhập)
    await sql`INSERT INTO inventory_movements (tenant_id, event_id, branch_id, doc_type, doc_date, line_no, kind, sku, unit, warehouse_code, qty)
      SELECT m.tenant_id, (SELECT min(k.event_id) FROM inventory_movements k WHERE k.tenant_id = ${tid} AND k.sku = ${SKU}), m.branch_id, 'sale', '2026-11-13', 99, 'sale', m.sku, m.unit, m.warehouse_code, -4
        FROM inventory_movements m WHERE m.tenant_id = ${tid} AND m.sku = 'DCTV2' LIMIT 1`.execute(db);
    expect(await hoi()).toContain('DCTV2');
  });
});

describe('Bút toán đảo', () => {
  it('dòng đảo giữ nguyên chiều phân tích (khoản mục, bộ phận, nhân viên) của dòng gốc, số âm đúng bằng', async () => {
    await call(t, 'PUT', '/api/v1/dimensions/cost_item/KM-DCTV', { name: 'Khoản mục thử' });
    await call(t, 'PUT', '/api/v1/dimensions/department/BP-DCTV', { name: 'Bộ phận thử' });
    await call(t, 'PUT', '/api/v1/dimensions/employee/NV-DCTV', { name: 'Nhân viên thử' });
    const v = await call(t, 'POST', '/api/v1/vouchers', { docType: 'payment', branchCode: 'CN01', docDate: '2026-11-14', description: 'Chi có chiều phân tích',
      lines: [{ debitAccount: '64211', creditAccount: '1111', amount: 250_000, costItem: 'KM-DCTV', department: 'BP-DCTV', employee: 'NV-DCTV' }] });
    expect(v.status, JSON.stringify(v.body)).toBe(201);
    const id = v.body.data.id as string;
    expect((await call(t, 'POST', `/api/v1/vouchers/${id}/cancel`, { reason: 'Lập nhầm' })).status).toBe(200);
    const dong = async (dao: boolean) => (await sql<{ account_code: string; debit: string; credit: string; dims: Record<string, unknown> }>`
      SELECT l.account_code, l.debit::text, l.credit::text, l.dims FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
       WHERE e.tenant_id = ${tid} AND e.event_id = ${id} AND e.is_reversal = ${dao} ORDER BY l.line_no`.execute(db)).rows;
    const goc = await dong(false), dao = await dong(true);
    expect(goc.length).toBe(2);
    expect(JSON.stringify(goc.map((x) => x.dims))).toContain('NV-DCTV');
    expect(dao.map((x) => [x.account_code, Number(x.debit), Number(x.credit), x.dims])).toEqual(goc.map((x) => [x.account_code, 0 - Number(x.debit), 0 - Number(x.credit), x.dims]));
  });
});
