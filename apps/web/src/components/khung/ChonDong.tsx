// [2026-12-15 07:40 AM Võ Hoàng] PHASE-047 — S047-37: BIZCITY-EXTENSION §3g — cột ô tích chọn nhiều dòng như MH11, dùng với prop `chon` của ThanhDanhSach (đóng góp)
/**
 * CHỌN DÒNG — cột ô tích đầu bảng + danh sách dòng đã chọn (khuôn MH11).
 *   const ch = useChonDong(rows, (r) => r.id);
 *   <ThanhDanhSach … chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>…nút việc trên dòng…</> }} />
 *   <DataGrid columns={[ch.cot, ...columns]} … />
 * Có dòng được tích thì thanh nút đổi thành "Đã chọn N · Bỏ chọn · việc" (Ghi sổ, Bỏ ghi, Xoá, In, Sửa khi chọn 1…).
 * Ô tiêu đề chọn / bỏ chọn mọi dòng của `rows` (truyền dòng đang hiện). Dòng biến mất khỏi `rows` thì tự rời khỏi lựa chọn.
 * Luật bỏ chọn (G4, S047-46): `useChonDong(rows, key, { resetOn: [boLocDangAp, lanTai] })` — một giá trị trong `resetOn` đổi (áp lọc, tải lại) thì xoá hết lựa chọn.
 *   Cùng luật với `useSelection` của lõi (open-silk PHASE-008 SUC-02); khi app lên bản lõi có nó thì hook này chuyển sang dùng thẳng.
 */
// [2026-12-22 11:39 AM Võ Hoàng] S047-46 — G4: tham số `resetOn` — áp lọc / tải lại thì xoá hết dòng đã chọn (đóng góp)
import { useMemo, useState } from 'react';
import { useT } from '@bizcity/web-shell/i18n';
import type { Column } from '@/components/DataGrid';

export function useChonDong<T>(rows: readonly T[], key: (r: T) => string, opts: { resetOn?: readonly unknown[] } = {}) {
  // [2026-12-15 09:05 AM Võ Hoàng] PHASE-047 — S047-37: nhãn ô tích qua từ điển chung (ketoan:action.select_all / select) — SC-UI-5 (đóng góp)
  const { t } = useT();
  const [chon, setChon] = useState<ReadonlySet<string>>(() => new Set());
  const [daThay, setDaThay] = useState(opts.resetOn);
  if (!giongNhau(daThay, opts.resetOn)) { setDaThay(opts.resetOn); if (chon.size) setChon(new Set()); }
  const daChon = useMemo(() => rows.filter((r) => chon.has(key(r))), [rows, chon, key]);
  const tatCa = rows.length > 0 && daChon.length === rows.length;
  const cot: Column<T> = {
    key: '__chon', width: 34, noFilter: true, noSort: true, noExport: true, value: () => '',
    header: <input type="checkbox" className="uxc-o-chon" aria-label={t('ketoan:action.select_all')} title={t('ketoan:action.select_all')} checked={tatCa}
      onChange={(e) => setChon(e.target.checked ? new Set(rows.map(key)) : new Set())} onClick={(e) => e.stopPropagation()} />,
    render: (r: T) => <input type="checkbox" className="uxc-o-chon" aria-label={t('ketoan:action.select')} checked={chon.has(key(r))} onClick={(e) => e.stopPropagation()}
      onChange={(e) => setChon((x) => { const n = new Set(x); if (e.target.checked) n.add(key(r)); else n.delete(key(r)); return n; })} />,
  };
  return { cot, daChon, so: daChon.length, boChon: () => setChon(new Set()) };
}

const giongNhau = (a?: readonly unknown[], b?: readonly unknown[]): boolean => a === b || (!!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i])));
