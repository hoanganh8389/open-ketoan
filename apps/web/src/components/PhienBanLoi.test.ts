// [2026-12-31 05:00 PM Johnny Chu - Chu Hoàng Anh] BRAND-V2 — chân trang dùng tên lõi hiện hành, không quay lại tên cũ
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeT } from '@bizcity/web-shell/i18n';
import { nhanPhienBanLoi } from './PhienBanLoi';
import { boChu } from '@/i18n/chu';

describe('nhãn phiên bản lõi ở chân trang', () => {
  it('ghi Open Backend kèm số phiên bản đang chạy', () => {
    expect(nhanPhienBanLoi('0.9.18')).toBe('Open Backend phiên bản 0.9.18');
  });
  it('theo ngôn ngữ của giao diện', () => {
    expect(nhanPhienBanLoi('0.9.18', makeT('en'))).toBe('Open Backend version 0.9.18');
  });
  it('chưa có số hợp lệ thì không hiện gì', () => {
    expect([nhanPhienBanLoi(undefined), nhanPhienBanLoi(null), nhanPhienBanLoi('undefined')]).toEqual(['', '', '']);
  });
  // [2027-01-01 11:35 PM Johnny Chu - Chu Hoàng Anh] L-417 (open-backend) — chỉ dùng tên lõi đã khai: `openSilkLabel` không có trong bề mặt công khai (be-mat)
  it('không import openSilkLabel của lõi (tên chưa khai)', () => {
    const src = readFileSync(new URL('./PhienBanLoi.tsx', import.meta.url), 'utf8');
    expect(src).not.toMatch(/import[^;]*\bopenSilkLabel\b[^;]*from/);
  });
  // [2027-01-02 03:33 PM Johnny Chu - Chu Hoàng Anh] L-417 (open-backend) — khoá `footer.version` có trong bộ chữ vi và en mà app đưa vào I18nProvider (không hiện nguyên tên khoá)
  it('bộ chữ của app có khoá footer.version ở cả vi và en', () => {
    for (const [locale, chu] of [['vi', 'Open Backend phiên bản 0.9.19'], ['en', 'Open Backend version 0.9.19']] as const) {
      const t = makeT(locale, boChu(locale).catalogs);
      expect(nhanPhienBanLoi('0.9.19', t)).toBe(chu);
      expect(t('footer.version', { version: '1' })).not.toContain('footer.version');
    }
  });
});
