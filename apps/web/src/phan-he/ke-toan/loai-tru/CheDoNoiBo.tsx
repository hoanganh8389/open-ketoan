// [2026-12-24 10:10 PM Nguyễn Văn Thủy] HOP-NHAT — lựa chọn "Tính cả nội bộ | Loại trừ nội bộ" hiện rõ đầu báo cáo nhiều đơn vị, kèm nhãn nguồn số (số chốt / số tạm / cộng thẳng) (đóng góp)
/**
 * Dùng ở Bảng cân đối tài khoản, Tổng hợp công nợ khi phạm vi từ 2 chi nhánh. Người xem chỉ chọn cách xem, không cấu hình gì:
 * cấu hình loại trừ do kế toán chốt ở màn Lần hợp nhất (ACC99H); kỳ có lần đã duyệt cùng tập chi nhánh thì số là số chốt.
 */
import { Hoi } from '@/components/ui';

export type CheDo = 'loai_tru' | 'tinh_ca';
export type NguonLoaiTru = { kind: 'chot'; docNo: string; id: number } | { kind: 'tam' } | { kind: 'cau_hinh' } | null | undefined;

const GIAI_THICH: Record<CheDo, string> = {
  loai_tru: 'Bỏ số giao dịch giữa các đơn vị cùng trong phạm vi (bán nội bộ, công nợ 136/336, vốn cấp, tiền/hàng đang chuyển) để không đếm hai lần. Phần hai bên ghi lệch vẫn giữ trên báo cáo.',
  tinh_ca: 'Cộng thẳng số của từng đơn vị, giữ nguyên mọi giao dịch nội bộ — tổng có thể lớn hơn thực tế của cả nhóm.',
};

export function CheDoNoiBo({ value, onChange, nguon }: { value: CheDo; onChange: (v: CheDo) => void; nguon: NguonLoaiTru }) {
  const nut = (v: CheDo, nhan: string) => (
    <button type="button" className={`btn btn-sm${value === v ? ' btn-primary' : ''}`} aria-pressed={value === v} onClick={() => onChange(v)}
      style={{ borderRadius: v === 'tinh_ca' ? '6px 0 0 6px' : '0 6px 6px 0', marginLeft: v === 'loai_tru' ? -1 : 0 }}>{nhan}</button>
  );
  const nhanNguon = value === 'tinh_ca'
    ? <span className="muted">Cộng thẳng các đơn vị, gồm cả giao dịch nội bộ</span>
    : nguon?.kind === 'chot'
      ? <span className="badge badge-ok" title="Loại trừ theo lần hợp nhất đã duyệt của kỳ">Số hợp nhất đã duyệt · {nguon.docNo}</span>
      : <span className="badge badge-warn" title="Kỳ chưa có lần hợp nhất đã duyệt cho đúng các chi nhánh này: loại phần khớp theo sổ hiện tại">Số tạm, chưa chốt</span>;
  return (
    <div role="group" aria-label="Giao dịch nội bộ" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '4px 0 8px' }}>
      <span style={{ display: 'inline-flex' }}>{nut('tinh_ca', 'Tính cả nội bộ')}{nut('loai_tru', 'Loại trừ nội bộ')}</span>
      {nhanNguon}
      <Hoi text={GIAI_THICH[value]} />
    </div>
  );
}
