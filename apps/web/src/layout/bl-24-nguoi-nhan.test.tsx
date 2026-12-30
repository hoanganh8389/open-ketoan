// [2026-12-26 10:18 AM Võ Hoàng] BL-24 — UAT82 web: danh sách người nhận bàn giao lấy từ `core.draft.candidates` của lõi (đúng phiếu, đúng quyền của bước),
//   lõi cũ chưa có lệnh thì lùi về danh sách người dùng như trước; chữ mới có cả vi + en (đóng góp)
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const m = new Map<string, string>();
  const kho = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) };
  const g = globalThis as Record<string, unknown>;
  g.localStorage = kho;
  g.sessionStorage = kho;
  const win: Record<string, unknown> = { addEventListener: () => undefined, removeEventListener: () => undefined, location: { pathname: '/' } };
  win.parent = win;
  g.window = win;
  g.document = { addEventListener: () => undefined, visibilityState: 'visible' };
});

import { ApiError } from '@/lib/api';
import { layNguoiNhan, SO_NGUOI_NHAN } from './BanGiaoPhieuDo';
import { CHU_PHIEU_DO } from './bl-24-messages';

describe('BL-24 — người nhận bàn giao theo quyền ở nơi của phiếu (UAT82)', () => {
  it('UAT82 hỏi lõi đúng phiếu, đúng quyền của bước; danh sách chỉ gồm người lõi trả về', async () => {
    const get = vi.fn(async () => ({ items: [{ id: '17', name: 'Dũng' }], truncated: false }));
    const r = await layNguoiNhan('42', 'kho:transfer-receive', get);
    expect(get).toHaveBeenCalledWith('/api/v1/me/drafts/42/candidates', { permission: 'kho:transfer-receive', limit: SO_NGUOI_NHAN });
    expect(r).toEqual({ ds: [{ id: '17', fullName: 'Dũng' }], conNua: false });
  });

  it('UAT82 không ai làm được bước đó: danh sách rỗng (không lùi về danh sách mọi người dùng)', async () => {
    const r = await layNguoiNhan('42', 'documents:write', async () => ({ items: [], truncated: false }));
    expect(r).toEqual({ ds: [], conNua: false });
  });

  it('UAT82 lõi báo còn người chưa liệt kê: giữ cờ để màn nói rõ', async () => {
    const r = await layNguoiNhan('42', 'documents:write', async () => ({ items: [{ id: '3', name: 'A' }], truncated: true }));
    expect(r?.conNua).toBe(true);
  });

  it('UAT82 máy chủ chưa có lệnh core.draft.candidates (lõi cũ, 404): trả null để màn lùi về danh sách người dùng như trước', async () => {
    const r = await layNguoiNhan('42', 'documents:write', async () => { throw new ApiError('NOT_FOUND', 'Không có đường này', 404); });
    expect(r).toBeNull();
  });

  it('UAT82 lỗi khác (mất mạng, 500): không nuốt, để màn báo lỗi', async () => {
    await expect(layNguoiNhan('42', 'documents:write', async () => { throw new ApiError('INTERNAL', 'Lỗi máy chủ', 500); })).rejects.toThrow('Lỗi máy chủ');
  });

  it('UAT82 chữ mới của danh sách người nhận có cả tiếng Việt và tiếng Anh, cùng tham số', () => {
    for (const k of ['khong_ai_nhan', 'con_nua'] as const) {
      expect(CHU_PHIEU_DO.vi[k]).toBeTruthy();
      expect(CHU_PHIEU_DO.en[k]).toBeTruthy();
      expect(CHU_PHIEU_DO.en[k].match(/\{\w+\}/g) ?? []).toEqual(CHU_PHIEU_DO.vi[k].match(/\{\w+\}/g) ?? []);
    }
  });
});
