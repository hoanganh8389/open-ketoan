// [2026-12-31 11:38 AM Nguyễn Văn Thủy] MAU-2 — ngoại lệ khi nhập chuyển đổi (bill Z lẫn mã thường, trả hàng không bill gốc, chi nhánh ngừng dùng…):
//   không chặn, không ghép ngầm — liệt kê ở bước kiểm tra, bấm ghi thì hỏi "Vẫn muốn nhập?" (khuôn canhBaoGhi của trình nhập) (đóng góp)
import type { ReactNode } from 'react';
import type { NhapLoaiChan } from './nhapExcelChan';

/** Sổ ngoại lệ của một loại nhập: nhóm (mô tả) → các số phiếu / mã. Ghi ở lượt kiểm tra (dryRun), đọc ở hộp hỏi trước khi ghi. */
export function soNgoaiLe() {
  let ds = new Map<string, string[]>();
  const them = (nhom: string, ma: string) => { const a = ds.get(nhom) ?? []; if (!a.includes(ma)) a.push(ma); ds.set(nhom, a); };
  const lamMoi = () => { ds = new Map(); };
  const canhBaoGhi: NonNullable<NhapLoaiChan['canhBaoGhi']> = () => (ds.size ? {
    nhac: <DanhSach ds={ds} />,
    hop: (xong) => <HopNgoaiLe ds={ds} xong={xong} />,
  } : null);
  return { them, lamMoi, canhBaoGhi };
}

function DanhSach({ ds }: { ds: Map<string, string[]> }): ReactNode {
  return (
    <div className="alert alert-warning" style={{ margin: '6px 0' }}>
      <b>Phát hiện ngoại lệ so với quy tắc thường — vẫn nhập y hệt dữ liệu gốc nếu đồng ý:</b>
      <ul style={{ margin: '4px 0 0 18px' }}>
        {[...ds].map(([nhom, ma]) => <li key={nhom}>{nhom} ({ma.length.toLocaleString('vi-VN')}): {ma.slice(0, 12).join(', ')}{ma.length > 12 ? '…' : ''}</li>)}
      </ul>
    </div>
  );
}

function HopNgoaiLe({ ds, xong }: { ds: Map<string, string[]>; xong: (ghi: boolean) => void }) {
  return (
    <div className="modal-mask hop-xn-mask" onMouseDown={(e) => e.target === e.currentTarget && xong(false)}>
      <div className="modal hop-xn" role="alertdialog" aria-modal="true" aria-label="Vẫn muốn nhập?">
        <div className="modal-head">Vẫn muốn nhập?<button type="button" className="modal-x" onClick={() => xong(false)} aria-label="Đóng">✕</button></div>
        <div className="hop-xn-than"><DanhSach ds={ds} /></div>
        <div className="modal-foot">
          <button type="button" className="btn btn-primary" onClick={() => xong(true)}>Vẫn nhập</button>
          <button type="button" className="btn" onClick={() => xong(false)}>Xem lại</button>
        </div>
      </div>
    </div>
  );
}
