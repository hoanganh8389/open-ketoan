// [2026-12-24 10:20 PM Nguyễn Văn Thủy] HOP-NHAT — form Lần hợp nhất: trái = kỳ, chi nhánh gộp, bảng loại trừ đã duyệt, bật / tắt loại loại trừ, cặp lệch Loại trừ / Giữ lại;
//   phải = kết quả Cộng / Loại trừ / Hợp nhất theo TK cấp 1–3 và vết lập / gửi / duyệt; nút Ghi / Gửi duyệt / Duyệt / Trả lại (đóng góp)
/**
 * Nghiệp vụ: docs/nghiep-vu/70-loai-tru-noi-bo.md mục "Lần hợp nhất". API /api/v1/ke-toan/hop-nhat (hop-nhat.ts). Bản đồ lỗi: LanHopNhatForm.failure-map.json.
 * Người dùng: kế toán tổng hợp lập, kế toán trưởng duyệt. Người xem báo cáo không vào màn này — báo cáo tự dùng lần đã duyệt.
 */
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { date, money } from '@/lib/format';
import { ErrorBox, Field, Hoi, Loading, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { BranchMultiSelect, useBranches } from '@/components/filters';

export type TrangThaiLan = 'nhap' | 'cho_duyet' | 'tra_lai' | 'da_duyet' | 'thay_the';
type LuaChon = 'cong_no' | 'von' | 'ban_noi_bo' | 'dang_chuyen' | 'lai_chua_thuc_hien';
interface So { debit: number; credit: number; closingDebit: number; closingCredit: number }
interface DongKq { code: string; name: string; level: number; cong: So; loaiTru: So; hopNhat: So }
interface KetQua { rows: DongKq[]; totals: { cong: So; loaiTru: So; hopNhat: So }; summary: { matched: number; unmatched: number; inTransit: number; pairs: number; forced: number } }
interface CapLech { unitA: string; unitB: string; kind: string; kindName: string; state: 'dang_chuyen' | 'chua_khop'; diff: number; inTransit: number; unmatched: number; decision: 'eliminate' | 'keep'; note: string }
export interface MotLan {
  id: number; docNo: string; status: TrangThaiLan; period: string; label: string; unitCodes: string[]; eliminationDocumentId: number; options: Record<LuaChon, boolean>;
  preparer: string; preparerActor: string; approver: string | null; result: KetQua | Record<string, never>; capLech: CapLech[];
  history: { action: string; name: string; at: string; reason?: string }[]; bangLoaiTru: { id: number; docNo: string; status: string } | null; sourceChanged: boolean;
}
interface BangLtnb { id: number; docNo: string; status: string; scope: string[] }
interface DongBang { unitA: string; unitB: string; kind: string; kindName: string; state: 'khop' | 'dang_chuyen' | 'chua_khop'; diff: number; inTransit: number; unmatched: number }

export const URL_HN = '/api/v1/ke-toan/hop-nhat';
export const NHAN_LAN: Record<TrangThaiLan, { text: string; cls: string }> = {
  nhap: { text: 'Nháp', cls: 'badge badge-gray' }, tra_lai: { text: 'Trả lại', cls: 'badge badge-bad' }, cho_duyet: { text: 'Chờ duyệt', cls: 'badge badge-warn' },
  da_duyet: { text: 'Đã duyệt', cls: 'badge badge-ok' }, thay_the: { text: 'Bị thay', cls: 'badge badge-gray' },
};
const NHAN_LS: Record<string, string> = { lap: 'Lập', tinh_lai: 'Tính lại', gui: 'Gửi duyệt', duyet: 'Duyệt', tra_lai: 'Trả lại', thay_the: 'Bị thay' };
const O_LOAI: { key: LuaChon; nhan: string; tip: string }[] = [
  { key: 'cong_no', nhan: 'Công nợ nội bộ', tip: 'Phải thu / phải trả giữa các đơn vị (136x / 336x)' },
  { key: 'von', nhan: 'Vốn cấp', tip: 'Vốn đơn vị cấp trên cấp cho đơn vị cấp dưới (1361 / 3361)' },
  { key: 'ban_noi_bo', nhan: 'Doanh thu / giá vốn nội bộ', tip: 'Bán hàng, dịch vụ giữa các đơn vị (doanh thu nội bộ và giá vốn tương ứng)' },
  { key: 'dang_chuyen', nhan: 'Tiền / hàng đang chuyển', tip: 'Phần khớp của tiền đang chuyển, hàng đang đi đường giữa các đơn vị' },
  { key: 'lai_chua_thuc_hien', nhan: 'Lãi chưa thực hiện', tip: 'Lãi trong hàng mua nội bộ còn tồn cuối kỳ — chờ chốt cách tính' },
];
const MAC_DINH: Record<LuaChon, boolean> = { cong_no: true, von: true, ban_noi_bo: true, dang_chuyen: true, lai_chua_thuc_hien: false };
/** TK loại 1–4: số dư cuối kỳ; loại 5–9: phát sinh trong kỳ (Nợ − Có). */
const giaTri = (code: string, s: So) => Math.round((/^[1-4]/.test(code) ? s.closingDebit - s.closingCredit : s.debit - s.credit) * 100) / 100;

type Loi = Partial<Record<'period' | 'unitCodes' | 'eliminationDocumentId', string>>;

export function LanHopNhatForm({ lan, tt, actor, onSaved, onClose }: { lan: MotLan | null; tt: Record<string, boolean>; actor: string; onSaved: (id: number) => void; onClose: () => void }) {
  const qc = useQueryClient();
  const now = new Date();
  const [period, setPeriod] = useState(lan?.period ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  const [pham, setPham] = useState((lan?.unitCodes ?? []).join(','));
  const [bangId, setBangId] = useState<number | ''>(lan?.eliminationDocumentId ?? '');
  const [opt, setOpt] = useState<Record<LuaChon, boolean>>(lan?.options ?? MAC_DINH);
  const [qd, setQd] = useState<Record<string, { decision: 'eliminate' | 'keep'; note: string }>>(
    Object.fromEntries((lan?.capLech ?? []).map((c) => [`${c.unitA}|${c.unitB}|${c.kind}`, { decision: c.decision, note: c.note }])));
  const [loi, setLoi] = useState<Loi>({});
  const [traLai, setTraLai] = useState(false);
  const { data: branches = [] } = useBranches();
  const sua = !lan || ((lan.status === 'nhap' || lan.status === 'tra_lai') && lan.preparerActor === actor && tt.create);

  useEffect(() => { if (!lan) setBangId(''); }, [period, pham, lan]);
  const [y, m] = period.split('-').map(Number);
  // Bảng loại trừ ĐÃ DUYỆT của kỳ (đúng phạm vi hoặc lập cho mọi chi nhánh)
  const bangQ = useQuery({ queryKey: ['loai-tru-noi-bo', 'da-duyet', period], enabled: Boolean(y && m),
    queryFn: () => api.get<{ versions: BangLtnb[] }>(`/api/v1/ke-toan/loai-tru-noi-bo?year=${y}&month=${m}`) });
  const pv = pham.split(',').filter(Boolean).sort().join(',');
  const bangs = (bangQ.data?.versions ?? []).filter((b) => b.status === 'da_duyet' && (!b.scope.length || [...b.scope].sort().join(',') === pv));
  const capQ = useQuery({ queryKey: ['loai-tru-noi-bo', 'bang', bangId], enabled: Boolean(bangId),
    queryFn: () => api.get<{ rows: DongBang[] }>(`/api/v1/ke-toan/loai-tru-noi-bo/bang/${bangId}`) });
  const capLech = useMemo(() => (capQ.data?.rows ?? []).filter((r) => r.state !== 'khop'), [capQ.data]);

  const lamMoi = () => qc.invalidateQueries({ queryKey: ['hop-nhat'] });
  const ghi = useMutation({
    mutationFn: () => {
      const body = { unitCodes: pham.split(',').filter(Boolean), eliminationDocumentId: bangId, options: opt,
        pairDecisions: capLech.map((c) => ({ unit_a: c.unitA, unit_b: c.unitB, kind: c.kind, ...(qd[`${c.unitA}|${c.unitB}|${c.kind}`] ?? { decision: 'keep', note: '' }) })) };
      return lan ? api.post<{ id: number }>(`${URL_HN}/${lan.id}/tinh-lai`, body) : api.post<{ id: number }>(URL_HN, { period, ...body });
    },
    onSuccess: (r) => { void lamMoi(); onSaved(r.id); },
  });
  const buoc = useMutation({ mutationFn: (b: 'gui-duyet' | 'duyet') => api.post(`${URL_HN}/${lan!.id}/${b}`, {}), onSuccess: () => { void lamMoi(); if (lan) onSaved(lan.id); } });

  const bamGhi = () => {
    const l: Loi = {};
    if (!/^\d{4}-\d{2}$/.test(period)) l.period = 'Chọn kỳ';
    if (pham.split(',').filter(Boolean).length === 1) l.unitCodes = 'Chọn từ 2 chi nhánh (bỏ trống = mọi chi nhánh)';
    if (!bangId) l.eliminationDocumentId = 'Chọn bảng loại trừ đã duyệt của kỳ';
    setLoi(l);
    if (!Object.keys(l).length) ghi.mutate();
  };
  const laNguoiLap = lan?.preparerActor === actor;
  const khoa = sua ? undefined : 'Chỉ người lập sửa được, khi lần hợp nhất đang Nháp hoặc bị Trả lại';
  const kq = lan && 'rows' in lan.result ? (lan.result as KetQua) : null;

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <b>{lan ? `${lan.docNo} — ${lan.label}` : 'Lập lần hợp nhất'}</b>
        {lan && <span className={NHAN_LAN[lan.status].cls}>{NHAN_LAN[lan.status].text}</span>}
        {lan?.sourceChanged && <span className="badge badge-warn" title="Sổ có bút toán mới sau lần tính — bấm Ghi để tính lại">Sổ đã đổi sau khi tính</span>}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6 }}>
          {sua && <button type="button" className="btn btn-primary" disabled={ghi.isPending} onClick={bamGhi}>Ghi</button>}
          {lan && tt.create && laNguoiLap && (lan.status === 'nhap' || lan.status === 'tra_lai') && <button type="button" className="btn" disabled={buoc.isPending} onClick={() => buoc.mutate('gui-duyet')}>Gửi duyệt</button>}
          {lan && tt.approve && lan.status === 'cho_duyet' && <button type="button" className="btn btn-primary" disabled={buoc.isPending || laNguoiLap} title={laNguoiLap ? 'Người lập không được tự duyệt' : undefined} onClick={() => buoc.mutate('duyet')}>Duyệt</button>}
          {lan && tt.approve && lan.status === 'cho_duyet' && <button type="button" className="btn" onClick={() => setTraLai(true)}>Trả lại</button>}
          <button type="button" className="btn" onClick={onClose}>Đóng</button>
        </span>
      </div>
      {ghi.error && <ErrorBox error={errorText(ghi.error)} />}
      {buoc.error && <ErrorBox error={errorText(buoc.error)} />}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 2fr) 3fr', gap: 16 }}>
        <div>
          <Field label="Kỳ (*)" error={loi.period} truong="period">
            <input className="input" type="month" value={period} disabled={Boolean(lan)} title={lan ? 'Kỳ cố định sau khi lập; kỳ khác thì lập lần mới' : undefined} onChange={(e) => { setPeriod(e.target.value); setLoi((x) => ({ ...x, period: undefined })); }} />
          </Field>
          <div className={loi.unitCodes ? 'field o-loi' : undefined} data-truong="unitCodes">
            <BranchMultiSelect label="Chi nhánh gộp" value={pham} branches={branches} emptyText="Tất cả chi nhánh"
              onChange={(v) => { if (sua) { setPham(v); setLoi((x) => ({ ...x, unitCodes: undefined })); } }} />
            {loi.unitCodes && <div className="text-bad" style={{ fontSize: 12 }}>{loi.unitCodes}</div>}
          </div>
          <Field label="Bảng loại trừ đã duyệt (*)" error={loi.eliminationDocumentId} truong="eliminationDocumentId" tip="Bảng loại trừ nội bộ đã duyệt của kỳ, cùng các chi nhánh gộp (hoặc lập cho mọi chi nhánh)">
            <select className="input" value={bangId} disabled={!sua} title={khoa} onChange={(e) => { setBangId(e.target.value ? Number(e.target.value) : ''); setLoi((x) => ({ ...x, eliminationDocumentId: undefined })); }}>
              <option value="">{bangQ.isLoading ? 'Đang tải…' : bangs.length ? '— Chọn bảng —' : 'Kỳ chưa có bảng đã duyệt'}</option>
              {bangs.map((b) => <option key={b.id} value={b.id}>{b.docNo}</option>)}
              {lan?.bangLoaiTru && !bangs.some((b) => b.id === lan.bangLoaiTru!.id) && <option value={lan.bangLoaiTru.id}>{lan.bangLoaiTru.docNo}</option>}
            </select>
          </Field>
          <div className="field"><label>Loại trừ</label>
            {O_LOAI.map((o) => (
              <label key={o.key} className="checkbox" style={{ display: 'flex' }}>
                <input type="checkbox" checked={opt[o.key]} disabled={!sua || o.key === 'lai_chua_thuc_hien'} title={o.key === 'lai_chua_thuc_hien' ? 'Chờ chốt cách tính lãi chưa thực hiện' : khoa} onChange={(e) => setOpt((x) => ({ ...x, [o.key]: e.target.checked }))} />
                {o.nhan}{o.key === 'lai_chua_thuc_hien' && <span className="muted"> (chờ chốt cách tính)</span>} <Hoi text={o.tip} />
              </label>
            ))}
          </div>
          <div className="field"><label>Cặp lệch <Hoi text="Giữ lại: chỉ loại phần hai bên khớp, phần lệch còn trên báo cáo. Loại trừ: loại hết cả hai bên (kế toán đã xác định là nội bộ)." /></label>
            {!bangId ? <span className="muted">Chọn bảng loại trừ để xem cặp lệch</span> : capQ.isLoading ? <Loading /> : !capLech.length ? <span className="muted">Không có cặp lệch</span> : capLech.map((c) => {
              const k = `${c.unitA}|${c.unitB}|${c.kind}`;
              const v = qd[k] ?? { decision: 'keep' as const, note: '' };
              const dat = (p: Partial<typeof v>) => setQd((x) => ({ ...x, [k]: { ...v, ...p } }));
              return (
                <div key={k} style={{ borderTop: '1px solid var(--border, #e5e7eb)', padding: '6px 0' }}>
                  <div><b>{c.unitA} – {c.unitB}</b> · {c.kindName} · <span className={c.state === 'chua_khop' ? 'text-bad' : 'text-warn'}>{c.state === 'chua_khop' ? 'Chưa khớp' : 'Đang chuyển'} {money(Math.abs(c.diff))}</span></div>
                  <label className="checkbox"><input type="radio" name={k} checked={v.decision === 'keep'} disabled={!sua} title={khoa} onChange={() => dat({ decision: 'keep' })} /> Giữ lại</label>
                  <label className="checkbox" style={{ marginLeft: 12 }}><input type="radio" name={k} checked={v.decision === 'eliminate'} disabled={!sua} title={khoa} onChange={() => dat({ decision: 'eliminate' })} /> Loại trừ</label>
                  <input className="input" placeholder="Ghi chú" value={v.note} disabled={!sua} title={khoa} onChange={(e) => dat({ note: e.target.value })} style={{ width: '100%', marginTop: 4 }} />
                </div>
              );
            })}
          </div>
        </div>
        <div>
          {!kq ? <div className="muted">Bấm <b>Ghi</b> để tính kết quả Cộng / Loại trừ / Hợp nhất.</div> : <KetQuaBang kq={kq} />}
          {lan && (
            <div className="muted" style={{ marginTop: 8 }}>
              {lan.history.map((h) => `${NHAN_LS[h.action] ?? h.action}: ${h.name} ${date(h.at.slice(0, 10))}${h.reason ? ` (${h.reason})` : ''}`).join(' · ')}
            </div>
          )}
        </div>
      </div>
      {traLai && lan && <TraLai id={lan.id} docNo={lan.docNo} onClose={() => setTraLai(false)} onDone={() => { setTraLai(false); void lamMoi(); onSaved(lan.id); }} />}
    </div>
  );
}

