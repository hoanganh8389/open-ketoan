// [2026-12-21 08:10 PM kiennt] BL-01 — test UAT34: trống vì thiếu quyền / thiếu dữ liệu không hiện thành hết việc (FR34) (đóng góp)
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApiError } from '@/lib/api';
import { NGUON_GOC, nguonCaBan, nguonKhongQuyen, trangThaiNguon, viecTrong, type NguonViec } from './nguonViec';
import { NguonDaDoc, ViecTrong } from './ViecPanel';

const HET_VIEC = 'Không có việc cần xử lý';
const daDoc = (keys: string[]): NguonViec[] => NGUON_GOC.filter((n) => keys.includes(n.key)).map((n) => ({ ...n, state: 'ok' }));
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe('BL-01 trạng thái từng nguồn việc (FR34)', () => {
  it('UAT34 Dũng ngày 19/12 chưa có phân công hiệu lực: câu thiếu quyền, không phải hết việc; mọi nguồn "Không được cấp quyền", không hiện số 0', () => {
    const nguon = nguonKhongQuyen();
    expect(nguon.length).toBeGreaterThanOrEqual(3);
    expect(nguon.every((n) => n.state === 'denied')).toBe(true);
    const t = viecTrong({ coQuyen: false, nguon });
    expect(t.kind).toBe('denied');
    const trong = html(createElement(ViecTrong, { trong: t }));
    expect(trong).toContain('chưa có phân công hiệu lực');
    expect(trong).toContain('thiếu quyền, không phải hết việc');
    expect(trong).not.toContain(HET_VIEC);
    const bang = html(createElement(NguonDaDoc, { nguon }));
    expect(bang).toContain('Không được cấp quyền');
    expect(bang).toContain('Không hiện số 0');
    expect(bang).not.toMatch(/>0</);
  });

  it('UAT34 Mai thấy nguồn ca bán thiếu CH Tam Dương: "Chưa nhận đủ dữ liệu", nêu cửa hàng và lần gửi cuối; thanh việc không báo hết việc', () => {
    const caBan = nguonCaBan({
      enabled: true, isLoading: false, error: null,
      data: {
        date: '2026-12-18', expected: 3, sent: 2, missingCount: 1, missing: [{ code: 'CH07', name: 'CH Tam Dương' }],
        stores: [
          { code: 'CH07', name: 'CH Tam Dương', status: 'missing', lastReceivedAt: '2026-12-17T14:40:00.000Z' },
          { code: 'CH01', name: 'CH Phú Thọ', status: 'sent', lastReceivedAt: '2026-12-18T14:00:00.000Z' },
          { code: 'CH02', name: 'CH Việt Trì', status: 'sent', lastReceivedAt: '2026-12-18T14:10:00.000Z' },
        ],
      },
    });
    expect(caBan.state).toBe('missing');
    expect(caBan.detail).toContain('CH Tam Dương');
    expect(caBan.detail).toContain('17/12 21:40');
    const nguon = [...daDoc(['mua', 'cong-no', 'hang-viec']), caBan];
    const t = viecTrong({ coQuyen: true, nguon });
    expect(t.kind).toBe('partial');
    expect(html(createElement(ViecTrong, { trong: t }))).not.toContain(HET_VIEC);
    const bang = html(createElement(NguonDaDoc, { nguon }));
    expect(bang).toContain('Chưa nhận đủ dữ liệu');
    expect(bang).toContain('CH Tam Dương');
  });

  it('UAT34 nguồn trả 403 thì "Không được cấp quyền", không hiện "Không có việc", không hiện số 0; 5xx là Lỗi; 404 (máy chủ không có nguồn) thì ẩn', () => {
    expect(trangThaiNguon({ enabled: true, isLoading: false, error: new ApiError('FORBIDDEN', 'Không có quyền', 403) })).toBe('denied');
    expect(trangThaiNguon({ enabled: true, isLoading: false, error: new ApiError('INTERNAL_ERROR', 'Máy chủ trả lỗi 500', 500) })).toBe('error');
    expect(trangThaiNguon({ enabled: true, isLoading: false, error: new ApiError('NOT_FOUND', 'Không có', 404) })).toBe('absent');
    expect(trangThaiNguon({ enabled: false, isLoading: false, error: null })).toBe('denied');
    expect(trangThaiNguon({ enabled: true, isLoading: true, error: null })).toBe('loading');
    expect(trangThaiNguon({ enabled: true, isLoading: false, error: null })).toBe('ok');
    const nguon = daDoc(['mua', 'cong-no', 'hang-viec']).map((n) => (n.key === 'mua' ? { ...n, state: 'denied' as const } : n));
    const t = viecTrong({ coQuyen: true, nguon });
    expect(t.kind).toBe('partial');
    const trong = html(createElement(ViecTrong, { trong: t }));
    expect(trong).not.toContain(HET_VIEC);
    expect(trong).toContain('1 nguồn không được cấp quyền');
    expect(trong).not.toMatch(/>0</);
  });

  it('UAT34 mọi nguồn đã đọc và đủ dữ liệu mới là hết việc; ca bán đủ thì "Số đếm là đủ"; còn nguồn đang tải thì chưa kết luận', () => {
    const caBan = nguonCaBan({ enabled: true, isLoading: false, error: null, data: { date: '2026-12-18', expected: 2, sent: 2, missingCount: 0, missing: [], stores: [] } });
    expect(caBan.state).toBe('ok');
    const nguon = [...daDoc(['mua', 'cong-no', 'hang-viec']), caBan];
    const t = viecTrong({ coQuyen: true, nguon });
    expect(t.kind).toBe('empty');
    expect(html(createElement(ViecTrong, { trong: t }))).toContain(HET_VIEC);
    expect(html(createElement(NguonDaDoc, { nguon }))).toContain('Số đếm là đủ');
    expect(viecTrong({ coQuyen: true, nguon: [...nguon.slice(1), { ...nguon[0]!, state: 'loading' }] }).kind).toBe('loading');
  });

  it('UAT34 nguồn vắng mặt (404, chưa cài POS) không tính là thiếu, không hiện ở bảng nguồn', () => {
    const caBan = nguonCaBan({ enabled: true, isLoading: false, error: new ApiError('NOT_FOUND', 'Không có', 404) });
    expect(caBan.state).toBe('absent');
    const nguon = [...daDoc(['mua', 'cong-no', 'hang-viec']), caBan];
    expect(viecTrong({ coQuyen: true, nguon }).kind).toBe('empty');
    expect(html(createElement(NguonDaDoc, { nguon }))).not.toContain('Ca bán');
  });
});
