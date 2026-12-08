// [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — XUẤT DÙNG TỪ PHIẾU NHẬP MUA: mọi chứng từ mua là nhập kho; mua về dùng ngay (CCDC, TSCĐ, dịch vụ,
//   chi phí…) thì lập phiếu xuất kho theo mục đích xuất (TK đối ứng theo mục đích, ACC41) — phiếu nhập mua là chứng từ CHA trên sổ chứng từ.
//   Dòng lấy từ sổ kho của phiếu nhập (đúng ĐVT gốc, phân kho, lô) (đóng góp)
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { NgayInput } from '@/components/NgayInput';

interface Lot { lotNo: string; expDate: string | null; qty: number }
interface Dong { lineNo: number; sku: string; name: string; unit: string; warehouse: string; qty: number; lots: Lot[] }
interface ChiTiet { branchCode: string; lines: Dong[] }
interface LyDo { code: string; name: string; account: string | null }

const homNay = () => new Date().toISOString().slice(0, 10);

export function XuatDungTuPhieu({ docId, docNo, purposeName, onClose, onDone }: { docId: string; docNo: string; purposeName?: string; onClose: () => void; onDone?: (docNo: string) => void }) {
  const qc = useQueryClient();
  const ct = useQuery({ queryKey: ['kho-phieu', `kho.nhap:mh:${docId}`], queryFn: () => api.get<ChiTiet>('/api/v1/kho/phieu/chi-tiet', { ref: `kho.nhap:mh:${docId}` }) });
  const ly = useQuery({ queryKey: ['kho-ly-do', 'xuat'], queryFn: () => api.get<LyDo[]>('/api/v1/kho/phieu/ly-do', { huong: 'xuat' }) });
  const [lyDo, setLyDo] = useState('');
  const [ngay, setNgay] = useState(homNay());
  const [sl, setSl] = useState<Record<number, number>>({});
  const [loi, setLoi] = useState('');
  const [loiLyDo, setLoiLyDo] = useState('');
  const [dang, setDang] = useState(false);
  const [key] = useState(() => `xd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  const dong = useMemo(() => ct.data?.lines ?? [], [ct.data]);
  const slCua = (l: Dong) => sl[l.lineNo] ?? l.qty;
  const md = (ly.data ?? []).find((x) => x.code === lyDo);

  const ghi = async () => {
    if (!lyDo) { setLoiLyDo('Chọn mục đích xuất'); return; }
    const ls = dong.filter((l) => slCua(l) > 0);
    if (!ls.length) { setLoi('Chưa có dòng nào có số lượng xuất'); return; }
    setLoi(''); setDang(true);
    try {
      const r = await api.post<{ docNo: string }>('/api/v1/kho/phieu-xuat', {
        key, docDate: ngay, branchCode: ct.data!.branchCode, purposeCode: lyDo, parentRef: `mua-hang.document:${docId}`,
        description: `${md?.name ?? 'Xuất dùng'} — theo phiếu nhập mua ${docNo}`,
        lines: ls.map((l, i) => ({ lineKey: `l${i + 1}`, sku: l.sku, name: l.name, unit: l.unit, qty: slCua(l), warehouseCode: l.warehouse,
          ...(l.lots.length === 1 && l.lots[0]!.lotNo ? { lotNo: l.lots[0]!.lotNo, ...(l.lots[0]!.expDate ? { expDate: l.lots[0]!.expDate } : {}) } : {}) })),
      });
      void qc.invalidateQueries({ queryKey: ['documents'] }); void qc.invalidateQueries({ queryKey: ['kho-phieu'] });
      onDone?.(r.docNo);
      onClose();
    } catch (e) { setLoi(errorText(e)); } finally { setDang(false); }
  };

  return (
    <Modal title={`Xuất dùng từ phiếu nhập ${docNo}`} onClose={onClose} helpKey="mua-hang-xuat-dung"
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn btn-primary" disabled={dang || ct.isLoading} title={dang ? 'Đang ghi…' : ct.isLoading ? 'Đang tải dòng hàng' : undefined} onClick={() => void ghi()}>{dang ? 'Đang ghi…' : 'Ghi phiếu xuất kho'}</button></>}>
      <div className="full" style={{ gridColumn: '1 / -1' }}>
        {loi && <ErrorBox error={loi} />}
        <div className="muted" style={{ marginBottom: 8 }}>Hàng đã nhập kho theo phiếu {docNo}{purposeName ? ` (mục đích mua: ${purposeName})` : ''}. Phiếu xuất kho là chứng từ con của phiếu nhập này.
          {/* [2026-12-08 kiennt] NT-KHO-010 — phiếu xuất lập ở Kho ghi chờ duyệt (đóng góp) */}
          {' '}Ghi xong phiếu ở trạng thái <b>Chờ duyệt</b>: tồn kho, bút toán chỉ ghi khi người được cấp quyền duyệt duyệt ở Kho → Phiếu xuất kho.</div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
          <div className="field" style={{ minWidth: 280 }}><label>Mục đích xuất (*)</label>
            <select className={`select input${loiLyDo ? ' input-error' : ''}`} value={lyDo} onChange={(e) => { setLyDo(e.target.value); setLoiLyDo(''); }}>
              <option value="">— chọn —</option>
              {(ly.data ?? []).map((x) => <option key={x.code} value={x.code}>{x.name}{x.account ? ` (Nợ ${x.account})` : ''}</option>)}
            </select>{loiLyDo && <span className="mh-bad" style={{ fontSize: 11.5 }}>{loiLyDo}</span>}</div>
          <div className="field"><label>Ngày xuất</label><NgayInput className="input" value={ngay} onChange={(e) => setNgay(e.target.value || homNay())} /></div>
        </div>
        {ct.isLoading ? <Loading /> : ct.isError ? <ErrorBox error={errorText(ct.error)} /> : (
          <table className="mh-mini" style={{ width: '100%' }}>
            <thead><tr><th>#</th><th>Mã hàng</th><th>Tên hàng</th><th>ĐVT</th><th>Phân kho</th><th className="num" title="Số đã nhập theo phiếu">SL nhập</th><th className="num" title="Số xuất dùng — 0 thì bỏ dòng">SL xuất</th></tr></thead>
            <tbody>{dong.map((l) => (
              <tr key={l.lineNo}><td>{l.lineNo}</td><td className="mono">{l.sku}</td><td>{l.name}</td><td>{l.unit}</td><td>{l.warehouse}</td><td className="num">{l.qty}</td>
                <td className="num"><input className="input num" type="number" min={0} max={l.qty} step="any" style={{ width: 90 }} value={slCua(l)}
                  onChange={(e) => setSl((s) => ({ ...s, [l.lineNo]: Math.max(0, Math.min(l.qty, Number(e.target.value) || 0)) }))} /></td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </Modal>
  );
}
