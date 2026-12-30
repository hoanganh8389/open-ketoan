// [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — hộp Khâu duyệt của một chứng từ mua (QT.KS.02): đang chờ khâu nào, quyền gì, nút đúng khâu,
//   Trả lại kèm lý do, và vết từng khâu (ai, lúc nào, từ → sang). Khâu kế tiếp do máy chủ tính theo HT12 · Trình duyệt chứng từ (đóng góp)
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErrorBox, Hoi, Loading, Modal } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { BangNho } from '@/components/khung';
import { useAuth } from '@/lib/auth';

type HanhDong = 'check' | 'escalate' | 'confirm' | 'invoice-check' | 'approve';
interface Vet { buoc: string; hanhDong: string; tu: string; den: string; by: string; at: string; lyDo?: string }
interface ChiTiet {
  doc: { id: string; docNo: string; kind: string; status: string; branchCode: string; totals: { total: number } };
  duyet: { nhieuCap: boolean; tiep: { buoc: string; hanhDong: HanhDong; ten: string; quyen?: string } | null; vet: Vet[] };
}

const TRANG_THAI: Record<string, string> = {
  draft: 'Nháp', pending_approval: 'Chờ duyệt', checked: 'Đã kiểm – chờ duyệt', pending_final: 'Chờ GĐCN duyệt',
  received: 'Đã nhận hàng', invoice_checked: 'Đã kiểm hoá đơn', approved: 'Đã duyệt', cancelled: 'Đã huỷ',
};
const TEN_HANH_DONG: Record<string, string> = {
  check: 'Kiểm đơn', escalate: 'Duyệt, chuyển GĐCN', confirm: 'Xác nhận nhận hàng', 'invoice-check': 'Kiểm hoá đơn', approve: 'Duyệt', return: 'Trả lại',
};
/** Nhãn nút của khâu kế tiếp: khâu cuối của phiếu nhập là Ghi sổ. */
const nhanNut = (kind: string, t: NonNullable<ChiTiet['duyet']['tiep']>) =>
  t.hanhDong === 'approve' ? (kind === 'order' ? (t.buoc === 'order.final' ? 'GĐCN duyệt' : 'Duyệt đơn') : 'Ghi sổ') : t.hanhDong === 'escalate' ? 'Duyệt, chuyển GĐCN' : t.ten;
const gio = (s: string) => new Date(s).toLocaleString('vi-VN', { hour12: false });

/** Trạng thái đang trong các khâu duyệt (giữa Gửi duyệt và Đã duyệt). */
export const DANG_DUYET = new Set(['checked', 'pending_final', 'received', 'invoice_checked']);
export const nhanTrangThaiKhau = (s: string): string => TRANG_THAI[s] ?? s;

