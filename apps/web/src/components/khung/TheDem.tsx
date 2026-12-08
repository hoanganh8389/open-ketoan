// [2026-12-02 08:15 PM kiennt] NT-MH-039 — hàng thẻ có số đếm (vd thẻ NCC của MH02, thẻ kho nhận của MH19) và dòng nhóm một hàng của bảng chung:
//   thay hai bộ CSS chép lặp mh02-tabs / mh19-tabs và nhãn nhóm riêng từng màn (đóng góp)
// [2026-12-02 08:22 PM kiennt] NT-MH-039 — TheDem trả về kiểu thẻ sheet như trước (người dùng: "phần tab thì trả lại như ban nãy") (đóng góp)
/**
 * `TheDem` — hàng thẻ kiểu sheet (thẻ đang mở nền trắng nối với bảng), mỗi thẻ: mã đậm + tên + số đếm trong vòng; nhiều thẻ thì cuộn ngang.
 *   `canhBao` = thẻ cần chú ý (chữ cam, vd "Chưa rõ NCC").
 * `DongNhom` — nội dung dòng nhóm của DataGrid (`groupLabel`): tên nhóm · phụ (vd NCC) · ghi chú nhỏ (nợ, hạn mức…) trên MỘT hàng,
 *   dài thì cắt "…", rê chuột xem đủ.
 */
import type { ReactNode } from 'react';
import './khung.css';

export interface TheDemMuc { key: string; ma?: ReactNode; ten: ReactNode; so: number; title?: string; canhBao?: boolean }

export function TheDem({ ds, chon, onChon, title }: { ds: TheDemMuc[]; chon: string; onChon: (key: string) => void; title?: string }) {
  if (!ds.length) return null;
  return (
    <div className="the-dem" role="tablist" title={title}>
      {ds.map((m) => (
        <button key={m.key} type="button" role="tab" className={`${chon === m.key ? 'on' : ''}${m.canhBao ? ' canh-bao' : ''}`} title={m.title} onClick={() => onChon(m.key)}>
          {m.ma ? <><b>{m.ma}</b><em>{m.ten}</em></> : <b>{m.ten}</b>}<span>{m.so.toLocaleString('vi-VN')}</span>
        </button>
      ))}
    </div>
  );
}

export function DongNhom({ ten, phu, ghiChu, title }: { ten: ReactNode; phu?: ReactNode; ghiChu?: ReactNode; title?: string }) {
  return (
    <span className="dong-nhom" title={title}>
      <b className="dong-nhom-ten">{ten}</b>
      {phu && <span className="dong-nhom-phu">{phu}</span>}
      {ghiChu && <span className="dong-nhom-ghi">{ghiChu}</span>}
    </span>
  );
}
