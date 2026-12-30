// [2026-12-30 01:45 PM Nguyễn Văn Thủy] VONG-DOI — bộ Trình duyệt DÙNG CHUNG mọi chứng từ (tách từ Mua hàng): hộp Trình duyệt (các bước xong · đang chờ · chưa tới,
//   ai làm lúc nào, gợi ý người đủ quyền, nút làm bước đang chờ, lịch sử) + nút "Trình duyệt · x/y" / "Gửi lại trình duyệt" trên form.
//   Phân hệ chỉ đưa nguồn (đọc quy trình, làm một bước) — sửa giao diện ở đây là mọi chứng từ ăn theo (đóng góp)
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErrorBox, Hoi, Loading, Modal } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useT } from '@bizcity/web-shell/i18n';

export type TrangThaiBuoc = 'xong' | 'dang' | 'cho' | 'huy';
export interface NguoiDuyet { userId: string; name: string; email: string | null; vaiTro: string }
export interface BuocTrinh { buoc: string; ten: string; quyen: string | null; trangThai: TrangThaiBuoc; hanhDong?: string; lam?: { by: string; at?: string }; nguoi?: NguoiDuyet[] }
export interface VetTrinh { buoc: string; by: string; at: string; hanhDong?: string; tu?: string; den?: string; ten?: string }
export interface QuyTrinhPhieu {
  doc: { docNo: string; status: string; branchCode: string | null; total: number; createdByName?: string; /** Phân hệ chạy theo vết (phiếu vẫn Nháp khi đang trình). */ dangTrinh?: boolean };
  buoc: BuocTrinh[];
  lichSu: VetTrinh[];
}
/** Nguồn của một phiếu: khoá bộ nhớ đệm, đọc quy trình, làm bước đang chờ. */
export interface NguonTrinhDuyet {
  key: readonly unknown[];
  xem: () => Promise<QuyTrinhPhieu>;
  lam: (b: BuocTrinh) => Promise<unknown>;
  /** Tên trạng thái phiếu (mặc định: mã trạng thái). */
  nhanTrangThai?: (s: string) => string;
}

const gio = (s: string) => new Date(s).toLocaleString('vi-VN', { hour12: false });
const tien = (n: number) => n.toLocaleString('vi-VN');
const DAU: Record<TrangThaiBuoc, { ky: string; mau: string; nen: string; chu: string }> = {
  xong: { ky: '✓', mau: '#fff', nen: 'var(--ok, #1f8f4e)', chu: 'Đã xong' },
  dang: { ky: '●', mau: '#fff', nen: 'var(--warn, #d9822b)', chu: 'Đang chờ' },
  cho: { ky: '', mau: 'var(--ink-500, #667)', nen: 'var(--n-100, #eef1f4)', chu: 'Chưa tới' },
  huy: { ky: '×', mau: '#fff', nen: 'var(--bad, #c0392b)', chu: 'Đã huỷ' },
};
const HUONG_DAN = 'Chứng từ đi lần lượt từng cấp tới Duyệt cuối. Bật / tắt cấp ở HT12 › Quy trình duyệt. Ai làm được một cấp = người có quyền của cấp đó tại chi nhánh của phiếu. Chứng từ có hạch toán thì Duyệt cuối là ghi sổ; đã Duyệt cuối thì chốt.';

