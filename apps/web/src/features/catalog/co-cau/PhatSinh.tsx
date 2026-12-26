// [2026-12-17 09:40 PM Nguyễn Văn Thủy] DM16-GON — hộp "Dữ liệu phát sinh": số chứng từ theo phân hệ của đơn vị / phân kho / bộ phận, bấm mở Sổ chứng từ đã lọc sẵn (đóng góp)
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { num } from '@/lib/format';

interface KQ { ten: string; gomCon: number; chungTu: { module: string; docTypes: string[]; n: number }[]; butToan: number; nhapXuat: number }
const PHAN_HE: Record<string, string> = { 'mua-hang': 'Mua hàng', quy: 'Tiền mặt, tiền gửi', kho: 'Kho', 'phieu-ban': 'Bán hàng', pos: 'Bán hàng tại quầy', 'tai-san': 'Tài sản, công cụ dụng cụ', 'ke-toan': 'Tổng hợp', 'hop-dong': 'Hợp đồng', 'nhan-su': 'Nhân sự', voucher: 'Voucher', loyalty: 'Tích điểm' };
const so = (n: number) => num(n);

export function PhatSinhModal({ khoa, ma, onClose }: { khoa: string; ma: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['co-cau-phat-sinh', khoa], queryFn: () => api.get<KQ>('/api/v1/co-cau/phat-sinh', { key: khoa }), gcTime: 0 });
  const d = q.data;
  return (
    <Modal small title={`Dữ liệu phát sinh — ${ma}`} onClose={onClose} helpKey="so-do-to-chuc" footer={<button type="button" className="btn btn-primary" onClick={onClose}>Đóng</button>}>
      <div className="full ccg-ps">
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : d && <>
          <div><b>{d.ten}</b>{d.gomCon > 0 && <span className="muted"> · gồm {so(d.gomCon)} mục bên trong</span>}</div>
          {!d.chungTu.length && !d.butToan && !d.nhapXuat ? <div className="ccm-rong">Chưa có dữ liệu phát sinh.</div> : (
            <dl>
              {d.chungTu.map((x) => <div key={x.module}><dt>{PHAN_HE[x.module] ?? x.module}</dt><dd><Link to={`/he-thong/so-chung-tu?co-cau=${encodeURIComponent(khoa)}&loai=${encodeURIComponent(x.docTypes.join(','))}&xem=danh-sach`} onClick={onClose}>{so(x.n)} chứng từ</Link></dd></div>)}
              {d.butToan > 0 && <div><dt>Sổ kế toán</dt><dd>{so(d.butToan)} bút toán</dd></div>}
              {d.nhapXuat > 0 && <div><dt>Thẻ kho</dt><dd>{so(d.nhapXuat)} dòng nhập xuất</dd></div>}
            </dl>
          )}
        </>}
      </div>
    </Modal>
  );
}
