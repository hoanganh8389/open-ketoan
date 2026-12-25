// [2026-12-23 11:05 AM Võ Hoàng] PHASE-047 — VFER-015: ngôn ngữ lưu theo người (`core.me.meta.*`, khoá lõi `bizcity.ui.locale`), máy chủ là nguồn chính (đóng góp)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { datChuMay } from '@/lib/auth';
import type { TuyChonMayChu } from '@/lib/tuy-chon-may-chu';
import { dongBoNgonNgu, KHOA_CHU_LUA_CHON, KHOA_NGON_NGU, luuNgonNgu } from './ngonNgu';

/** Bộ nhớ trình duyệt giả (test chạy ở môi trường node, không có `window`). */
const boNhoMay = new Map<string, string>();
vi.stubGlobal('window', { localStorage: { getItem: (k: string) => boNhoMay.get(k) ?? null, setItem: (k: string, v: string) => { boNhoMay.set(k, String(v)); }, removeItem: (k: string) => { boNhoMay.delete(k); } } });
afterEach(() => { datChuMay(null); boNhoMay.clear(); });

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

  // [2026-12-23 03:28 PM Võ Hoàng] PHASE-047 — VFER-015: thử trên trình duyệt thấy người sau (chưa chọn gì) nhận ngôn ngữ của người trước và bị ghi lên tài khoản — ca tái hiện (đóng góp)
  it('người trước để tiếng Anh trên máy, người sau chưa chọn gì ⇒ người sau về tiếng Việt, không ghi tiếng Anh lên tài khoản người sau', async () => {
    datChuMay('t1:u-h');
    await luuNgonNgu('en', mayChuGia().mc); // người trước chọn tiếng Anh trên máy này
    expect(boNhoMay.get(KHOA_CHU_LUA_CHON)).toBe('t1:u-h');
    datChuMay('t1:u-i');
    const { mc, ghi } = mayChuGia();
    const setLocale = vi.fn(async () => undefined);
    await dongBoNgonNgu('en', setLocale, mc);
    expect(setLocale).toHaveBeenCalledWith('vi');
    expect(ghi).not.toHaveBeenCalled();
  });

  it('chính người đó chọn tiếng Anh lúc máy chủ chưa lưu được ⇒ lần sau vẫn đẩy lên tài khoản của mình', async () => {
    datChuMay('t1:u-j');
    const hong: TuyChonMayChu = { doc: async () => ({}), ghi: async () => { throw new Error('máy chủ không trả lời'); } };
    await luuNgonNgu('en', hong);
    const { mc, ghi } = mayChuGia();
    const setLocale = vi.fn(async () => undefined);
    await dongBoNgonNgu('en', setLocale, mc);
    expect(setLocale).not.toHaveBeenCalled();
    expect(ghi).toHaveBeenCalledWith('bizcity.ui.locale', 'en');
  });
});
