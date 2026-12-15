// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: CHI TIẾT NHẬN DIỆN của hợp đồng — vẽ chung mọi JSON (mảng đối tượng → bảng, đối tượng → nhãn: giá trị),
// nên văn bản mới có trường lạ vẫn xem được, không phải sửa giao diện (đóng góp)
import { useState, type ReactNode } from 'react';
import { a, o, s, LOAI_VAN_BAN } from '@/lib/ai';

const NHAN: Record<string, string> = {
  van_ban: 'Văn bản', cac_ben: 'Các bên', hieu_luc: 'Hiệu lực', gia_tri: 'Giá trị', thanh_toan: 'Thanh toán', gia_theo_giai_doan: 'Giá theo giai đoạn', bang_gia: 'Bảng giá',
  chinh_sach: 'Chính sách', chuong_trinh: 'Chương trình', tai_san_thue: 'Tài sản thuê', giao_hang: 'Giao hàng', che_tai: 'Chế tài', chi_tieu: 'Chỉ tiêu', dieu_khoan: 'Điều khoản',
  phu_luc: 'Phụ lục', ghi_tay: 'Ghi tay', chu_ky_dau: 'Chữ ký, dấu', canh_bao: 'Cảnh báo', khac: 'Thông tin khác',
  loai: 'Loại', tieu_de: 'Tiêu đề', so: 'Số', ngay_ky: 'Ngày ký', noi_ky: 'Nơi ký', tom_tat: 'Tóm tắt', ten: 'Tên', mst: 'MST', dia_chi: 'Địa chỉ', dai_dien: 'Đại diện', vai_tro: 'Vai trò',
  tu: 'Từ', den: 'Đến', don_gia: 'Đơn giá', don_vi: 'Đơn vị', so_tien: 'Số tiền', ma: 'Mã', ma_vach: 'Mã vạch', dvt: 'ĐVT', quy_cach: 'Quy cách', gia_chua_thue: 'Giá chưa thuế',
  gia_gom_thue: 'Giá gồm thuế', gia_ban_le: 'Giá bán lẻ', khuyen_mai: 'Khuyến mại', ghi_chu: 'Ghi chú', mo_ta: 'Mô tả', ty_le: 'Tỉ lệ %', dieu_kien: 'Điều kiện', ky: 'Kỳ',
  trang: 'Trang', noi_dung: 'Nội dung', muc: 'Mức', tong: 'Tổng', gom_thue: 'Gồm thuế', thue_suat: 'Thuế suất %', dat_coc: 'Đặt cọc', ky_quy: 'Ký quỹ', hinh_thuc: 'Hình thức',
  han_ngay: 'Hạn (ngày)', chu_ky: 'Chu kỳ', lich: 'Lịch', ho_so: 'Hồ sơ', loai_de_xuat: 'Loại đề xuất', pham_vi_hang: 'Phạm vi hàng', tai_khoan: 'Tài khoản', cccd: 'CCCD',
  // [2026-12-02 09:45 PM Nguyễn Văn Thủy] HD — nhãn tiếng Việt có dấu cho khoá AI hay dùng (trước hiện "Truong rieng", "Hktt"…) (đóng góp)
  truong_rieng: 'Thông tin riêng', nghia_vu_thue: 'Nghĩa vụ thuế', ben_a: 'Bên A', ben_b: 'Bên B', ben_b_nop_thay: 'Bên B nộp thay', chi_phi_tien_ich: 'Chi phí tiện ích',
  dai_dien_ben_thue: 'Đại diện bên thuê', dai_dien_ben_cho_thue: 'Đại diện bên cho thuê', hktt: 'Hộ khẩu thường trú', ho_ten: 'Họ tên', noi_cap: 'Nơi cấp', ngay_cap: 'Ngày cấp',
  nam_sinh: 'Năm sinh', chuc_vu: 'Chức vụ', danh_xung: 'Danh xưng', so_tk: 'Số tài khoản', chu_tk: 'Chủ tài khoản', ngan_hang: 'Ngân hàng', phia: 'Phía', xac_nhan: 'Xác nhận',
  ho_tro_khi_thu_hoi: 'Hỗ trợ khi thu hồi', loi_ben_a_pct: 'Lỗi bên A (%)', quy_hoach_pct: 'Quy hoạch (%)', tai_san_khi_ket_thuc: 'Tài sản khi kết thúc', thue_cho_thue: 'Thuế cho thuê',
  dien_tich: 'Diện tích', ngay_ban_giao: 'Ngày bàn giao', thoi_han: 'Thời hạn', tu_gia_han: 'Tự gia hạn', gia_han: 'Gia hạn', hop_dong_goc: 'Hợp đồng gốc', can_cu: 'Căn cứ',
  uy_quyen: 'Uỷ quyền', email: 'Email', dien_thoai: 'Điện thoại', fax: 'Fax', ma_so_chi_nhanh: 'Mã số chi nhánh', giay_phep_dkkd: 'Giấy phép ĐKKD', co_trong_ban_scan: 'Có trong bản scan',
};
/** Giá trị mã hoá AI trả (mức cảnh báo, phía, loại bên…) → chữ dễ đọc. */
const GIA_TRI: Record<string, string> = {
  loi: 'Lỗi', chu_y: 'Chú ý', thong_tin: 'Thông tin', doi_tac: 'Đối tác', cong_ty_minh: 'Công ty mình', ca_nhan: 'Cá nhân', doanh_nghiep: 'Doanh nghiệp',
  chi_nhanh: 'Chi nhánh', ho_kinh_doanh: 'Hộ kinh doanh', ben_ban: 'Bên bán', ben_mua: 'Bên mua', cho_thue: 'Bên cho thuê', thue: 'Bên thuê', chu_ky: 'Chữ ký', dau: 'Dấu',
  diem_chi: 'Điểm chỉ', ky_nhay: 'Ký nháy', chuyen_khoan: 'Chuyển khoản', tien_mat: 'Tiền mặt', da_ky_du: 'Đã ký đủ', mot_ben_ky: 'Một bên ký', chua_ky: 'Chưa ký',
};
const nhan = (k: string) => NHAN[k] ?? k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const rong = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length);

