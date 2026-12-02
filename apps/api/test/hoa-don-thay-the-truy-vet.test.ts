// [2026-12-02 04:30 PM Nguyễn Văn Thủy] MH22 — kiểm: nhận đủ mọi hoá đơn (bị thay thế, bị huỷ, không có dòng hàng) và truy vết chuỗi thay thế / điều chỉnh (đóng góp)
/**
 * Cầu nối đẩy hết hoá đơn lên, không bỏ sót:
 *   - bị thay thế (4) / bị huỷ (6): lưu để thống kê, không nhắc lập phiếu nhập;
 *   - không có dòng hàng: một dòng tổng hợp theo tổng tiền;
 *   - hoá đơn thay thế / điều chỉnh: truy ra hoá đơn gốc và ngược lại, nhiều tầng, gốc chưa có thì báo thiếu.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const URL_XML = '/api/v1/purchase/invoices/ingest-xml';
const BAN = '0105555555';
const lq = (o: { series?: string; no: string; kind?: string }) =>
  `<TTHDLQuan><TCHDon>${o.kind ?? '1'}</TCHDon><KHMSHDCLQuan>1</KHMSHDCLQuan><KHHDCLQuan>${o.series ?? 'C26TTV'}</KHHDCLQuan><SHDCLQuan>${o.no}</SHDCLQuan><NLHDCLQuan>2026-11-01</NLHDCLQuan></TTHDLQuan>`;
const xml = (o: { no: string; date?: string; them?: string; dong?: string; tong?: number }) => `<?xml version="1.0" encoding="UTF-8"?>
<HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>C26TTV</KHHDon><SHDon>${o.no}</SHDon><NLap>${o.date ?? '2026-11-10'}</NLap><DVTTe>VND</DVTTe>${o.them ?? ''}</TTChung>
<NDHDon><NBan><Ten>Công ty Truy Vết</Ten><MST>${BAN}</MST><DChi>Hà Nội</DChi></NBan><NMua><Ten>Đơn vị mua</Ten><MST>0106933743-008</MST></NMua>
<DSHHDVu>${o.dong ?? '<HHDVu><TChat>1</TChat><MHHDVu>TV-1</MHHDVu><THHDVu>Hàng</THHDVu><DVTinh>Hộp</DVTinh><SLuong>1</SLuong><DGia>100000</DGia><ThTien>100000</ThTien><TSuat>8%</TSuat></HHDVu>'}</DSHHDVu>
<TToan><TgTCThue>${o.tong ?? 100000}</TgTCThue><TgTThue>${Math.round((o.tong ?? 100000) * 0.08)}</TgTThue><TgTTTBSo>${Math.round((o.tong ?? 100000) * 1.08)}</TgTTTBSo></TToan></NDHDon></DLHDon><MCCQT>00TV</MCCQT></HDon>`;
const gui = async (x: string, tthai: number) => { const r = await call(t, 'POST', URL_XML, { fileName: 'hd.xml', xmlBase64: Buffer.from(x, 'utf8').toString('base64'), gdt: { tthai } }); expect(r.status).toBe(200); return r.body.data as { status: string; invoiceId: string; message: string; lines?: number }; };
type Nut = { id: string | null; label: string; tthai: number | null; choNut: string | null; quanHe: string | null; thieu: boolean };
const chuoi = async (id: string) => (await call(t, 'GET', `/api/v1/purchase/invoices/${id}/related`)).body.data.nodes as Nut[];

beforeAll(async () => {
  t = await setupTenant();
  await db.updateTable('tenants').set({ tax_code: '0106933743' }).where('code', '=', t.tenantCode).execute();
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Nhận đủ mọi hoá đơn', () => {
  it('không có dòng hàng (chỉ ghi chú): lưu một dòng tổng hợp theo tổng tiền', async () => {
    const r = await gui(xml({ no: '10', dong: '<HHDVu><TChat>4</TChat><THHDVu>Ghi chú: hàng giao theo hợp đồng</THHDVu></HHDVu>', tong: 250000 }), 1);
    expect(r).toMatchObject({ status: 'saved', lines: 1 });
    const one = (await call(t, 'GET', `/api/v1/purchase/invoices/${r.invoiceId}`)).body.data.invoice;
    expect(one.totalBeforeTax).toBe(250000);
    expect(one.lines[0]).toMatchObject({ amount: 250000, taxRate: 8 });
  });

  it('hoá đơn 0 đồng, không dòng hàng: vẫn lưu', async () => {
    const r = await gui(xml({ no: '11', dong: '', tong: 0 }), 1);
    expect(r).toMatchObject({ status: 'saved', lines: 1 });
  });

  it('bị huỷ: lưu để theo dõi, không nhắc lập phiếu nhập ở Việc cần làm', async () => {
    const r = await gui(xml({ no: '12' }), 6);
    expect(r.status).toBe('saved');
    const todo = (await call(t, 'GET', '/api/v1/purchase/todo')).body.data.items as { key: string; count: number }[];
    const truoc = todo.find((x) => x.key === 'inv_no_receipt')?.count ?? 0;
    await gui(xml({ no: '13' }), 6);
    const sau = ((await call(t, 'GET', '/api/v1/purchase/todo')).body.data.items as { key: string; count: number }[]).find((x) => x.key === 'inv_no_receipt')?.count ?? 0;
    expect(sau).toBe(truoc);
  });
});

describe('Truy vết thay thế / điều chỉnh', () => {
  it('gốc (bị thay thế) → thay thế (bị điều chỉnh) → điều chỉnh: xem từ đâu cũng ra đủ chuỗi', async () => {
    const goc = await gui(xml({ no: '100', date: '2026-11-01' }), 4);
    const tt = await gui(xml({ no: '101', date: '2026-11-05', them: lq({ no: '100' }) }), 5);
    const dc = await gui(xml({ no: '102', date: '2026-11-09', them: lq({ no: '0000101', kind: '2' }) }), 3);
    for (const id of [goc.invoiceId, tt.invoiceId, dc.invoiceId]) {
      const n = await chuoi(id);
      expect(n.map((x) => x.label)).toEqual(['C26TTV-100', 'C26TTV-101', 'C26TTV-102']);
      expect(n[0]).toMatchObject({ choNut: null, tthai: 4 });
      expect(n[1]).toMatchObject({ choNut: goc.invoiceId, quanHe: 'thay_the' });
      expect(n[2]).toMatchObject({ choNut: tt.invoiceId, quanHe: 'dieu_chinh' });
    }
  });

  it('hoá đơn gốc chưa có trên phần mềm: hiện dòng thiếu', async () => {
    const tt = await gui(xml({ no: '201', them: lq({ no: '200' }) }), 2);
    const n = await chuoi(tt.invoiceId);
    expect(n).toHaveLength(2);
    expect(n[0]).toMatchObject({ id: null, label: 'C26TTV-200', thieu: true });
    expect(n[1]).toMatchObject({ choNut: 'thieu:C26TTV-200' });
  });

  it('hoá đơn không liên quan: chỉ chính nó', async () => {
    const r = await gui(xml({ no: '300' }), 1);
    expect((await chuoi(r.invoiceId)).map((x) => x.label)).toEqual(['C26TTV-300']);
    expect((await call(t, 'GET', '/api/v1/purchase/invoices/999999999/related')).status).toBe(404);
  });
});
