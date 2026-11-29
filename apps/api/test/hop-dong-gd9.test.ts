// [2026-11-29 09:00 PM Nguyễn Văn Thủy] HD — GĐ9 tài liệu 30: loại hợp đồng khác chạy thật — nghiệm thu kỳ (dịch vụ), đối soát kỳ (sàn TMĐT) (đóng góp)
/**
 * Dịch vụ: kỳ chưa nghiệm thu → không lập yêu cầu thanh toán; nghiệm thu (cần biên bản) → lập được; có yêu cầu rồi không bỏ nghiệm thu.
 * Sàn TMĐT: đối soát doanh thu − phí − khấu trừ = còn thu; phí + khấu trừ > doanh thu bị chặn; loại không có đối soát / nghiệm thu bị từ chối.
 * Lưu lại lịch giữ nghiệm thu / đối soát theo số kỳ.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
type Ky = { id: string; seq: number; acceptedAt: string | null; acceptanceNote: string; recon: { revenue: number; fee: number; other: number; net: number } | null; paymentRequestNo: string };
const ky = async (code: string) => (await call(t, 'GET', `/api/v1/contracts/${code}/schedules`)).body.data as Ky[];
const lich = (code: string) => call(t, 'PUT', `/api/v1/contracts/${code}/schedules`, { schedules: [{ seq: 1, dueDate: '2026-11-05', amount: 10_000_000, description: 'Kỳ 1' }, { seq: 2, dueDate: '2026-12-05', amount: 10_000_000, description: 'Kỳ 2' }] });

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', '/api/v1/partners/NCC-DV', { name: 'Công ty dịch vụ', kind: 'supplier' });
  await call(t, 'PUT', '/api/v1/partners/SAN-01', { name: 'Sàn TMĐT', kind: 'customer' });
  const hd = (code: string, type: string, partnerCode: string, extra: Record<string, unknown> = {}) => call(t, 'PUT', '/api/v1/purchase/contracts', { code, isNew: true, contract: { type, partnerCode, status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', ...extra } });
  expect((await hd('HD-DV-01', 'service', 'NCC-DV')).status).toBe(200);
  expect((await hd('HD-SAN-01', 'ecommerce', 'SAN-01', { custom: { 'Phí / hoa hồng (%)': '10' } })).status).toBe(200);
  expect((await hd('HD-THUE-G9', 'rent', 'NCC-DV')).status).toBe(200);
  for (const c of ['HD-DV-01', 'HD-SAN-01', 'HD-THUE-G9']) expect((await lich(c)).status).toBe(200);
}, 90_000);
afterAll(async () => { await t.app.close(); });

describe('GĐ9 — nghiệm thu, đối soát kỳ hợp đồng', () => {
  it('dịch vụ: chưa nghiệm thu không lập yêu cầu thanh toán; nghiệm thu cần biên bản; có yêu cầu rồi không bỏ nghiệm thu', async () => {
    const [k1] = await ky('HD-DV-01');
    const acc = (await call(t, 'GET', '/api/v1/accounts')).body.data.find((a: { code: string; isPosting: boolean }) => a.isPosting && a.code.startsWith('6421'));
    const yc = { requestDate: '2026-11-05', branchCode: 'CN01', partnerCode: 'NCC-DV', method: 'bank', description: 'Dịch vụ kỳ 1', sourceRef: 'HD-DV-01', amount: 10_000_000, debitAccount: acc.code, contractScheduleId: k1!.id, submit: false };
    const chua = await call(t, 'POST', '/api/v1/payment-requests', yc);
    expect(chua.status).toBe(400);
    expect(JSON.stringify(chua.body)).toContain('chưa nghiệm thu');
    expect((await call(t, 'PATCH', `/api/v1/contract-schedules/${k1!.id}/acceptance`, { accepted: true })).status).toBe(400);
    const nt = await call(t, 'PATCH', `/api/v1/contract-schedules/${k1!.id}/acceptance`, { accepted: true, note: 'BB nghiệm thu số 01/11' });
    expect(nt.status, JSON.stringify(nt.body)).toBeLessThan(300);
    expect(nt.body.data).toMatchObject({ acceptanceNote: 'BB nghiệm thu số 01/11' });
    const ok = await call(t, 'POST', '/api/v1/payment-requests', yc);
    expect(ok.status, JSON.stringify(ok.body).slice(0, 300)).toBe(201);
    expect((await ky('HD-DV-01'))[0]!.paymentRequestNo).toMatch(/^YC/);
    const bo = await call(t, 'PATCH', `/api/v1/contract-schedules/${k1!.id}/acceptance`, { accepted: false });
    expect(bo.status).toBe(409);
    expect(JSON.stringify(bo.body)).toContain('yêu cầu thanh toán');
  });

  it('sàn TMĐT: đối soát doanh thu − phí − khấu trừ = còn thu; số sai bị chặn; lưu lại lịch giữ đối soát', async () => {
    const [k1] = await ky('HD-SAN-01');
    const r = await call(t, 'PATCH', `/api/v1/contract-schedules/${k1!.id}/reconcile`, { revenue: 50_000_000, fee: 5_000_000, other: 1_000_000, note: 'Bảng đối soát T11' });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    expect(r.body.data.recon).toMatchObject({ revenue: 50_000_000, fee: 5_000_000, other: 1_000_000, net: 44_000_000 });
    expect((await call(t, 'PATCH', `/api/v1/contract-schedules/${k1!.id}/reconcile`, { revenue: 1_000, fee: 2_000 })).status).toBe(400);
    expect((await lich('HD-SAN-01')).status).toBe(200);
    expect((await ky('HD-SAN-01'))[0]!.recon?.net).toBe(44_000_000);
  });

  it('loại không có nghiệm thu / đối soát (thuê nhà) bị từ chối; thuê nhà lập yêu cầu thanh toán không cần nghiệm thu', async () => {
    const [k1] = await ky('HD-THUE-G9');
    expect((await call(t, 'PATCH', `/api/v1/contract-schedules/${k1!.id}/acceptance`, { accepted: true, note: 'x' })).status).toBe(400);
    expect((await call(t, 'PATCH', `/api/v1/contract-schedules/${k1!.id}/reconcile`, { revenue: 1 })).status).toBe(400);
    const acc = (await call(t, 'GET', '/api/v1/accounts')).body.data.find((a: { code: string; isPosting: boolean }) => a.isPosting && a.code.startsWith('6421'));
    const r = await call(t, 'POST', '/api/v1/payment-requests', { requestDate: '2026-11-05', branchCode: 'CN01', partnerCode: 'NCC-DV', method: 'bank', description: 'Thuê kỳ 1', sourceRef: 'HD-THUE-G9', amount: 10_000_000, debitAccount: acc.code, contractScheduleId: k1!.id, submit: false });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
  });
});
