// [2026-12-25 04:58 PM Võ Hoàng] BA-G3-1 — L2-H3 + L2-H4: nghĩa vụ lõi pos.close-day (tắt mặc định), chênh két, ca mở, QR theo giờ chờ (đóng góp)
/**
 * ĐÓNG NGÀY CỬA HÀNG TRÊN BÀN LÀM VIỆC (nghĩa vụ lõi `pos.close-day`). Chữ chốt: docs/dac-ta-nghiep-vu/van-hanh-chuoi/BA-G3-1-DONG-NGAY-BAN-LAM-VIEC.md;
 * hội tụ: docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md (L2-H3, L2-H4, hợp đồng §5).
 *
 *   expected   khoá `bizcity.pos.close_day_enabled` tắt (mặc định) ⇒ null: lõi báo "chưa đo", không tạo nghĩa vụ nào.
 *              Bật ⇒ mỗi cửa hàng còn hoạt động đã từng mở ca tới hết ngày D (cùng luật BL-08, kể cả nơi im lặng lâu) một nghĩa vụ, nơi = chi nhánh.
 *   check      ca của cửa hàng trong ngày D (giờ Việt Nam): chưa có ca ⇒ nguồn `pos.shifts` thiếu; ca còn mở ⇒ POS-SHIFT-OPEN (chặn, kết quả pending);
 *              mỗi ca chênh két khác 0 là MỘT phát hiện POS-CASH-DIFF (chặn), không bù trừ (AC01, U30-04).
 *              Đơn QR còn chờ tiền: pendingSince = lúc lập đơn; quá `bizcity.pos.qr_wait_hours` (mặc định 24) ⇒ POS-QR-OVERDUE (chặn), chưa quá ⇒
 *              POS-QR-WAITING (chỉ báo, vẫn ký được) — cùng quy tắc withQrWait của BL-30 (U30-03).
 *              Nguồn `pos.documents` mang dấu docKey@version các chứng từ POS của chi nhánh × ngày: dữ liệu muộn đổi dấu ⇒ lõi đưa nghĩa vụ sang
 *              "cần kiểm lại". Không đưa trạng thái ghi sổ vào dấu (lần chuyển đổi trạng thái sau khi ký).
 *   quyền      xem `pos:report`, ký `pos:close-day`, mở lại `pos:close-day-reopen` (tách nhau). Ghế = vai trò đơn vị `cua-hang-truong` lập ở HT12,
 *              gán tại chi nhánh (STORE-DAY §7 dòng 14); vai chỉ đặt tên ghế, không mang quyền.
 * Ký xong lõi phát `core.duty.signed`; Kernel nghe và chuyển sổ (apps/api/src/phan-he/ke-toan/dong-ngay/theo-nghia-vu.ts, Lane 1). Module không gọi API chuyển sổ.
 */
import { createHash } from 'node:crypto';
import { defineDuty, defineMessages, sql, workspaceRegistry, type DutyCheckInput, type WorkspaceProviderContext } from '@bizcity/module-sdk';

export const CLOSE_DAY_DUTY = 'pos.close-day';
export const CLOSE_DAY_KEYS = { enabled: 'close_day_enabled', qrWaitHours: 'qr_wait_hours' } as const;
const QR_WAIT_DEFAULT_HOURS = 24;

/** Số giờ chờ QR hợp lệ (1–720); thiếu / lạ ⇒ 24 (cùng qrWaitHoursOf của BL-30). */
export function qrWaitHoursOf(v: unknown): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 720 ? n : QR_WAIT_DEFAULT_HOURS;
}

type Finding = DutyCheckInput['findings'] extends (infer F)[] | undefined ? F : never;
interface ShiftRow { shift_id: string; status: 'open' | 'closed'; difference: string | null }
interface QrRow { order_id: string; code: string; created_at: Date }

