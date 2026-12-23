// [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — kiểm hợp đồng bản nháp Store Day (đọc cho lane 2, tóm tắt nghĩa vụ cho lane 4). Dữ liệu giả, không CSDL.
import { describe, expect, it } from 'vitest';
import { STORE_DAY_CONTRACT, toDutySummary, toView, type StoreDayRef } from '../src/phan-he/ke-toan/dong-ngay/contract.js';
import { apply, decideClose, newDay, slotKey, type Finding, type SourceSlot, type Versions } from '../src/phan-he/ke-toan/dong-ngay/store-day.js';

const V: Versions = { rule: 'r1', authz: 'a1', dataWatermark: 'w1' };
const NOW = '2026-12-21T10:00:00.000Z';
const ref: StoreDayRef = { tenant: 'T1', store: 'CH01', businessDate: '2026-12-20' };
const expected: SourceSlot[] = [{ counter: 'Q1', shift: 'C1', method: 'tien-mat' }, { counter: 'Q2', shift: 'C1', method: 'qr' }];
const input = (over: Partial<Parameters<typeof toView>[2]> = {}) => ({
  expected, receivedKeys: new Set(expected.map(slotKey)), findings: [] as Finding[], now: NOW,
  signer: { id: 'cht', canClose: true }, checkedAt: V, signingAt: V, ...over,
});

describe('BL-30 hợp đồng bản nháp Store Day', () => {
  it('bản đọc mang tên hợp đồng nháp, khoá có tenant, ba kết quả tách nhau', () => {
    const v = toView(ref, newDay('T1|CH01|2026-12-20'), input());
    expect(v).toMatchObject({ contract: STORE_DAY_CONTRACT, key: 'T1|CH01|2026-12-20', state: 'chua-dong', canClose: true, reasons: [] });
    expect(STORE_DAY_CONTRACT).toBe('store-day@0-nhap');
    expect(v.source.state).toBe('du');
    expect(v.check.state).toBe('khong-loi-chan');
  });

  it('cửa hàng im lặng: bản đọc nêu từng ô thiếu, tóm tắt nghĩa vụ đếm thiếu ≠ 0', () => {
    const v = toView(ref, newDay('k'), input({ receivedKeys: new Set() }));
    expect(v.canClose).toBe(false);
    expect(v.source.missing).toEqual(['Q1|C1|tien-mat', 'Q2|C1|qr']);
    expect(v.reasons[0]).toMatchObject({ code: 'SOURCE_MISSING' });
    expect(toDutySummary(v)).toEqual({ ...ref, state: 'chua-dong', needsReevaluation: false, missing: 2, blocking: 0, waiting: 0 });
  });

  it('khoản QR chờ: hiện ở "chờ" kèm hạn và giờ kiểm lại; chênh ± là hai dòng chặn; tóm tắt đếm riêng ba số', () => {
    const findings: Finding[] = [
      { id: 'q', code: 'QR_CHUA_VE', amount: 600_000, waitingUntil: '2026-12-21T12:00:00.000Z' },
      { id: 'a', code: 'CHENH', amount: 200_000 }, { id: 'b', code: 'CHENH', amount: -200_000 },
    ];
    const v = toView(ref, newDay('k'), input({ findings }));
    expect(v.check.waiting).toEqual([{ id: 'q', code: 'QR_CHUA_VE', amount: 600_000, waitingUntil: '2026-12-21T12:00:00.000Z' }]);
    expect(v.check.blocking.map((f) => f.id)).toEqual(['a', 'b']);
    expect(v.nextRecheckAt).toBe('2026-12-21T12:00:00.000Z');
    expect(toDutySummary(v)).toMatchObject({ missing: 0, blocking: 2, waiting: 1 });
  });

  it('ngày đã đóng: không đóng lại được (canClose=false) cho tới khi cần đánh giá lại; lịch sử và lần kiểm đi kèm', () => {
    const d = decideClose({ ...ref, ...input() });
    const r = apply(newDay(d.key), { type: 'close', by: 'cht', expectedRev: 0, decision: d });
    if (!r.ok) throw new Error('setup');
    const v = toView(ref, r.record, input());
    expect(v).toMatchObject({ state: 'da-dong', rev: 1, canClose: false });
    expect(v.history).toHaveLength(1);
    const late = apply(r.record, { type: 'late-data' });
    const v2 = toView(ref, late.record, input());
    expect(v2).toMatchObject({ needsReevaluation: true, canClose: true });
    expect(v2.checks).toHaveLength(2);
    expect(toDutySummary(v2).needsReevaluation).toBe(true);
  });

  it('người xem không có quyền đóng: canClose=false, lý do nêu quyền thiếu — không ẩn nút sai sự thật', () => {
    const v = toView(ref, newDay('k'), input({ signer: { id: 'nv', canClose: false } }));
    expect(v.canClose).toBe(false);
    expect(v.reasons[0]?.message).toContain('pos:close-day');
  });
});