function KetQuaBang({ kq }: { kq: KetQua }) {
  const s = kq.summary;
  const cols: Column<DongKq>[] = [
    { key: 'code', header: 'TK', width: 70, type: 'code' },
    { key: 'name', header: 'Tên tài khoản', width: 220 },
    { key: 'cong', header: 'Cộng', width: 130, type: 'money', value: (r) => giaTri(r.code, r.cong), title: 'Cộng thẳng các chi nhánh. TK loại 1–4: dư cuối kỳ (Nợ − Có); loại 5–9: phát sinh (Nợ − Có)' },
    { key: 'loaiTru', header: 'Loại trừ', width: 130, type: 'money', value: (r) => giaTri(r.code, r.loaiTru), title: 'Phần nội bộ bỏ ra theo cấu hình bên trái' },
    { key: 'hopNhat', header: 'Hợp nhất', width: 130, type: 'money', value: (r) => giaTri(r.code, r.hopNhat), title: 'Cộng − Loại trừ' },
  ];
  const rows = kq.rows.filter((r) => r.level === 1 ? true : giaTri(r.code, r.loaiTru) !== 0);
  return (
    <>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 6 }}>
        <span title="Số hai bên khớp, đã loại">Đã loại: <b>{money(s.matched)}</b></span>
        {s.forced ? <span title="Cặp lệch chọn Loại trừ: loại cả phần lệch">Loại theo quyết định: <b>{money(s.forced)}</b></span> : null}
        <span>Đang chuyển: <b className={s.inTransit ? 'text-warn' : ''}>{money(s.inTransit)}</b></span>
        <span>Chưa khớp: <b className={s.unmatched ? 'text-bad' : ''}>{money(s.unmatched)}</b></span>
      </div>
      <DataGrid gon rows={rows} columns={cols} rowKey={(r) => r.code} storageKey="hop-nhat-ket-qua-v1" rowClassName={(r) => (r.level === 1 ? 'bold' : '')}
        emptyText="Không có số trong kỳ" exportName="ket-qua-hop-nhat" />
    </>
  );
}

function TraLai({ id, docNo, onClose, onDone }: { id: number; docNo: string; onClose: () => void; onDone: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const m = useMutation({ mutationFn: () => api.post(`${URL_HN}/${id}/tra-lai`, { reason: lyDo.trim() }), onSuccess: onDone });
  const bam = () => { if (!lyDo.trim()) { setLoi('Nhập lý do trả lại'); return; } m.mutate(); };
  return (
    <Modal small title={`Trả lại ${docNo}`} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Huỷ</button><button type="button" className="btn btn-primary" disabled={m.isPending} onClick={bam}>Trả lại</button></>}>
      <Field label="Lý do trả lại (*)" error={loi} truong="reason"><textarea className="input" rows={3} value={lyDo} onChange={(e) => { setLyDo(e.target.value); setLoi(null); }} autoFocus /></Field>
      {m.error && <ErrorBox error={errorText(m.error)} />}
    </Modal>
  );
}