/** Phát hiện của một cửa hàng × ngày — thuần, test lại được không cần CSDL. */
export function closeDayFindings(shifts: readonly ShiftRow[], qr: readonly QrRow[], now: Date, qrWaitHours: number): { result: 'match' | 'mismatch' | 'pending'; findings: Finding[] } {
  const findings: Finding[] = [];
  for (const s of shifts) {
    if (s.status === 'open') findings.push({ code: 'POS-SHIFT-OPEN', severity: 'block', messageKey: 'pos:close_day.shift_open', refs: [`pos.shift:${s.shift_id}`], data: { shiftId: s.shift_id } });
    else if (Number(s.difference ?? 0) !== 0) {
      findings.push({ code: 'POS-CASH-DIFF', severity: 'block', messageKey: 'pos:close_day.cash_diff', refs: [`pos.shift:${s.shift_id}`], data: { shiftId: s.shift_id, difference: Number(s.difference) } });
    }
  }
  for (const o of qr) {
    const pendingSince = o.created_at.toISOString();
    const waitingUntil = new Date(o.created_at.getTime() + qrWaitHours * 3_600_000).toISOString();
    const overdue = now.getTime() >= Date.parse(waitingUntil);
    findings.push({ code: overdue ? 'POS-QR-OVERDUE' : 'POS-QR-WAITING', severity: overdue ? 'block' : 'info', messageKey: overdue ? 'pos:close_day.qr_overdue' : 'pos:close_day.qr_waiting',
      refs: [`pos.order:${o.order_id}`], data: { orderCode: o.code, pendingSince, waitingUntil } });
  }
  const result = shifts.some((s) => s.status === 'open') ? 'pending' : findings.some((f) => f.severity === 'block') ? 'mismatch' : 'match';
  return { result, findings };
}

/**
 * Cài đặt POS của đơn vị đọc trên giao dịch của lõi (provider context: tenant đã cô lập) — cùng chỗ lưu `tenants.settings.pos.*` của
 * settings.registry.json; provider không có ctx.settings. Chỉ đọc hai khoá của nghĩa vụ này.
 */
async function posSettingsOf(ctx: WorkspaceProviderContext): Promise<{ enabled: boolean; qrWaitHours: number }> {
  const r = (await sql<{ enabled: unknown; qr: unknown }>`
    SELECT settings->'pos'->${CLOSE_DAY_KEYS.enabled} AS enabled, settings->'pos'->${CLOSE_DAY_KEYS.qrWaitHours} AS qr FROM tenants WHERE id = ${ctx.tenantId}`.execute(ctx.tx)).rows[0];
  return { enabled: r?.enabled === true || r?.enabled === 'true', qrWaitHours: qrWaitHoursOf(r?.qr) };
}

/** Mã ↔ định danh chi nhánh (nơi của nghĩa vụ là định danh, bảng của module giữ mã). */
async function branchIds(ctx: WorkspaceProviderContext): Promise<Map<string, string>> {
  const rows = (await sql<{ id: string; code: string }>`SELECT id::text AS id, code FROM branches WHERE tenant_id = ${ctx.tenantId}`.execute(ctx.tx)).rows;
  return new Map(rows.map((b) => [b.code, b.id]));
}

// [2026-12-29 12:05 PM Johnny Chu - Chu Hoàng Anh] L2-02 — chủ chốt (b) 29/12: người có quyền đóng ngày (pos:close-day) cũng xem và kiểm được nghĩa vụ
//   của cửa hàng mình, không cần pos:report (Cửa hàng trưởng lập theo STORE-DAY §7 dòng 14). Lõi nhận từ open-backend #1176 (`DutyDef.alsoSeeWith`);
//   lõi cũ bỏ qua khoá lạ ⇒ để trong biến rời (kiểu DutyDef của lõi cũ chưa có khoá này).
const XEM_THEM = { alsoSeeWith: ['pos:close-day'] as readonly string[] };

