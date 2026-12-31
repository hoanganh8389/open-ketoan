/**
 * QUY TRÌNH DUYỆT — Chính sách mua: cấp duyệt khai trong tệp quyền (approvalFlows), đơn vị chỉ bật / tắt ở HT12 · Quy trình duyệt.
 * Mặc định: Duyệt cấp 1 → (Phê duyệt giám đốc khi giá trị dự kiến ≥ 100 triệu) → Duyệt cuối, áp dụng; bước chụp lúc trình.
 */
// [2026-12-30 01:40 PM Nguyễn Văn Thủy] VONG-DOI — test tích hợp vòng đời chính sách mua (đóng góp)
// [2026-12-30 02:56 PM Nguyễn Văn Thủy] APPROVAL-FLOW — viết lại theo API /api/v1/approval-flows (bật / tắt quy trình và từng cấp) (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

const NCC = 'NCC-VD';

describe('quy trình duyệt — chính sách mua', () => {
  let t: TestCtx;
  let n = 0;
  const tao = async (est?: number) => {
    const code = `CS-VD-${++n}`;
    const r = await call(t, 'POST', '/api/v1/purchase/policies', { code, kind: 'trade_discount', name: code, scope: { partnerCode: NCC }, validFrom: '2026-10-01', priority: 0,
      rule: { pct: 2, ...(est ? { estimate: { value: est } } : {}) }, docStatus: 'draft' });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(201);
    return String(r.body.data.id);
  };
  const life = (id: string, action: string) => call(t, 'POST', `/api/v1/purchase/policies/${id}/lifecycle`, { action });
  const ten = (r: { body: { data: { rule: { duyet?: { khau?: { ten: string }[] } } } } }) => (r.body.data.rule.duyet?.khau ?? []).map((k) => k.ten);
  const quyTrinh = (body: { on: boolean; levels?: Record<string, boolean>; amounts?: Record<string, number> }) => call(t, 'PUT', '/api/v1/approval-flows/mua-hang.policy', { type: 'mua-hang.policy', levels: {}, reason: 'Thử quy trình', ...body });

  beforeAll(async () => {
    t = await setupTenant();
    await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử vòng đời', kind: 'supplier' });
  }, 90_000);
  afterAll(async () => { await t.app.close(); });

  it('mặc định: còn khâu thì phải Trình duyệt; dưới 100 triệu 2 bước, từ 100 triệu thêm Giám đốc', async () => {
    const a = await tao(5_000_000);
    const thang = await life(a, 'approve');
    expect(thang.status).toBe(409);
    expect(JSON.stringify(thang.body)).toMatch(/Trình duyệt trước/);
    const s = await life(a, 'submit');
    expect(ten(s)).toEqual(['Duyệt cấp 1', 'Duyệt cuối, áp dụng']);
    expect((await life(a, 'approve')).body.data.docStatus).toBe('pending');
    expect((await life(a, 'approve')).body.data.docStatus).toBe('approved');

    const b = await tao(150_000_000);
    expect(ten(await life(b, 'submit'))).toEqual(['Duyệt cấp 1', 'Phê duyệt (giám đốc)', 'Duyệt cuối, áp dụng']);
  });

  it('đơn vị tắt cấp: bước bớt theo; tắt cả quy trình ⇒ Duyệt cuối thẳng; phiếu đang trình giữ bước đã chụp', async () => {
    const r = await quyTrinh({ on: true, levels: { cap1: false } });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const a = await tao(150_000_000);
    expect(ten(await life(a, 'submit'))).toEqual(['Phê duyệt (giám đốc)', 'Duyệt cuối, áp dụng']);

    expect((await quyTrinh({ on: false })).status).toBe(200);
    const b = await tao();
    const d = await life(b, 'approve');
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(200);
    expect(d.body.data.docStatus).toBe('approved');
    expect((await life(a, 'approve')).body.data.docStatus).toBe('pending');
    expect((await life(a, 'approve')).body.data.docStatus).toBe('approved');
    expect((await quyTrinh({ on: true })).status).toBe(200);
  });

  // [2026-12-30 03:32 PM Nguyễn Văn Thủy] APPROVAL-FLOW — hạn mức sửa ở CSDL; thiếu lý do thì không ghi (đóng góp)
  it('đơn vị sửa hạn mức cấp giám đốc; thay đổi phải có lý do', async () => {
    const thieu = await call(t, 'PUT', '/api/v1/approval-flows/mua-hang.policy', { type: 'mua-hang.policy', on: true, levels: {} });
    expect(thieu.status).toBe(400);
    const r = await quyTrinh({ on: true, amounts: { gd: 200_000_000 } });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect(r.body.data.levels.find((l: { key: string }) => l.key === 'gd')).toMatchObject({ minAmount: 200_000_000, defaultMinAmount: 100_000_000 });
    expect(ten(await life(await tao(150_000_000), 'submit'))).toEqual(['Duyệt cấp 1', 'Duyệt cuối, áp dụng']);
    expect(ten(await life(await tao(250_000_000), 'submit'))).toEqual(['Duyệt cấp 1', 'Phê duyệt (giám đốc)', 'Duyệt cuối, áp dụng']);
    expect((await quyTrinh({ on: true, amounts: { gd: 100_000_000 } } as never)).status).toBe(200);
  });

  it('hợp đồng: Trình duyệt rồi Duyệt là hiệu lực', async () => {
    const hd = (code: string, value: number) => call(t, 'PUT', '/api/v1/purchase/contracts', { code, isNew: true, contract: { partnerCode: NCC, status: 'draft', startDate: '2026-01-01', endDate: '2026-12-31', value } });
    const lam = (code: string, act: string) => call(t, 'POST', `/api/v1/purchase/contracts/${act}`, { code, reason: '' });
    expect((await hd('HD-VD-1', 10_000_000)).status).toBeLessThan(300);
    expect((await lam('HD-VD-1', 'submit')).body.data.to).toBe('pending');
    expect((await lam('HD-VD-1', 'approve')).body.data.to).toBe('active');
  });
});
