// [2026-12-10 01:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 S046-9a — test lát 1: Loading / ErrorBox / Empty của app vẽ bằng State của @bizcity/web-shell, giữ câu mặc định và nút sửa nhanh
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Empty, ErrorBox, Loading } from './ui';

const ve = (n: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{n}</QueryClientProvider>);

describe('Loading — đang tải', () => {
  it('khung xương của lõi + câu mặc định của app', () => {
    const h = ve(<Loading />);
    expect(h).toContain('bz-state');
    expect(h).toContain('aria-busy="true"');
    expect(h).toContain('Đang tải…');
  });
  it('câu riêng của màn', () => {
    expect(ve(<Loading text="Đang tính số dư…" />)).toContain('Đang tính số dư…');
  });
});

describe('ErrorBox — báo lỗi', () => {
  it('lỗi rỗng ⇒ không vẽ gì', () => {
    expect(ve(<ErrorBox error={null} />)).toBe('');
    expect(ve(<ErrorBox error="" />)).toBe('');
    expect(ve(<ErrorBox error={undefined} />)).toBe('');
  });
  it('chuỗi lỗi ⇒ khối lỗi của lõi, role=alert', () => {
    const h = ve(<ErrorBox error="Kỳ đã khoá" />);
    expect(h).toContain('bz-state-error');
    expect(h).toContain('role="alert"');
    expect(h).toContain('Kỳ đã khoá');
  });
  it('phong bì lỗi máy chủ ⇒ hiện mã lỗi và mã yêu cầu', () => {
    const h = ve(<ErrorBox error={{ code: 'PERIOD_LOCKED', message: 'Kỳ đã khoá', requestId: 'req-1a2b' }} />);
    expect(h).toContain('PERIOD_LOCKED');
    expect(h).toContain('req-1a2b');
  });
  it('lỗi do cấu hình tài khoản ⇒ vẫn có nút sửa nhanh (chỗ cắm fix)', () => {
    const h = ve(<ErrorBox error="Tài khoản 131 bắt buộc phải chọn đối tượng" />);
    expect(h).toContain('sua-nhanh-loi');
    expect(h).toContain('Sửa cấu hình tài khoản 131');
  });
});

describe('Empty — trống', () => {
  it('câu mặc định của app, hình của lõi', () => {
    const h = ve(<Empty />);
    expect(h).toContain('bz-state-empty');
    expect(h).toContain('bz-empty-art');
    expect(h).toContain('Không tìm thấy bản ghi nào thỏa mãn điều kiện');
  });
  it('nút làm tiếp', () => {
    const h = ve(<Empty text="Chưa có kho" actions={<button type="button">+ Thêm</button>} />);
    expect(h).toContain('Chưa có kho');
    expect(h).toContain('bz-empty-actions');
    expect(h).toContain('+ Thêm');
  });
});
