// [2026-12-30 02:43 PM Nguyễn Văn Thủy] APPROVAL-FLOW — tệp Excel cùng khuôn phẳng với màn Vai trò, ô ✓ / trống (đóng góp)
// [2026-12-29 08:30 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — nút Xuất bảng kê quyền vị trí ở thẻ Danh sách vai trò (đóng góp)
// [2026-12-30 03:50 PM Nguyễn Văn Thủy] HT12 — danh sách chỉ Xuất (gửi kế toán xem, góp ý thì dev sửa lõi); Nhập Excel chuyển vào trang Thêm / Sửa vai trò biến thể (NutNhapExcel) (đóng góp)
import { useRef, useState } from 'react';
import { ErrorBox, docExcel, errorText, luuExcel, useApi } from '@ketoan/ui-kit';
import { docCotVai, taoBangKe, type KetQuaNhap, type TepQuyen } from '../lib/bang-ke-quyen';
import type { MatrixData } from '../lib/matrix';

const homNay = () => new Date().toLocaleDateString('vi-VN');

export function NutBangKeQuyen({ matrix }: { matrix?: MatrixData }) {
  const api = useApi();
  const [loi, setLoi] = useState<string | null>(null);
  const khoa = matrix ? undefined : 'Đang tải ma trận quyền…';
  const xuat = async () => {
    if (!matrix) return;
    setLoi(null);
    try {
      const files = await api.get<TepQuyen[]>('/api/v1/permissions');
      await luuExcel(`Bang-phan-quyen-${homNay().replace(/\//g, '-')}.xlsx`, [taoBangKe(files, matrix, homNay())]);
    } catch (e) { setLoi(errorText(e)); }
  };
  return (
    <>
      <button type="button" className="btn btn-sm" disabled={!!khoa} title={khoa ?? 'Tải Excel bảng phân quyền: vai trò nền rồi vai trò biến thể'} onClick={() => void xuat()}>Xuất Excel</button>
      {loi ? <ErrorBox error={loi} /> : null}
    </>
  );
}

/** Trang Thêm / Sửa vai trò biến thể: đọc một cột của tệp Xuất Excel (cột có mã vai này, không có thì cột đầu) rồi điền tick lên màn — bấm Lưu mới ghi. */
export function NutNhapExcel({ ma, onDoc }: { ma?: string; onDoc: (kq: KetQuaNhap) => void }) {
  const api = useApi();
  const tep = useRef<HTMLInputElement>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const chonTep = async (f: File | undefined) => {
    if (!f) return;
    setLoi(null);
    try {
      const [files, trang] = await Promise.all([api.get<TepQuyen[]>('/api/v1/permissions'), docExcel(f)]);
      const kq = docCotVai(trang[0]?.rows ?? [], files, ma);
      if (!kq.tick.length) setLoi(kq.loi[0] ?? 'Tệp không có ô nào đọc được');
      else onDoc(kq);
    } catch (e) { setLoi(errorText(e)); } finally { if (tep.current) tep.current.value = ''; }
  };
  return (
    <>
      <button type="button" className="btn btn-sm" title="Chọn tệp Xuất Excel đã tích: điền tick theo cột của vai trò này (không có thì cột đầu), xem lại rồi Lưu" onClick={() => tep.current?.click()}>Nhập Excel</button>
      <input ref={tep} type="file" accept=".xlsx,.xls" hidden onChange={(e) => void chonTep(e.target.files?.[0])} />
      {loi ? <span style={{ color: '#c62828', fontSize: 12.5 }}>{loi}</span> : null}
    </>
  );
}
