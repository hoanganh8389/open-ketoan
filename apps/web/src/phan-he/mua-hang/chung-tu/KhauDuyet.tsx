// [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — hộp Khâu duyệt của một chứng từ mua (QT.KS.02): đang chờ khâu nào, quyền gì, nút đúng khâu,
//   Trả lại kèm lý do, và vết từng khâu (ai, lúc nào, từ → sang). Khâu kế tiếp do máy chủ tính theo HT12 · Trình duyệt chứng từ (đóng góp)
// [2026-12-30 10:45 AM Nguyễn Văn Thủy] VFER-D1 — đổi thành hộp Trình duyệt: nhìn TOÀN BỘ quy trình từng bước (đã xong · đang chờ · chưa tới),
//   bước xong ghi ai làm lúc nào, bước chưa xong gợi ý người đủ quyền tại chi nhánh của phiếu (tên, vai trò, email); nút làm bước nằm ở bước đang chờ;
//   Phải đi hết các bước — không có nút tắt (máy chủ kiểm ở kiemBuoc) (đóng góp)
// [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — bỏ Trả lại: bước sau thấy sai thì không duyệt; người lập sửa phiếu (chưa ghi sổ) thì quy trình chạy lại từ đầu, vết hiện ở Lịch sử (đóng góp)
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErrorBox, Hoi, Loading, Modal } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type HanhDong = 'check' | 'escalate' | 'confirm' | 'invoice-check' | 'approve';
type TrangThaiBuoc = 'xong' | 'dang' | 'cho' | 'huy';
interface NguoiDuyet { userId: string; name: string; email: string | null; vaiTro: string }
interface Buoc { buoc: string; ten: string; quyen: string | null; trangThai: TrangThaiBuoc; hanhDong?: HanhDong; lam?: { by: string; at?: string }; nguoi: NguoiDuyet[] }
interface Vet { buoc: string; hanhDong: string; by: string; at: string; lyDo?: string; tu: string; den: string }
interface TrinhDuyetData {
  doc: { id: string; docNo: string; kind: string; status: string; branchCode: string | null; total: number; createdByName: string };
  buoc: Buoc[];
  lichSu: Vet[];
}
/** Phần đọc từ lệnh một chứng từ — nút theo khâu ở form chỉ cần biết loại phiếu có bật khâu không. */
interface ChiTiet { doc: { kind: string }; duyet: { nhieuCap: boolean; tiep: { buoc: string; hanhDong: HanhDong; ten: string; quyen?: string } | null } }

const TRANG_THAI: Record<string, string> = {
  draft: 'Nháp', pending_approval: 'Chờ duyệt', checked: 'Đã kiểm – chờ duyệt', pending_final: 'Chờ GĐCN duyệt',
  received: 'Đã nhận hàng', invoice_checked: 'Đã kiểm hoá đơn', approved: 'Đã duyệt', cancelled: 'Đã huỷ',
};
const gio = (s: string) => new Date(s).toLocaleString('vi-VN', { hour12: false });
const tien = (n: number) => n.toLocaleString('vi-VN');

/** Trạng thái đang trong các khâu duyệt (giữa Gửi duyệt và Đã duyệt). */
export const DANG_DUYET = new Set(['checked', 'pending_final', 'received', 'invoice_checked']);
export const nhanTrangThaiKhau = (s: string): string => TRANG_THAI[s] ?? s;

const DAU: Record<TrangThaiBuoc, { ky: string; mau: string; nen: string; chu: string }> = {
  xong: { ky: '✓', mau: '#fff', nen: 'var(--ok, #1f8f4e)', chu: 'Đã xong' },
  dang: { ky: '●', mau: '#fff', nen: 'var(--warn, #d9822b)', chu: 'Đang chờ' },
  cho: { ky: '', mau: 'var(--ink-500, #667)', nen: 'var(--n-100, #eef1f4)', chu: 'Chưa tới' },
  huy: { ky: '×', mau: '#fff', nen: 'var(--bad, #c0392b)', chu: 'Đã huỷ' },
};

