// [2027-01-01 09:55 AM Võ Hoàng] S047-49 — lát 5: chân chứng từ chung lấy lệnh qua mô hình lệnh của lõi (ActionDef + resolveActions, cùng bộ não với DocumentActionBar của document-kit); DOM / lớp / thứ tự nút như MH11 trước lát 5 (mẫu ghi trên main), chữ vi không đổi (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { BO_CHU_APP } from '@/i18n/chu';
import * as chan from './ChanChungTu';
import { ChanChungTu, type LopChungTu, type TrangThaiChungTu } from './ChanChungTu';

// Ghi lại lời gọi vào lõi để chắc chân chứng từ dùng mô hình lệnh của lõi, không tự suy nút nào hiện / khoá.
const loiGoi: string[][] = [];
vi.mock('@bizcity/web-shell/list-actions', async (goc) => {
  const m = await goc<typeof import('@bizcity/web-shell/list-actions')>();
  return { ...m, resolveActions: ((defs, ctx, o) => { loiGoi.push(defs.map((d) => d.id)); return m.resolveActions(defs, ctx, o); }) as typeof m.resolveActions };
});

type P = Omit<ComponentProps<typeof ChanChungTu>, 'onThoat'>;
const f = () => undefined;
const du: Partial<P> = { onGhi: f, onGhiDong: f, onSua: f, onGhiSo: f, onBoGhiSo: f, onXoa: f, onLapDieuChinh: f, onHuy: f };

/** Tình huống: lớp × trạng thái × xem / sửa, rồi bận / chặn ghi / chỉ xem / thiếu nút và vài ô riêng. Tên = khoá trong bản mẫu DOM. */
function tinhHuongChan(): [string, P][] {
  const ds: [string, P][] = [];
  for (const lop of ['kinh-te', 'duyet'] as LopChungTu[]) {
    for (const tt of ['moi', 'nhap', 'da-ghi', 'da-huy'] as TrangThaiChungTu[]) {
      for (const dangXem of [false, true]) {
        const goc = `${lop}/${tt}/${dangXem ? 'xem' : 'sua'}`;
        ds.push([goc, { lop, tt, dangXem, ...du }]);
        ds.push([`${goc}/ban`, { lop, tt, dangXem, ban: true, ...du }]);
        ds.push([`${goc}/chan-ghi`, { lop, tt, dangXem, chanGhi: 'Chưa chọn nhà cung cấp', ...du }]);
        ds.push([`${goc}/chi-xem`, { lop, tt, dangXem, chiXem: 'Phiếu người khác lập', ...du }]);
        ds.push([`${goc}/trong`, { lop, tt, dangXem }]);
      }
    }
  }
  ds.push(['kinh-te/nhap/du-cho', { lop: 'kinh-te', tt: 'nhap', ...du, loi: 'Lời báo', hienTk: { value: true, onChange: f }, inSlot: <button type="button" className="btn">In</button>,
    tienIch: [{ key: 'nk', label: 'Nhật ký', onClick: f }], phai: <button type="button" className="btn">Riêng</button> }]);
  ds.push(['kinh-te/moi/tk-tat', { lop: 'kinh-te', tt: 'moi', ...du, hienTk: { value: false, onChange: f, title: 'Tip TK' } }]);
  ds.push(['kinh-te/moi/nhan-ghi-so', { lop: 'kinh-te', tt: 'moi', ...du, nhanGhiSo: 'Ghi sổ điều chỉnh', onHuyThaoTac: f }]);
  ds.push(['kinh-te/da-ghi/ban', { lop: 'kinh-te', tt: 'da-ghi', ...du, ban: true, chanGhi: 'x' }]);
  return ds;
}

const ve = (p: P) => renderToStaticMarkup(<I18nProvider initial={BO_CHU_APP}><ChanChungTu {...p} onThoat={f} /></I18nProvider>);
/** Bản mẫu DOM ghi bằng ChanChungTu trên main trước lát 5 (commit 18cfdba09). */
const MAU = JSON.parse(readFileSync(new URL('./s047-49-lat-5.mau.json', import.meta.url), 'utf8')) as Record<string, string>;

describe('S047-49 lát 5 — chân chứng từ chung qua mô hình lệnh của lõi, MH11 nhìn không đổi', () => {
  const ds = tinhHuongChan();
  it('bản mẫu phủ đủ mọi tình huống', () => {
    expect(Object.keys(MAU).sort()).toEqual(ds.map(([ten]) => ten).sort());
  });
  it.each(ds)('%s: DOM, lớp, thứ tự nút, chữ giống hệt trước lát 5', (ten, p) => {
    expect(ve(p)).toBe(MAU[ten]);
  });
  it('chân gọi resolveActions của lõi (bộ não của DocumentActionBar), không tự suy nút', () => {
    loiGoi.length = 0;
    ve({ lop: 'kinh-te', tt: 'nhap', ...du });
    expect(loiGoi).toEqual([['ghi', 'ghi-dong', 'sua', 'ghi-so', 'lap-dieu-chinh', 'huy', 'bo-ghi-so', 'xoa']]);
  });
  it('lenhChanChungTu: lệnh là ActionDef của lõi, chỉ gồm lệnh màn truyền, bấm gọi đúng hàm của màn', () => {
    const goi: string[] = [];
    const ham = (ten: string) => () => { goi.push(ten); };
    const t = (k: string) => k;
    const lenh = chan.lenhChanChungTu({ lop: 'duyet', tt: 'da-ghi', onGhi: ham('ghi'), onBoGhiSo: ham('bo'), onXoa: ham('xoa') }, t);
    expect(lenh.map((x) => x.id)).toEqual(['ghi', 'bo-ghi-so', 'xoa']);
    for (const x of lenh) x.run();
    expect(goi).toEqual(['ghi', 'bo', 'xoa']);
  });
  it('chỉ xem: mọi lệnh sửa ẩn — lõi lọc theo visibleWhen, không phải màn tự bỏ', () => {
    const t = (k: string) => k;
    const lenh = chan.lenhChanChungTu({ lop: 'kinh-te', tt: 'nhap', chiXem: 'x', ...du }, t);
    expect(lenh.length).toBeGreaterThan(0);
    expect(lenh.every((x) => x.visibleWhen?.() === false)).toBe(true);
  });
});
