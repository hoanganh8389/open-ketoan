/**
 * Chốt ngày cửa hàng (BH31, docs/nghiep-vu/68): xem ngày chưa chốt, kiểm, chốt = nộp sổ chứng từ chờ của cửa hàng × ngày.
 * Phạm vi chi nhánh theo phân công (ctx.branchScope): không chọn = cả phạm vi; ngoài phạm vi → cấm.
 */
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — chốt ngày POS (đóng góp)
// [2026-12-24 04:40 PM Võ Hoàng] STORE-DAY-RT — ngày đã chốt còn chứng từ chờ kế toán ghi (cho-ghi-so) không còn là việc chốt của cửa hàng (đóng góp)
// [2026-12-25 09:19 AM Võ Hoàng] BH31 — D-SDRT-9: chi tiết ngày thêm mục lệch ke-toan-huy (đóng góp)
// [2026-12-25 08:27 AM Võ Hoàng] BH31 — bước 3: bảng / chi tiết ngày đối chiếu lười da-chuyen với Kernel trước khi đọc (kế toán ghi ở ACC14 ⇒ da-ghi); chi tiết trả soKeToan cho dòng da-chuyen (đóng góp)
// [2026-12-27 12:40 AM Võ Hoàng] L2-H9 — "ngày chưa tới" và việc cần làm theo ngày kinh doanh của từng cửa hàng (mốc cắt), không theo ngày lịch todayVn() (đóng góp)
import { Errors, defineAction, z, type ActionContext, type ActionDef } from '@bizcity/module-sdk';
import { branchList } from '../admin.js';
import { businessDayOf, dayCutoffSettings } from '../business-day.js';
import { bangChotNgay, chotNgay, chungTuChoNgay, doiChieuDaChuyen, kiemChotNgay, lechKeToanHuy } from '../ghi-so.js';
import { todayVn } from '../read.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const shop = z.string().trim().min(1).max(32);

function phamVi(ctx: Pick<ActionContext, 'branchScope'>, asked: string[]): string[] {
  const scope = ctx.branchScope;
  if (!scope) return asked;
  return asked.length ? asked.filter((b) => scope.includes(b)) : [...scope];
}
function trongPhamVi(ctx: Pick<ActionContext, 'branchScope'>, branch: string) {
  if (ctx.branchScope && !ctx.branchScope.includes(branch)) throw Errors.forbidden(`Bạn chỉ chốt được cửa hàng ${ctx.branchScope.join(', ')}`);
}
const lui = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

