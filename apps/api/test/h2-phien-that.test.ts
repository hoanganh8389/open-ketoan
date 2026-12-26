// [2026-12-23 10:52 PM Võ Hoàng] H2 — phía máy chủ của kiểm thật H2-1 + H2-2: lệnh ghi đã tới máy chủ thì tra bằng khoá cũ (phát lại, không ghi hai lần), đổi vai thì vé cũ bị từ chối (WS-HK-02) (đóng góp)
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Trình duyệt huỷ một lệnh ghi khi đổi người / chi nhánh / ghế (H2-2) chỉ là huỷ PHÍA MẠNG: máy chủ đã nhận thì vẫn ghi. Các ca dưới chốt
 * điều app dựa vào khi tra kết quả: cùng `Idempotency-Key` + cùng thân ⇒ máy chủ phát lại kết quả đã lưu, không ghi lần hai — kể cả khi
 * lần tra mang chi nhánh đang làm khác. Bấm thật trên trình duyệt: `docs/dac-ta-nghiep-vu/khong-gian-lam-viec/bang-chung/kiem-h2-phien-that.mjs`.
 */
import { describe, expect, it } from 'vitest';
import { call, ganViTri, nguoiViTri, setupTenant, VI_TRI } from './helpers.js';

const khach = (code: string) => ({ code, name: `Khách ${code}`, kind: 'customer' });
const demKhach = async (ctx: Awaited<ReturnType<typeof setupTenant>>, code: string) =>
  ((await call<{ data: { code: string }[] }>(ctx, 'GET', `/api/v1/partners?q=${code}`)).body.data ?? []).filter((p) => p.code === code).length;

describe('H2-E2E-04 — lệnh ghi đang bay khi đổi ngữ cảnh: tra kết quả trên máy chủ', () => {
  it('H2-E2E-04c/e ghi đã tới máy chủ ⇒ tra bằng khoá cũ, cùng thân: phát lại, đúng một bản ghi', async () => {
    const ctx = await setupTenant();
    const khoa = { 'idempotency-key': 'h2-ghi-dang-bay-0001', 'x-chi-nhanh': 'CN01' };
    const lan1 = await call(ctx, 'POST', '/api/v1/partners', khach('KHBAY1'), khoa);
    expect(lan1.status).toBe(201);
    const tra = await call<{ meta: { idempotency?: string } }>(ctx, 'POST', '/api/v1/partners', khach('KHBAY1'), khoa);
    expect(tra.status).toBe(201);
    expect(tra.body.meta.idempotency).toBe('replayed');
    expect(await demKhach(ctx, 'KHBAY1')).toBe(1);
  });

  it('H2-E2E-04g lưới an toàn phía máy chủ: cùng khoá mà gửi dưới chi nhánh khác vẫn chỉ phát lại, không ghi lần hai', async () => {
    const ctx = await setupTenant();
    await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Chi nhánh 02' });
    await call(ctx, 'POST', '/api/v1/partners', khach('KHBAY2'), { 'idempotency-key': 'h2-ghi-dang-bay-0002', 'x-chi-nhanh': 'CN01' });
    const lai = await call<{ meta: { idempotency?: string } }>(ctx, 'POST', '/api/v1/partners', khach('KHBAY2'), { 'idempotency-key': 'h2-ghi-dang-bay-0002', 'x-chi-nhanh': 'CN02' });
    expect(lai.body.meta.idempotency).toBe('replayed');
    expect(await demKhach(ctx, 'KHBAY2')).toBe(1);
  });

  it('H2-E2E-04 khoá cũ mà thân khác ⇒ máy chủ từ chối (không ghi nhầm ý định khác)', async () => {
    const ctx = await setupTenant();
    await call(ctx, 'POST', '/api/v1/partners', khach('KHBAY3'), { 'idempotency-key': 'h2-ghi-dang-bay-0003' });
    const khac = await call<{ error: { code: string } }>(ctx, 'POST', '/api/v1/partners', khach('KHBAY4'), { 'idempotency-key': 'h2-ghi-dang-bay-0003' });
    expect(khac.status).toBe(409);
    expect(await demKhach(ctx, 'KHBAY4')).toBe(0);
  });
});

describe('WS-HK-02 / H2-E2E-08 — quyền bị thu hồi khi màn đang mở', () => {
  it('thu hồi vị trí (còn thành viên chỉ xem) ⇒ lệnh ghi kế tiếp bằng vé đang cầm bị từ chối, không ghi', async () => {
    const ctx = await setupTenant();
    const kt = await nguoiViTri(ctx, 'staff', 'kt-h2@ketoan.local');
    const gan = await ganViTri(ctx, kt.userId, VI_TRI.keToanTruong);
    expect(gan.status, JSON.stringify(gan.body)).toBeLessThan(300);
    expect((await call(kt, 'POST', '/api/v1/partners', khach('KHTRUOC'))).status).toBe(201);
    const thu = await call(ctx, 'POST', `/api/v1/users/${kt.userId}/roles/${gan.body.data.id}/revoke`, { reason: 'Thôi giữ vị trí (test)' });
    expect(thu.status, JSON.stringify(thu.body)).toBeLessThan(300);
    const sau = await call(kt, 'POST', '/api/v1/partners', khach('KHSAU'));
    expect([401, 403]).toContain(sau.status);
    expect(await demKhach(ctx, 'KHSAU')).toBe(0);
  });
});
