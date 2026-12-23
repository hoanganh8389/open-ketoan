// [2026-12-15 07:40 AM Võ Hoàng] PHASE-047 — S047-37: BIZCITY-EXTENSION §3g — cột ô tích chọn nhiều dòng như MH11, dùng với prop `chon` của ThanhDanhSach (đóng góp)
/**
 * CHỌN DÒNG — cột ô tích đầu bảng + danh sách dòng đã chọn (khuôn MH11).
 *   const ch = useChonDong(rows, (r) => r.id);
 *   <ThanhDanhSach … chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>…nút việc trên dòng…</> }} />
 *   <DataGrid columns={[ch.cot, ...columns]} … />
 * Có dòng được tích thì thanh nút đổi thành "Đã chọn N · Bỏ chọn · việc" (Ghi sổ, Bỏ ghi, Xoá, In, Sửa khi chọn 1…).
 * Ô tiêu đề chọn / bỏ chọn mọi dòng của `rows` (truyền dòng đang hiện). Dòng biến mất khỏi `rows` thì tự rời khỏi lựa chọn.
 * Luật bỏ chọn (G4, S047-46): `useChonDong(rows, key, { resetOn: [boLocDangAp, lanTai] })` — một giá trị trong `resetOn` đổi (áp lọc, tải lại) thì xoá hết lựa chọn.
 *   Chạy bằng `useSelection` của lõi (open-silk PHASE-008 SUC-02, lõi 0.9.11): hook này chỉ thêm cột ô tích của DataGrid.
 */
// [2026-12-22 11:39 AM Võ Hoàng] S047-46 — G4: tham số `resetOn` — áp lọc / tải lại thì xoá hết dòng đã chọn (đóng góp)
// [2026-12-23 10:00 AM Võ Hoàng] S047-46 — Đợt 2: chạy bằng useSelection của lõi 0.9.11 (G4 + dòng rời danh sách thì rời lựa chọn); giữ nguyên tên trả về cho 153 màn (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { useSelection } from '@bizcity/web-shell/list-actions';
import type { Column } from '@/components/DataGrid';

export function useChonDong<T>(rows: readonly T[], key: (r: T) => string, opts: { resetOn?: readonly unknown[] } = {}) {
  // [2026-12-15 09:05 AM Võ Hoàng] PHASE-047 — S047-37: nhãn ô tích qua từ điển chung (ketoan:action.select_all / select) — SC-UI-5 (đóng góp)
  const { t } = useT();
  const sel = useSelection(rows, key, { resetOn: opts.resetOn });
  const cot: Column<T> = {
    key: '__chon', width: 34, noFilter: true, noSort: true, noExport: true, value: () => '',
    header: <input type="checkbox" className="uxc-o-chon" aria-label={t('ketoan:action.select_all')} title={t('ketoan:action.select_all')} checked={sel.all}
      onChange={(e) => sel.setAll(e.target.checked)} onClick={(e) => e.stopPropagation()} />,
    render: (r: T) => <input type="checkbox" className="uxc-o-chon" aria-label={t('ketoan:action.select')} checked={sel.has(key(r))} onClick={(e) => e.stopPropagation()}
      onChange={(e) => sel.toggle(key(r), e.target.checked)} />,
  };
  return { cot, daChon: sel.rows, so: sel.count, ids: [...sel.ids], boChon: sel.clear };
}
