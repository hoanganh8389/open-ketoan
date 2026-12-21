// [2026-12-21 11:48 AM Võ Hoàng] BL-20 — test UAT81: người sau dùng chung máy không thấy thẻ, phiếu dở của người trước (đóng góp)
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Bộ nhớ trình duyệt giả (môi trường test là node) — đặt trước khi nạp mô-đun, vì auth dọn khoá cũ ngay lúc nạp.
const { kho } = vi.hoisted(() => {
  const tao = () => {
    const m = new Map<string, string>();
    return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) };
  };
  const kho = { local: tao(), session: tao() };
  (globalThis as Record<string, unknown>).localStorage = kho.local;
  (globalThis as Record<string, unknown>).sessionStorage = kho.session;
  // Cửa sổ cấp trên cùng (không nhúng trong khung quản trị — inFrame = false): thẻ được nhớ như trên trình duyệt thật.
  const win: Record<string, unknown> = { addEventListener: () => undefined, removeEventListener: () => undefined, location: { pathname: '/' } };
  win.parent = win;
  (globalThis as Record<string, unknown>).window = win;
  (globalThis as Record<string, unknown>).document = { addEventListener: () => undefined, visibilityState: 'visible' };
  return { kho };
});

import { chuCua, datChuMay, donKhoaKhongChu, ketPhienMay } from '@/lib/auth';
import { datGiu, layGiu } from './WindowDock';
import { loadTabs, luuThe } from './TabWorkspace';

const AN = chuCua({ id: 'u-an', tenant: { id: 't-1', code: 'DV1', name: 'Đơn vị 1' } });
const CUONG = chuCua({ id: 'u-cuong', tenant: { id: 't-1', code: 'DV1', name: 'Đơn vị 1' } });
const MAN = '/kho/chuyen-kho';
const phieu = (label: string) => ({ key: `ck:${label}`, kind: 'chuyen-kho', tab: MAN, label, dirty: true, minimized: true, draft: { ghiChu: label }, at: 1 });
/** Mọi giá trị đang nằm trong bộ nhớ trình duyệt (cả hai kho). */
const tatCaGiaTri = () => [...kho.local.m.values(), ...kho.session.m.values()].join('\n');

/** An đăng nhập, mở một thẻ và nhập dở một phiếu. */
function anLamDo() {
  datChuMay(AN);
  luuThe([{ pathname: MAN, search: '' }]);
  datGiu(phieu('Phiếu của An'));
  expect(loadTabs().map((t) => t.pathname)).toEqual([MAN]);
  expect(layGiu('chuyen-kho', MAN).map((x) => x.label)).toEqual(['Phiếu của An']);
}

beforeEach(() => {
  datChuMay(null);
  kho.local.m.clear();
  kho.session.m.clear();
});

describe('BL-20 — thẻ và phiếu dở tách theo bộ sổ và người dùng', () => {
  it('UAT81 An kết phiên, Cường vào cùng máy: không có thẻ, không có phiếu dở nào của An', () => {
    anLamDo();
    ketPhienMay();
    datChuMay(CUONG);
    expect(loadTabs()).toEqual([]);
    expect(layGiu('chuyen-kho', MAN)).toEqual([]);
    // Dọn khỏi máy, không chỉ ẩn: nội dung phiếu của An không còn trong bộ nhớ trình duyệt.
    expect(tatCaGiaTri()).not.toContain('Phiếu của An');
    expect(tatCaGiaTri()).not.toContain(MAN);
  });

  it('UAT81 phiên của An hết hạn (không đăng xuất): Cường vẫn không thấy, An vào lại còn đủ thẻ và phiếu dở', () => {
    anLamDo();
    datChuMay(null); // phiên hết hạn: bỏ chủ, không dọn
    datChuMay(CUONG);
    expect(loadTabs()).toEqual([]);
    expect(layGiu('chuyen-kho', MAN)).toEqual([]);
    datGiu(phieu('Phiếu của Cường'));
    datChuMay(AN);
    expect(loadTabs().map((t) => t.pathname)).toEqual([MAN]);
    expect(layGiu('chuyen-kho', MAN).map((x) => x.label)).toEqual(['Phiếu của An']);
  });

  it('UAT81 cùng người dùng ở hai bộ sổ: phiếu dở của bộ sổ này không hiện ở bộ sổ kia', () => {
    anLamDo();
    datChuMay(chuCua({ id: 'u-an', tenant: { id: 't-2', code: 'DV2', name: 'Đơn vị 2' } }));
    expect(loadTabs()).toEqual([]);
    expect(layGiu('chuyen-kho', MAN)).toEqual([]);
  });

  it('UAT81 chưa đăng nhập: không ghi phiếu dở, không nhớ thẻ', () => {
    luuThe([{ pathname: MAN, search: '' }]);
    datGiu(phieu('Phiếu không chủ'));
    expect(tatCaGiaTri()).toBe('');
    expect(layGiu('chuyen-kho', MAN)).toEqual([]);
  });

  it('UAT81 phiếu dở cũ không rõ của ai (khoá trước BL-20) bị xoá khi mở trang, không hiện cho ai', () => {
    const cu = JSON.stringify([phieu('Phiếu cũ không chủ')]);
    kho.local.m.set('ketoan.hop-thoai.v1', cu);
    kho.local.m.set('ketoan.tabs', JSON.stringify([{ pathname: MAN, search: '' }]));
    kho.session.m.set('ketoan.tabs', JSON.stringify([{ pathname: MAN, search: '' }]));
    donKhoaKhongChu();
    expect(tatCaGiaTri()).toBe('');
    datChuMay(CUONG);
    expect(loadTabs()).toEqual([]);
    expect(layGiu('chuyen-kho', MAN)).toEqual([]);
  });
});
