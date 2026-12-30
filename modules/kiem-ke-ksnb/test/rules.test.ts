// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — test thuần luật kiểm kê / KSNB (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  nowVn,
  classifyRisk, computeKpis, dueOf, emptyAgg, isOver, kpiBad, KPIS, lineDiff, lineKind, nextAlert, pickSuggestions, quyDoi, reportErrors, taskCode, taskSeries, alertCode, alertSeries,
} from '../api/domain/rules.js';
import { MAX_PHOTO_CHARS, isPhoto } from '../api/domain/photo.js';

// [2026-12-22 03:45 PM kiennt] NT-KHO-020 — RS-02: kiểm loại ảnh (đóng góp)
describe('NT-KHO-020 — ảnh vị trí hàng (RS-02)', () => {
  const url = (mime: string, bytes: number[] | string) => `data:${mime};base64,${Buffer.from(bytes as string).toString('base64')}`;
  const JPG = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1];
  it('nhận JPEG / PNG thật', () => {
    expect(isPhoto(url('image/jpeg', JPG))).toBe(true);
    expect(isPhoto(url('image/png', PNG))).toBe(true);
  });
  it('chặn SVG, HTML đội lốt JPEG, sai loại khai, không phải base64, quá trần', () => {
    expect(isPhoto(url('image/svg+xml', '<svg onload="x()"/>'))).toBe(false);
    expect(isPhoto(url('image/jpeg', '<script>x()</script>'))).toBe(false);
    expect(isPhoto(url('image/png', JPG))).toBe(false);
    expect(isPhoto('data:image/jpeg;base64,/9j/"><b>')).toBe(false);
    expect(isPhoto('data:image/jpeg;base64,')).toBe(false);
    expect(isPhoto(`data:image/jpeg;base64,/9j/${'A'.repeat(MAX_PHOTO_CHARS)}`)).toBe(false);
  });
});

describe('NT-KHO-020 — luật kiểm kê', () => {
  it('GĐ-01: vượt ngưỡng khi |lệch| ≥ 5% sổ hoặc giá trị lệch ≥ 500.000 đ; sổ 0 mà có lệch → vượt', () => {
    expect(isOver(100, 100, 50_000)).toBe(false);
    expect(isOver(100, 96, 1_000)).toBe(false); // 4%, 4.000 đ
    expect(isOver(100, 95, 1_000)).toBe(true); // 5%
    expect(isOver(1000, 999, 600_000)).toBe(true); // 0,1% nhưng 600.000 đ
    expect(isOver(0, 2, 0)).toBe(true);
    expect(isOver(0, 0, 0)).toBe(false);
  });
  it('kết quả cuối = lần hai nếu có; loại dòng', () => {
    expect(lineDiff({ c1: 7, c2: 10, book: 10 })).toBe(0);
    expect(lineKind({ c1: 7, c2: null, book: 10, cost: 0 })).toBe('Vượt ngưỡng');
    expect(lineKind({ c1: 99, c2: null, book: 100, cost: 0 })).toBe('Lệch trong ngưỡng');
    expect(lineKind({ c1: null, c2: null, book: 100, cost: 0 })).toBe('Chưa đếm');
    expect(lineKind({ c1: 100, c2: null, book: 100, cost: 0 })).toBe('Khớp');
  });
  it('ca 4–5: đếm 2 thùng 3 lẻ (thùng 12) = 27; cộng thêm cộng vào số cũ', () => {
    expect(quyDoi(2, 3, 12)).toBe(27);
    expect(quyDoi(1, 0, 12, 27)).toBe(39);
    expect(quyDoi(0, 5, 0)).toBe(5);
  });
  it('KK-07 / AC2: biên bản thiếu nguyên nhân / hướng xử lý, nguyên nhân cần giải trình, giá trị lạ', () => {
    const e = reportErrors(['A', 'B', 'C', 'D'], {
      A: { cause: 'Nghi thất thoát', handle: 'Điều chỉnh giảm' }, B: { cause: 'Không xác định', handle: 'Điều chỉnh giảm', expl: 'Đã hỏi ca tối' },
      C: { cause: 'Hàng ở vị trí khác chưa đếm' }, D: { cause: 'Tự đặt', handle: 'Điều chỉnh tăng' },
    });
    expect(e.miss).toEqual(['C']);
    expect(e.needExpl).toEqual(['A']);
    expect(e.badValue).toEqual(['D']);
  });
  it('GĐ-03: nhóm A = 20% giá trị cao nhất hoặc từng lệch 90 ngày; đến hạn trước, tối đa', () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ sku: `S${i}`, value: (10 - i) * 1000, diffIn90: i === 9, lastCounted: i < 5 ? '2026-12-18' : null }));
    const r = classifyRisk(items, '2026-12-19');
    expect(r.filter((x) => x.risk === 'A').map((x) => x.sku).sort()).toEqual(['S0', 'S1', 'S9']);
    expect(r.find((x) => x.sku === 'S2')!.risk).toBe('B');
    expect(r.find((x) => x.sku === 'S0')!.due).toBe(false); // kiểm hôm qua, chu kỳ 7 ngày
    const p = pickSuggestions(r, 3);
    expect(p.map((x) => x.sku)).toEqual(['S9', 'S5', 'S6']);
  });
  it('mã số nhiệm vụ / cảnh báo', () => {
    expect(taskCode(taskSeries('CH02', '2026-12-19'), 3)).toBe('KK-CH02-261219-03');
    expect(alertCode(alertSeries('2026-12-19'), 12)).toBe('CB-2612-0012');
  });
});

