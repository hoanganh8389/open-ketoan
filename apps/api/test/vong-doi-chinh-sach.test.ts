/**
 * VÒNG ĐỜI CHUNG — Chính sách mua (CSTM): bước duyệt lấy từ HT12 · Vòng đời chứng từ (`mua-hang.policy`).
 * Mặc định: Duyệt cấp 1 → (Phê duyệt Giám đốc khi giá trị dự kiến ≥ 100 triệu) → Duyệt cuối, áp dụng; bước chụp lúc trình;
 * còn khâu thì không duyệt thẳng từ Nháp; tắt hết khâu ⇒ Duyệt cuối ngay; khâu tự thêm hiện đúng tên.
 */
// [2026-12-30 01:40 PM Nguyễn Văn Thủy] VONG-DOI — test tích hợp vòng đời chính sách mua (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

const NCC = 'NCC-VD';

describe('vòng đời chung — chính sách mua', () => {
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
  const vongDoi = (khau: unknown[]) => call(t, 'PUT', '/api/v1/vong-doi/mua-hang.policy', { type: 'mua-hang.policy', khau, reason: 'Thử vòng đời chính sách' });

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
    expect(ten(await life(b, 'submit'))).toEqual(['Duyệt cấp 1', 'Phê duyệt', 'Duyệt cuối, áp dụng']);
  });

  it('đơn vị đổi vòng đời: khâu tự thêm hiện đúng tên; tắt hết khâu ⇒ Duyệt cuối thẳng', async () => {
    const r = await vongDoi([{ key: 'phap-che', label: 'Pháp chế duyệt', permission: 'mua-hang:policy-approve', enabled: true }]);
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    const a = await tao();
    expect(ten(await life(a, 'submit'))).toEqual(['Pháp chế duyệt', 'Duyệt cuối, áp dụng']);

    expect((await vongDoi([])).status).toBe(200);
    const b = await tao();
    const d = await life(b, 'approve');
    expect(d.status, JSON.stringify(d.body).slice(0, 300)).toBe(200);
    expect(d.body.data.docStatus).toBe('approved');
    // Chính sách đang trình giữ bước đã chụp, không đổi theo vòng đời mới.
    expect((await life(a, 'approve')).body.data.docStatus).toBe('pending');
    expect((await life(a, 'approve')).body.data.docStatus).toBe('approved');
  });

  it('hợp đồng: mặc định Duyệt một lần; bật khâu theo giá trị ⇒ Duyệt làm khâu trước, rồi mới hiệu lực', async () => {
    const hd = (code: string, value: number) => call(t, 'PUT', '/api/v1/purchase/contracts', { code, isNew: true, contract: { partnerCode: NCC, status: 'draft', startDate: '2026-01-01', endDate: '2026-12-31', value } });
    const lam = (code: string, act: string) => call(t, 'POST', `/api/v1/purchase/contracts/${act}`, { code, reason: '' });
    expect((await hd('HD-VD-1', 10_000_000)).status).toBeLessThan(300);
    expect((await lam('HD-VD-1', 'submit')).body.data.to).toBe('pending');
    expect((await lam('HD-VD-1', 'approve')).body.data.to).toBe('active');

    const r = await call(t, 'PUT', '/api/v1/vong-doi/mua-hang.contract', { type: 'mua-hang.contract', khau: [{ key: 'phap-che', label: 'Pháp chế duyệt', permission: 'mua-hang:contract-approve', enabled: true, minAmount: 50_000_000 }], reason: 'Thử' });
    expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
    expect((await hd('HD-VD-2', 10_000_000)).status).toBeLessThan(300);
    await lam('HD-VD-2', 'submit');
    expect((await lam('HD-VD-2', 'approve')).body.data.to).toBe('active'); // dưới ngưỡng: không khâu
    expect((await hd('HD-VD-3', 80_000_000)).status).toBeLessThan(300);
    await lam('HD-VD-3', 'submit');
    const k = await lam('HD-VD-3', 'approve');
    expect(k.body.data).toMatchObject({ to: 'pending', khau: 'Pháp chế duyệt' });
    expect((await lam('HD-VD-3', 'approve')).body.data.to).toBe('active');
  });
});
