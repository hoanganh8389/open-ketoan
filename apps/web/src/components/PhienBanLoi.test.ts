// [2026-12-31 05:00 PM Johnny Chu - Chu Hoàng Anh] BRAND-V2 — chân trang dùng tên lõi hiện hành, không quay lại tên cũ
import { describe, expect, it } from 'vitest';
import { makeT } from '@bizcity/web-shell/i18n';
import { nhanPhienBanLoi } from './PhienBanLoi';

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
});
