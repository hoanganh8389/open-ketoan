// [2026-12-22 11:55 PM Nguyễn Văn Thủy] KHUNG-ERP — thẻ Sổ chức năng: tra mọi chức năng của hệ thống, khoá quyền, trạng thái khai báo, kết quả kiểm khớp (đóng góp)
/**
 * SỔ CHỨC NĂNG (HT12): đọc GET /api/v1/so-chuc-nang. Sổ khai ở modules/phan-quyen/so-chuc-nang/<phân hệ>.json —
 * sửa tay theo quy tắc (MD mô tả → khai sổ → code), màn này chỉ để tra và soát.
 */
import { useMemo, useState } from 'react';
import { DataGrid, ErrorBox, Loading, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import { boDau } from '../lib/bang-quyen';
import { NutLamMoi } from './NutChung';

interface Buoc { ma: string; ten: string; tu: string[]; den: string | null; quyen: string[]; lyDo: boolean; capDuyet: number; ghiSo: boolean }
interface VongDoi { type: string; ten: string; tep: string; trangThai: { ma: string; ten: string; nhom: string }[]; buoc: Buoc[] }
interface CN { vongDoi: VongDoi | null; id: string; ma: string; ten: string; phanHe: string; nhom: string; loai: string; module: string; duongDan: string; thaoTac: Record<string, string>; quyen: Record<string, string>; hienO?: { phanHe: string; nhom: string }[]; trangThai: string }
interface PH { key: string; ten: string; soChucNang: number; viec: { key: string; ten: string }[] }
interface So { phanHe: PH[]; chucNang: CN[]; kiem: string[] }

const LOAI: Record<string, string> = { 'chung-tu': 'Chứng từ', 'bao-cao': 'Báo cáo', 'danh-muc': 'Danh mục', 'tien-ich': 'Tiện ích', 'thiet-lap': 'Thiết lập', 'bieu-do': 'Biểu đồ' };
/** Chú thích vòng đời: mỗi bước một dòng "Gửi duyệt: Nháp → Chờ duyệt (khoá)". */
const moTaVongDoi = (v: VongDoi) => {
  const ten = new Map(v.trangThai.map((t) => [t.ma, t.ten]));
  return [`${v.ten} (${v.tep})`, ...v.buoc.map((b) => `${b.ten}: ${b.tu.map((x) => ten.get(x) ?? x).join(' / ')} → ${b.den ? ten.get(b.den) ?? b.den : 'giữ nguyên'}${b.lyDo ? ', bắt lý do' : ''}${b.capDuyet ? `, ${b.capDuyet} cấp duyệt` : ''}${b.ghiSo ? ', chạm sổ' : ''} (${b.quyen.join(', ')})`)].join('\n');
};
const TRANG_THAI: Record<string, string> = { 'dang-dung': 'Đang dùng', 'chua-khai-quyen': 'Chưa khai quyền', 'khong-tren-menu': 'Không có trên menu', 'ngoai-le': 'Ngoại lệ', ngung: 'Ngừng' };

export function SoChucNangTab() {
  const api = useApi();
  const q = useQuery({ queryKey: ['phan-quyen', 'so-chuc-nang'], queryFn: () => api.get<So>('/api/v1/so-chuc-nang') });
  const [ph, setPh] = useState('');
  const [tt, setTt] = useState('');
  const [tim, setTim] = useState('');
  const tenPh = useMemo(() => new Map((q.data?.phanHe ?? []).map((p) => [p.key, p.ten])), [q.data]);
  const dong = useMemo(() => {
    const t = boDau(tim.trim());
    return (q.data?.chucNang ?? []).filter((c) => (!ph || c.phanHe === ph || c.hienO?.some((h) => h.phanHe === ph)) && (!tt || c.trangThai === tt)
      && (!t || boDau(`${c.ma} ${c.ten} ${c.duongDan} ${c.id} ${Object.values(c.quyen).join(' ')}`).includes(t)));
  }, [q.data, ph, tt, tim]);

  return (
    <div className="card card-body">
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 10 }}>
        <h3 style={{ margin: 0, flex: 1 }}>Sổ chức năng {q.data && <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>{q.data.chucNang.length} chức năng · {q.data.phanHe.length} phân hệ</span>}</h3>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Tìm mã, tên, đường dẫn, quyền…" value={tim} onChange={(e) => setTim(e.target.value)} />
        <select className="select" style={{ width: 'auto' }} value={ph} onChange={(e) => setPh(e.target.value)}>
          <option value="">Mọi phân hệ</option>
          {q.data?.phanHe.map((p) => <option key={p.key} value={p.key}>{p.ten} ({p.soChucNang})</option>)}
        </select>
        <select className="select" style={{ width: 'auto' }} value={tt} onChange={(e) => setTt(e.target.value)}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(TRANG_THAI).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <NutLamMoi onClick={() => void q.refetch()} />
      </div>
      {q.data && q.data.kiem.length > 0 && (
        <div className="alert alert-warn" style={{ marginBottom: 10 }}>
          <b>Sổ chưa khớp ({q.data.kiem.length}):</b>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{q.data.kiem.slice(0, 20).map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <DataGrid rows={dong} rowKey={(c) => `${c.id}|${c.duongDan}`} maxHeight="none" gon={false} storageKey="ht12-so-chuc-nang" columns={[
          { key: 'ma', header: 'Mã', width: 80, value: (c) => c.ma },
          { key: 'ten', header: 'Chức năng', value: (c) => c.ten, render: (c) => <span title={c.id}>{c.ten}</span> },
          { key: 'ph', header: 'Phân hệ', width: 140, value: (c) => tenPh.get(c.phanHe) ?? c.phanHe,
            render: (c) => <span title={c.hienO?.length ? `Hiện thêm ở: ${c.hienO.map((h) => tenPh.get(h.phanHe) ?? h.phanHe).join(', ')}` : undefined}>{tenPh.get(c.phanHe) ?? c.phanHe}{c.hienO?.length ? ' +' : ''}</span> },
          { key: 'loai', header: 'Loại', width: 90, value: (c) => LOAI[c.loai] ?? c.loai },
          { key: 'tt', header: 'Thao tác', width: 200, value: (c) => Object.keys(c.quyen).join(', '),
            render: (c) => <span title={Object.entries(c.quyen).map(([k, v]) => `${k}: ${v}`).join('\n')}>{Object.keys(c.quyen).join(', ') || '—'}</span> },
          { key: 'vd', header: 'Vòng đời', width: 220, value: (c) => c.vongDoi?.trangThai.map((t) => t.ten).join(' → ') ?? '',
            render: (c) => (c.vongDoi ? <span title={moTaVongDoi(c.vongDoi)}>{c.vongDoi.trangThai.map((t) => t.ten).join(' → ')}</span> : <span className="muted">—</span>) },
          { key: 'dd', header: 'Đường dẫn', width: 220, value: (c) => c.duongDan },
          { key: 'mod', header: 'Module', width: 110, value: (c) => c.module },
          { key: 'trang', header: 'Trạng thái', width: 130, value: (c) => TRANG_THAI[c.trangThai] ?? c.trangThai,
            render: (c) => <span className={`badge ${c.trangThai === 'dang-dung' ? 'badge-ok' : c.trangThai === 'chua-khai-quyen' ? 'badge-warn' : 'badge-gray'}`}>{TRANG_THAI[c.trangThai] ?? c.trangThai}</span> },
        ]} />
      )}
    </div>
  );
}
