/**
 * Một hoá đơn NCC — mở ở chế độ xem, bấm Sửa mới sửa. Thẻ:
 *   Hàng hoá        dòng theo cách NCC ghi + mã / ĐVT bên mình (chọn mã cho dòng chưa nhận diện → lưu là phần mềm học)
 *   Đối soát        so với phiếu nhập cùng số hoá đơn: từng mã (SL quy ĐVT nhỏ nhất, giá chưa thuế, thuế suất), tổng tiền
 *   Tệp đính kèm    ảnh / PDF / XML hoá đơn gốc
 * Nút: Lập phiếu nhập từ hoá đơn (mọi dòng đã nhận diện), Huỷ hoá đơn (bắt buộc lý do — chứng từ không xoá).
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { RECONCILE_LABEL, invoiceLabel, invoiceReplaced, invoiceReplacedText, type InvoiceLine } from '@bizcity/mua-hang-domain';
import { Field, Modal, useViewAgain } from '@/components/ui';
import { PartnerPicker } from '@/components/pickers';
import { errorText } from '@/lib/api';
import { STATUS_LABEL, today, useNames, vnd } from '../du-lieu';
import { dmy } from '../chung';
import { TepDinhKem } from '../dinh-kem/TepDinhKem';
import { BangDongHoaDon, blankLine } from './BangDongHoaDon';
import { HangChuaGhep } from './HangChuaGhep';
import { useHoaDonLienQuan } from './HoaDonLienQuan';
import { SOURCE_LABEL, STATE_LABEL, invoiceApi, type InvoiceInput } from './api';
import { NgayInput } from '@/components/NgayInput';
import { BangNho } from '@/components/khung';

type Tab = 'hang' | 'doi-soat' | 'tep';
const r2 = (x: number) => Math.round(x * 100) / 100;

export function HoaDonModal({ id, partnerCode = '', lockPartner, onClose, onSaved, note, onMoHoaDon }: { id?: string; partnerCode?: string; lockPartner?: boolean; onClose: () => void; onSaved: () => void; note?: ReactNode; /** Mở một hoá đơn khác (hoá đơn thay thế / liên quan). */ onMoHoaDon?: (id: string) => void }) {
  const names = useNames();
  const navigate = useNavigate();
  const viewAgain = useViewAgain();
  const detail = useQuery({ queryKey: ['mua-hang', 'invoice', id], enabled: Boolean(id), queryFn: () => invoiceApi.get(id!) });
  const [form, setFormRaw] = useState<InvoiceInput | null>(null);
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — giữ bản khai báo mã đang làm dở trên máy: F5 / mất mạng mở lại hoá đơn thì hỏi Khôi phục (đóng góp)
  const khoaNhap = id ? `ketoan.mh22.nhap.${id}` : '';
  const docNhap = (): { at: string; form: InvoiceInput } | null => {
    if (!khoaNhap) return null;
    try { const s = localStorage.getItem(khoaNhap); return s ? JSON.parse(s) : null; } catch { return null; } // nuot-loi: máy chặn bộ nhớ trình duyệt thì coi như không có bản nháp
  };
  const [banNhap, setBanNhap] = useState(docNhap);
  const boNhap = () => { if (khoaNhap) { try { localStorage.removeItem(khoaNhap); } catch { /* nuot-loi: không xoá được bản nháp ở máy, không ảnh hưởng dữ liệu */ } } setBanNhap(null); };
  const setForm = (f: InvoiceInput | null) => {
    setFormRaw(f);
    if (!khoaNhap) return;
    if (!f) { boNhap(); return; }
    try { localStorage.setItem(khoaNhap, JSON.stringify({ at: new Date().toISOString(), form: f })); } catch { /* nuot-loi: bộ nhớ trình duyệt đầy / bị chặn — vẫn sửa bình thường, chỉ không giữ được qua F5 */ }
  };
  const [tab, setTab] = useState<Tab>('hang');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const inv = detail.data?.invoice;
  // Hoá đơn mới (gõ tay) hoặc bản đang sửa; hoá đơn đã có → bản đọc từ máy chủ cho tới khi bấm Sửa.
  const v: InvoiceInput = form ?? (inv ? { ...inv } : { partnerCode, form: '', series: '', no: '', date: today(), sellerTaxCode: names.partner(partnerCode)?.taxCode ?? '', sellerName: names.partnerName(partnerCode), buyerTaxCode: '', totalBeforeTax: 0, totalDiscount: 0, totalTax: 0, total: 0, source: 'manual', note: '', data: {}, lines: [blankLine(1)] });
  const set = (p: Partial<InvoiceInput>) => setForm({ ...v, ...p });
  const cancelled = inv?.status === 'cancelled';
  // [2026-12-01 11:36 AM kiennt] NT-MH-038 — hoá đơn bị thay thế trên cổng thuế: chỉ xem; Sửa / Huỷ / Lập phiếu nhập → hộp cảnh báo (đóng góp)
  const replaced = Boolean(id) && invoiceReplaced(inv);
  const [canhBao, setCanhBao] = useState(false);
  // [2026-12-04 04:20 PM Nguyễn Văn Thủy] MH22 — hoá đơn bị thay thế: nút mở thẳng hoá đơn thay thế, không phải chép số đi tìm (đóng góp)
  const lq = useHoaDonLienQuan(replaced ? id! : null);
  const thayBang = (lq.data?.nodes ?? []).filter((n) => n.id && n.id !== id && n.choNut === id);
  const sums = useMemo(() => ({ before: r2(v.lines.reduce((s, l) => s + l.amount, 0)), tax: r2(v.lines.reduce((s, l) => s + l.taxAmount, 0)) }), [v.lines]);
  const unmatched = v.lines.filter((l) => !l.sku).length;
  const [chiMa, setChiMa] = useState<string[] | null>(null);
  const ghepMa = async () => { try { setChiMa(Object.values(await invoiceApi.maTam(id!))); } catch (e) { setErr(errorText(e)); } };
  const prodNames = Object.fromEntries((detail.data?.reconcile?.rows ?? []).map((r) => [r.sku, r.name]));

  const save = async () => {
    setErr(''); setBusy(true);
    try {
      const body: InvoiceInput = { ...v, lines: v.lines.map((l, i) => ({ ...l, lineNo: i + 1 })) };
      // Gõ tay mà để trống tổng: lấy theo cộng dòng.
      if (!body.totalBeforeTax && !body.total) Object.assign(body, { totalBeforeTax: sums.before, totalTax: sums.tax, total: r2(sums.before + sums.tax) });
      await invoiceApi.save(body, id);
      setForm(null);
      await detail.refetch();
      onSaved();
      if (id) viewAgain[1](); else onClose();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const cancel = async () => {
    if (replaced) { setCanhBao(true); return; }
    const reason = window.prompt('Lý do huỷ hoá đơn (bắt buộc):')?.trim();
    if (!reason) return;
    try { await invoiceApi.cancel(id!, reason); await detail.refetch(); onSaved(); } catch (e) { setErr(errorText(e)); }
  };
  const toReceipt = () => { if (replaced) { setCanhBao(true); return; } navigate(`/mua-hang/chung-tu?tu-hoa-don=${id}`); };

  if (id && detail.isLoading) return <Modal key="tai" title="Hoá đơn NCC" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}><div className="muted">Đang tải…</div></Modal>;
  const state = id && inv ? (cancelled ? 'da_huy' : unmatched ? 'chua_nhan_dien' : !detail.data?.receipts.length ? 'chua_co_phieu' : detail.data?.reconcile?.ok ? 'khop' : 'lech') : null;
  return (
    <>
    <Modal key={id ?? 'moi'} wide viewFirst={Boolean(id) && !cancelled} viewAgain={viewAgain} onClose={onClose} onEdit={() => { if (replaced) { setCanhBao(true); viewAgain[1](); return; } setForm({ ...v }); }}
      title={<span>{id ? `Hoá đơn NCC ${invoiceLabel(v)}` : 'Nhập hoá đơn thủ công'}{state && <span className={`badge ${STATE_LABEL[state][1]}`} style={{ marginLeft: 8 }} title={STATE_LABEL[state][2]}>{STATE_LABEL[state][0]}</span>}{replaced && <span className="badge badge-warn" style={{ marginLeft: 8 }} title="Trạng thái trên cổng thuế">Bị thay thế</span>}</span>}
      viewActions={<>
        {id && !cancelled && !unmatched && <button className="btn" data-view-ok onClick={toReceipt} title="Mở phiếu nhập mới điền sẵn dòng hàng, số / ngày hoá đơn từ hoá đơn này">Lập phiếu nhập từ hoá đơn</button>}
        {id && !cancelled && <button className="btn" data-view-ok onClick={() => void cancel()}>Huỷ hoá đơn</button>}
      </>}
      footer={cancelled || replaced ? <button className="btn" onClick={onClose}>Đóng</button> : <>
        <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? 'Đang ghi…' : 'Ghi'}</button>
        <button className="btn" onClick={() => { if (id) { setForm(null); viewAgain[1](); } else onClose(); }}>Thoát</button>
      </>}>
      <div className="full">
      {banNhap && !form && !cancelled && (
        <div className="alert alert-warn" style={{ marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Có phần khai báo đang làm dở lúc {new Date(banNhap.at).toLocaleString('vi-VN', { hour12: false })} chưa ghi (trang bị tải lại / đóng giữa chừng).</span>
          <button type="button" className="btn btn-sm btn-primary" data-view-ok onClick={() => setFormRaw(banNhap.form)}>Khôi phục</button>
          <button type="button" className="btn btn-sm" data-view-ok onClick={boNhap}>Bỏ bản làm dở</button>
        </div>
      )}
      {banNhap && form === banNhap.form && <div className="alert alert-ok" style={{ marginBottom: 8 }}>Đã khôi phục phần làm dở — bấm <b>Sửa</b> để chỉnh tiếp rồi <b>Ghi</b>.</div>}
      {note && <div className="alert alert-warn" style={{ marginBottom: 8 }}>{note}</div>}
      {replaced && <div className="alert alert-warn" style={{ marginBottom: 8 }}>{invoiceReplacedText(invoiceLabel(v))} Dùng hoá đơn thay thế để lập chứng từ{thayBang.length && onMoHoaDon ? <>: {thayBang.map((n) => <button key={n.id} type="button" className="btn btn-xs btn-primary" data-view-ok style={{ marginLeft: 6 }} onClick={() => onMoHoaDon(n.id!)}>Mở hoá đơn thay thế {n.label}</button>)}</> : '.'}</div>}
      {cancelled && <div className="alert alert-bad">Đã huỷ bởi {inv?.cancelledBy} lúc {inv?.cancelledAt ? new Date(inv.cancelledAt).toLocaleString('vi-VN', { hour12: false }) : ''} — lý do: {inv?.cancelReason}</div>}
      {err && <div className="alert alert-bad">{err}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 14px' }}>
        <Field label="Nhà cung cấp"><PartnerPicker kind="supplier" addKind="supplier" value={v.partnerCode} onChange={(c) => set({ partnerCode: c, lines: v.lines.map((l) => (l.sku ? l : { ...l, candidates: undefined })), sellerTaxCode: v.sellerTaxCode || (names.partner(c)?.taxCode ?? ''), sellerName: v.sellerName || names.partnerName(c) })} disabled={lockPartner || Boolean(id)} /></Field>
        <Field label="Ký hiệu mẫu số"><input className="input" value={v.form} onChange={(e) => set({ form: e.target.value })} placeholder="1" /></Field>
        <Field label="Ký hiệu hoá đơn"><input className="input" value={v.series} onChange={(e) => set({ series: e.target.value.toUpperCase() })} placeholder="C26MHZ" /></Field>
        <Field label="Số hoá đơn"><input className="input" value={v.no} onChange={(e) => set({ no: e.target.value.trim() })} placeholder="134608" /></Field>
        <Field label="Ngày hoá đơn"><NgayInput className="input" value={v.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="MST người bán"><input className="input" value={v.sellerTaxCode} onChange={(e) => set({ sellerTaxCode: e.target.value })} /></Field>
        <Field label="Tên người bán"><input className="input" value={v.sellerName} onChange={(e) => set({ sellerName: e.target.value })} /></Field>
        <Field label="MST người mua"><input className="input" value={v.buyerTaxCode} onChange={(e) => set({ buyerTaxCode: e.target.value })} /></Field>
        <Field label="Tổng tiền hàng (trên HĐ)" hint={Math.abs(sums.before - v.totalBeforeTax) > 10 ? `Cộng dòng: ${vnd(sums.before)}` : undefined}><input className="input num" value={v.totalBeforeTax ? vnd(v.totalBeforeTax) : ''} onChange={(e) => set({ totalBeforeTax: Number(e.target.value.replace(/\./g, '')) || 0 })} placeholder={vnd(sums.before)} /></Field>
        <Field label="Tiền thuế (trên HĐ)" hint={Math.abs(sums.tax - v.totalTax) > 10 ? `Cộng dòng: ${vnd(sums.tax)}` : undefined}><input className="input num" value={v.totalTax ? vnd(v.totalTax) : ''} onChange={(e) => set({ totalTax: Number(e.target.value.replace(/\./g, '')) || 0 })} placeholder={vnd(sums.tax)} /></Field>
        <Field label="Tổng thanh toán (trên HĐ)"><input className="input num" value={v.total ? vnd(v.total) : ''} onChange={(e) => set({ total: Number(e.target.value.replace(/\./g, '')) || 0 })} placeholder={vnd(sums.before + sums.tax)} /></Field>
        <Field label="Ghi chú"><input className="input" value={v.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      </div>
      {id && inv && <div className="muted" style={{ fontSize: 12, margin: '4px 0' }}>Nguồn: {SOURCE_LABEL[inv.source]}{inv.data.fileName ? ` (${String(inv.data.fileName)})` : ''} · Tạo: {inv.createdBy} {inv.createdAt ? new Date(inv.createdAt).toLocaleString('vi-VN', { hour12: false }) : ''} · Sửa: {inv.updatedBy} {inv.updatedAt ? new Date(inv.updatedAt).toLocaleString('vi-VN', { hour12: false }) : ''}</div>}
      <div className="tabs" style={{ marginTop: 8 }}>
        <button type="button" className={`tab ${tab === 'hang' ? 'active' : ''}`} onClick={() => setTab('hang')}>Hàng hoá ({v.lines.length}{unmatched ? `, ${unmatched} chưa nhận diện` : ''})</button>
        {id && <button type="button" className={`tab ${tab === 'doi-soat' ? 'active' : ''}`} onClick={() => setTab('doi-soat')}>Đối soát phiếu nhập ({detail.data?.receipts.length ?? 0})</button>}
        {id && <button type="button" className={`tab ${tab === 'tep' ? 'active' : ''}`} onClick={() => setTab('tep')}>Tệp đính kèm</button>}
      </div>
      {tab === 'hang' && <>
        {/* [2026-12-05 01:20 AM Nguyễn Văn Thủy] HD — dòng chưa nhận diện: ghép mã ở phiếu ghép (gợi ý %, tạo nhanh mã), không chọn mã trên hoá đơn (đóng góp) */}
        {unmatched > 0 && !note && v.lines.some((l) => l.nccName || l.nccSku) && <div className="alert alert-warn row" style={{ margin: '6px 0', gap: 8, alignItems: 'center' }}>
          <span>{unmatched} dòng chưa ghép mã bên mình.</span>
          {id ? <button type="button" className="btn btn-sm btn-primary" disabled={!v.partnerCode} title={v.partnerCode ? 'Ghép các dòng này vào mã bên mình (gợi ý giống tên, tạo nhanh mã mới)' : 'Chọn nhà cung cấp trước'} onClick={() => void ghepMa()}>Ghép mã</button> : <span className="muted">Ghi hoá đơn rồi ghép mã.</span>}
        </div>}
        <BangDongHoaDon khongChonMa lines={v.lines} partnerCode={v.partnerCode} docDate={v.date} names={prodNames} editNcc={!id || v.source === 'manual'} onChange={(lines: InvoiceLine[]) => set({ lines })} />
      </>}
      {tab === 'doi-soat' && <DoiSoat data={detail.data} />}
      {tab === 'tep' && id && <TepDinhKem ownerType="invoice" ownerId={id} defaultKind="hoa_don" />}
      </div>
    </Modal>
    {chiMa && <HangChuaGhep chiMa={chiMa} onClose={() => { setChiMa(null); void detail.refetch(); }} />}
    {canhBao && (
      <div className="modal-mask" style={{ zIndex: 120 }} onMouseDown={(e) => e.target === e.currentTarget && setCanhBao(false)}>
        <div className="modal" role="alertdialog" aria-modal="true" style={{ width: 'min(440px, 100%)' }}>
          <div className="modal-head"><b>⚠ Cảnh báo</b><button type="button" className="modal-x" onClick={() => setCanhBao(false)} aria-label="Đóng">✕</button></div>
          <div style={{ padding: '12px 18px', lineHeight: 1.5 }}>{invoiceReplacedText(invoiceLabel(v))}</div>
          <div className="modal-foot"><button className="btn btn-primary" autoFocus onClick={() => setCanhBao(false)}>Đóng</button></div>
        </div>
      </div>
    )}
    </>
  );
}

function DoiSoat({ data }: { data?: Awaited<ReturnType<typeof invoiceApi.get>> }) {
  if (!data) return null;
  const rc = data.reconcile;
  if (!data.receipts.length) return <div className="muted" style={{ padding: 8 }}>Chưa có phiếu nhập nào ghi số hoá đơn này (cùng NCC). Bấm "Lập phiếu nhập từ hoá đơn" hoặc ghi số hoá đơn vào phiếu nhập đã có — phần mềm tự đối soát.</div>;
  const q = (n: number | null) => (n === null ? '' : n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }));
  return (
    <div>
      <div style={{ margin: '6px 0', fontSize: 13 }}>Phiếu nhập cùng số hoá đơn: {data.receipts.map((r) => <a key={r.id} href={`/mua-hang/chung-tu?mo=${encodeURIComponent(r.id)}`} style={{ marginRight: 8 }}>{r.docNo || '(nháp)'} · {dmy(r.docDate)} · {STATUS_LABEL[r.status as keyof typeof STATUS_LABEL] ?? r.status}</a>)}</div>
      {rc && <>
        <div className={`alert ${rc.ok ? 'alert-ok' : 'alert-warn'}`}>{rc.ok ? 'Khớp từng dòng: số lượng, giá chưa thuế, thuế suất, tổng tiền.' : <>Lệch:<ul style={{ margin: '4px 0 0 18px' }}>{rc.issues.map((x, i) => <li key={i}>{x}</li>)}</ul></>}</div>
        {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={rc.rows} rowKey={(r) => r.sku} footerLabel={false} columns={[
          { key: 'sku', header: 'Mã', className: 'mono', footer: () => <b>Tổng thanh toán</b> },
          { key: 'name', header: 'Tên hàng', render: (r) => <span title={r.nccNames.join(' / ')}>{r.name}</span> },
          { key: 'baseUnit', header: 'ĐVT nhỏ nhất' },
          { key: 'invQty', header: 'SL trên HĐ', className: 'num', render: (r) => q(r.invQty), footer: () => `HĐ ${vnd(rc.invTotal.total)}` },
          { key: 'rcptQty', header: 'SL trên phiếu', className: 'num', render: (r) => q(r.rcptQty) },
          { key: 'invPrice', header: 'Giá HĐ (chưa thuế)', className: 'num', render: (r) => q(r.invPrice), footer: () => `Phiếu ${vnd(rc.rcptTotal.total)}` },
          { key: 'rcptPrice', header: 'Giá phiếu (chưa thuế)', className: 'num', render: (r) => q(r.rcptPrice) },
          { key: 'tax', header: 'Thuế HĐ / phiếu', value: (r) => `${r.invTax.map((x) => (x === null ? 'KCT' : `${x}%`)).join(', ')} / ${r.rcptTax.map((x) => (x === null ? 'KCT' : `${x}%`)).join(', ')}`, footer: () => <span className={Math.abs(rc.invTotal.total - rc.rcptTotal.total) > 10 ? 'mh-bad' : 'mh-ok'}>Lệch {vnd(rc.invTotal.total - rc.rcptTotal.total)}</span> },
          { key: 'states', header: 'Tình trạng', value: (r) => r.states.map((s) => RECONCILE_LABEL[s]).join(', '), render: (r) => r.states.map((s) => <span key={s} className={`badge ${s === 'khop' ? 'badge-ok' : 'badge-warn'}`} style={{ marginRight: 4 }}>{RECONCILE_LABEL[s]}</span>) },
        ]} />
      </>}
    </div>
  );
}
