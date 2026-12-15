// [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — mục 4: TÓM TẮT HỢP ĐỒNG từ bản scan (AI) cho người quản lý — đoạn tóm tắt AI viết (bản đọc mới) hoặc tự ghép
// từ kết quả đã đọc (bản cũ, không gọi lại AI): chính sách, chỉ tiêu, chế tài, điều khoản chính, cảnh báo. Chi tiết đủ ở Hồ sơ › Kết quả nhận diện (đóng góp)
import { Sparkles } from 'lucide-react';

type J = Record<string, unknown>;
const s = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && v ? String(v) : '');
const a = (v: unknown) => (Array.isArray(v) ? (v as J[]).filter((x) => x && typeof x === 'object') : []);
const o = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const HINH_THUC: Record<string, string> = { chuyen_khoan: 'Chuyển khoản', tien_mat: 'Tiền mặt', can_tru_cong_no: 'Cấn trừ công nợ' };
const tien = (v: unknown) => (typeof v === 'number' && v > 0 ? `${v.toLocaleString('vi-VN')} đ` : '');

/** Các ý chính ghép từ khung hop_dong_ai@1 — mỗi ý một dòng ngắn, bỏ ý trống. */
// [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: ý "Cần chú ý" mang dấu riêng, không nhận ra bằng chữ
export function yChinh(k: J): [string, string, 'canh-bao'?][] {
  const tt = o(k.thanh_toan), ct = o(k.che_tai), gh = o(k.giao_hang);
  const cs = a(k.chinh_sach).map((x) => [s(x.ten), x.ty_le ? `${s(x.ty_le)}%` : tien(x.so_tien), s(x.dieu_kien)].filter(Boolean).join(' — ')).filter(Boolean);
  const chiTieu = a(k.chi_tieu).map((x) => [s(x.noi_dung), s(x.so_luong), s(x.don_vi), s(x.ky) && `/${s(x.ky)}`].filter(Boolean).join(' ')).filter(Boolean);
  const dk = a(k.dieu_khoan).map((x) => [s(x.tieu_de) || s(x.so), s(x.tom_tat)].filter(Boolean).join(': ')).filter(Boolean);
  const canhBao = a(k.canh_bao).map((x) => s(x.noi_dung)).filter(Boolean);
  const phat = [ct.phat_pct ? `phạt ${s(ct.phat_pct)}%` : '', ct.lai_cham_tra_pct_nam ? `lãi chậm trả ${s(ct.lai_cham_tra_pct_nam)}%/năm` : '', s(ct.boi_thuong)].filter(Boolean).join(', ');
  const doiTra = o(gh.doi_tra);
  return ([
    ['Thanh toán', [HINH_THUC[s(tt.hinh_thuc)] ?? s(tt.hinh_thuc).replace(/_/g, ' '), tt.han_ngay ? `${s(tt.han_ngay)} ngày${s(tt.can_cu_han) ? ` từ ${s(tt.can_cu_han)}` : ''}` : '', s(tt.chu_ky)].filter(Boolean).join(' · ')],
    ['Chính sách', cs.slice(0, 4).join('; ') + (cs.length > 4 ? ` (+${cs.length - 4})` : '')],
    ['Chỉ tiêu', chiTieu.slice(0, 3).join('; ')],
    ['Đổi trả', [doiTra.pct ? `tối đa ${s(doiTra.pct)}%` : '', doiTra.ngay ? `trong ${s(doiTra.ngay)} ngày` : '', s(doiTra.mo_ta)].filter(Boolean).join(', ')],
    ['Chế tài', phat],
    ['Điều khoản chính', dk.slice(0, 3).join(' · ') + (dk.length > 3 ? ` (+${dk.length - 3} điều)` : '')],
    ['Cần chú ý', canhBao.slice(0, 3).join(' · ') + (canhBao.length > 3 ? ` (+${canhBao.length - 3})` : ''), 'canh-bao'],
  ] as [string, string, 'canh-bao'?][]).filter(([, x]) => x);
}

export function TomTatHopDong({ ai, onXem }: { ai: J; onXem?: () => void }) {
  const doan = s(ai.tom_tat);
  const y = yChinh(ai);
  if (!doan && !y.length) return null;
  return (
    <div className="hd-tom-tat">
      <div className="hd-tom-tat-dau"><Sparkles size={15} /> <b>Tóm tắt hợp đồng</b> <span className="muted">· theo bản scan (AI đọc){doan ? '' : ', ghép từ kết quả nhận diện'}</span>
        <span style={{ flex: 1 }} />{onXem && <button type="button" className="btn btn-xs btn-link" onClick={onXem}>Xem đủ kết quả nhận diện</button>}</div>
      {doan && <p>{doan}</p>}
      {y.length > 0 && <dl>{y.map(([k, v, dau]) => <div key={k}><dt>{k}</dt><dd className={dau === 'canh-bao' ? 'mh-warn' : undefined}>{v}</dd></div>)}</dl>}
    </div>
  );
}
