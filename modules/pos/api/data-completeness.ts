// [2026-12-21 05:40 PM kiennt] BL-08 — action đọc độ đủ dữ liệu từng cửa hàng ngày D (FR21, UAT21) (đóng góp)
/**
 * GET /api/v1/m/pos/data-completeness?date&branches — BL-08. Bao nhiêu cửa hàng đã gửi dữ liệu ngày D, cửa hàng nào chưa, doanh thu
 * của phần đã gửi. Đọc bảng của module (mod_pos.shifts) và khung nhìn Core đã khai (bizcity_read.branches); tính ở domain/data-completeness.ts.
 * Tham số `branches` (mã, cách nhau dấu phẩy) là tham số lọc chi nhánh chuẩn: người bị giới hạn chi nhánh được máy chủ ép về phạm vi của họ.
 */
import { defineAction, sql, z } from '@bizcity/module-sdk';
import { branchList } from './admin.js';
import { dataCompleteness, minusDays, WINDOW_DAYS, type CompletenessShift, type CompletenessStore, type MethodAmount } from './domain/data-completeness.js';
import { todayVn } from './read.js';

/** report.byPayment lúc chốt ca ⇒ danh sách tiền theo hình thức; dòng lạ bị bỏ (không đoán số). */
function byPaymentOf(v: unknown): MethodAmount[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    const r = x as { method?: unknown; name?: unknown; amount?: unknown };
    const amount = Number(r.amount);
    return typeof r.method === 'string' && Number.isFinite(amount) ? [{ method: r.method, name: typeof r.name === 'string' ? r.name : r.method, amount }] : [];
  });
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// [2026-12-26 07:50 PM Johnny Chu - Chu Hoàng Anh] BL-08-NOI — chi tiết ca × hình thức thanh toán (làm thay lane 4 theo lệnh chủ 26/12)
const methodAmount = z.object({ method: z.string(), name: z.string(), amount: z.number() });
const shopSchema = z.object({
  code: z.string(), name: z.string(), status: z.enum(['sent', 'missing']), closedShifts: z.number(), openShifts: z.number(),
  revenue: z.number().nullable(), lastReceivedAt: z.string().nullable(),
  shifts: z.array(z.object({ shiftId: z.string(), status: z.enum(['open', 'closed']), openedAt: z.string(), closedAt: z.string().nullable(), total: z.number().nullable(), byPayment: z.array(methodAmount) })),
  byPayment: z.array(methodAmount),
});

export default defineAction({
  // [2026-12-21 10:47 AM Võ Hoàng] sửa mã action: lõi đòi <module>.<thực thể>.<động từ> (≥ 3 phần) — mã 2 phần làm API không khởi động; đường dẫn HTTP giữ nguyên
  id: 'pos.report.data-completeness', title: 'Độ đủ dữ liệu từng cửa hàng theo ngày', tags: ['Quản trị bán lẻ'],
  description: 'Cửa hàng phải gửi = đơn vị còn hoạt động đã từng mở ca POS tính tới ngày D, kể cả nơi đã im lặng lâu; đã gửi = có ca đã chốt mở trong ngày D (giờ Việt Nam). '
    + 'Trả số phải gửi, số đã gửi, danh sách chưa gửi, doanh thu của phần đã gửi (chưa gồm cửa hàng chưa gửi) và từng cửa hàng; cửa hàng chưa gửi có doanh thu null (Chưa nhận). '
    + 'Mỗi cửa hàng kèm các ca của ngày D và tiền theo hình thức thanh toán của từng ca đã chốt (ca × hình thức), cộng tổng theo hình thức của cửa hàng và của cả bảng.',
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ date: day.optional(), branches: z.string().max(4000).optional() }),
  output: z.object({
    date: z.string(), windowFrom: z.string(), expected: z.number(), sent: z.number(), missingCount: z.number(),
    missing: z.array(z.object({ code: z.string(), name: z.string() })), revenue: z.number(), byPayment: z.array(methodAmount), stores: z.array(shopSchema),
  }),
  expose: { http: { method: 'GET', path: '/data-completeness' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const date = i.date ?? todayVn();
    const from = minusDays(date, WINDOW_DAYS - 1);
    const branches = branchList(i.branches);
    const only = (col: string) => (branches.length ? sql`AND ${sql.ref(col)} IN (${sql.join(branches)})` : sql``);
    const stores: CompletenessStore[] = (await sql<{ code: string; name: string | null; is_active: boolean | null }>`
      SELECT code, name, is_active FROM bizcity_read.branches WHERE true ${only('code')}`.execute(tx)).rows
      .map((b) => ({ code: b.code, name: b.name ?? '', isActive: b.is_active !== false }));
    const shifts: CompletenessShift[] = (await sql<{ shift_id: string; branch_code: string; status: 'open' | 'closed'; opened_at: Date; closed_at: Date | null; total: string | null; by_payment: unknown }>`
      SELECT shift_id, branch_code, status, opened_at, closed_at, report->>'total' AS total, report->'byPayment' AS by_payment
        FROM mod_pos.shifts
       WHERE (opened_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ${from} AND ${date} ${only('branch_code')}
      UNION ALL
      -- [2026-12-21 09:55 PM Johnny Chu - Chu Hoàng Anh] BL-08: cửa hàng không có ca nào trong khoảng trên ⇒ lấy ca gần nhất trước đó, để nơi im lặng lâu vẫn bị báo thiếu
      SELECT s.shift_id, s.branch_code, s.status, s.opened_at, s.closed_at, s.report->>'total' AS total, s.report->'byPayment' AS by_payment
        FROM bizcity_read.branches b
        CROSS JOIN LATERAL (SELECT * FROM mod_pos.shifts x WHERE x.branch_code = b.code
                             AND x.opened_at < (${date}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
                             ORDER BY x.opened_at DESC LIMIT 1) s
       WHERE s.opened_at < ${from}::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' ${only('b.code')}`.execute(tx)).rows
      .map((s) => ({
        shiftId: s.shift_id, branchCode: s.branch_code, status: s.status, openedAt: s.opened_at.toISOString(), closedAt: s.closed_at?.toISOString() ?? null,
        total: s.status === 'closed' ? Number(s.total ?? 0) : null,
        byPayment: s.status === 'closed' ? byPaymentOf(s.by_payment) : [],
      }));
    return dataCompleteness({ date, stores, shifts });
  }),
});
