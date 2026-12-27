// [2026-12-27 12:15 PM Johnny Chu - Chu Hoàng Anh] BL-15 lát 2 — DM16 tab "Hồ sơ theo ngày": bốn quan hệ tại một ngày (nói rõ kế thừa từ đâu), thay đổi đã lên lịch có nút huỷ, "Chưa khai" mở thẳng TI16 (FR25, FR27)
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, IdCard, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, errorText } from '@/lib/api';
import { Loading } from '@/components/ui';
import { NgayInput } from '@/components/NgayInput';
import { BangNho } from '@/components/khung';
import { homNay, useLamMoi } from './du-lieu';

interface QuanHe { ma: string | null; ten: string | null; canCu: string; tu: string | null; tuNgay: string | null; ghiChu?: string }
export interface HoSo { code: string; name: string; ngay: string; quanLy: QuanHe; giaVon: QuanHe; congNo: QuanHe; thue: QuanHe & { mst: string } }
export interface Lich { code: string; name: string; loai: 'cha' | 'mst'; validFrom: string; moi: string | null; cu: string | null; nguoi: string; luc: string }

const ngayVN = (s: string) => s.split('-').reverse().join('/');
const CAN_CU: Record<string, string> = {
  'khai-tai-don-vi': 'Khai tại đơn vị', 'ke-thua': 'Kế thừa', 'chua-khai': 'Chưa khai', 'khai-khong-thuoc': 'Khai rõ không thuộc', goc: 'Cấp cao nhất',
};

export function HoSoDonVi({ code, canWrite }: { code: string; canWrite: boolean }) {
  const [ngay, setNgay] = useState(homNay());
  const hs = useQuery({ queryKey: ['co-cau-ho-so', code, ngay], enabled: /^\d{4}-\d{2}-\d{2}$/.test(ngay), queryFn: () => api.get<HoSo>(`/api/v1/co-cau/units/${encodeURIComponent(code)}/ho-so`, { ngay }) });
  const h = hs.data;
  const canCu = (x: QuanHe) => <>{CAN_CU[x.canCu] ?? x.canCu}{x.canCu === 'ke-thua' && x.tu ? <> từ <span className="mono">{x.tu}</span></> : null}</>;
  const dv = (x: QuanHe) => x.ma ? <><span className="mono">{x.ma}</span>{x.ten ? ` · ${x.ten}` : ''}</> : <span className="muted">—</span>;
  type D = { k: string; nhan: string; gt: ReactNode; canCu: ReactNode; tuNgay: string | null; ghiChu?: ReactNode };
  const rows: D[] = h ? [
    { k: 'ql', nhan: 'Cấp quản lý (thuộc)', gt: dv(h.quanLy), canCu: canCu(h.quanLy), tuNgay: h.quanLy.tuNgay },
    { k: 'gv', nhan: 'Nhóm giá vốn', gt: dv(h.giaVon), canCu: canCu(h.giaVon), tuNgay: null, ghiChu: h.giaVon.ghiChu },
    {
      k: 'cn', nhan: 'Đơn vị công nợ nội bộ', gt: dv(h.congNo), canCu: canCu(h.congNo), tuNgay: h.congNo.tuNgay,
      ghiChu: h.congNo.canCu === 'chua-khai' ? <Link to={`/app/thiet-lap/don-vi-cong-no?loc=chua-khai&date=${h.ngay}`}>Khai ở TI16 (danh sách chưa khai)</Link> : undefined,
    },
    { k: 'th', nhan: 'Mã số thuế', gt: h.thue.mst ? <span className="mono">{h.thue.mst}</span> : <span className="muted">—</span>, canCu: canCu(h.thue), tuNgay: h.thue.tuNgay },
  ] : [];
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="ccm-khoi">
        <div className="ccm-khoi-dau"><IdCard size={16} /> Hồ sơ tại ngày
          <span className="spacer" />
          <NgayInput className="input" style={{ maxWidth: 160 }} value={ngay} onChange={(e) => setNgay(e.target.value)} aria-label="Ngày xem hồ sơ" />
        </div>
        {hs.isLoading ? <Loading /> : hs.error ? <div className="alert alert-bad">{errorText(hs.error)}</div> : (
          <BangNho rows={rows} rowKey={(r) => r.k} columns={[
            { key: 'nhan', header: 'Quan hệ' },
            { key: 'gt', header: 'Đơn vị / giá trị', render: (r) => r.gt },
            { key: 'canCu', header: 'Căn cứ', render: (r) => r.canCu },
            { key: 'tuNgay', header: 'Từ ngày', render: (r) => r.tuNgay ? ngayVN(r.tuNgay) : <span className="muted">—</span> },
            { key: 'ghiChu', header: 'Ghi chú', render: (r) => r.ghiChu ?? '' },
          ]} />
        )}
      </div>
      <LichCho code={code} canWrite={canWrite} />
    </div>
  );
}

