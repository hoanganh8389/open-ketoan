// [2026-12-23 11:05 AM Võ Hoàng] PHASE-047 — VFER-015: ngôn ngữ lưu theo người (`core.me.meta.*`, khoá lõi `bizcity.ui.locale`), máy chủ là nguồn chính (đóng góp)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { datChuMay } from '@/lib/auth';
import type { TuyChonMayChu } from '@/lib/tuy-chon-may-chu';
import { dongBoNgonNgu, KHOA_NGON_NGU, luuNgonNgu } from './ngonNgu';

afterEach(() => datChuMay(null));

/** Máy chủ giả: một bản đồ khoá → giá trị của người đang đăng nhập. */
function mayChuGia(dau: Record<string, unknown> = {}, loiDoc = false) {
  const kho = { ...dau };
  const ghi = vi.fn(async (k: string, v: unknown) => { kho[k] = v; });
  const mc: TuyChonMayChu = {
    doc: async (prefix) => { if (loiDoc) throw new Error('máy chủ không trả lời'); return Object.fromEntries(Object.entries(kho).filter(([k]) => k.startsWith(prefix))); },
    ghi,
  };
  return { mc, ghi, kho };
}

describe('VFER-015 — ngôn ngữ đi theo tài khoản', () => {
  it('khoá là khoá lõi bizcity.ui.locale (lõi đã đăng ký, không khai thêm ở app)', () => {
    expect(KHOA_NGON_NGU).toBe('bizcity.ui.locale');
  });

  it('máy chủ đã có ngôn ngữ khác máy này ⇒ đổi theo máy chủ, không ghi lại', async () => {
    datChuMay('t1:u-a');
    const { mc, ghi } = mayChuGia({ 'bizcity.ui.locale': 'en' });
    const setLocale = vi.fn(async () => undefined);
    await dongBoNgonNgu('vi', setLocale, mc);
    expect(setLocale).toHaveBeenCalledWith('en');
    expect(ghi).not.toHaveBeenCalled();
  });

  it('máy chủ trùng ngôn ngữ đang hiện ⇒ không làm gì', async () => {
    datChuMay('t1:u-b');
    const { mc, ghi } = mayChuGia({ 'bizcity.ui.locale': 'en' });
    const setLocale = vi.fn(async () => undefined);
    await dongBoNgonNgu('en', setLocale, mc);
    expect(setLocale).not.toHaveBeenCalled();
    expect(ghi).not.toHaveBeenCalled();
  });

  it('máy chủ chưa có mà máy đã chọn tiếng Anh (trước VFER-015) ⇒ đẩy lên một lần', async () => {
    datChuMay('t1:u-c');
    const { mc, ghi } = mayChuGia();
    const setLocale = vi.fn(async () => undefined);
    await dongBoNgonNgu('en', setLocale, mc);
    expect(setLocale).not.toHaveBeenCalled();
    expect(ghi).toHaveBeenCalledWith('bizcity.ui.locale', 'en');
  });

  it('máy chủ chưa có, máy đang tiếng Việt (mặc định) ⇒ không ghi gì', async () => {
    datChuMay('t1:u-d');
    const { mc, ghi } = mayChuGia();
    await dongBoNgonNgu('vi', vi.fn(async () => undefined), mc);
    expect(ghi).not.toHaveBeenCalled();
  });

  it('giá trị lạ trên máy chủ ⇒ bỏ qua; chưa đăng nhập ⇒ không gọi máy chủ; máy chủ lỗi ⇒ giữ ngôn ngữ đang có', async () => {
    datChuMay('t1:u-e');
    const la = mayChuGia({ 'bizcity.ui.locale': 'fr' });
    const setLocale = vi.fn(async () => undefined);
    await dongBoNgonNgu('vi', setLocale, la.mc);
    expect(setLocale).not.toHaveBeenCalled();

    datChuMay(null);
    const chuaVao = mayChuGia({ 'bizcity.ui.locale': 'en' });
    const doc = vi.spyOn(chuaVao.mc, 'doc');
    await dongBoNgonNgu('vi', setLocale, chuaVao.mc);
    expect(doc).not.toHaveBeenCalled();

    datChuMay('t1:u-f');
    await expect(dongBoNgonNgu('vi', setLocale, mayChuGia({}, true).mc)).resolves.toBeUndefined();
    expect(setLocale).not.toHaveBeenCalled();
  });

  it('người dùng chọn ngôn ngữ ⇒ ghi lên máy chủ; chưa đăng nhập ⇒ chỉ nhớ trên máy', async () => {
    datChuMay('t1:u-g');
    const { mc, ghi } = mayChuGia();
    await luuNgonNgu('en', mc);
    expect(ghi).toHaveBeenCalledWith('bizcity.ui.locale', 'en');

    datChuMay(null);
    const khac = mayChuGia();
    await luuNgonNgu('vi', khac.mc);
    expect(khac.ghi).not.toHaveBeenCalled();
  });
});