function GiaTri({ v }: { v: unknown }): ReactNode {
  if (rong(v)) return <span className="muted">—</span>;
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (typeof v === 'number') return v.toLocaleString('vi-VN');
  if (typeof v === 'string') return GIA_TRI[v] ?? (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v);
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object' || x === null)) return v.map((x) => GIA_TRI[String(x)] ?? String(x)).join('; ');
    const cot = [...new Set(v.flatMap((x) => (x && typeof x === 'object' ? Object.keys(x) : [])))].filter((k) => v.some((x) => !rong(o(x)[k])));
    return (
      // vf-ngoai-le: trình xem JSON nhận diện lồng đệ quy (bảng trong ô của bảng), không phải danh sách nghiệp vụ — [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 S047-15 (đóng góp)
      <div className="hd-cuon-ngang"><table className="mh-mini nd-json-bang">
        <thead><tr>{cot.map((k) => <th key={k}>{nhan(k)}</th>)}</tr></thead>
        <tbody>{v.map((x, i) => <tr key={i}>{cot.map((k) => <td key={k}><GiaTri v={o(x)[k]} /></td>)}</tr>)}</tbody>
      </table></div>
    );
  }
  return <DoiTuong v={o(v)} />;
}

function DoiTuong({ v }: { v: Record<string, unknown> }) {
  const ks = Object.keys(v).filter((k) => !rong(v[k]));
  return <div className="nd-json-dt">{ks.map((k) => <div key={k} className="nd-json-dong"><span>{nhan(k)}</span><div><GiaTri v={v[k]} /></div></div>)}</div>;
}

export function XemJson({ v }: { v: unknown }) {
  return <pre className="nd-json">{JSON.stringify(v, null, 2)}</pre>;
}

/** Chi tiết nhận diện ở trang hợp đồng: các khối có dữ liệu, mở từng khối; kèm xem JSON gốc. */
export function ChiTietNhanDien({ ai }: { ai: { id: string; luc: string; ketQua: Record<string, unknown> } }) {
  const kq = ai.ketQua;
  const [json, setJson] = useState(false);
  const KHOI = ['canh_bao', 'cac_ben', 'hieu_luc', 'gia_tri', 'thanh_toan', 'gia_theo_giai_doan', 'bang_gia', 'chinh_sach', 'chuong_trinh', 'chi_tieu', 'tai_san_thue', 'giao_hang', 'che_tai', 'phu_luc', 'ghi_tay', 'chu_ky_dau', 'khac'];
  const co = KHOI.filter((k) => !rong(kq[k]));
  const vb = o(kq.van_ban);
  return (
    <div className="nd-chi-tiet">
      <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
        {LOAI_VAN_BAN[s(vb.loai)] ?? 'Văn bản'} · nhận diện lúc {new Date(ai.luc).toLocaleString('vi-VN', { hour12: false })}{a(kq.canh_bao).length ? ` · ${a(kq.canh_bao).length} cảnh báo` : ''}
        <button type="button" className="btn btn-xs" style={{ marginLeft: 8 }} onClick={() => setJson(!json)}>{json ? 'Ẩn JSON' : 'Xem JSON'}</button>
      </div>
      {json ? <XemJson v={kq} /> : co.map((k) => (
        <details key={k} className="hd-nhom" open={k === 'canh_bao'}>
          <summary className="mh-h4">{nhan(k)}{Array.isArray(kq[k]) ? <span className="muted" style={{ fontWeight: 400 }}> ({(kq[k] as unknown[]).length})</span> : null}</summary>
          <GiaTri v={kq[k]} />
        </details>
      ))}
    </div>
  );
}
