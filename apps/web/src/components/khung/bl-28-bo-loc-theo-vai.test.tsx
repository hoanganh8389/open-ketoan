// [2026-12-22 09:04 AM Võ Hoàng] BL-28 — "Bộ lọc của tôi" nối bộ lọc dùng chung của lõi (`core.views.shared.*`) qua máy chủ: đọc / lưu / xoá đi đúng route,
//   vai được chọn gửi kèm khi lưu; máy chủ lọc theo vai (UAT80) (đóng góp)
// [2026-12-23 09:25 AM Võ Hoàng] BL-28 — ô chọn vai khi chia sẻ: danh sách vai đưa cho `SharedRolesProvider` của lõi lấy từ ROLES có sẵn, nhãn theo ngôn ngữ (UAT80) (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { sharedViewsOff } from '@bizcity/web-shell/saved-views-model';
import { makeT } from '@bizcity/web-shell/i18n';
import { ROLES } from '@ketoan/contracts';
import { boChu } from '@/i18n/chu';
import { boLocMayChu, type BoLocChung, type TuyChonMayChu } from '@/lib/tuy-chon-may-chu';
import { vaiChiaSe } from './BoLocCuaToi';

const MAN = 'mua-hang.chung-tu';
const mayChuGia = (chung?: BoLocChung): TuyChonMayChu => ({ doc: vi.fn(async () => ({})), ghi: vi.fn(async () => undefined), ...(chung ? { chung } : {}) });
const chungGia = () => ({
  ds: vi.fn(async (screen: string) => ({ items: [{ name: 'Chờ ghi sổ', search: 'f.status.eq=cho', scope: 'tenant', roles: ['accountant'], screen }], canWrite: true })),
  luu: vi.fn(async () => ({ views: [] })),
  xoa: vi.fn(async () => ({ views: [], removed: true })),
});

describe('BL-28 — bộ lọc dùng chung qua máy chủ (UAT80)', () => {
  it('UAT80 danh sách bộ lọc dùng chung đọc từ máy chủ theo mã màn, giữ nguyên vai máy chủ trả', async () => {
    const chung = chungGia();
    const r = await boLocMayChu(mayChuGia(chung), null, 'goc', MAN)('core.views.shared.list', { screen: MAN }) as { items: { roles: string[] }[] };
    expect(chung.ds).toHaveBeenCalledWith(MAN);
    expect(r.items[0]?.roles).toEqual(['accountant']);
  });

  it('UAT80 lưu dùng chung gửi tên, chuỗi lọc, phạm vi và vai được chọn; không gửi kèm mã màn trong thân', async () => {
    const chung = chungGia();
    await boLocMayChu(mayChuGia(chung), null, 'goc', MAN)('core.views.shared.save', { screen: MAN, name: 'Kho chờ nhập', search: 'f.kho.eq=K1', scope: 'tenant', roles: ['storekeeper'] });
    expect(chung.luu).toHaveBeenCalledWith(MAN, { name: 'Kho chờ nhập', search: 'f.kho.eq=K1', scope: 'tenant', roles: ['storekeeper'] });
  });

  it('BL-28 xoá bộ lọc dùng chung đi route xoá của máy chủ', async () => {
    const chung = chungGia();
    await boLocMayChu(mayChuGia(chung), null, 'goc', MAN)('core.views.shared.delete', { screen: MAN, name: 'Kho chờ nhập', scope: 'tenant' });
    expect(chung.xoa).toHaveBeenCalledWith(MAN, { name: 'Kho chờ nhập', scope: 'tenant' });
  });

  it('BL-28 cửa không có bộ lọc dùng chung ⇒ lõi ẩn phần dùng chung như trước', async () => {
    const e = await boLocMayChu(mayChuGia(), null, 'goc', MAN)('core.views.shared.list', { screen: MAN }).catch((x: unknown) => x);
    expect(sharedViewsOff(e)).toBe(true);
  });
});

describe('BL-28 — ô chọn vai khi chia sẻ bộ lọc (UAT80)', () => {
  it('UAT80 ô chọn vai đưa đúng các vai của đơn vị (ROLES), không tự thêm vai', () => {
    expect(vaiChiaSe(makeT('vi', boChu('vi').catalogs)).map((v) => v.key).sort()).toEqual(Object.values(ROLES).sort());
  });

  it('UAT80 nhãn vai theo ngôn ngữ đang dùng, không lộ mã khoá', () => {
    const vi = vaiChiaSe(makeT('vi', boChu('vi').catalogs));
    const en = vaiChiaSe(makeT('en', boChu('en').catalogs));
    // [2026-12-27 07:58 AM Nguyễn Văn Thủy] HT12-CHUAN — vai hệ thống chỉ còn owner + staff (vai cũ đã bỏ ở 0276); vị trí nền chờ lõi nhận ở bộ lọc dùng chung (đóng góp)
    expect(vi.find((v) => v.key === 'staff')?.label).toBe('Thành viên');
    expect(en.find((v) => v.key === 'staff')?.label).toBe('Member');
    expect(vi.find((v) => v.key === 'owner')?.label).toBe('Chủ đơn vị');
    for (const v of [...vi, ...en]) expect(v.label).not.toMatch(/erp\.role|ketoan:/);
  });
});