export function KhauDuyet({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'khau-duyet', id], queryFn: () => api.get<ChiTiet>(`/api/v1/purchase/documents/${id}`) });
  const [lyDo, setLyDo] = useState('');
  const [traLai, setTraLai] = useState(false);
  const [ban, setBan] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const lam = async (f: () => Promise<unknown>) => {
    setBan(true); setLoi(null);
    try { await f(); await q.refetch(); onDone(); setTraLai(false); setLyDo(''); } catch (e) { setLoi(errorText(e)); } finally { setBan(false); }
  };
  const d = q.data?.doc;
  const t = q.data?.duyet.tiep ?? null;
  const bam = () => lam(() => (t!.hanhDong === 'approve'
    ? api.post(`/api/v1/purchase/documents/${id}/approve`)
    : api.post(`/api/v1/purchase/documents/${id}/step`, { action: t!.hanhDong })));
  const dangKhau = !!d && (d.status === 'pending_approval' || DANG_DUYET.has(d.status));
  // [2026-12-29 04:45 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — khâu kế tiếp cần quyền gì tại chi nhánh của phiếu: thiếu thì khoá nút, nói lý do (máy chủ vẫn kiểm) (đóng góp)
  const { canTai } = useAuth();
  const thieuQuyen = t?.quyen && d && !canTai(t.quyen, d.branchCode) ? `Khâu "${t.ten}" cần quyền ${t.quyen} tại chi nhánh ${d.branchCode} — bạn chưa được giao` : null;
  return (
    <Modal small title={<>Khâu duyệt {d ? <b>{d.docNo}</b> : null} <Hoi text={'Chứng từ đi qua các khâu bật ở HT12 · Trình duyệt chứng từ rồi mới ghi sổ.\nAi có quyền của khâu tại chi nhánh của phiếu thì bấm được.\nMỗi lần bấm đều ghi vết (ai, lúc nào).'} /></>}
      onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 10 }}>
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : d ? <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>Trạng thái: <b>{nhanTrangThaiKhau(d.status)}</b></span>
            {t ? <span className="badge badge-warn">Đang chờ: {t.ten}</span> : null}
            {!q.data!.duyet.nhieuCap ? <span className="muted">Loại phiếu này không bật khâu duyệt — Gửi duyệt → Duyệt như cũ</span> : null}
          </div>
          {loi ? <ErrorBox error={loi} /> : null}
          {t && dangKhau ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" disabled={ban || !!thieuQuyen} title={ban ? 'Đang gửi — chờ máy chủ trả lời' : thieuQuyen ?? undefined} onClick={() => void bam()}>{nhanNut(d.kind, t)}</button>
              <button type="button" className="btn" disabled={ban || !!thieuQuyen} title={ban ? 'Đang gửi — chờ máy chủ trả lời' : thieuQuyen ?? undefined} onClick={() => setTraLai((v) => !v)}>Trả lại…</button>
            </div>
          ) : null}
          {t && dangKhau && thieuQuyen ? <div className="muted">{thieuQuyen}</div> : null}
          {traLai ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input className="input" style={{ flex: 1 }} autoFocus placeholder="Lý do trả lại (người lập sẽ thấy)" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
              <button type="button" className="btn btn-danger" disabled={ban || !lyDo.trim()} title={!lyDo.trim() ? 'Nhập lý do trả lại trước' : undefined} onClick={() => void lam(() => api.post(`/api/v1/purchase/documents/${id}/step`, { action: 'return', reason: lyDo.trim() }))}>Trả lại</button>
            </div>
          ) : null}
          <BangNho<Vet & { i: number }> rows={[...q.data!.duyet.vet].reverse().map((v, i) => ({ ...v, i }))} rowKey={(v) => String(v.i)} footerLabel={false} storageKey="mh-khau-duyet-vet"
            emptyText="Chưa qua khâu nào" columns={[
              { key: 'at', header: 'Lúc', width: 140, value: (v) => v.at, render: (v) => gio(v.at) },
              { key: 'by', header: 'Người', width: 150, value: (v) => v.by },
              { key: 'hanhDong', header: 'Khâu', value: (v) => TEN_HANH_DONG[v.hanhDong] ?? v.hanhDong,
                render: (v) => <>{TEN_HANH_DONG[v.hanhDong] ?? v.hanhDong}{v.lyDo ? <div className="muted" style={{ fontSize: 12 }}>Lý do: {v.lyDo}</div> : null}</> },
              { key: 'tuDen', header: 'Từ → sang', value: (v) => `${nhanTrangThaiKhau(v.tu)} → ${nhanTrangThaiKhau(v.den)}` },
            ]} />
        </> : null}
      </div>
    </Modal>
  );
}

// [2026-12-26 12:06 PM Nguyễn Văn Thủy] HT12-CHUAN — nút chính trong form phiếu theo khâu: phiếu đang ở khâu trước ghi sổ (kiểm đơn, chuyển GĐCN, nhận hàng,
//   kiểm hoá đơn) thì nút đổi thành đúng khâu đó + mở hộp Khâu duyệt; tới khâu cuối (Duyệt / Ghi sổ) thì giữ nút cũ của form (đóng góp)
export function NutTheoKhau({ id, status, onDone, children }: { id: string; status: string; onDone: () => void; children: React.ReactNode }) {
  const trongKhau = !id.startsWith('new-') && (status === 'pending_approval' || DANG_DUYET.has(status));
  const q = useQuery({ queryKey: ['mua-hang', 'khau-duyet', id], queryFn: () => api.get<ChiTiet>(`/api/v1/purchase/documents/${id}`), enabled: trongKhau, staleTime: 5_000 });
  const [mo, setMo] = useState(false);
  const du = q.data?.duyet;
  if (!trongKhau || !du?.nhieuCap) return <>{children}</>;
  const t = du.tiep;
  const hop = mo ? <KhauDuyet id={id} onClose={() => setMo(false)} onDone={() => { void q.refetch(); onDone(); }} /> : null;
  if (t && t.hanhDong !== 'approve') {
    return <>
      <button type="button" className="btn btn-primary" onClick={() => setMo(true)} title={`Phiếu đang chờ khâu "${t.ten}" — mở hộp Khâu duyệt để bấm khâu này hoặc trả lại`}>{nhanNut(q.data!.doc.kind, t)}</button>
      {hop}
    </>;
  }
  return <>{children}<button type="button" className="btn" onClick={() => setMo(true)} title="Xem các khâu đã qua (ai, lúc nào) hoặc trả lại phiếu">Khâu duyệt</button>{hop}</>;
}
