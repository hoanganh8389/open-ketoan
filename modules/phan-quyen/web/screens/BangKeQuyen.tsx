// [2026-12-30 02:43 PM Nguyễn Văn Thủy] APPROVAL-FLOW — tệp Excel cùng khuôn phẳng với màn Vai trò, ô ✓ / trống (đóng góp)
// [2026-12-29 08:30 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — nút Xuất bảng kê quyền vị trí ở thẻ Danh sách vai trò (đóng góp)
// [2026-12-30 03:50 PM Nguyễn Văn Thủy] HT12 — danh sách chỉ Xuất (gửi kế toán xem, góp ý thì dev sửa lõi); Nhập Excel chuyển vào trang Thêm / Sửa vai trò biến thể (NutNhapExcel) (đóng góp)
import { useRef, useState } from 'react';
import { ErrorBox, Modal, docExcel, errorText, luuExcel, useApi, useT, type ExcelO } from '@ketoan/ui-kit';
import { cotTuChon, cotVaiTro, docCotVai, taoBangKe, type KetQuaNhap, type TepQuyen } from '../lib/bang-ke-quyen';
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

// [2026-12-30 10:51 PM Johnny Chu - Chu Hoàng Anh] HT12-NHAP-COT — tệp nhiều vai trò mà không có cột mang mã vai này ⇒ hỏi lấy cột nào
/** Trang Thêm / Sửa vai trò biến thể: đọc một cột của tệp Xuất Excel (cột có mã vai này; tệp nhiều vai trò thì người dùng chọn) rồi điền tick lên màn — bấm Lưu mới ghi. */
export function NutNhapExcel({ ma, onDoc }: { ma?: string; onDoc: (kq: KetQuaNhap) => void }) {
  const api = useApi();
  const { t } = useT();
  const [hoi, setHoi] = useState<{ files: TepQuyen[]; rows: ExcelO[][] } | null>(null);
  const tep = useRef<HTMLInputElement>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const dien = (rows: ExcelO[][], files: TepQuyen[], cot?: string) => {
    const kq = docCotVai(rows, files, cot);
    if (!kq.tick.length) setLoi(kq.loi[0] ?? t('phan-quyen:nhap.khong_doc_duoc'));
    else onDoc(kq);
  };
  const chonTep = async (f: File | undefined) => {
    if (!f) return;
    setLoi(null);
    try {
      const [files, trang] = await Promise.all([api.get<TepQuyen[]>('/api/v1/permissions'), docExcel(f)]);
      const rows = trang[0]?.rows ?? [];
      const cot = cotVaiTro(rows);
      if (cot.length > 1 && !cotTuChon(cot, ma)) setHoi({ files, rows });
      else dien(rows, files, ma);
    } catch (e) { setLoi(errorText(e)); } finally { if (tep.current) tep.current.value = ''; }
  };
  return (
    <>
      <button type="button" className="btn btn-sm" title={t('phan-quyen:nhap.nut_goi_y')} onClick={() => tep.current?.click()}>Nhập Excel</button>
      <input ref={tep} type="file" accept=".xlsx,.xls" hidden onChange={(e) => void chonTep(e.target.files?.[0])} />
      {loi ? <span style={{ color: '#c62828', fontSize: 12.5 }}>{loi}</span> : null}
      {hoi ? (
        <Modal title={t('phan-quyen:nhap.chon_cot')} onClose={() => setHoi(null)}>
          <p className="muted" style={{ marginTop: 0 }}>{t('phan-quyen:nhap.chon_cot_goi_y')}</p>
          <div style={{ display: 'grid', gap: 6, maxHeight: '60vh', overflowY: 'auto' }}>
            {cotVaiTro(hoi.rows).map((c) => (
              <button key={c.batDau} type="button" className="btn" style={{ justifyContent: 'flex-start', textAlign: 'left' }} onClick={() => { setHoi(null); dien(hoi.rows, hoi.files, c.ma); }}>{c.ten}</button>
            ))}
          </div>
        </Modal>
      ) : null}
    </>
  );
}