describe('NT-KHO-020 — luật cảnh báo, chỉ số', () => {
  it('GĐ-06: Mới → Đang xác minh → Chờ giải trình → Đang xác minh → Đã kết luận; bước sai → null', () => {
    expect(nextAlert('moi', 'nhan')).toBe('dang-xac-minh');
    expect(nextAlert('dang-xac-minh', 'yeu-cau')).toBe('cho-giai-trinh');
    expect(nextAlert('cho-giai-trinh', 'giai-trinh')).toBe('dang-xac-minh');
    expect(nextAlert('dang-xac-minh', 'ket-luan')).toBe('da-ket-luan');
    expect(nextAlert('moi', 'ket-luan')).toBeNull();
    expect(nextAlert('da-ket-luan', 'nhan')).toBeNull();
  });
  it('SLA: Cao 24 giờ, Trung bình 72 giờ, Rà soát 7 ngày', () => {
    const t = new Date('2026-12-19T00:00:00Z');
    expect(dueOf(t, 'cao').toISOString()).toBe('2026-12-20T00:00:00.000Z');
    expect(dueOf(t, 'trung-binh').toISOString()).toBe('2026-12-22T00:00:00.000Z');
    expect(dueOf(t, 'ra-soat').toISOString()).toBe('2026-12-26T00:00:00.000Z');
  });
  it('chỉ số: KPI-04 / KPI-07 chưa có nguồn; ngưỡng xấu theo chiều', () => {
    const k = computeKpis({ ...emptyAgg(), counted: 10, matched: 9, over: 1, bookValue: 1_000_000, absDiffValue: 20_000, tasksDue: 2, tasksOnTime: 1 });
    expect(k).toMatchObject({ k2: 90, k3: 2, k4: null, k7: null, k8: 50, k9: 10, k10: null });
    const d = (key: string) => KPIS.find((x) => x.k === key)!;
    expect(kpiBad(d('k2'), 90)).toBe(true);
    expect(kpiBad(d('k3'), 2)).toBe(true);
    expect(kpiBad(d('k3'), 0.5)).toBe(false);
    expect(kpiBad(d('k4'), null)).toBe(false);
  });
});

// [2026-12-21 04:19 PM kiennt] NT-KHO-020 — giờ ghi chú cảnh báo theo giờ Việt Nam (đóng góp)
describe('nowVn — giờ ghi chú cảnh báo', () => {
  it('UTC 09:11 → 16:11 giờ Việt Nam; qua nửa đêm UTC+7 sang ngày sau', () => {
    expect(nowVn(new Date('2026-12-21T09:11:00Z'))).toBe('2026-12-21 16:11');
    expect(nowVn(new Date('2026-12-21T17:30:00Z'))).toBe('2026-12-22 00:30');
  });
});
