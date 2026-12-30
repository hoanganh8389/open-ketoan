/**
 * Kết nối hệ thống khác ở trạm ACC14:
 *   ConnectionsModal — khai các hệ thống nguồn (đầu chuẩn của hệ thống bán hàng, WooCommerce…), thử kết nối;
 *   PullModal        — kéo chứng từ của các kết nối đang bật trong khoảng ngày về thẻ Chờ định khoản;
 *   useConnections   — danh sách kết nối (lọc theo Nguồn, tên nguồn trong bảng).
 * Đầu chuẩn hệ thống nguồn phải dựng: docs/cong-ket-noi.md.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plug, Plus, Trash2 } from 'lucide-react';
import { CONNECTION_KINDS, CONNECTION_KIND_TEXT, type Connection, type ConnectionView, type PullResult } from '@ketoan/contracts';
import { api, errorText } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
import { ErrorBox, Modal } from '@/components/ui';
import { BangDong } from '@/components/khung';
import { dateTimeShort } from '@/components/voucher/VoucherListPage';
import { NgayInput } from '@/components/NgayInput';
import { num } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';

// [2026-12-30 05:14 AM Nguyễn Văn Thủy] VFER-D1 — chỉ hỏi khi có thao tác `connections` của màn ACC14 (documents:read — quyền máy chủ đòi): người không có quyền không gọi lệnh chắc chắn bị chặn (đóng góp)
export const useConnections = () => {
  const coQuyen = useQuyenMan('ke-toan.cn-chung-tu').co('connections');
  return useQuery({ queryKey: ['connections'], queryFn: () => api.get<ConnectionView[]>('/api/v1/connections'), staleTime: 30_000, enabled: coQuyen }).data ?? [];
};

const blank = (): Connection => ({ code: '', name: '', kind: 'standard', url: '', apiKey: '', apiSecret: '', branchCode: '', taxCode: 'KCT', methodMap: {}, enabled: true, primary: false, note: '' });

export function ConnectionsModal({ onClose, canEdit }: { onClose: () => void; canEdit: boolean }) {
  const { t } = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['connections'], queryFn: () => api.get<ConnectionView[]>('/api/v1/connections') });
  const [draft, setDraft] = useState<Connection[] | null>(null);
  const [tested, setTested] = useState<Record<string, string>>({});
  const list = draft ?? (q.data ?? []).map(({ lastPull: _l, ...c }) => c);
  const put = (i: number, patch: Partial<Connection>) => setDraft(list.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  const save = useMutation({
    mutationFn: () => api.put<ConnectionView[]>('/api/v1/connections', { connections: list }),
    onSuccess: () => { setDraft(null); void qc.invalidateQueries({ queryKey: ['connections'] }); },
  });
  const test = useMutation({
    mutationFn: (code: string) => api.post<{ ok: boolean; message: string }>(`/api/v1/connections/${code}/test`),
    onSuccess: (r, code) => setTested((t) => ({ ...t, [code]: `${r.ok ? '✓' : '✗'} ${r.message}` })),
  });
  // [2026-12-20 01:57 AM Võ Hoàng] PHASE-047 — SC-UI-1: lý do khoá ô của bảng kết nối (đóng góp)
  const khoaSua = canEdit ? undefined : 'Cần quyền cấu hình (kế toán trưởng) để sửa kết nối';
  const luuRoi = (c: Connection) => Boolean(q.data?.some((x) => x.code === c.code));
  const chiWoo = (c: Connection) => khoaSua ?? (c.kind !== 'woocommerce' ? 'Chỉ dùng cho kết nối WooCommerce' : undefined);
  return (
    <Modal wide title="Kết nối hệ thống khác" onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={(!draft || save.isPending) || !!khoaSua} title={khoaSua ?? (save.isPending ? t('bang:busy') : !draft ? t('bang:save.no_change') : undefined)} onClick={() => save.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Đóng</button></>}>
      <div className="full muted" style={{ fontSize: 12, marginBottom: 8 }}>
        Phiếu mua, bán, chuyển kho, điều chỉnh lập ở hệ thống bán hàng. Trạm này kéo các phiếu đang chờ đẩy sang qua API của từng hệ thống,
        lưu ở thẻ <b>Chờ định khoản</b> để xem trước rồi định khoản. Mã kết nối là <b>Nguồn</b> của chứng từ.
        <b> Đầu chuẩn</b>: đường dẫn cổng của hệ thống bán hàng + khoá (Bearer). <b>WooCommerce</b>: địa chỉ cửa hàng + consumer key / secret, chi nhánh nhận đơn.
        <b> Đổi hình thức</b>: hình thức thanh toán bên nguồn đặt tên khác danh mục thì khai <span className="mono">MÃ NGUỒN=MÃ HÌNH THỨC</span>, mỗi dòng một cặp.
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : save.error ? errorText(save.error) : null} />
      {/* [2026-12-20 01:57 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt A: bảng thô → BangDong của bộ khung chung, ô giữ nguyên; ô bị khoá nói lý do (SC-UI-1) (đóng góp) */}
      <BangDong className="full" rows={list} rowKey={(_, i) => String(i)} cot={[
        { key: 'ma', ten: 'Mã', o: (c, i) => { const saved = luuRoi(c); return <input className="input mono" style={{ width: 110 }} value={c.code} disabled={!canEdit || saved} title={!canEdit ? khoaSua : saved ? t('bang:connection.code_locked') : undefined} onChange={(e) => put(i, { code: e.target.value.toLowerCase() })} placeholder="btsoft" />; } },
        { key: 'ten', ten: 'Tên', o: (c, i) => <input className="input" style={{ width: 160 }} value={c.name} disabled={!canEdit} title={khoaSua} onChange={(e) => put(i, { name: e.target.value })} /> },
        { key: 'kieu', ten: 'Kiểu', o: (c, i) => (
          <select className="select input" value={c.kind} disabled={!canEdit} title={khoaSua} onChange={(e) => put(i, { kind: e.target.value as Connection['kind'] })}>
            {CONNECTION_KINDS.map((k) => <option key={k} value={k}>{CONNECTION_KIND_TEXT[k]}</option>)}
          </select>
        ) },
        { key: 'url', ten: 'Đường dẫn', o: (c, i) => <input className="input mono" style={{ width: 260 }} value={c.url} disabled={!canEdit} title={khoaSua} onChange={(e) => put(i, { url: e.target.value })} placeholder={c.kind === 'woocommerce' ? 'https://shop.vn' : 'https://…/wp-json/tgs-acc/v1/pending'} /> },
        { key: 'khoa', ten: 'Khoá', o: (c, i) => <input className="input mono" style={{ width: 120 }} value={c.apiKey} disabled={!canEdit} title={khoaSua} onChange={(e) => put(i, { apiKey: e.target.value })} /> },
        { key: 'bi-mat', ten: 'Khoá bí mật', o: (c, i) => <input className="input mono" style={{ width: 120 }} value={c.apiSecret} disabled={Boolean(chiWoo(c))} title={chiWoo(c)} onChange={(e) => put(i, { apiSecret: e.target.value })} /> },
        { key: 'chi-nhanh', ten: 'Chi nhánh', o: (c, i) => <input className="input mono" style={{ width: 90 }} value={c.branchCode} disabled={Boolean(chiWoo(c))} title={chiWoo(c)} onChange={(e) => put(i, { branchCode: e.target.value })} /> },
        { key: 'thue', ten: 'Loại thuế', o: (c, i) => <input className="input mono" style={{ width: 60 }} value={c.taxCode} disabled={Boolean(chiWoo(c))} title={chiWoo(c)} onChange={(e) => put(i, { taxCode: e.target.value.toUpperCase() })} /> },
        { key: 'doi-hinh-thuc', ten: 'Đổi hình thức', title: 'Mã hình thức thanh toán bên nguồn = mã đã khai ở Hình thức thanh toán, mỗi dòng một cặp', o: (c, i) => (
          <textarea className="input mono" rows={1} style={{ width: 190, fontSize: 12 }} disabled={!canEdit} title={khoaSua} placeholder="QR-DI-BIDB=QR-VTB-CT"
            key={`${i}-${JSON.stringify(c.methodMap)}`} defaultValue={Object.entries(c.methodMap).map(([k, v]) => `${k}=${v}`).join('\n')}
            onBlur={(e) => put(i, { methodMap: parseMethodMap(e.target.value) })} />
        ) },
        { key: 'bat', ten: 'Bật', o: (c, i) => <input type="checkbox" aria-label={t('bang:connection.enable', { code: c.code })} checked={c.enabled} disabled={!canEdit} title={khoaSua} onChange={(e) => put(i, { enabled: e.target.checked })} /> },
        { key: 'chinh', ten: 'Chính', title: 'Kết nối chính tới hệ thống bán hàng: danh mục Chi nhánh hiện website đang nối với từng chi nhánh qua kết nối này', o: (c, i) => (
          <input type="radio" name="conn-primary" aria-label={t('bang:connection.primary', { code: c.code })} checked={Boolean(c.primary)} disabled={!canEdit || c.kind !== 'standard'} title={!canEdit ? khoaSua : c.kind !== 'standard' ? 'Chỉ kết nối đầu chuẩn' : 'Kết nối chính'}
            onChange={() => setDraft(list.map((x, j) => ({ ...x, primary: j === i })))} />
        ) },
        { key: 'lan-keo', ten: 'Lần kéo gần nhất', oClass: () => 'muted', o: (c) => { const saved = q.data?.find((x) => x.code === c.code); return (<>
          {saved?.lastPull ? `${dateTimeShort(saved.lastPull.at)}: ${saved.lastPull.received} mới, ${saved.lastPull.unchanged} không đổi${saved.lastPull.errors ? `, ${saved.lastPull.errors} lỗi` : ''}` : ''}
          {tested[c.code] && <div>{tested[c.code]}</div>}
        </>); } },
        { key: 'chuc-nang', ten: '', o: (c, i) => (<>
          {luuRoi(c) && !draft && <button className="btn btn-sm" disabled={test.isPending} title={test.isPending ? t('bang:connection.testing') : t('bang:connection.test_tip')} onClick={() => test.mutate(c.code)}><Plug size={13} /> Thử</button>}
          <button disabled={!!khoaSua} className="btn btn-sm" title={khoaSua ?? "Bỏ kết nối"} onClick={() => setDraft(list.filter((_, k) => k !== i))}><Trash2 size={13} /></button>
        </>) },
      ]} />
      <button title={khoaSua} disabled={!!khoaSua} className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setDraft([...list, blank()])}><Plus size={13} /> Thêm kết nối</button>
      {!canEdit && <div className="full muted" style={{ marginTop: 6, fontSize: 12 }}>Sửa kết nối cần quyền cấu hình (kế toán trưởng).</div>}
    </Modal>
  );
}

