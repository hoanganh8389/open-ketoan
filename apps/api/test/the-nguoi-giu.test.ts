/**
 * [2026-12-04 10:05 PM Nguyễn Văn Thủy] HD — người giữ CCDC / TSCĐ: cấp phát, thu hồi, lịch sử (0206, tài liệu 40 B5) (đóng góp)
 *   - Cấp phát cho nhân viên + bộ phận → thẻ hiện người giữ; không phát sinh bút toán.
 *   - Cấp phát lại (đổi người giữ) → lịch sử giữ người trước; thu hồi ghi tình trạng, thẻ về "chưa cấp phát".
 *   - Thu hồi thẻ chưa cấp phát bị chặn; sự kiện trước ngày lần gần nhất bị chặn; xoá lần gần nhất trả lại người giữ trước đó.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
interface The { code: string; holderEmployeeCode: string | null; holderDepartmentCode: string | null; holderLocation: string | null }
const the = async () => ((await call(t, 'GET', '/api/v1/assets?code=CC-GIU')).body.data as The[]).find((x) => x.code === 'CC-GIU')!;
const suKien = (body: Record<string, unknown>) => call(t, 'POST', '/api/v1/assets/CC-GIU/events', body);
const soDong = async () => ((await call(t, 'GET', '/api/v1/reports/trial-balance?from=2026-01-01&to=2026-12-31')).body.data.rows ?? []).length;

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', '/api/v1/dimensions/employee/NV-A', { name: 'Nguyễn Văn A' });
  await call(t, 'PUT', '/api/v1/dimensions/employee/NV-B', { name: 'Trần Thị B' });
  const tk242 = ((await call(t, 'GET', '/api/v1/posting/purposes')).body.data as { code: string; accountCode: string }[]).find((x) => x.code === 'MUA-CCDC')!.accountCode;
  const r = await call(t, 'POST', '/api/v1/assets', {
    code: 'CC-GIU', name: 'Máy tính xách tay', kind: 'tool', branchCode: 'CN01', startDate: '2026-10-01',
    originalCost: 12_000_000, usefulLifeMonths: 24, depreciationAccount: tk242, expenseAccount: '6424',
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Người giữ CCDC: cấp phát, thu hồi', () => {
  it('cấp phát → đổi người giữ → thu hồi; không bút toán; xoá lần gần nhất trả người giữ cũ', async () => {
    const truoc = await soDong();
    expect((await suKien({ kind: 'recall', date: '2026-10-02' })).status).toBe(400);
    expect((await suKien({ kind: 'issue', date: '2026-10-02' })).status).toBe(400);
    expect((await suKien({ kind: 'issue', date: '2026-10-02', employeeCode: 'KHONG-CO' })).status).toBe(400);
    const c1 = await suKien({ kind: 'issue', date: '2026-10-02', employeeCode: 'NV-A', location: 'Phòng kế toán' });
    expect(c1.status, JSON.stringify(c1.body)).toBe(201);
    expect(await the()).toMatchObject({ holderEmployeeCode: 'NV-A', holderLocation: 'Phòng kế toán' });
    expect((await suKien({ kind: 'issue', date: '2026-10-15', employeeCode: 'NV-B' })).status).toBe(201);
    expect((await the()).holderEmployeeCode).toBe('NV-B');
    expect((await suKien({ kind: 'recall', date: '2026-10-10' })).status).toBe(400);
    const th = await suKien({ kind: 'recall', date: '2026-11-01', condition: 'repair', note: 'Hỏng bàn phím' });
    expect(th.status, JSON.stringify(th.body)).toBe(201);
    expect(await the()).toMatchObject({ holderEmployeeCode: null, holderDepartmentCode: null });
    const ls = (await call(t, 'GET', '/api/v1/asset-events?assetCode=CC-GIU')).body.data as { id: string; kind: string; kindLabel: string }[];
    expect(ls.map((x) => x.kindLabel).sort()).toEqual(['Cấp phát', 'Cấp phát', 'Thu hồi']);
    const xoa = await call(t, 'DELETE', `/api/v1/asset-events/${ls.find((x) => x.kind === 'recall')!.id}`);
    expect(xoa.status, JSON.stringify(xoa.body)).toBe(200);
    expect((await the()).holderEmployeeCode).toBe('NV-B');
    expect(await soDong()).toBe(truoc);
  }, 60_000);
});
