// [2026-12-21 05:40 PM kiennt] BL-08 — độ đủ dữ liệu từng cửa hàng (FR21): hàm thuần, không đọc CSDL (đóng góp)
/**
 * ĐỘ ĐỦ DỮ LIỆU ngày D (BL-08, van-hanh-chuoi FR21 / UAT21). Số tổng chỉ có nghĩa khi biết bao nhiêu cửa hàng đã gửi.
 *   Cửa hàng phải gửi: đơn vị còn hoạt động đã từng mở ca POS tính tới D (kho tổng, văn phòng không bao giờ mở ca → không tính).
 *                      Im lặng bao lâu cũng vẫn phải gửi; đóng cửa hàng thì ngừng hoạt động đơn vị ở danh mục.
 *   Người gọi đưa vào: mọi ca trong WINDOW_DAYS ngày tới D, cộng ca gần nhất của cửa hàng không có ca nào trong khoảng đó.
 *   Đã gửi ngày D:     có ít nhất một ca ĐÃ CHỐT mở trong ngày D (giờ Việt Nam). Ca đang mở chưa tính.
 *   Doanh thu ngày D:  cộng tổng (report.total) của các ca đã chốt mở trong ngày D. Cửa hàng chưa gửi: null ("Chưa nhận"), không phải 0.
 * Nhận bù một ca của cửa hàng chưa gửi ⇒ số đã gửi tăng 1 và doanh thu tăng đúng bằng tổng ca đó.
 * Chi tiết ca × hình thức (BL-08-NOI): mỗi ca của ngày D kèm tiền theo hình thức thanh toán (report.byPayment lúc chốt ca); mỗi cửa hàng
 *   và cả bảng có tổng theo hình thức của các ca đã chốt. Không bù trừ giữa ca. POS chưa có thực thể quầy: một chi nhánh chỉ một ca mở
 *   (NT-BH-007 Q3), nên mức quầy hiện bằng mức cửa hàng — nhiều quầy cùng mở là câu chờ chủ chốt (lane-4-trongkien125.md, Q-BL08-1).
 */
import { roundMoney } from '@bizcity/module-sdk';

export const WINDOW_DAYS = 30;

export interface CompletenessStore { code: string; name: string; isActive: boolean }
export interface CompletenessShift {
  shiftId: string; branchCode: string; status: 'open' | 'closed';
  /** ISO, UTC. */
  openedAt: string; closedAt: string | null;
  /** Tổng của ca đã chốt (report.total); ca đang mở: null. */
  total: number | null;
  /** [2026-12-26 07:50 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — tiền theo hình thức của ca đã chốt (report.byPayment); ca đang mở: []. */
  byPayment?: MethodAmount[];
}
/** Tiền một hình thức thanh toán (mã, tên lúc chốt ca, số tiền). */
export interface MethodAmount { method: string; name: string; amount: number }
/** Một ca của ngày D trong chi tiết ca × hình thức. */
export interface CompletenessShiftDetail { shiftId: string; status: 'open' | 'closed'; openedAt: string; closedAt: string | null; total: number | null; byPayment: MethodAmount[] }
export interface StoreCompleteness {
  code: string; name: string; status: 'sent' | 'missing';
  closedShifts: number; openShifts: number;
  /** Doanh thu ngày D; null = Chưa nhận. */
  revenue: number | null;
  /** Lúc chốt ca muộn nhất tính tới D (giờ nhận dữ liệu cuối); null = chưa từng chốt. */
  lastReceivedAt: string | null;
  /** Các ca mở trong ngày D (cả ca đang mở), theo giờ mở. */
  shifts: CompletenessShiftDetail[];
  /** Tổng theo hình thức của các ca đã chốt trong ngày D; chưa gửi: []. */
  byPayment: MethodAmount[];
}
export interface Completeness {
  date: string; windowFrom: string;
  expected: number; sent: number; missingCount: number;
  missing: { code: string; name: string }[];
  /** Doanh thu của các cửa hàng đã gửi — chưa gồm cửa hàng chưa gửi. */
  revenue: number;
  /** Tổng theo hình thức của các cửa hàng đã gửi. */
  byPayment: MethodAmount[];
  stores: StoreCompleteness[];
}

