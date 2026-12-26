// [2026-12-26 12:45 AM Võ Hoàng] PHASE-047 — VFER-018 ở app: câu lỗi mặc định của mã lõi theo ngôn ngữ đang chọn (đóng góp)
import { afterEach, describe, expect, it } from 'vitest';
import { errorText as cauLoiTheoMa } from '@ketoan/contracts';
import { datNgonNguSo } from '@/lib/format';
import { ApiError, errorText } from '@/lib/api';

afterEach(() => datNgonNguSo('vi'));

const VI = cauLoiTheoMa('PERIOD_LOCKED', 'vi')!.message;
const EN = cauLoiTheoMa('PERIOD_LOCKED', 'en')!.message;

describe('VFER-018 — câu lỗi theo ngôn ngữ đang chọn', () => {
  it('tiếng Việt: giữ nguyên câu máy chủ gửi', () => {
    expect(errorText(new ApiError('PERIOD_LOCKED', VI, 409))).toBe(VI);
  });

  it('tiếng Anh: câu mặc định của mã lõi đổi sang bản en của lõi', () => {
    datNgonNguSo('en');
    expect(EN).not.toBe(VI);
    expect(errorText(new ApiError('PERIOD_LOCKED', VI, 409))).toBe(EN);
  });

  it('tiếng Anh: câu riêng máy chủ gửi (không phải câu mặc định) giữ nguyên', () => {
    datNgonNguSo('en');
    const rieng = 'Kỳ 2026-11 của chi nhánh CN01 đã khoá';
    expect(errorText(new ApiError('PERIOD_LOCKED', rieng, 409))).toBe(rieng);
  });

  it('tiếng Anh: mã không có trong danh mục lõi giữ nguyên câu', () => {
    datNgonNguSo('en');
    expect(errorText(new ApiError('MA_LA_CUA_APP', 'Câu của app', 400))).toBe('Câu của app');
  });

  it('tiếng Anh: chi tiết dạng danh sách vẫn nối sau câu đã đổi', () => {
    datNgonNguSo('en');
    expect(errorText(new ApiError('PERIOD_LOCKED', VI, 409, ['a', { message: 'b' }]))).toBe(`${EN}: a; b`);
  });
});