export const chotNgayList = defineAction({
  id: 'pos.chot-ngay.list', title: 'Bảng chốt ngày cửa hàng', tags: ['Quản trị bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ from: day.optional(), to: day.optional(), branches: z.string().max(4000).optional() }),
  output: z.array(z.record(z.string(), z.unknown())),
  expose: { http: { method: 'GET', path: '/chot-ngay' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    const to = i.to ?? todayVn();
    const branches = phamVi(ctx, branchList(i.branches));
    if (ctx.branchScope && !branches.length) return [];
    const from = i.from ?? lui(to, 30);
    // Đối chiếu lười (bước 3): chứng từ đã chuyển kế toán mà kế toán đã ghi ở ACC14 thành da-ghi trước khi đếm. Chỉ ghi bảng của module.
    await doiChieuDaChuyen(ctx, { branches, from, to });
    return ctx.data.module((tx) => bangChotNgay(tx, { from, to, branches }));
  },
});

async function chiTietNgay(ctx: ActionContext, branch: string, date: string) {
  trongPhamVi(ctx, branch);
  const so = await doiChieuDaChuyen(ctx, { branches: [branch], from: date, to: date });
  const { kiem, chungTu } = await ctx.data.module(async (tx) => ({ kiem: await kiemChotNgay(tx, branch, date), chungTu: await chungTuChoNgay(tx, branch, date) }));
  // Dòng còn da-chuyen kèm trạng thái ở sổ (pending / cancelled / error) — kế toán huỷ ở ACC14 thì màn báo, POS không tự huỷ bill.
  // D-SDRT-9: kế toán huỷ ở ACC14 chứng từ da-chuyen → mục lệch ở bước kiểm (cảnh báo, cửa hàng xử lý).
  return { kiem: [...kiem, ...lechKeToanHuy(so)], chungTu: chungTu.map((c) => (c.trangThai === 'da-chuyen' && so.has(c.docKey) ? { ...c, soKeToan: so.get(c.docKey) } : c)) };
}

export const chotNgayDetail = defineAction({
  id: 'pos.chot-ngay.detail', title: 'Kiểm và chứng từ chờ của một ngày cửa hàng', tags: ['Quản trị bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ branch: shop, date: day }),
  output: z.object({ kiem: z.array(z.record(z.string(), z.unknown())), chungTu: z.array(z.record(z.string(), z.unknown())) }),
  expose: { http: { method: 'GET', path: '/chot-ngay/chi-tiet' }, mcp: false, ai: 'read' },
  handler: (ctx, i) => chiTietNgay(ctx, i.branch, i.date),
});

export const chotNgayClose = defineAction({
  id: 'pos.chot-ngay.close', title: 'Chốt ngày cửa hàng — nộp sổ chứng từ chờ', tags: ['Quản trị bán lẻ'],
  permission: 'pos:close-day', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN', 'CONFLICT', 'PERIOD_LOCKED', 'POSTING_FAILED'],
  input: z.object({ branch: shop, date: day, ghiChu: z.string().trim().max(500).optional() }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/chot-ngay' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => {
    trongPhamVi(ctx, i.branch);
    // Ngày kinh doanh của cửa hàng theo mốc cắt: mốc 04:00, lúc 01:30 ngày 15 thì ngày 15 chưa bắt đầu.
    const homNay = businessDayOf(await dayCutoffSettings(ctx), i.branch).date;
    if (i.date > homNay) throw Errors.validation(`Không chốt ngày chưa tới (ngày kinh doanh của cửa hàng ${i.branch} hiện là ${homNay})`, { field: 'date', businessDate: homNay });
    return chotNgay(ctx, i.branch, i.date, i.ghiChu || undefined);
  },
});

/** Việc cần làm cho Bàn làm việc: số ngày bán (trước ngày kinh doanh hiện tại của cửa hàng) còn chứng từ chưa chốt trong phạm vi. */
export const chotNgayViec = defineAction({
  id: 'pos.chot-ngay.viec', title: 'Ngày bán chưa chốt (việc cần làm)', tags: ['Quản trị bán lẻ'],
  permission: 'pos:report', effect: 'read', idempotency: 'none',
  input: z.object({ branches: z.string().max(4000).optional() }),
  output: z.object({ so: z.number(), loi: z.number(), cuNhat: z.string().nullable(), muc: z.enum(['loi', 'canh-bao']) }),
  expose: { http: { method: 'GET', path: '/chot-ngay/viec' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    const branches = phamVi(ctx, branchList(i.branches));
    if (ctx.branchScope && !branches.length) return { so: 0, loi: 0, cuNhat: null, muc: 'canh-bao' as const };
    const today = todayVn();
    const cutoffs = await dayCutoffSettings(ctx);
    const homNay = new Map<string, string>();
    const daQua = (branch: string, date: string) => {
      if (!homNay.has(branch)) homNay.set(branch, businessDayOf(cutoffs, branch).date);
      return date < homNay.get(branch)!;
    };
    // Ngày lịch hôm nay ≥ ngày kinh doanh mọi cửa hàng (mốc cắt chỉ lùi); chỉ đếm ngày kinh doanh đã qua của từng cửa hàng.
    const rows = (await ctx.data.module((tx) => bangChotNgay(tx, { from: lui(today, 90), to: today, branches })))
      .filter((r) => r.trangThai !== 'da-chot' && r.trangThai !== 'cho-ghi-so' && daQua(r.branch, r.date));
    const loi = rows.filter((r) => r.loi > 0).length;
    return { so: rows.length, loi, cuNhat: rows.map((r) => r.date).sort()[0] ?? null, muc: loi ? 'loi' as const : 'canh-bao' as const };
  },
});

// [2026-12-29 12:05 PM Johnny Chu - Chu Hoàng Anh] L2-02 — chủ chốt (b) 29/12: người có quyền đóng ngày (pos:close-day) cũng xem được BH31, không cần
//   pos:report (Cửa hàng trưởng lập theo STORE-DAY §7 dòng 14). Action gác một quyền ⇒ ba action xem cùng thân, gác bằng pos:close-day; phạm vi chi nhánh
//   do lớp phân quyền đặt theo quyền của action (người chỉ được đóng ngày ở CN01 chỉ thấy CN01). Ba action gốc giữ nguyên cho người có pos:report.
function choNguoiDongNgay<I extends z.ZodObject, O extends z.ZodTypeAny>(goc: ActionDef<I, O>, id: string, path: string): ActionDef<I, O> {
  return defineAction({ ...goc, id, title: `${goc.title} (người đóng ngày)`, permission: 'pos:close-day', expose: { ...goc.expose, http: { ...goc.expose.http!, path } } });
}
/** Đường đọc BH31 của người có quyền đóng ngày: `/chot-ngay/cua-hang…` (màn chọn theo quyền). */
export const CHOT_NGAY_CUA_HANG = { list: '/chot-ngay/cua-hang', detail: '/chot-ngay/cua-hang/chi-tiet', viec: '/chot-ngay/cua-hang/viec' } as const;
export const chotNgayListCuaHang = choNguoiDongNgay(chotNgayList, 'pos.chot-ngay-cua-hang.list', CHOT_NGAY_CUA_HANG.list);
// Chi tiết của người đóng ngày nhận cửa hàng ở `branchCode` (tên tham số chi nhánh chuẩn): lớp phân quyền cộng quyền gán tại đúng cửa hàng đó và chặn cửa hàng ngoài phạm vi.
export const chotNgayDetailCuaHang = defineAction({
  id: 'pos.chot-ngay-cua-hang.detail', title: `${chotNgayDetail.title} (người đóng ngày)`, tags: chotNgayDetail.tags,
  permission: 'pos:close-day', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ branchCode: shop, date: day }),
  output: chotNgayDetail.output,
  expose: { http: { method: 'GET', path: CHOT_NGAY_CUA_HANG.detail }, mcp: false, ai: 'read' },
  handler: (ctx, i) => chiTietNgay(ctx, i.branchCode, i.date),
});
export const chotNgayViecCuaHang = choNguoiDongNgay(chotNgayViec, 'pos.chot-ngay-cua-hang.viec', CHOT_NGAY_CUA_HANG.viec);