/** Cộng tiền theo hình thức, không gộp hai hình thức khác mã; xếp tiền lớn trước rồi theo mã. */
export function sumByPayment(lists: readonly (readonly MethodAmount[])[]): MethodAmount[] {
  const m = new Map<string, MethodAmount>();
  for (const l of lists) for (const x of l) {
    const cur = m.get(x.method);
    m.set(x.method, { method: x.method, name: cur?.name ?? x.name, amount: roundMoney((cur?.amount ?? 0) + x.amount) });
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount || a.method.localeCompare(b.method));
}

const VN_OFFSET_MS = 7 * 3600_000;
/** Ngày (YYYY-MM-DD) giờ Việt Nam của một thời điểm ISO. */
export const vnDate = (iso: string): string => new Date(Date.parse(iso) + VN_OFFSET_MS).toISOString().slice(0, 10);
/** Lùi `days` ngày từ ngày YYYY-MM-DD. */
export const minusDays = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

export function dataCompleteness(input: { date: string; stores: CompletenessStore[]; shifts: CompletenessShift[] }): Completeness {
  const { date } = input;
  const windowFrom = minusDays(date, WINDOW_DAYS - 1);
  // [2026-12-21 09:55 PM Johnny Chu - Chu Hoàng Anh] BL-08 — không suy danh sách phải gửi từ khoảng 30 ngày: nơi im lặng lâu nhất lại là nơi biến mất khỏi bảng (open-silk L-234)
  // [2026-12-22 02:26 PM Johnny Chu - Chu Hoàng Anh] FL-SO — open-silk đổi số bài học L-229 → L-234 (#904)
  const known = input.shifts.filter((s) => vnDate(s.openedAt) <= date);
  const byStore = new Map<string, CompletenessShift[]>();
  for (const s of known) byStore.set(s.branchCode, [...(byStore.get(s.branchCode) ?? []), s]);
  const stores: StoreCompleteness[] = [];
  for (const st of input.stores) {
    const list = byStore.get(st.code);
    if (!st.isActive || !list?.length) continue;
    const today = list.filter((s) => vnDate(s.openedAt) === date);
    const closed = today.filter((s) => s.status === 'closed');
    const closedTimes = list.map((s) => s.closedAt).filter((x): x is string => !!x).sort();
    stores.push({
      code: st.code, name: st.name, status: closed.length ? 'sent' : 'missing',
      closedShifts: closed.length, openShifts: today.length - closed.length,
      revenue: closed.length ? roundMoney(closed.reduce((a, s) => a + (s.total ?? 0), 0)) : null,
      lastReceivedAt: closedTimes.at(-1) ?? null,
      shifts: [...today].sort((a, b) => a.openedAt.localeCompare(b.openedAt) || a.shiftId.localeCompare(b.shiftId)).map((s) => ({
        shiftId: s.shiftId, status: s.status, openedAt: s.openedAt, closedAt: s.closedAt, total: s.status === 'closed' ? s.total : null,
        byPayment: s.status === 'closed' ? sumByPayment([s.byPayment ?? []]) : [],
      })),
      byPayment: sumByPayment(closed.map((s) => s.byPayment ?? [])),
    });
  }
  stores.sort((a, b) => (a.status === b.status ? a.code.localeCompare(b.code) : a.status === 'missing' ? -1 : 1));
  const missing = stores.filter((s) => s.status === 'missing');
  return {
    date, windowFrom, expected: stores.length, sent: stores.length - missing.length, missingCount: missing.length,
    missing: missing.map(({ code, name }) => ({ code, name })),
    revenue: roundMoney(stores.reduce((a, s) => a + (s.revenue ?? 0), 0)),
    byPayment: sumByPayment(stores.map((s) => s.byPayment)),
    stores,
  };
}
