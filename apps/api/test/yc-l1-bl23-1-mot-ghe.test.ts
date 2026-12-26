// [2026-12-24 04:12 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — một ghế cho mỗi lần ghi: ca G1…G8 của
// [2026-12-26 05:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
// docs/dac-ta-nghiep-vu/khong-gian-lam-viec/YC-L1-BL23-1-MOT-GHE-MOI-LAN-GHI.md (UAT66, R13, WS-HK-01)
/**
 * Số liệu: CN01, CN02, CN03. "nv" vai trò chính Người xem; Kế toán tại CN01 và tại CN02; Người xem tại CN01;
 * Kế toán tại CN03 đã thu hồi; Kế toán tại kho của CN02, chưa tới ngày. "khac" có Kế toán tại CN01 (ghế của người khác).
 * Lệnh ghi thử: lập phiếu kiểm kê (chi nhánh lấy từ thân yêu cầu).
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let nv = '';
let tok = '';
const bid: Record<string, string> = {};
const gan: Record<string, string> = {};
const ok = <T>(r: { status: number; body: { data: T } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const ngay = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const draft = (cn: string) => ({ countDate: '2026-11-30', branchCode: cn, purpose: 'Thử một ghế mỗi lần ghi' });
const nhu = (method: 'GET' | 'POST', url: string, payload: unknown, ghe?: string) =>
  call(ctx, method, url, payload, { authorization: `Bearer ${tok}`, ...(ghe ? { 'x-bizcity-seat': ghe } : {}) });
const lapKiemKe = (cn: string, ghe?: string) => nhu('POST', '/api/v1/kho/kiem-ke', draft(cn), ghe);
const lyDo = (r: { body: unknown }) => JSON.stringify(r.body);
const datCo = (v: 'on' | 'off', ghe?: string) => call(ctx, 'PUT', '/api/v1/settings/values/bizcity.phan_quyen.ghe_bat_buoc_khi_ghi', { value: v, reason: `Cờ ghế ${v} (thử)` }, ghe ? { 'x-bizcity-seat': ghe } : {});

async function user(email: string): Promise<{ id: string; token: string }> {
  const u = ok(await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: 'Ghe@123456' }));
  const token = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Ghe@123456' } })).json().data.token;
  return { id: String(u.id), token };
}
const ganCho = async (uid: string, p: Record<string, unknown>) => String((ok(await call<{ data: { id: string } }>(ctx, 'POST', `/api/v1/users/${uid}/roles`, { reason: 'Gán thử', confirmPassword: 'Test@123', ...p })) as { id: string }).id);

beforeAll(async () => {
  ctx = await setupTenant();
  for (const [code, name] of [['CN02', 'Chi nhánh 02'], ['CN03', 'Chi nhánh 03']]) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name }));
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  for (const [code, cn] of [['KA-1', 'CN01'], ['KB-1', 'CN02'], ['KC-1', 'CN03']]) ok(await call(ctx, 'POST', '/api/v1/warehouses', { code, branchCode: cn, name: `Kho ${cn}`, isDefault: true }));
  const kho = (ok(await call<{ data: { id: string; code: string }[] }>(ctx, 'GET', '/api/v1/warehouses')) as { id: string; code: string }[]).find((w) => w.code === 'KB-1')!;
  const a = await user('nv@motghe.local');
  nv = a.id; tok = a.token;
  gan.kt1 = await ganCho(nv, { role: 'vitri-ke-toan-hang-hoa-nhap-xuat', scope: { type: 'branch', id: bid.CN01 } });
  gan.kt2 = await ganCho(nv, { role: 'vitri-ke-toan-hang-hoa-nhap-xuat', scope: { type: 'branch', id: bid.CN02 } });
  gan.xem1 = await ganCho(nv, { role: 'vitri-kiem-soat-noi-bo', scope: { type: 'branch', id: bid.CN01 } });
  gan.kt3 = await ganCho(nv, { role: 'vitri-ke-toan-hang-hoa-nhap-xuat', scope: { type: 'branch', id: bid.CN03 } });
  ok(await call(ctx, 'POST', `/api/v1/users/${nv}/roles/${gan.kt3}/revoke`, { reason: 'Chuyển công tác' }));
  gan.sap = await ganCho(nv, { role: 'vitri-ke-toan-hang-hoa-nhap-xuat', scope: { type: 'warehouse', id: String(kho.id) }, validFrom: ngay(3) });
  const b = await user('khac@motghe.local');
  gan.khac = await ganCho(b.id, { role: 'vitri-ke-toan-hang-hoa-nhap-xuat', scope: { type: 'branch', id: bid.CN01 } });
  ok(await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Bật giới hạn theo chi nhánh (test)' }));
});

afterAll(async () => { if (ctx) await datCo('off', 'owner@tenant'); });

describe('YC-L1-BL23-1 — một ghế cho mỗi lần ghi', () => {
  it('G1 UAT66 R13 ghế Kế toán CN01 lập phiếu ở CN02 bị từ chối WS-OUT-OF-SCOPE; ghế CN02 thì được', async () => {
    const r = await lapKiemKe('CN02', gan.kt1);
    expect(r.status).toBe(403);
    expect(lyDo(r)).toContain('WS-OUT-OF-SCOPE');
    ok(await lapKiemKe('CN02', gan.kt2));
    ok(await lapKiemKe('CN01', gan.kt1));
  });

  it('G2 UAT66 ghế của người khác bị từ chối WS-SEAT-UNKNOWN, không lộ ghế đó', async () => {
    const r = await lapKiemKe('CN01', gan.khac);
    expect(r.status).toBe(403);
    expect(lyDo(r)).toContain('WS-SEAT-UNKNOWN');
    expect(lyDo(r)).not.toContain('khac@motghe.local');
  });

  it('G3 UAT66 ghế bị thu hồi ⇒ WS-SEAT-REVOKED; ghế chưa tới ngày ⇒ WS-SEAT-UPCOMING', async () => {
    const r = await lapKiemKe('CN03', gan.kt3);
    expect(r.status).toBe(403);
    expect(lyDo(r)).toContain('WS-SEAT-REVOKED');
    const s = await lapKiemKe('CN02', gan.sap);
    expect(s.status).toBe(403);
    expect(lyDo(s)).toContain('WS-SEAT-UPCOMING');
  });

  // [2026-12-24 09:01 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1-G3 — ghế hết hạn giữa chừng: lúc mở màn ghế còn hiệu lực (ghế-của-tôi báo hiệu lực, lưu được);
  // tới giờ hết (valid_until, giờ phút — lõi 0.9.9+) rồi mới bấm lưu ⇒ 403 WS-SEAT-EXPIRED, không rơi về quyền của ghế khác.
  it('G3 UAT66 ghế hết hạn giữa chừng (sau khi mở màn, trước khi bấm lưu) ⇒ WS-SEAT-EXPIRED', async () => {
    const id = await ganCho(nv, { role: 'vitri-quan-ly-kho-thu-kho', scope: { type: 'branch', id: bid.CN01 } });
    const moMan = ok(await nhu('GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi', undefined)) as { ghe: { id: string; trangThai: string }[] };
    expect(moMan.ghe.find((g) => g.id === id)?.trangThai).toBe('hieu-luc');
    ok(await lapKiemKe('CN01', id));
    await sql`UPDATE user_role_assignments SET valid_until = now() + interval '2 seconds' WHERE id = ${id}::bigint`.execute(db);
    await new Promise((x) => setTimeout(x, 2500));
    const r = await lapKiemKe('CN01', id);
    expect(r.status).toBe(403);
    expect(lyDo(r)).toContain('WS-SEAT-EXPIRED');
    ok(await lapKiemKe('CN01', gan.kt1)); // ghế khác còn hiệu lực vẫn ghi được
  });

  it('G4 R13 ghế Người xem CN01 không lập được phiếu dù người đó là Kế toán ở ghế khác cùng chi nhánh', async () => {
    expect((await lapKiemKe('CN01', gan.xem1)).status).toBe(403);
    ok(await lapKiemKe('CN01')); // không gửi ghế, cờ tắt: như hôm nay (mọi lần gán)
  });

  it('G7 đọc không đổi: đọc danh sách với ghế CN01 vẫn qua cổng ghế', async () => {
    expect((await nhu('GET', '/api/v1/kho/kiem-ke', undefined, gan.kt1)).status).toBeLessThan(300);
  });

  it('G8 ghe-cua-toi trả id ghế của lõi cho ghế chính và từng lần gán; gửi id đó như gửi id lần gán', async () => {
    const d = ok(await nhu('GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi', undefined)) as { ghe: { id: string; ghe: string | null }[] };
    const theo = Object.fromEntries(d.ghe.map((g) => [g.id, g.ghe]));
    expect(theo.chinh).toBe('staff@tenant');
    expect(theo[gan.kt1]).toMatch(/^tenant:\d+@branch:/); // vai trò nền là vai trò của đơn vị: tenant:<id vai>@branch:<id>
    ok(await lapKiemKe('CN01', theo[gan.kt1]!));
    expect((await lapKiemKe('CN02', theo[gan.kt1]!)).status).toBe(403);
  });

  it('G6 Q-SEAT-2 cờ bật: lệnh ghi không ghế ⇒ 400 WS-SEAT-REQUIRED, kể cả Chủ đơn vị; có ghế thì ghi được; đọc không đổi', async () => {
    ok(await datCo('on'));
    const r = await lapKiemKe('CN01');
    expect(r.status).toBe(400);
    expect(lyDo(r)).toContain('WS-SEAT-REQUIRED');
    const chu = await call(ctx, 'POST', '/api/v1/kho/kiem-ke', draft('CN02'));
    expect(chu.status).toBe(400);
    expect(lyDo(chu)).toContain('WS-SEAT-REQUIRED');
    ok(await call(ctx, 'POST', '/api/v1/kho/kiem-ke', draft('CN02'), { 'x-bizcity-seat': 'owner@tenant' }));
    ok(await lapKiemKe('CN02', gan.kt2));
    expect((await nhu('GET', '/api/v1/kho/kiem-ke', undefined)).status).toBeLessThan(300);
    ok(await nhu('GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi', undefined));
    ok(await datCo('off', 'owner@tenant'));
    ok(await lapKiemKe('CN01'));
  });
});