// [2026-12-30 03:06 PM Nguyễn Văn Thủy] APPROVAL-FLOW — không bày sẵn danh sách: nút "Người dùng liên quan", bấm mới hiện người đang có quyền của bước (kèm vai trò họ giữ) (đóng góp)
function NguoiLienQuan({ ds, branch }: { ds: NguoiDuyet[]; branch: string | null }) {
  // [2026-12-30 05:20 PM Nguyễn Văn Thủy] APPROVAL-FLOW — chữ hộp Trình duyệt qua t() (SC-UI-5) (đóng góp)
  const { t } = useT();
  const [mo, setMo] = useState(false);
  if (!ds.length) return <div className="muted" style={{ fontSize: 12.5 }}>{t('ketoan:approval.nobody', { branch: branch ?? '—' })}</div>;
  return (
    <div style={{ marginTop: 2 }}>
      <button type="button" style={{ fontSize: 12.5, background: 'none', border: 0, padding: 0, color: 'var(--link, #1a5fb4)', cursor: 'pointer' }} onClick={() => setMo((x) => !x)}>{mo ? '▾' : '▸'} {t('ketoan:approval.related_users', { n: ds.length })}</button>
      {mo ? (
        <div style={{ display: 'grid', gap: 2, marginTop: 4 }}>
          {ds.map((n) => (
            <div key={n.userId} style={{ fontSize: 12.5 }}><b>{n.name}</b> <span className="muted">· {n.vaiTro}{n.email ? ` · ${n.email}` : ''}</span></div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Một dòng lịch sử. */
const dongLichSu = (r: VetTrinh, tt: (s: string) => string) => {
  if (r.buoc === 'sua' || r.hanhDong === 'sua') return 'Sửa phiếu — duyệt lại từ đầu';
  if (r.buoc === 'trinh' || r.hanhDong === 'trinh') return 'Trình duyệt';
  const doi = r.tu && r.den && r.tu !== r.den ? `${tt(r.tu)} → ${tt(r.den)}` : '';
  return r.ten ? `${r.ten}${doi ? ` (${doi})` : ''}` : doi || r.buoc;
};

/** Hộp Trình duyệt của một phiếu. */
export function HopTrinhDuyet({ nguon, onClose, onDone, them }: { nguon: NguonTrinhDuyet; onClose: () => void; onDone: () => void; them?: ReactNode }) {
  const q = useQuery({ queryKey: [...nguon.key], queryFn: nguon.xem });
  const [ban, setBan] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const { canTai } = useAuth();
  const { t } = useT();
  const tt = nguon.nhanTrangThai ?? ((s: string) => s);
  const bam = async (b: BuocTrinh) => {
    setBan(true); setLoi(null);
    try { await nguon.lam(b); await q.refetch(); onDone(); } catch (e) { setLoi(errorText(e)); } finally { setBan(false); }
  };
  const d = q.data?.doc;
  return (
    // [2026-12-30 03:27 PM Nguyễn Văn Thủy] APPROVAL-FLOW — sự kiện chuột trong hộp không truyền lên form bên dưới (bấm đúp = Sửa phiếu) (đóng góp)
    <div style={{ display: 'contents' }} onDoubleClick={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
    <Modal title={<>{t('ketoan:approval.submit')} {d ? <b>{d.docNo}</b> : null} <Hoi text={HUONG_DAN} /></>} onClose={onClose} giuNen footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 10 }}>
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : d ? <>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <span>{t('ketoan:approval.status')} <b>{tt(d.status)}</b></span>
            <span className="muted">{t('ketoan:approval.branch')} <b>{d.branchCode ?? '—'}</b></span>
            <span className="muted">{t('ketoan:approval.total')} <b>{tien(d.total)}</b></span>
            {d.createdByName ? <span className="muted">{t('ketoan:approval.created_by')} <b>{d.createdByName}</b></span> : null}
          </div>
          {them}
          {loi ? <ErrorBox error={loi} /> : null}
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 0 }}>
            {q.data!.buoc.map((b, i) => {
              const dau = DAU[b.trangThai];
              const thieu = b.trangThai === 'dang' && b.quyen && d.branchCode && !canTai(b.quyen, d.branchCode)
                ? `Khâu "${b.ten}" cần quyền ${b.quyen} tại chi nhánh ${d.branchCode} — bạn chưa được giao` : null;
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
                    {(b.trangThai === 'dang' || b.trangThai === 'cho') && b.nguoi ? <NguoiLienQuan ds={b.nguoi} branch={d.branchCode} /> : null}
                    {b.trangThai === 'dang' && b.hanhDong ? (
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm btn-primary" disabled={ban || !!thieu} title={ban ? t('ketoan:approval.sending') : thieu ?? undefined} onClick={() => void bam(b)}>{b.ten}</button>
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
              <summary className="muted" style={{ fontSize: 12.5 }}>{t('ketoan:approval.history', { n: q.data!.lichSu.length })}</summary>
              {q.data!.lichSu.map((r, i) => <div key={i} className="muted" style={{ fontSize: 12.5 }}>{gio(r.at)} · {r.by} · {dongLichSu(r, tt)}</div>)}
            </details>
          ) : null}
        </> : null}
      </div>
    </Modal>
    </div>
  );
}

/**
 * Nút chính của form theo vòng đời: phiếu nháp đã ghi → "Trình duyệt" (hoặc "Gửi lại trình duyệt" khi đã từng trình); đang trình → "Trình duyệt · x/y"
 * (x khâu xong / y khâu, khâu cuối là Duyệt cuối). Bấm mở hộp, làm lần lượt từng khâu trong hộp.
 */
export function NutTrinhDuyet({ nguon, moi, dangTrinh, nhap, onTrinh, onDone }: {
  nguon: NguonTrinhDuyet;
  /** Phiếu chưa lưu (không hiện nút). */ moi: boolean;
  /** Phiếu đang trong quy trình (đã trình, chưa Duyệt cuối); bỏ trống = đọc từ quy trình (`doc.dangTrinh`). */ dangTrinh?: boolean;
  /** Phiếu nháp chưa trình. */ nhap: boolean;
  /** Gửi phiếu nháp vào quy trình (trả true khi gửi được). */ onTrinh: () => Promise<boolean>;
  onDone: () => void;
}) {
  const q = useQuery({ queryKey: [...nguon.key], queryFn: nguon.xem, enabled: !moi && (Boolean(dangTrinh) || nhap), staleTime: 5_000 });
  const [mo, setMo] = useState(false);
  const [ban, setBan] = useState(false);
  const { t } = useT();
  const dt = dangTrinh ?? Boolean(q.data?.doc.dangTrinh);
  if (moi || (!dt && !nhap)) return null;
  const ds = q.data?.buoc ?? [];
  const xong = ds.filter((b) => b.trangThai === 'xong').length;
  const dang = ds.find((b) => b.trangThai === 'dang');
  const bam = async () => {
    if (dt) { setMo(true); return; }
    setBan(true);
    try { if (await onTrinh()) { await q.refetch(); setMo(true); } } finally { setBan(false); }
  };
  return <>
    <button type="button" className="btn btn-primary" disabled={ban} onClick={() => void bam()}
      title={dt ? (dang ? t('ketoan:approval.waiting_step', { step: dang.ten }) : t('ketoan:approval.view_flow')) : t('ketoan:approval.submit_hint')}>
      {!dt && q.data?.lichSu.length ? t('ketoan:approval.resubmit') : t('ketoan:approval.submit')}{dt && ds.length ? <span style={{ opacity: 0.85, fontWeight: 400 }}> · {xong}/{ds.length}</span> : null}
    </button>
    {mo ? <HopTrinhDuyet nguon={nguon} onClose={() => setMo(false)} onDone={() => { void q.refetch(); onDone(); }} /> : null}
  </>;
}