// Test của Lane 1 (bl-30-hoi-tu) khai một nghĩa vụ mẫu cùng tên khi module chưa khai; lõi không cho hai nội dung một tên ⇒ có rồi thì giữ.
if (!workspaceRegistry().duties.some((d) => d.type === CLOSE_DAY_DUTY)) {
  defineDuty({
    type: CLOSE_DAY_DUTY, ruleVersion: 1, titleKey: 'pos:close_day.title', seatRole: 'cua-hang-truong',
    permission: 'pos:report', ...XEM_THEM, signPermission: 'pos:close-day', reopenPermission: 'pos:close-day-reopen',
    async expected(ctx) {
      if (!(await posSettingsOf(ctx)).enabled) return null;
      const codes = await ctx.module(async (tx) => (await sql<{ code: string }>`
        SELECT b.code FROM bizcity_read.branches b
         WHERE b.is_active IS DISTINCT FROM false
           AND EXISTS (SELECT 1 FROM mod_pos.shifts s WHERE s.branch_code = b.code
                        AND s.opened_at < (${ctx.businessDate}::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
         ORDER BY b.code`.execute(tx)).rows.map((r) => r.code));
      const ids = await branchIds(ctx);
      return codes.filter((c) => ids.has(c)).map((c) => ({ place: { type: 'branch' as const, id: ids.get(c)! } }));
    },
    async check(ctx, duty) {
      const id = duty.place.type === 'branch' ? duty.place.id : undefined;
      const code = [...(await branchIds(ctx)).entries()].find(([, v]) => v === id)?.[0];
      if (!code) return { result: 'pending', findings: [], sources: [{ key: 'pos.shifts', labelKey: 'pos:close_day.src_shifts', state: 'missing', asOf: ctx.now.toISOString(), expected: 1, actual: 0 }] };
      const { qrWaitHours } = await posSettingsOf(ctx);
      const d = ctx.businessDate;
      const { shifts, qr, docs } = await ctx.module(async (tx) => ({
        shifts: (await sql<ShiftRow>`SELECT shift_id, status, difference::text AS difference FROM mod_pos.shifts
          WHERE branch_code = ${code} AND (opened_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = ${d}::date ORDER BY opened_at, shift_id`.execute(tx)).rows,
        qr: (await sql<QrRow>`SELECT order_id, code, created_at FROM mod_pos.orders
          WHERE branch_code = ${code} AND business_date = ${d}::date AND status = 'awaiting_payment' ORDER BY created_at, order_id`.execute(tx)).rows,
        docs: (await sql<{ k: string }>`
          SELECT doc_key || '@' || version AS k FROM mod_pos.orders WHERE branch_code = ${code} AND business_date = ${d}::date
          UNION ALL SELECT doc_key || '@1' FROM mod_pos.returns WHERE branch_code = ${code} AND business_date = ${d}::date
          ORDER BY 1`.execute(tx)).rows.map((r) => r.k),
      }));
      const { result, findings } = closeDayFindings(shifts, qr, ctx.now, qrWaitHours);
      const closed = shifts.filter((s) => s.status === 'closed').length;
      const asOf = ctx.now.toISOString();
      return {
        result, findings,
        sources: [
          { key: 'pos.shifts', labelKey: 'pos:close_day.src_shifts', state: shifts.length && closed === shifts.length ? 'complete' : 'missing', asOf, expected: Math.max(shifts.length, 1), actual: closed },
          { key: 'pos.documents', labelKey: 'pos:close_day.src_documents', state: 'complete', asOf, version: createHash('sha256').update(docs.join(',')).digest('hex').slice(0, 16), expected: docs.length, actual: docs.length },
        ],
      };
    },
  });
}

defineMessages('pos', {
  vi: {
    'close_day.title': 'Đóng ngày cửa hàng',
    'close_day.src_shifts': 'Ca bán trong ngày',
    'close_day.src_documents': 'Chứng từ máy bán trong ngày',
    'close_day.shift_open': 'Còn ca bán chưa đóng',
    'close_day.cash_diff': 'Ca có chênh két',
    'close_day.qr_overdue': 'Tiền QR chưa về, đã quá giờ chờ',
    'close_day.qr_waiting': 'Tiền QR đang chờ báo có',
  },
  en: {
    'close_day.title': 'Store day close',
    'close_day.src_shifts': 'Shifts of the day',
    'close_day.src_documents': 'POS documents of the day',
    'close_day.shift_open': 'A shift is still open',
    'close_day.cash_diff': 'Shift with a cash difference',
    'close_day.qr_overdue': 'QR payment not received past the waiting time',
    'close_day.qr_waiting': 'QR payment awaiting bank confirmation',
  },
});
