// [2026-12-12 11:00 AM kiennt] TAI-LAI — thẻ nhớ đường dẫn không còn màn không được dựng (dựng ra là kéo cả ứng dụng về Tổng quan) (đóng góp)
import { describe, expect, it } from 'vitest';
import { coMan } from './TabWorkspace';

describe('TAI-LAI — chỉ mở thẻ cho đường dẫn có màn', () => {
  it('màn có thật', () => {
    for (const p of ['/', '/kho/chuyen-kho', '/kho/kiem-soat-noi-bo', '/nhom/ban-hang', '/app/xuat-dieu-chinh']) expect(coMan(p), p).toBe(true);
  });
  it('đường dẫn không còn màn (đổi tên / nhánh khác) bị bỏ', () => {
    for (const p of ['/kho/van-hanh', '/khong-co/man-nay', '/kho/khong-co']) expect(coMan(p), p).toBe(false);
  });
});
