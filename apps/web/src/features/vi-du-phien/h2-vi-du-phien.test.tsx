// [2026-12-23 11:02 PM Võ Hoàng] H2 — test khối ví dụ phiên: sáu trạng thái vẽ khác nhau, chỉ `ok` có số, hai ngôn ngữ, cờ chỉ bản dev, nội dung cho vungViec (WS-HK-12) (đóng góp)
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { boChu, BO_CHU_APP } from '@/i18n/chu';
import { ApiError } from '@/lib/api';
import type { PhamViPhien } from '@/lib/dung-phien-lam-viec';
import { viDuPhienBat } from './bat';
import { KHOI_MAU } from './fixture';
import { KhoiViDuView } from './KhoiViDuPhien';
import { CHU_VI_DU_PHIEN } from './messages';
import { trangThaiKhoi } from './trang-thai-khoi';
import { ViecChungTu } from './ViecChungTu';

const ve = (n: ReactNode, en = false) => renderToStaticMarkup(<I18nProvider initial={en ? boChu('en') : BO_CHU_APP}>{n}</I18nProvider>);
const some: PhamViPhien = { kind: 'some', chiNhanh: ['CN1'], lyDo: null };

describe('H2 · WS-HK-12 — trạng thái khối: ok / đang tải / lỗi / forbidden / scope rỗng / unknown', () => {
  it('mỗi câu trả lời của lõi ra đúng một trạng thái, sáu trạng thái khác nhau', () => {
    const tt = (state: string, reason: string | null = null) => trangThaiKhoi({ phien: 'san-sang', phamVi: some, dangTai: false, loi: null, ketQua: { state, reason } }).loai;
    expect(tt('ok')).toBe('ok');
    expect(tt('forbidden', 'WS-NOT-ALLOWED')).toBe('forbidden');
    expect(tt('scope_empty')).toBe('scope-rong');
    expect(tt('scope_unknown')).toBe('unknown');
    expect(tt('source_failed')).toBe('loi');
    expect(tt('source_missing')).toBe('loi');
    expect(trangThaiKhoi({ phien: 'san-sang', phamVi: some, dangTai: true, loi: null, ketQua: undefined }).loai).toBe('dang-tai');
  });

  it('không bao giờ ra ok khi không có câu trả lời state = ok (lỗi mạng, 403, phiên chưa sẵn sàng, phạm vi rỗng / chưa biết)', () => {
    const base = { phien: 'san-sang' as const, phamVi: some, dangTai: false, loi: null, ketQua: undefined };
    expect(trangThaiKhoi({ ...base, loi: new ApiError('FORBIDDEN', 'x', 403) })).toEqual({ loai: 'forbidden', lyDo: 'FORBIDDEN' });
    expect(trangThaiKhoi({ ...base, loi: new ApiError('INTERNAL_ERROR', 'x', 500) }).loai).toBe('loi');
    expect(trangThaiKhoi({ ...base, phien: 'dang-tai' }).loai).toBe('dang-tai');
    expect(trangThaiKhoi({ ...base, phien: 'khong-ghe' }).loai).toBe('scope-rong');
    expect(trangThaiKhoi({ ...base, phamVi: { kind: 'empty', chiNhanh: [], lyDo: 'WS-SEAT-EXPIRED' } })).toEqual({ loai: 'scope-rong', lyDo: 'WS-SEAT-EXPIRED' });
    expect(trangThaiKhoi({ ...base, phamVi: { kind: 'unknown', chiNhanh: [], lyDo: 'WS-SEAT-SCOPE-UNSET' } }).loai).toBe('unknown');
    expect(trangThaiKhoi({ ...base }).loai).toBe('dang-tai');
  });

  it('vẽ: sáu khối mẫu có sáu data-trang-thai và sáu câu khác nhau; chỉ khối ok có số', () => {
    const html = KHOI_MAU.map((k) => ve(<KhoiViDuView tieuDe={k.key} tt={k.tt} ketQua={k.ketQua} />));
    expect(new Set(html.map((h) => /data-trang-thai="([^"]+)"/.exec(h)![1])).size).toBe(6);
    expect(new Set(html.map((h) => /data-nhan-trang-thai="[^"]*">([^<]+)</.exec(h)![1])).size).toBe(6);
    html.forEach((h, i) => expect(h.includes('data-so')).toBe(KHOI_MAU[i]!.tt.loai === 'ok'));
    expect(html[0]).toContain('Phiếu chờ duyệt');
    expect(html[0]).toContain('href="/app/vi-du"');
  });

  it('khối ok nhưng nguồn chưa đủ: vẫn có số, kèm cảnh báo nguồn thiếu', () => {
    const h = ve(<KhoiViDuView tieuDe="k" tt={{ loai: 'ok', lyDo: null }} ketQua={{ state: 'ok', reason: null, sourceState: 'missing', rows: [] }} />);
    expect(h).toContain('data-nguon-thieu');
    expect(h).toContain(CHU_VI_DU_PHIEN.vi['khoi.nguon_thieu']);
  });

  it('hai ngôn ngữ: bộ khoá vi = en; bản en vẽ chữ en', () => {
    expect(Object.keys(CHU_VI_DU_PHIEN.en).sort()).toEqual(Object.keys(CHU_VI_DU_PHIEN.vi).sort());
    const h = ve(<KhoiViDuView tieuDe="k" tt={{ loai: 'forbidden', lyDo: 'WS-NOT-ALLOWED' }} />, true);
    expect(h).toContain('This seat may not see the block (WS-NOT-ALLOWED)');
  });
});

describe('H2 · H4 — nội dung cho vungViec của khung chứng từ', () => {
  it('có dữ liệu mẫu thì vẽ khối; không blockKey và không mẫu thì không vẽ gì (khung giữ như cũ)', () => {
    expect(ve(<ViecChungTu mau={KHOI_MAU[2]} />)).toContain('data-trang-thai="loi"');
    expect(ve(<ViecChungTu />)).toBe('');
  });
});

describe('H2 — ví dụ chỉ mở ở bản dev khi bật cờ, không menu / route', () => {
  it('bản sản xuất luôn tắt; bản dev bật bằng VITE_VI_DU_PHIEN', () => {
    expect(viDuPhienBat({ DEV: false, VITE_VI_DU_PHIEN: '1' })).toBe(false);
    expect(viDuPhienBat({ DEV: true, VITE_VI_DU_PHIEN: '1' })).toBe(true);
    expect(viDuPhienBat(undefined)).toBe(false);
  });
  it('App.tsx gắn ví dụ sau cờ, tải lười; không có route hay mục menu nào trỏ tới ví dụ', () => {
    const goc = path.resolve(__dirname, '../../..');
    const app = fs.readFileSync(path.join(goc, 'src/App.tsx'), 'utf8');
    expect(app).toMatch(/\{viDuPhienBat\(\) && <Suspense fallback=\{null\}><ViDuPhienDev \/><\/Suspense>\}/);
    expect(app).toContain("lazy(() => import('./features/vi-du-phien/ViDuPhienDev'))");
    for (const tep of ['src/pages.tsx', 'src/layout/menu.ts']) {
      if (fs.existsSync(path.join(goc, tep))) expect(fs.readFileSync(path.join(goc, tep), 'utf8')).not.toContain('vi-du-phien');
    }
  });
});