/** "NGUON=DICH" mỗi dòng (hoặc cách bằng dấu ;) → bảng đổi hình thức thanh toán. */
function parseMethodMap(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of text.split(/[\n;]+/)) {
    const [k, v] = part.split('=').map((x) => x.trim());
    if (k && v) out[k] = v.toUpperCase();
  }
  return out;
}

/** Kéo chứng từ của các kết nối đã tích, trong khoảng ngày, về thẻ Chờ định khoản. */
/** branchCodes: các chi nhánh đang chọn; null = tất cả chi nhánh (quét mọi cửa hàng); [] = chưa chọn. */
export function PullModal({ from: from0, to: to0, branchCodes, onClose }: { from: string; to: string; branchCodes: string[] | null; onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const conns = useConnections().filter((c) => c.enabled);
  const [from, setFrom] = useState(from0);
  const [to, setTo] = useState(to0);
  const [codes, setCodes] = useState<Set<string> | null>(null);
  const chosen = codes ?? new Set(conns.map((c) => c.code));
  const [results, setResults] = useState<(PullResult | { connection: string; failed: string })[]>([]);
  const pull = useMutation({
    mutationFn: async () => {
      const out: typeof results = [];
      for (const code of chosen) {
        try { out.push(await api.post<PullResult>(`/api/v1/connections/${code}/pull`, { from, to, branchCodes: branchCodes ?? undefined })); } catch (e) { out.push({ connection: code, failed: errorText(e) }); }
        setResults([...out]);
      }
      return out;
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['documents'] }); void qc.invalidateQueries({ queryKey: ['connections'] }); },
  });
  const nameOf = (code: string) => conns.find((c) => c.code === code)?.name ?? code;
  return (
    <Modal title="Kéo chứng từ từ hệ thống kết nối" onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={!chosen.size || branchCodes?.length === 0 || pull.isPending} title={pull.isPending ? t('bang:busy') : !chosen.size ? t('bang:pull.need_connection') : branchCodes?.length === 0 ? t('bang:pull.need_branch') : undefined} onClick={() => { setResults([]); pull.mutate(); }}>{pull.isPending ? 'Đang kéo…' : 'Kéo chứng từ'}</button><button className="btn" onClick={onClose}>Đóng</button></>}>
      {!conns.length ? <div className="muted">Chưa có kết nối nào đang bật. Khai ở nút <b>Kết nối</b>.</div> : (
        <>
          <div className="row" style={{ gap: 8, marginBottom: 8 }}>
            <label>Từ ngày <NgayInput className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>Đến ngày <NgayInput className="input" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          {conns.map((c) => (
            <label key={c.code} className="checkbox" style={{ display: 'block', margin: '4px 0' }}>
              <input type="checkbox" checked={chosen.has(c.code)} onChange={(e) => { const n = new Set(chosen); if (e.target.checked) n.add(c.code); else n.delete(c.code); setCodes(n); }} /> {c.name} <span className="muted mono">({c.code})</span>
            </label>
          ))}
          <div className={branchCodes?.length ? 'muted' : 'alert alert-warn'} style={{ fontSize: 12, marginTop: 6 }}>
            {branchCodes === null
              ? <>Đang chọn <b>tất cả chi nhánh</b>: hệ thống nguồn quét mọi cửa hàng, có thể lâu. Muốn nhanh thì chọn vài chi nhánh ở bảng lọc bên trái rồi bấm Tìm kiếm.</>
              : branchCodes.length
                ? <>Chỉ kéo chứng từ của <b>{num(branchCodes.length)}</b> chi nhánh đang chọn ở bảng lọc bên trái{branchCodes.length <= 5 ? ` (${branchCodes.join(', ')})` : ''}.</>
                : <>Chưa chọn chi nhánh: chọn ở bảng lọc bên trái rồi bấm Tìm kiếm (hệ thống nguồn chỉ quét các cửa hàng đã chọn).</>}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Chứng từ kéo về luôn ở trạng thái Chờ định khoản. Đã có đúng phiên bản thì bỏ qua; phiên bản mới thì chờ định khoản lại.</div>
          {results.map((r) => (
            <div key={r.connection} className={`alert ${'failed' in r ? 'alert-bad' : r.errors.length || r.ackError ? 'alert-warn' : 'alert-ok'}`} style={{ marginTop: 6 }}>
              <b>{nameOf(r.connection)}</b>:{' '}
              {'failed' in r ? r.failed : <>
                đọc {num(r.fetched)}, mới / phiên bản mới {num(r.received)}, không đổi {num(r.unchanged)}{r.cancelled ? `, huỷ ${num(r.cancelled)} (phiếu đã xoá ở nguồn)` : ''}
                {r.errors.length > 0 && <>, lỗi {r.errors.length}: {r.errors.slice(0, 5).map((x) => `${x.docNo} (${x.message})`).join('; ')}{r.errors.length > 5 ? '…' : ''}</>}
                {r.ackError && <>. Báo nhận cho hệ thống nguồn không được: {r.ackError}</>}
              </>}
            </div>
          ))}
        </>
      )}
    </Modal>
  );
}
