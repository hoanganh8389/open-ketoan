// [2026-12-24 09:17 PM kiennt] BL-15 — hồ sơ đơn vị tại một ngày và danh sách thay đổi đã lên lịch, huỷ lịch (FR25) (đóng góp)
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { NgayInput } from '@/components/NgayInput';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { homNay, useLamMoi } from './du-lieu';

interface Dv { code: string; name: string }
export type Nguon = 'tai-cho' | 'ke-thua' | 'cong-ty' | 'khong-thuoc' | 'chua-khai';
export interface LichDoi { code: string; name: string; quanHe: 'cha' | 'mst'; tu: string | null; den: string | null; ngay: string; nguoi: string }
export interface HoSo {
  code: string; name: string; date: string; homNay: string; duong: Dv[];
  quanLy: { cha: Dv | null; tu: string | null; den: string | null };
  giaVon: { nhom: Dv | null; nguon: Nguon; tuDonVi: Dv | null; hienTai: boolean; duKien: boolean };
  congNo: { donVi: Dv | null; nguon: Nguon; tuDonVi: Dv | null; tu: string | null };
  thue: { mst: string; nguon: Nguon; tuDonVi: Dv | null; tu: string | null };
  lich: LichDoi[];
}
export const ngayVN = (d: string) => d.split('-').reverse().join('/');
const ten = (d: Dv | null) => (d ? `${d.name} (${d.code})` : '');

/** Khai ở đâu: tại đơn vị, theo cấp trên nào, theo công ty, hay chưa khai. */
export function chuNguon(nguon: Nguon, tuDonVi: Dv | null): string {
  if (nguon === 'tai-cho') return 'Khai tại đơn vị này';
  if (nguon === 'ke-thua') return `Theo ${ten(tuDonVi)}`;
  if (nguon === 'cong-ty') return 'Theo mã số thuế của công ty';
  return nguon === 'khong-thuoc' ? 'Đã khai là không thuộc đơn vị công nợ nào' : 'Chưa khai';
}
export function chuLich(l: Pick<LichDoi, 'quanHe' | 'tu' | 'den' | 'ngay'>): string {
  const gi = l.quanHe === 'cha' ? ['nơi thuộc', 'cấp cao nhất'] : ['mã số thuế', 'trống'];
  return `Từ ${ngayVN(l.ngay)} đổi ${gi[0]}: ${l.tu ?? gi[1]} → ${l.den ?? gi[1]}`;
}
/** Mở TI16, lọc sẵn đơn vị chưa khai tại ngày đang xem. */
export const duongTI16 = (ngay: string) => `/app/thiet-lap/don-vi-cong-no?loc=chua-khai&ngay=${ngay}`;

export function BangHoSo({ d, khaiDuoc }: { d: HoSo; khaiDuoc: boolean }) {
  const dong = (nhan: string, gt: ReactNode, phu: ReactNode) => <div><dt>{nhan}</dt><dd><b>{gt || '—'}</b><div className="muted">{phu}</div></dd></div>;
  const tu = (x: string | null) => (x && x > '1900-01-01' ? ` · từ ${ngayVN(x)}` : '');
  return (
    <dl className="ccm-hs">
      {dong('Thuộc', ten(d.quanLy.cha) || 'Cấp cao nhất', <>{d.duong.map((x) => x.name).join(' / ')}{tu(d.quanLy.tu)}{d.quanLy.den && ` · đến hết ${ngayVN(d.quanLy.den)}`}</>)}
      {dong('Nhóm giá vốn', ten(d.giaVon.nhom), <>{chuNguon(d.giaVon.nguon, d.giaVon.tuDonVi)}{d.giaVon.hienTai && ' · là giá trị hiện tại, hệ thống chưa lưu nhóm giá vốn theo ngày'}{d.giaVon.duKien && ' · dự kiến theo cơ cấu đã lên lịch'}</>)}
      {dong('Đơn vị công nợ nội bộ', ten(d.congNo.donVi), <>{chuNguon(d.congNo.nguon, d.congNo.tuDonVi)}{tu(d.congNo.tu)}{d.congNo.nguon === 'chua-khai' && khaiDuoc && <> · <Link to={duongTI16(d.date)}>Mở danh sách chưa khai</Link></>}</>)}
      {dong('Mã số thuế', d.thue.mst && <span className="mono">{d.thue.mst}</span>, <>{chuNguon(d.thue.nguon, d.thue.tuDonVi)}{tu(d.thue.tu)}</>)}
    </dl>
  );
}

