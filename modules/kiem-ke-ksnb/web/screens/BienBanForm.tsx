// [2026-12-21 04:09 PM kiennt] NT-KHO-020 — thân hộp thoại (.modal-body) là lưới ô: bọc nội dung trong .full, cụm ô dùng .form-grid — hết vỡ bố cục (đóng góp)
/**
 * KK07 Biên bản chênh lệch (NT-KHO-020): mỗi dòng lệch chọn nguyên nhân + hướng xử lý; "Nghi thất thoát" / "Không xác định" bắt buộc
 * giải trình (KK-07, AC2). Gửi đề xuất điều chỉnh = 3 bước: lưu biên bản (module kiểm, trả khuôn KHO02) → POST /api/v1/kho/kiem-ke bằng
 * phiên người lập (biên bản kiểm kê KHO02 NHÁP — tồn chỉ đổi khi kế toán ghi nhận ở KHO02) → gửi (ghi số biên bản, sinh cảnh báo AC4).
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — form KK07 biên bản chênh lệch (đóng góp)
// [2026-12-22 11:00 AM kiennt] NT-KHO-020 — cột vừa khung laptop (không phải cuộn ngang mới thấy Hướng xử lý); gửi xong báo hộp nhiệm vụ tải lại (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Modal, errorText, useApi, useCan, type GridColumn } from '@ketoan/ui-kit';
import { CAUSES, CAUSE_NEED_EXPL, HANDLES, KHO02, M, P, dateText, moneyText, qtyText, type FullTask, type Line, type ReportRow } from '../lib';

type KhoDoc = { id: string | number; docNo: string };

export function BienBanForm({ full, onClose, onSent }: { full: FullTask; onClose: () => void; onSent?: () => void }) {
  const api = useApi();
  const can = useCan();
  const t = full.task;
  const diffs = full.lines.filter((l) => l.result != null && l.diff !== 0);
  const [rows, setRows] = useState<Record<string, ReportRow>>(() => Object.fromEntries(diffs.map((l) => [l.sku, { ...(full.report[l.sku] ?? {}) }])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sent, setSent] = useState(t.proposal);
  const locked = !!sent || t.status === 'hoan-thanh' || !can(P.kkLap);
  const set = (sku: string, p: Partial<ReportRow>) => setRows((r) => ({ ...r, [sku]: { ...r[sku], ...p } }));
  const miss = diffs.filter((l) => !rows[l.sku]?.cause || !rows[l.sku]?.handle);
  const needExpl = diffs.filter((l) => CAUSE_NEED_EXPL.has(rows[l.sku]?.cause ?? '') && !(rows[l.sku]?.expl ?? '').trim());

  const save = async () => {
    setBusy(true); setError(null);
    try { await api.post(`${M}/nhiem-vu/${encodeURIComponent(t.code)}/bien-ban`, { rows }); setNotice('Đã lưu biên bản.'); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const send = async () => {
    if (miss.length) { setError(`Vui lòng nhập nguyên nhân và hướng xử lý cho tất cả dòng chênh lệch (còn ${miss.length} dòng).`); return; }
    if (needExpl.length) { setError(`Nguyên nhân "Nghi thất thoát" / "Không xác định" bắt buộc giải trình (${needExpl.map((l) => l.sku).join(', ')}).`); return; }
    setBusy(true); setError(null);
    try {
      const saved = await api.post<FullTask>(`${M}/nhiem-vu/${encodeURIComponent(t.code)}/bien-ban`, { rows });
      if (!saved.kho02) throw new Error('Biên bản còn thiếu nguyên nhân / giải trình.');
      const doc = await api.post<KhoDoc>(KHO02, saved.kho02);
      const r = await api.post<FullTask>(`${M}/nhiem-vu/${encodeURIComponent(t.code)}/bien-ban/gui`, { proposal: { id: String(doc.id), docNo: doc.docNo } });
      setSent(r.task.proposal);
      onSent?.();
      setNotice(`Đã lập biên bản kiểm kê ${doc.docNo} (nháp) ở Kho → Kiểm kê. Tồn kho chỉ đổi khi kế toán ghi nhận chênh lệch.`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  const columns: GridColumn<Line>[] = [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 105 },
    { key: 'name', header: 'Tên hàng', width: 170 },
    { key: 'book', header: 'Tồn sổ', type: 'qty', width: 75 },
    { key: 'result', header: 'Thực tế', type: 'qty', width: 75 },
    { key: 'diff', header: 'Chênh lệch', type: 'qty', width: 85, render: (l) => <span className={l.diff < 0 ? 'text-danger' : ''}>{l.diff > 0 ? '+' : ''}{qtyText(l.diff)}</span>, value: (l) => l.diff },
    { key: 'diffValue', header: 'Giá trị', type: 'money', width: 105, sum: true },
    { key: 'cause', header: 'Nguyên nhân', width: 210, noFilter: true, value: (l) => rows[l.sku]?.cause ?? '', render: (l) => (
      <select className="input" value={rows[l.sku]?.cause ?? ''} disabled={locked} title={locked ? 'Biên bản đã gửi — không sửa' : 'Chọn nguyên nhân'} onChange={(e) => set(l.sku, { cause: e.target.value })}>
        <option value="">— Chọn —</option>{CAUSES.filter((c) => l.diff < 0 || c !== 'Nghi thất thoát').map((c) => <option key={c} value={c}>{c}</option>)}
      </select>) },
    { key: 'expl', header: 'Giải trình', width: 190, noFilter: true, value: (l) => rows[l.sku]?.expl ?? '', render: (l) => (
      <input className="input" value={rows[l.sku]?.expl ?? ''} disabled={locked} title={locked ? 'Biên bản đã gửi — không sửa' : CAUSE_NEED_EXPL.has(rows[l.sku]?.cause ?? '') ? 'Bắt buộc với nguyên nhân này' : 'Không bắt buộc'}
        placeholder={CAUSE_NEED_EXPL.has(rows[l.sku]?.cause ?? '') ? 'Bắt buộc' : ''} onChange={(e) => set(l.sku, { expl: e.target.value })} />) },
    { key: 'handle', header: 'Hướng xử lý', width: 165, noFilter: true, value: (l) => rows[l.sku]?.handle ?? '', render: (l) => (
      <select className="input" value={rows[l.sku]?.handle ?? ''} disabled={locked} title={locked ? 'Biên bản đã gửi — không sửa' : 'Chọn hướng xử lý'} onChange={(e) => set(l.sku, { handle: e.target.value })}>
        <option value="">— Chọn —</option>{HANDLES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>) },
  ];

  return (
    <Modal wide title={`Biên bản chênh lệch — ${t.code}`} onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
        {!locked && <button type="button" className="btn" disabled={busy} onClick={() => void save()}>Lưu biên bản</button>}
        {!locked && <button type="button" className="btn btn-primary" disabled={busy} title="Lập biên bản kiểm kê KHO02 nháp và gửi đề xuất điều chỉnh" onClick={() => void send()}>Gửi đề xuất điều chỉnh</button>}
      </>}>
      <div className="full">
      <ErrorBox error={error} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="muted" style={{ marginBottom: 8 }}>
        {full.branchName} · ngày kiểm {dateText(t.countDate)} · {diffs.length} dòng chênh lệch · thừa {moneyText(full.summary.plusValue)} · thiếu {moneyText(full.summary.minusValue)}
        {sent ? ` · đã gửi: biên bản kiểm kê ${sent.docNo}` : ''}
      </div>
      {!locked && (miss.length > 0 || needExpl.length > 0) && (
        <div className="alert alert-warn" role="status">Còn {miss.length} dòng thiếu nguyên nhân / hướng xử lý{needExpl.length ? `, ${needExpl.length} dòng cần giải trình` : ''}.</div>
      )}
      <DataGrid<Line> rows={diffs} columns={columns} rowKey={(l) => l.sku} maxHeight="55vh" storageKey="kk-bien-ban" exportName={`bien-ban-${t.code}`}
        rowClassName={(l) => (miss.some((m) => m.sku === l.sku) || needExpl.some((m) => m.sku === l.sku) ? 'mh-bad' : '')} />
    </div>
    </Modal>
  );
}
