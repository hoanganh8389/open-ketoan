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
};
const nhan = (k: string) => NHAN[k] ?? k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const rong = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length);

function GiaTri({ v }: { v: unknown }): ReactNode {
  if (rong(v)) return <span className="muted">—</span>;
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (typeof v === 'number') return v.toLocaleString('vi-VN');
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object' || x === null)) return v.map(String).join('; ');
    const cot = [...new Set(v.flatMap((x) => (x && typeof x === 'object' ? Object.keys(x) : [])))].filter((k) => v.some((x) => !rong(o(x)[k])));
    return (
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
  const KHOI = ['cac_ben', 'hieu_luc', 'gia_tri', 'thanh_toan', 'gia_theo_giai_doan', 'bang_gia', 'chinh_sach', 'chuong_trinh', 'chi_tieu', 'tai_san_thue', 'giao_hang', 'che_tai', 'phu_luc', 'ghi_tay', 'chu_ky_dau', 'canh_bao', 'khac'];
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