/** Thay đổi đã lên lịch (chưa tới ngày) của một đơn vị; huỷ hai bước, có nhật ký người huỷ. */
export function LichCho({ code, canWrite }: { code: string; canWrite: boolean }) {
  const qc = useQueryClient();
  const lamMoi = useLamMoi();
  const [hoi, setHoi] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['co-cau-lich', code], queryFn: () => api.get<{ rows: Lich[] }>('/api/v1/co-cau/lich', { code }) });
  const huy = useMutation({
    mutationFn: (l: Lich) => api.post('/api/v1/co-cau/lich/huy', { code: l.code, loai: l.loai, validFrom: l.validFrom }),
    onSuccess: () => { setHoi(null); void qc.invalidateQueries({ queryKey: ['co-cau-lich'] }); void qc.invalidateQueries({ queryKey: ['co-cau-ho-so'] }); void qc.invalidateQueries({ queryKey: ['co-cau-doi-cha'] }); lamMoi(); },
  });
  const rows = q.data?.rows ?? [];
  const khoa = (l: Lich) => `${l.loai}:${l.validFrom}`;
  return (
    <div className="ccm-khoi">
      <div className="ccm-khoi-dau"><CalendarClock size={16} /> Thay đổi đã lên lịch</div>
      {q.isLoading ? <Loading /> : !rows.length ? <div className="muted" style={{ fontSize: 13 }}>Không có thay đổi nào chờ tới ngày.</div> : (
        <BangNho rows={rows} rowKey={khoa} columns={[
          { key: 'validFrom', header: 'Từ ngày', className: 'mono', render: (l) => ngayVN(l.validFrom) },
          { key: 'loai', header: 'Thay đổi', render: (l) => l.loai === 'cha' ? 'Đổi cấp quản lý' : 'Đổi MST' },
          { key: 'cu', header: 'Từ', className: 'mono', render: (l) => l.cu || (l.loai === 'cha' ? '(gốc)' : '(trống)') },
          { key: 'moi', header: 'Sang', className: 'mono', render: (l) => l.moi || (l.loai === 'cha' ? '(gốc)' : '(trống)') },
          { key: 'nguoi', header: 'Người lên lịch' },
          {
            key: 'huy', header: '', render: (l) => !canWrite ? null : hoi === khoa(l)
              ? <span style={{ display: 'inline-flex', gap: 6 }}>
                  <button type="button" className="btn btn-sm btn-danger" disabled={huy.isPending} onClick={() => huy.mutate(l)}>Xác nhận huỷ</button>
                  <button type="button" className="btn btn-sm" onClick={() => setHoi(null)}>Thôi</button>
                </span>
              : <button type="button" className="btn btn-sm" onClick={() => setHoi(khoa(l))}><X size={13} /> Huỷ lịch</button>,
          },
        ]} />
      )}
      {huy.error && <div className="alert alert-bad">{errorText(huy.error)}</div>}
    </div>
  );
}
