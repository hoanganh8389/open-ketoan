// [2026-12-10 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 S046-5e-1 — test chuông thông báo của lõi: bộ chuyển call → REST của app, mở đường dẫn, vẽ chuông + số chưa đọc
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NotificationBell } from '@bizcity/web-shell/notify-bell';
import { api } from '@/lib/api';
import { moDuongDan, thongBaoCall } from './ThongBao';

afterEach(() => vi.restoreAllMocks());

describe('thongBaoCall — action lõi → đường REST của app', () => {
  it('core.notify.mine → GET /api/v1/notifications (lặng), bóc data', async () => {
    const get = vi.spyOn(api, 'getQuiet').mockResolvedValue({ data: { items: [], unread: 0 }, meta: undefined });
    await expect(thongBaoCall('core.notify.mine', {})).resolves.toEqual({ items: [], unread: 0 });
    expect(get).toHaveBeenCalledWith('/api/v1/notifications');
  });
  it('core.notify.read → POST /api/v1/notifications/read với ids', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ updated: 2 });
    await thongBaoCall('core.notify.read', { ids: ['a', 'b'] });
    expect(post).toHaveBeenCalledWith('/api/v1/notifications/read', { ids: ['a', 'b'] });
  });
  it('action khác ⇒ từ chối NOT_FOUND không có status (chuông lõi coi là "máy chủ chưa gắn" ⇒ không vẽ)', async () => {
    await expect(thongBaoCall('core.notify.prefs', {})).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('moDuongDan — mở đường dẫn của thông báo', () => {
  it('đường trong app ⇒ chuyển màn', () => {
    const nav = vi.fn();
    moDuongDan('/mua-hang/chung-tu?id=1', nav);
    expect(nav).toHaveBeenCalledWith('/mua-hang/chung-tu?id=1');
  });
  it('đường ngoài (https) ⇒ tab mới, không chuyển màn', () => {
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    const nav = vi.fn();
    moDuongDan('https://example.com/x', nav);
    expect(open).toHaveBeenCalledWith('https://example.com/x', '_blank', 'noopener');
    expect(nav).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('NotificationBell của lõi với dữ liệu app', () => {
  const item = { id: '1', source: 'approval', title: 'Phiếu chờ duyệt', body: 'PC0001', link: '/quy/phieu-chi', createdAt: '2026-12-10T08:00:00Z', read: false };
  it('chuông + số chưa đọc', () => {
    const h = renderToStaticMarkup(<NotificationBell call={thongBaoCall} initial={{ items: [item], unread: 1 }} />);
    expect(h).toContain('bz-bell-btn');
    expect(h).toContain('bz-bell-n');
    expect(h).toContain('>1<');
  });
  it('mở bảng: tiêu đề, dòng phụ, nút đánh dấu đã đọc', () => {
    const h = renderToStaticMarkup(<NotificationBell call={thongBaoCall} initial={{ items: [item], unread: 1 }} initialOpen />);
    expect(h).toContain('bz-bell-pop');
    expect(h).toContain('Phiếu chờ duyệt');
    expect(h).toContain('PC0001');
    expect(h).toContain('bz-bell-all');
  });
});