export function DanhSachLich({ ds, canWrite, onHuy, dangHuy }: { ds: LichDoi[]; canWrite: boolean; onHuy: (l: LichDoi) => void; dangHuy: boolean }) {
  const [hoi, setHoi] = useState('');
  return (
    <ul className="ccm-lich">
      {ds.map((l) => {
        const k = `${l.code}|${l.quanHe}`;
        return (
          <li key={k}><span><b>{l.name} ({l.code})</b> · {chuLich(l)}{l.nguoi && <span className="muted"> · {l.nguoi} đặt</span>}</span>
            {canWrite && (hoi === k
              ? <span className="ccm-lich-nut"><button type="button" className="btn btn-sm btn-danger" disabled={dangHuy} title={dangHuy ? 'Đang huỷ' : undefined} onClick={() => onHuy(l)}>Huỷ lịch này</button><button type="button" className="btn btn-sm" onClick={() => setHoi('')}>Giữ lại</button></span>
              : <button type="button" className="ccm-link" onClick={() => setHoi(k)}>Huỷ lịch</button>)}
          </li>
        );
      })}
    </ul>
  );
}
function useHuyLich() {
  const lamMoi = useLamMoi();
  return useMutation({ mutationFn: (l: LichDoi) => api.post('/api/v1/co-cau/lich/huy', { code: l.code, quanHe: l.quanHe }), onSuccess: lamMoi });
}

/** Mọi thay đổi chưa tới ngày, đặt trên đầu trang; không có thì không hiện gì. */
export function LichCoCau({ canWrite }: { canWrite: boolean }) {
  const q = useQuery({ queryKey: ['co-cau-lich'], queryFn: () => api.get<LichDoi[]>('/api/v1/co-cau/lich'), staleTime: 30_000 });
  const huy = useHuyLich();
  if (q.error) return <ErrorBox error={`Không đọc được thay đổi đã lên lịch: ${errorText(q.error)}`} />;
  if (!q.data?.length) return null;
  return (
    <details className="ccm-the-trang ccm-lich-khoi">
      <summary>Thay đổi đã lên lịch ({q.data.length})</summary>
      <ErrorBox error={huy.error ? errorText(huy.error) : null} />
      <DanhSachLich ds={q.data} canWrite={canWrite} onHuy={(l) => huy.mutate(l)} dangHuy={huy.isPending} />
    </details>
  );
}

export function HoSoDonVi({ code, canWrite }: { code: string; canWrite: boolean }) {
  const { can } = useAuth();
  const [ngay, setNgay] = useState(homNay());
  const q = useQuery({ queryKey: ['co-cau-ho-so', code, ngay], enabled: !!ngay, queryFn: () => api.get<HoSo>('/api/v1/co-cau/ho-so', { code, date: ngay }) });
  const huy = useHuyLich();
  return (
    <div className="full">
      <Field label="Xem tại ngày" tip="Đơn vị thuộc đâu, tính giá vốn, công nợ, thuế theo ai vào ngày này"><NgayInput className="input" value={ngay} onChange={(e) => setNgay(e.target.value)} /></Field>
      <ErrorBox error={q.error ? errorText(q.error) : huy.error ? errorText(huy.error) : null} />
      {!ngay ? <div className="muted">Chọn ngày để xem.</div> : q.isLoading ? <Loading /> : q.data && <>
        <BangHoSo d={q.data} khaiDuoc={can('settings:write')} />
        {q.data.lich.length > 0 && <><div className="ccm-khoi-dau">Đã lên lịch</div><DanhSachLich ds={q.data.lich} canWrite={canWrite} onHuy={(l) => huy.mutate(l)} dangHuy={huy.isPending} /></>}
      </>}
    </div>
  );
}
export function HoSoModal({ code, name, canWrite, onClose }: { code: string; name: string; canWrite: boolean; onClose: () => void }) {
  return <Modal title={`Hồ sơ đơn vị — ${name} (${code})`} onClose={onClose} helpKey="so-do-to-chuc" footer={<button type="button" className="btn btn-primary" onClick={onClose}>Đóng</button>}><HoSoDonVi code={code} canWrite={canWrite} /></Modal>;
}
