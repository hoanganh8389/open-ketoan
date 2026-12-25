// [2026-12-25 09:15 AM Võ Hoàng] BH31 — bước 3: test thẻ / nhãn Chờ Store Day ở ACC14 (chỉ đọc) (đóng góp)
/**
 * BH31-B3-W · ACC14 "Chờ Store Day" (NT-BH-141 D-SDRT-6): chứng từ máy bán đang chờ được gắn nhãn, không nhầm là đã ghi;
 * thẻ lọc bằng tham số sẵn có của GET /api/v1/documents (status=pending, sourceSystem=pos); chữ có đủ vi + en.
 */
import { describe, expect, it } from 'vitest';
import { messages } from '../../../../../modules/pos/web/messages';
import { STORE_DAY_QUERY, STORE_DAY_TAB, laChoStoreDay } from './store-day';

const cho = { status: 'pending', postedVersion: null, sourceSystem: 'pos', errorMessage: null, cancelRequestedAt: null };

describe('BH31-B3-W · ACC14 Chờ Store Day (chỉ đọc)', () => {
  it('nhãn chỉ cho chứng từ máy bán đang chờ hoặc bị cổng Store Day giữ', () => {
    expect(laChoStoreDay(cho)).toBe(true);
    expect(laChoStoreDay({ ...cho, sourceSystem: 'wp', errorMessage: 'Chờ Store Day: ngày chưa đóng; ghi sổ sau khi đóng ngày và chuyển sổ (SD-HOLD)' })).toBe(true);
    expect(laChoStoreDay({ ...cho, status: 'posted' })).toBe(false);
    expect(laChoStoreDay({ ...cho, status: 'error' })).toBe(false);
    expect(laChoStoreDay({ ...cho, status: 'cancelled' })).toBe(false);
    expect(laChoStoreDay({ ...cho, cancelRequestedAt: '2026-11-16T10:00:00Z' })).toBe(false);
    expect(laChoStoreDay({ ...cho, postedVersion: 1 })).toBe(false);
    expect(laChoStoreDay({ ...cho, sourceSystem: 'manual' })).toBe(false);
  });

  it('thẻ lọc bằng tham số sẵn có của danh sách chứng từ', () => {
    expect(STORE_DAY_TAB).toBe('store-day');
    expect(STORE_DAY_QUERY).toEqual({ status: 'pending', sourceSystem: 'pos' });
  });

  it('chữ mới có đủ vi + en', () => {
    for (const k of ['sd.tab', 'sd.badge', 'sd.badge_tip', 'sd.note', 'sd.empty', 'cn.doc_acc_cancelled', 'cn.doc_acc_error'] as const) {
      expect(messages.vi[k], k).toBeTruthy();
      expect(messages.en[k], k).toBeTruthy();
    }
  });
});
