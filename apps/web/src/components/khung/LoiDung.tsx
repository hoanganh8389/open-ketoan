// [2026-12-14 11:40 PM Võ Hoàng] PHASE-047 S047-30 — nối LineGrid, ScopeSelector, DialogHost của lõi (@bizcity/web-shell 0.8.2) vào cửa khung; KhungLoiGoc gắn CSS + DialogHost một lần; ChonPhamVi = ScopeSelector đọc chi nhánh của app (đóng góp)
/**
 * THÀNH PHẦN LÕI QUA CỬA KHUNG — màn của app lấy từ `@/components/khung`, không import thẳng `@bizcity/web-shell/*`:
 *  - `LineGrid` — dòng chứng từ sửa tại chỗ (Enter / Tab / Esc, lỗi theo ô từ `error.fields`); lưới không giữ trạng thái nghiệp vụ.
 *  - `ScopeSelector` / `ChonPhamVi` — chọn phạm vi chi nhánh dạng cây, chỉ Áp dụng mới đổi giá trị. Hộp bật định vị tuyệt đối:
 *    đặt trên thanh công cụ, KHÔNG đặt trong bảng lọc trái (`.rp-panel` cắt phần tràn) — ở đó vẫn dùng `BranchSelect`.
 *  - `confirmDialog` / `alertDialog` / `promptDialog` — hộp thoại lõi (giữ tiêu điểm trong hộp, trả tiêu điểm khi đóng).
 *    Màn đang dùng `hoiXacNhan` / `thongBao` giữ nguyên lời gọi: hai hàm đó đã vẽ bằng hộp thoại lõi.
 * `KhungLoiGoc` gắn một lần ở gốc app (App.tsx): CSS của ba thành phần + nơi vẽ hộp thoại.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DialogHost, DialogStyles } from '@bizcity/web-shell/dialog-host';
import { LineGridStyles } from '@bizcity/web-shell/line-grid';
import { ScopeSelector, ScopeStyles, type ScopeAdapter, type ScopeNode, type ScopeValue } from '@bizcity/web-shell/scope-selector';
import { api } from '@/lib/api';

export { alertDialog, confirmDialog, promptDialog, useDialogFocus, type AlertOptions, type ConfirmOptions, type PromptOptions } from '@bizcity/web-shell/dialog-host';
export { LineGrid, type LineCellType, type LineColumn, type LineEditArgs, type LineGridProps } from '@bizcity/web-shell/line-grid';
export { ScopePanel, ScopeSelector, type ScopeAdapter, type ScopeNode, type ScopeValue } from '@bizcity/web-shell/scope-selector';

/** Gắn một lần ở gốc app (trong I18nProvider): CSS của LineGrid, ScopeSelector, hộp thoại lõi và nơi vẽ hộp thoại. */
export function KhungLoiGoc() {
  return (
    <>
      <DialogStyles />
      <LineGridStyles />
      <ScopeStyles />
      <DialogHost />
    </>
  );
}

interface ChiNhanh { code: string; name: string; isActive: boolean }
interface DonVi { code: string; parentCode: string | null }

/**
 * Cây phạm vi từ danh sách chi nhánh (máy chủ đã lọc theo quyền) và cơ cấu đơn vị: định danh = mã chi nhánh;
 * cha = cấp trên GẦN NHẤT có trong danh sách (đơn vị trung gian không phải chi nhánh thì bỏ qua). Không có cấp trên nào ⇒ gốc.
 */
export function cayPhamVi(chiNhanh: ChiNhanh[], donVi: DonVi[]): ScopeNode[] {
  const co = new Set(chiNhanh.map((b) => b.code));
  const cha = new Map(donVi.map((u) => [u.code, u.parentCode]));
  const chaGan = (code: string) => {
    const da = new Set<string>([code]);
    let p = cha.get(code) ?? null;
    while (p && !co.has(p) && !da.has(p)) { da.add(p); p = cha.get(p) ?? null; }
    return p && co.has(p) && p !== code ? p : null;
  };
  return chiNhanh.map((b) => ({ id: b.code, code: b.code, name: b.name, parentId: chaGan(b.code), kind: 'branch' as const, active: b.isActive }));
}

/** Giá trị kiểu cũ của bộ lọc (mã cách nhau dấu phẩy, rỗng = mọi chi nhánh được phép) ⇄ giá trị của ScopeSelector. */
export const phamViTuMa = (ma: string): ScopeValue => ({ branchIds: ma.split(',').map((s) => s.trim()).filter(Boolean), warehouseIds: [], includeInactive: false });
export const maTuPhamVi = (v: ScopeValue): string => v.branchIds.join(',');

const layChiNhanh = () => api.get<ChiNhanh[]>('/api/v1/branches');
const layCoCau = () => api.get<{ units: DonVi[] }>('/api/v1/co-cau');

/**
 * Chọn phạm vi chi nhánh bằng ScopeSelector của lõi, cùng nghĩa giá trị với `BranchSelect` (`value` = mã cách nhau dấu phẩy, rỗng = tất cả).
 * Đọc chung bộ nhớ đệm `['branches']` / `['co-cau']` với các ô chọn chi nhánh khác. Quyền vẫn kiểm ở máy chủ khi lọc dữ liệu.
 */
export function ChonPhamVi({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const qc = useQueryClient();
  const tai = async () => {
    const [b, c] = await Promise.all([
      qc.fetchQuery({ queryKey: ['branches'], queryFn: layChiNhanh, staleTime: 60_000 }),
      qc.fetchQuery({ queryKey: ['co-cau'], queryFn: layCoCau, staleTime: 30_000 }),
    ]);
    return cayPhamVi(b, c.units ?? []);
  };
  const nut = useQuery({ queryKey: ['khung', 'pham-vi'], queryFn: tai, staleTime: 30_000 });
  const adapter: ScopeAdapter = { loadTree: tai };
  return <ScopeSelector adapter={adapter} value={phamViTuMa(value)} onChange={(v) => onChange(maTuPhamVi(v))} nodes={nut.data} />;
}
