// [2026-12-22 09:04 AM Võ Hoàng] BL-28 — "Bộ lọc của tôi" nối bộ lọc dùng chung của lõi (`core.views.shared.*`) qua máy chủ: đọc / lưu / xoá đi đúng route,
//   vai được chọn gửi kèm khi lưu; máy chủ lọc theo vai (UAT80) (đóng góp)
// [2026-12-23 09:25 AM Võ Hoàng] BL-28 — ô chọn vai khi chia sẻ: danh sách vai đưa cho `SharedRolesProvider` của lõi lấy từ ROLES có sẵn, nhãn theo ngôn ngữ (UAT80) (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { sharedViewsOff } from '@bizcity/web-shell/saved-views-model';
import { boLocMayChu, type BoLocChung, type TuyChonMayChu } from '@/lib/tuy-chon-may-chu';
import { vaiChiaSe } from './BoLocCuaToi';
import { TEN_VI_TRI } from './vai-chia-se-messages';
import VAI_TRO_NEN from '../../../../../modules/phan-quyen/vai-tro-nen.json';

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

// [2026-12-28 10:42 PM Johnny Chu - Chu Hoàng Anh] BL-28-VITRI — sau HT12-CHUAN: ô chọn vai = vai trò loại công việc máy chủ trả (vị trí nền + biến thể), không còn ROLES
describe('BL-28 — ô chọn vai khi chia sẻ bộ lọc (UAT80)', () => {
  const DS = [
    { code: 'vitri_ke_toan_tong_hop', label: 'Kế toán tổng hợp' },
    { code: 'vitri_quan_ly_kho_thu_kho', label: 'Quản lý kho / Thủ kho' },
    { code: 'cua-hang-truong', label: 'Cửa hàng trưởng Q1' },
  ];

  it('UAT80 ô chọn vai đưa đúng các vai trò máy chủ trả, cùng thứ tự, không tự thêm vai hệ thống', () => {
    expect(vaiChiaSe(DS, 'vi').map((v) => v.key)).toEqual(['vitri_ke_toan_tong_hop', 'vitri_quan_ly_kho_thu_kho', 'cua-hang-truong']);
    expect(vaiChiaSe([], 'vi')).toEqual([]);
  });

  it('UAT80 vị trí nền nhãn theo ngôn ngữ đang dùng; biến thể giữ tên đơn vị đặt; không lộ mã khoá', () => {
    const vi = vaiChiaSe(DS, 'vi');
    const en = vaiChiaSe(DS, 'en');
    expect(vi[0]?.label).toBe('Kế toán tổng hợp');
    expect(en[0]?.label).toBe('General accountant');
    expect(en[1]?.label).toBe('Warehouse manager / Storekeeper');
    expect(vi[2]?.label).toBe('Cửa hàng trưởng Q1');
    expect(en[2]?.label).toBe('Cửa hàng trưởng Q1');
    for (const v of [...vi, ...en]) expect(v.label).not.toMatch(/vitri_|erp\.role|ketoan:/);
  });

  it('BL-28 mọi vị trí nền đều có tên tiếng Việt và tiếng Anh, tiếng Việt khớp vai-tro-nen.json', () => {
    for (const x of VAI_TRO_NEN.items) {
      expect(TEN_VI_TRI.vi[x.code]).toBe(x.label);
      expect(TEN_VI_TRI.en[x.code]?.length).toBeGreaterThan(0);
    }
    expect(Object.keys(TEN_VI_TRI.en).sort()).toEqual(VAI_TRO_NEN.items.map((x) => x.code).sort());
  });
});