function DanhSachNguoi({ ds, branch }: { ds: NguoiDuyet[]; branch: string | null }) {
  if (!ds.length) return <div className="muted" style={{ fontSize: 12.5 }}>Chưa ai có quyền của bước này tại chi nhánh {branch ?? '—'} — nhờ quản trị giao vai trò ở HT12</div>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
      {ds.slice(0, 12).map((n) => (
        <span key={n.userId} className="badge" style={{ fontWeight: 400, padding: '3px 8px' }} title={[n.vaiTro, n.email].filter(Boolean).join('\n')}>
          <b>{n.name}</b> <span className="muted">· {n.vaiTro}{n.email ? ` · ${n.email}` : ''}</span>
        </span>
      ))}
      {ds.length > 12 ? <span className="muted" style={{ fontSize: 12.5 }}>và {ds.length - 12} người khác</span> : null}
    </div>
  );
}

export function KhauDuyet({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'trinh-duyet', id], queryFn: () => api.get<TrinhDuyetData>(`/api/v1/purchase/documents/${id}/trinh-duyet`) });
  const [ban, setBan] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const { canTai } = useAuth();
  const lam = async (f: () => Promise<unknown>) => {
    setBan(true); setLoi(null);
    try { await f(); await q.refetch(); onDone(); } catch (e) { setLoi(errorText(e)); } finally { setBan(false); }
  };
  const d = q.data?.doc;
  const bam = (b: Buoc) => lam(() => (b.hanhDong === 'approve'
    ? api.post(`/api/v1/purchase/documents/${id}/approve`)
    : api.post(`/api/v1/purchase/documents/${id}/step`, { action: b.hanhDong })));
  const nhanNut = (b: Buoc) => (b.hanhDong === 'approve' ? (d?.kind === 'order' ? 'Duyệt cuối' : 'Duyệt cuối, ghi sổ') : b.ten);
  return (
    <Modal title={<>Trình duyệt {d ? <b>{d.docNo}</b> : null} <Hoi text={'Chứng từ đi lần lượt qua từng bước (bật ở HT12 · Trình duyệt chứng từ) tới Duyệt cuối — không bỏ qua bước nào; chứng từ có hạch toán thì Duyệt cuối là ghi sổ.\nAi có quyền của bước tại chi nhánh của phiếu thì làm được bước đó.\nMỗi bước ghi vết: ai làm, lúc nào.\nThấy sai thì không duyệt; người lập sửa phiếu (trước khi ghi sổ) thì quy trình chạy lại từ đầu.'} /></>}
      onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 10 }}>
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : d ? <>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <span>Trạng thái: <b>{nhanTrangThaiKhau(d.status)}</b></span>
            <span className="muted">Chi nhánh <b>{d.branchCode ?? '—'}</b></span>
            <span className="muted">Tổng tiền <b>{tien(d.total)}</b></span>
            <span className="muted">Người lập <b>{d.createdByName || '—'}</b></span>
          </div>
          {loi ? <ErrorBox error={loi} /> : null}
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 0 }}>
            {q.data!.buoc.map((b, i) => {
              const dau = DAU[b.trangThai];
              const thieu = b.trangThai === 'dang' && b.quyen && d.branchCode && !canTai(b.quyen, d.branchCode)
                ? `Bước "${b.ten}" cần quyền ${b.quyen} tại chi nhánh ${d.branchCode} — bạn chưa được giao` : null;
              const cuoi = i === q.data!.buoc.length - 1;
              return (
                <li key={b.buoc} style={{ display: 'grid', gridTemplateColumns: '28px 1fr', gap: 10 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <span title={dau.chu} style={{ width: 24, height: 24, borderRadius: 12, display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700, background: dau.nen, color: dau.mau }}>{dau.ky || i + 1}</span>
                    {!cuoi ? <span style={{ flex: 1, width: 2, minHeight: 14, background: 'var(--line, #dfe4ec)' }} /> : null}
                  </div>
                  <div style={{ paddingBottom: cuoi ? 0 : 12 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <b style={{ color: b.trangThai === 'cho' ? 'var(--ink-500, #667)' : undefined }}>{i + 1}. {b.ten}</b>
                      <span className="muted" style={{ fontSize: 12 }}>{dau.chu}</span>
                    </div>
                    {b.trangThai === 'xong' && b.lam ? <div className="muted" style={{ fontSize: 12.5 }}>{b.lam.by}{b.lam.at ? ` · ${gio(b.lam.at)}` : ''}</div> : null}
                    {b.trangThai === 'dang' || b.trangThai === 'cho' ? <>
                      <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{b.trangThai === 'dang' ? 'Người làm được bước này:' : 'Sẽ do một trong những người này làm:'}</div>
                      <DanhSachNguoi ds={b.nguoi} branch={d.branchCode} />
                    </> : null}
                    {b.trangThai === 'dang' && b.hanhDong ? (
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm btn-primary" disabled={ban || !!thieu} title={ban ? 'Đang gửi — chờ máy chủ trả lời' : thieu ?? undefined} onClick={() => void bam(b)}>{nhanNut(b)}</button>
                      </div>
                    ) : null}
                    {b.trangThai === 'dang' && thieu ? <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{thieu}</div> : null}
                  </div>
                </li>
              );
            })}
          </ol>
          {q.data!.lichSu.length ? (
            <details>
              <summary className="muted" style={{ fontSize: 12.5 }}>Lịch sử ({q.data!.lichSu.length})</summary>
              {q.data!.lichSu.map((r, i) => <div key={i} className="muted" style={{ fontSize: 12.5 }}>{gio(r.at)} · {r.by} · {r.hanhDong === 'sua' ? 'Sửa phiếu — duyệt lại từ đầu' : `${nhanTrangThaiKhau(r.tu)} → ${nhanTrangThaiKhau(r.den)}`}</div>)}
            </details>
          ) : null}
        </> : null}
      </div>
    </Modal>
  );
}

// [2026-12-26 12:06 PM Nguyễn Văn Thủy] HT12-CHUAN — nút chính trong form phiếu theo khâu: phiếu đang ở khâu trước ghi sổ (kiểm đơn, chuyển GĐCN, nhận hàng,
//   kiểm hoá đơn) thì nút đổi thành đúng khâu đó + mở hộp Trình duyệt; tới khâu cuối (Duyệt / Ghi sổ) thì giữ nút cũ của form (đóng góp)
// [2026-12-30 11:27 AM Nguyễn Văn Thủy] VFER-D1 — một nút "Trình duyệt · x/y" (x bước đã xong trên y bước, bước cuối là Ghi sổ / Duyệt đơn): bấm mở hộp, làm lần lượt từng khâu trong hộp.
//   Phiếu nháp đã ghi: nút "Trình duyệt" gửi phiếu vào quy trình rồi mở hộp (form lo phần gửi) (đóng góp)
export function NutTheoKhau({ id, status, onDone, onTrinh }: { id: string; status: string; onDone: () => void; /** Phiếu nháp: gửi vào quy trình (trả true khi gửi được). */ onTrinh?: () => Promise<boolean> }) {
  const moi = id.startsWith('new-');
  const trongKhau = !moi && (status === 'pending_approval' || DANG_DUYET.has(status));
  // [2026-12-30 11:39 AM Nguyễn Văn Thủy] VFER-D1 — nháp đã từng trình (có lịch sử): nút ghi "Gửi lại trình duyệt" (đóng góp)
  const q = useQuery({ queryKey: ['mua-hang', 'trinh-duyet', id], queryFn: () => api.get<TrinhDuyetData>(`/api/v1/purchase/documents/${id}/trinh-duyet`), enabled: !moi && (trongKhau || status === 'draft'), staleTime: 5_000 });
  const [mo, setMo] = useState(false);
  const [ban, setBan] = useState(false);
  if (moi || (!trongKhau && status !== 'draft')) return null;
  const ds = q.data?.buoc ?? [];
  const xong = ds.filter((b) => b.trangThai === 'xong').length;
  const dang = ds.find((b) => b.trangThai === 'dang');
  const bam = async () => {
    if (trongKhau) { setMo(true); return; }
    setBan(true);
    try { if (await onTrinh?.()) setMo(true); } finally { setBan(false); }
  };
  return <>
    <button type="button" className="btn btn-primary" disabled={ban} onClick={() => void bam()}
      title={trongKhau ? (dang ? `Đang chờ bước "${dang.ten}" — bấm để xem quy trình và làm bước này` : 'Xem quy trình') : 'Gửi phiếu vào quy trình duyệt — đi lần lượt từng khâu, khâu cuối là ghi sổ'}>
      {!trongKhau && q.data?.lichSu.length ? 'Gửi lại trình duyệt' : 'Trình duyệt'}{trongKhau && ds.length ? <span style={{ opacity: 0.85, fontWeight: 400 }}> · {xong}/{ds.length}</span> : null}
    </button>
    {mo ? <KhauDuyet id={id} onClose={() => setMo(false)} onDone={() => { void q.refetch(); onDone(); }} /> : null}
  </>;
}
