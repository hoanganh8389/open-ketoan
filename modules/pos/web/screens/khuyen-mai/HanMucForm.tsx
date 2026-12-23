/**
 * Hộp thêm / sửa chương trình có hạn mức theo cửa hàng (thẻ *Có hạn mức* của BH18, phiếu NT-BH-018 — chuyển từ màn BH12): mặt hàng chính,
 * tặng hàng hoặc giảm giá, thời gian, hạn mức từng cửa hàng (không hạ dưới số đã dùng). Lưu = POST / PUT /api/v1/sale-programs (giữ nguyên API).
 * NT-BH-037: khung phiếu `DocSheet` cùng mẫu phiếu mua — khối đầu (mã, tên, loại, hiệu lực), thân như cũ, cột Trợ lý (Kiểm tra, Tóm tắt);
 * chương trình có sẵn mở ở chế độ xem (Sửa / F2 / bấm đúp để sửa).
 */
// [2026-11-15 09:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-018: form chương trình có hạn mức trong module pos (đóng góp)
// [2026-11-22 Võ Hoàng] NGHIEM-THU — NT-BH-037: form chương trình có hạn mức dựng lại bằng DocSheet cùng mẫu phiếu mua (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState, type ReactNode } from 'react';
import { useT, DataGrid, DocSheet, DocSheetPanel, ErrorBox, Field, ItemPicker, Loading, NgayInput, errorText, useApi, useCan, useMutation, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { QUOTA_KINDS, emptyProgramForm, fromProgram, toProgramBody, type Program, type ProgramForm, type ProgramKind } from './han-muc';
import { budgetColor, limitFormOf, pickBranchGroup, toLimits, type BranchGroup, type LimitForm, type Limits } from './han-muc';
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4 (P9): hiệu lực dd/mm/yyyy, nhật ký hạn mức dd/mm/yyyy HH:mm giờ Việt Nam (đóng góp)
import { GoiY, M, ngay, time } from '../../lib';

type Branch = { code: string; name: string; isActive?: boolean };
const Row = ({ children }: { children: ReactNode }) => <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>{children}</div>;
const n = (s: string) => { const x = Number(s.replace(/\./g, '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
const money = (x: number) => x.toLocaleString('vi-VN');

export function HanMucForm({ program, mode, today, writable, onClose, onDone }: {
  program: Program | null; mode: 'gift' | 'discount'; today: string; writable: boolean; onClose: () => void; onDone: (code: string) => void;
}) {
  const { t } = useT();
  const api = useApi();
  const kinds = (useQuery({ queryKey: ['km', 'program-kinds'], queryFn: () => api.get<ProgramKind[]>('/api/v1/program-kinds'), staleTime: 60_000 }).data ?? [])
    .filter((k) => k.side !== 'purchase' && k.isActive);
  const branches = (useQuery({ queryKey: ['km', 'branches'], queryFn: () => api.get<Branch[]>('/api/v1/branches'), staleTime: 60_000 }).data ?? [])
    .filter((b) => b.isActive !== false);
  const [f, setF] = useState<ProgramForm>(() => (program ? fromProgram(program) : emptyProgramForm(mode, today)));
  const [editing, setEditing] = useState(!program);
  const [bulk, setBulk] = useState('0');
  const set = (p: Partial<ProgramForm>) => setF((x) => ({ ...x, ...p }));
  const used = new Map((program?.quotas ?? []).filter((q) => q.usedQty > 0).map((q) => [q.branchCode, q.usedQty] as const));
  const total = Object.values(f.quotas).reduce((a, b) => a + (b || 0), 0);
  const { body, problems } = toProgramBody(f, used);
  const save = useMutation({
    mutationFn: () => (program ? api.put(`/api/v1/sale-programs/${encodeURIComponent(program.id)}`, body) : api.post('/api/v1/sale-programs', body)),
    onSuccess: () => onDone(f.code),
  });
  const ro = !editing;
  const kindNote = kinds.find((k) => k.code === f.programKind)?.note;
  const numIn = (v: number, on: (x: number) => void, w = 100, title?: string) => (
    <input className="input num" style={{ width: w }} disabled={ro} title={title} value={v ? money(v) : ''} onChange={(e) => on(n(e.target.value))} />
  );

  const usedTotal = [...used.values()].reduce((x, y) => x + y, 0);
  const branchCount = Object.values(f.quotas).filter((x) => x > 0).length;
  const offer = f.mode === 'gift'
    ? `Mua ${f.buyQty || '…'} tặng ${f.giftQty || '…'}${f.giftSku ? ` ${f.giftSku}` : ' (chính mặt hàng)'}`
    : `${f.discountWay === 'pct' ? `Giảm ${f.discountValue || '…'}%` : f.discountWay === 'amount' ? `Giảm ${f.discountValue ? money(f.discountValue) : '…'}đ / đơn vị` : `Giá ${f.discountValue ? money(f.discountValue) : '…'}đ / đơn vị`}`;

  return (
    <DocSheet
      title={program ? `Chương trình ${program.code}` : `Thêm — ${QUOTA_KINDS[f.mode].label}`}
      badges={<span className={`badge ${f.isActive ? 'badge-ok' : 'badge-gray'}`}>{f.isActive ? 'Đang áp dụng' : 'Ngừng'}</span>}
      viewing={ro && writable} readOnly={ro && !writable} onEdit={() => setEditing(true)}
      onClose={onClose}
      sideTitle="Trợ lý khuyến mại"
      keys="Ctrl + S - Lưu · F2 - Sửa · Esc - Thoát"
      footNote={save.error ? <span className="mh-bad">{errorText(save.error)}</span> : editing && problems.length > 0 ? <span className="muted">Chưa lưu được: {problems.join(' · ')}</span> : null}
      footer={<>
        {editing
          ? <button type="button" className="btn btn-primary" disabled={!writable || save.isPending || problems.length > 0} title={!writable ? 'Cần quyền ghi danh mục (catalog:write)' : problems.join('; ')} onClick={() => save.mutate()}>{save.isPending ? 'Đang lưu…' : 'Lưu'}</button>
          : <button type="button" className="btn btn-primary" disabled={!writable} title={writable ? '' : 'Cần quyền ghi danh mục (catalog:write)'} onClick={() => setEditing(true)}>{t('modal.edit')}</button>}
        <button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button>
      </>}
      side={<>
        <DocSheetPanel title={t('ketoan:action.check')} badge={editing ? (problems.length ? <span className="badge badge-warn">{problems.length}</span> : <span className="badge badge-ok">ổn</span>) : undefined}>
          {!editing ? <div className="mh-check ok">✓ Đang xem — bấm Sửa để thay đổi</div>
            : problems.length ? problems.map((p) => <div key={p} className="mh-check warn">⚠ {p}</div>)
            : <div className="mh-check ok">✓ Đủ thông tin — bấm Lưu</div>}
        </DocSheetPanel>
        <DocSheetPanel title="Tóm tắt">
          <div className="mh-kv">
            <span>Mặt hàng chính</span><span>{f.sku || '—'}</span>
            <span>Ưu đãi</span><span>{offer}</span>
            <span>{t('ketoan:time.effective')}</span><span>{f.validFrom ? ngay(f.validFrom) : '…'} – {f.validTo ? ngay(f.validTo) : '…'}</span>
            <span>Cửa hàng có hạn mức</span><span>{branchCount}</span>
            <span className="total">Tổng hạn mức</span><span className="total">{money(total)}</span>
            {usedTotal > 0 && <><span>Đã dùng</span><span>{money(usedTotal)}</span></>}
          </div>
        </DocSheetPanel>
      </>}>
      <div style={{ margin: '0 0 8px' }}><GoiY nhan="Lưu ý" text="Hàng tặng / giảm giá vẫn là mặt hàng chính, không sinh mã mới. Cửa hàng chỉ bán theo chương trình khi còn hạn và còn hạn mức; phiếu bán ghi sổ thì hạn mức tự trừ, huỷ thì tự trả." /></div>
      <div className="mh-head">
        <Field label="Mã chương trình (*)" hint="Không đổi được sau khi lưu"><input className="input mono" disabled={ro || Boolean(program)} value={f.code} placeholder="vd KM-T11-LY" onChange={(e) => set({ code: e.target.value.toUpperCase().trim() })} /></Field>
        <div className="span2"><Field label="Tên chương trình (*)"><input className="input" disabled={ro} value={f.name} placeholder="vd Mua sữa tặng ly tháng 11" onChange={(e) => set({ name: e.target.value })} /></Field></div>
        <div className="span2"><Field label="Loại chương trình" hint={kindNote || 'Nhóm chương trình để báo cáo'}>
          <select className="select input" disabled={ro} value={f.programKind} onChange={(e) => set({ programKind: e.target.value })}>
            {kinds.length === 0 && <option value={f.programKind}>{f.programKind}</option>}
            {kinds.map((k) => <option key={k.code} value={k.code}>{k.code} — {k.name}</option>)}
          </select>
        </Field></div>
        <Field label="Trạng thái"><label className="checkbox" title="Bỏ tích để ngừng sớm"><input type="checkbox" disabled={ro} checked={f.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Đang áp dụng</label></Field>
        <Field label="Từ ngày (*)"><NgayInput className="input" disabled={ro} value={f.validFrom} onChange={(e) => set({ validFrom: e.target.value })} /></Field>
        <Field label="Đến ngày (*)" hint="Gồm cả ngày này"><NgayInput className="input" disabled={ro} value={f.validTo} onChange={(e) => set({ validTo: e.target.value })} /></Field>
        <div style={{ gridColumn: 'span 4' }}><Field label={t('ketoan:field.notes')}><input className="input" disabled={ro} value={f.note} onChange={(e) => set({ note: e.target.value })} /></Field></div>
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        <Row>
          <Field label="Mặt hàng chính (*)"><ItemPicker value={f.sku} disabled={ro} onChange={(v) => set({ sku: v ?? '' })} /></Field>
          <Field label="Kiểu ưu đãi">
            <select className="select input" disabled={ro} value={f.mode} onChange={(e) => set({ mode: e.target.value as ProgramForm['mode'] })}>
              <option value="gift">Tặng hàng</option><option value="discount">Giảm giá (kể cả cận date)</option>
            </select>
          </Field>
          {f.mode === 'gift' ? <>
            <Field label="Mua (số lượng)" hint={t('ketoan:item.base_unit')}>{numIn(f.buyQty, (x) => set({ buyQty: x }), 80)}</Field>
            <Field label="Tặng (số lượng)">{numIn(f.giftQty, (x) => set({ giftQty: x }), 80)}</Field>
            <Field label="Hàng tặng" hint="Trống = tặng chính mặt hàng chính"><ItemPicker value={f.giftSku} disabled={ro} placeholder="chính mặt hàng chính" onChange={(v) => set({ giftSku: v ?? '' })} /></Field>
          </> : <>
            <Field label="Cách giảm">
              <select className="select input" disabled={ro} value={f.discountWay} onChange={(e) => set({ discountWay: e.target.value as ProgramForm['discountWay'] })}>
                <option value="pct">Giảm phần trăm</option><option value="amount">Giảm số tiền / đơn vị</option><option value="price">Giá bán chương trình / đơn vị</option>
              </select>
            </Field>
            <Field label={f.discountWay === 'pct' ? 'Phần trăm giảm' : f.discountWay === 'amount' ? 'Số tiền giảm (đ)' : 'Giá bán (đ)'}>
              <input className="input num" style={{ width: 120 }} disabled={ro} value={f.discountValue ? String(f.discountValue).replace('.', ',') : ''} onChange={(e) => set({ discountValue: n(e.target.value) })} />
            </Field>
          </>}
        </Row>

        <fieldset style={{ border: '1px solid var(--line, #ddd)', borderRadius: 6, padding: '8px 10px', display: 'grid', gap: 8 }}>
          <legend style={{ padding: '0 4px' }}><b>Hạn mức theo cửa hàng</b></legend>
          <Row>
            <span className="muted" title="Số quà được tặng / số được bán giá giảm ở mỗi cửa hàng">Tổng {money(total)} {f.mode === 'gift' ? 'quà' : 'đơn vị'}</span>
            {!ro && <>
              <span className="muted" style={{ marginLeft: 'auto' }}>Đặt mọi cửa hàng</span>
              <input className="input num" style={{ width: 80 }} value={bulk} onChange={(e) => setBulk(e.target.value)} />
              <button type="button" className="btn btn-xs" title="Đặt cùng hạn mức cho mọi cửa hàng (không hạ dưới số đã dùng)"
                onClick={() => set({ quotas: Object.fromEntries(branches.map((b) => [b.code, Math.max(n(bulk), used.get(b.code) ?? 0)])) })}>Áp</button>
            </>}
          </Row>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 6, maxHeight: 300, overflow: 'auto' }}>
            {branches.map((b) => {
              const u = used.get(b.code) ?? 0;
              const q = f.quotas[b.code] ?? 0;
              return (
                <label key={b.code} title={`${b.name}${u ? ` · đã dùng ${u}` : ''}`}
                  style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 80px', alignItems: 'center', gap: 6, padding: '4px 6px', borderRadius: 8, fontSize: 12,
                    border: `1px solid ${q ? '#86efac' : 'var(--line, #e5e7eb)'}`, background: q ? '#f0fdf4' : undefined }}>
                  <span className="mono" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.code}<span className="muted"> {b.name}</span></span>
                  <input className="input num" disabled={ro} value={q ? money(q) : ''} onChange={(e) => setF((x) => ({ ...x, quotas: { ...x.quotas, [b.code]: n(e.target.value) } }))} />
                  {u > 0 && <span style={{ gridColumn: '1 / -1', fontSize: 10.5, color: '#9a3412' }} title="Đã dùng — hạn mức không hạ dưới số này">dùng {u}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>
    </DocSheet>
  );
}

// ── NT-BH-088: hạn mức số lượng quà / hàng được giảm + ngân sách của chương trình khuyến mại BH18 ─────────────────────────────────────────
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088 (D4, D7, D9): hộp sửa hạn mức SL / ngân sách — áp ngay khi chương trình đang chạy, không duyệt lại,
// nhật ký ai / giờ / cũ → mới; ô ngân sách chỉ người có pos:report (số liệu chi phí); nút "Chọn cả chi nhánh" (đóng góp)
type LimitView = {
  items: { key: string; limits: Limits; used: { total: { gift: number; discountQty: number }; shops: { branch: string; unit: string; gift: number; discountQty: number }[] };
    budget?: { budget: number; used: number; pct: number | null; level: 'near' | 'over' | null } }[];
  log?: { source: string; note: string; actor: string; actorName: string; at: string }[];
};

/** Hạn mức SL quà / SL hàng được giảm (tổng + mỗi cửa hàng + riêng cửa hàng) và ngân sách của một chương trình; Lưu = áp ngay. */
export function HanMucSoLuong({ policyKey, onSaved }: { policyKey: string; onSaved?: (msg: string) => void }) {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const writable = can('settings:write');
  const key = policyKey.trim();
  const q = useQuery({ queryKey: ['km', 'limits', key], enabled: Boolean(key), queryFn: () => api.getPage<LimitView>(`${M}/promo/limits/log`, { key }) });
  const cost = Boolean(q.data?.meta?.cost);
  const item = q.data?.data.items[0];
  const [f, setF] = useState<LimitForm | null>(null);
  const form = f ?? limitFormOf(item?.limits);
  const set = (p: Partial<LimitForm>) => setF({ ...form, ...p });
  const { limits, problems } = toLimits(form, cost);
  const save = useMutation({
    mutationFn: () => api.post<{ changes: string[] }>(`${M}/promo/limits/save`, { key, limits }),
    onSuccess: (r) => {
      setF(null);
      void qc.invalidateQueries({ queryKey: ['km'] });
      onSaved?.(r.changes.length ? `Đã áp hạn mức ${key}: ${r.changes.join('; ')}` : `Hạn mức ${key} không đổi`);
    },
  });
  if (!key) return <div className="muted">Nhập mã chương trình trước khi đặt hạn mức số lượng / ngân sách.</div>;
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  // [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: hạn mức dạng bảng gọn — mỗi hàng một loại (quà / hàng được giảm / ngân sách), cột Tổng · Mỗi cửa hàng ·
  // Riêng từng cửa hàng · Đã dùng thẳng hàng; ô trống = không giới hạn (ghi ở tiêu đề cột, thôi chữ mờ bị cắt trong ô); nút Lưu ở chân (đóng góp)
  const inp = (v: string, on: (x: string) => void, ph = '—', title?: string) => (
    <input className="input num" style={{ width: '100%' }} disabled={!writable} placeholder={ph} title={title} value={v} onChange={(e) => on(e.target.value)} />
  );
  const used = item?.used.total ?? { gift: 0, discountQty: 0 };
  const log = q.data?.data.log ?? [];
  const RIENG = 'Mã cửa hàng = số, cách dấu phẩy (vd CN01=50, CN02=20) — ghi đè "Mỗi cửa hàng" cho cửa hàng đó';
  const nhan = (text: string, title: string) => <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }} title={title}>{text}</td>;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {/* vf-ngoai-le: bảng nhập hạn mức — ô nhập sửa tại chỗ, dòng ngân sách gộp ô, chờ lưới nhập chung (VFER-005) (đóng góp) */}
      <table className="grid" style={{ width: '100%', tableLayout: 'fixed', margin: 0 }}>
        <colgroup><col style={{ width: 190 }} /><col style={{ width: 130 }} /><col style={{ width: 130 }} /><col /><col style={{ width: 210 }} /></colgroup>
        <thead><tr>
          <th>Hạn mức</th>
          <th className="num" title="Cả chương trình, mọi cửa hàng — trống = không giới hạn">{t('doc.total')}</th>
          <th className="num" title="Mỗi cửa hàng — trống = không giới hạn">Mỗi cửa hàng</th>
          <th title={RIENG}>Riêng từng cửa hàng</th>
          <th title="Đơn máy bán + phiếu bán BH10 chưa trả, mọi kỳ">Đã dùng</th>
        </tr></thead>
        <tbody>
          <tr>
            {nhan('SL quà tặng', 'Số quà tặng theo chương trình, quy ĐVT nhỏ nhất. Hết thì máy bán dừng tặng; đơn được nhiều hơn phần còn lại chỉ tặng tới phần còn lại')}
            <td>{inp(form.giftTotal, (v) => set({ giftTotal: v }))}</td>
            <td>{inp(form.giftPerShop, (v) => set({ giftPerShop: v }))}</td>
            <td>{inp(form.giftShops, (v) => set({ giftShops: v }), 'CN01=50, CN02=20', RIENG)}</td>
            <td className="muted">đã tặng {money(used.gift)}</td>
          </tr>
          <tr>
            {nhan('SL hàng được giảm', 'Số lượng hàng được giảm theo chương trình, quy ĐVT nhỏ nhất. Hết thì dừng giảm; phần vượt bán giá thường')}
            <td>{inp(form.dqTotal, (v) => set({ dqTotal: v }))}</td>
            <td>{inp(form.dqPerShop, (v) => set({ dqPerShop: v }))}</td>
            <td>{inp(form.dqShops, (v) => set({ dqShops: v }), 'CN01=50, CN02=20', RIENG)}</td>
            <td className="muted">đã giảm {money(used.discountQty)}</td>
          </tr>
          {cost && <tr>
            {nhan('Ngân sách (đ)', 'Một số tiền cho cả chương trình. Đã dùng = tổng chi phí BH24 (tiền giảm + giá vốn quà). Chỉ cảnh báo: sắp hết ≥ 80 %, vượt > 100 %')}
            <td>{inp(form.budget, (v) => set({ budget: v }))}</td>
            <td colSpan={2} className="muted" style={{ fontSize: 12 }}>Chỉ cảnh báo: sắp hết ≥ 80 %, vượt &gt; 100 %</td>
            <td style={{ color: item?.budget ? budgetColor(item.budget.level) : undefined }} title="Đã dùng = tổng chi phí BH24 của chương trình">
              {item?.budget ? <>đã dùng {money(item.budget.used)}đ{item.budget.pct !== null ? ` (${item.budget.pct} %)` : ''}{item.budget.level === 'over' ? ' — vượt' : item.budget.level === 'near' ? ' — sắp hết' : ''}</> : <span className="muted">chưa đặt</span>}
            </td>
          </tr>}
        </tbody>
      </table>
      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="muted" title="Hạn mức lượt (số đơn) giữ nguyên ở ô riêng">Ô trống = không giới hạn. Lưu là áp ngay cho máy bán, không cần duyệt lại.</span>
        {problems.length > 0 && <span className="mh-bad">{problems.join(' · ')}</span>}
        {save.error && <span className="mh-bad">{errorText(save.error)}</span>}
        <span style={{ flex: 1 }} />
        {writable
          ? <button type="button" className="btn btn-sm btn-primary" disabled={save.isPending || problems.length > 0 || f === null} title="Áp ngay cho máy bán, không cần duyệt lại; ghi nhật ký" onClick={() => save.mutate()}>{save.isPending ? 'Đang lưu…' : 'Lưu hạn mức'}</button>
          : <span className="muted">Sửa cần quyền ghi cấu hình (settings:write).</span>}
      </div>
      {log.length > 0 && (
        <details>
          <summary>Nhật ký sửa hạn mức ({log.length})</summary>
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <DataGrid rows={log} rowKey={(l, i) => String(i)} footerLabel={false} maxHeight="none" columns={[
            { key: 'at', header: 'Lúc', value: (l) => time(l.at) },
            { key: 'actor', header: 'Người sửa', value: (l) => l.actorName || l.actor },
            { key: 'source', header: 'Cách', value: (l) => (l.source === 'approve' ? 'Theo bản duyệt' : 'Sửa ngay') },
            { key: 'note', header: 'Cũ → mới', value: (l) => l.note },
          ]} />
        </details>
      )}
    </div>
  );
}

/** "Chọn cả chi nhánh" (D9): chọn một chi nhánh → tick mọi cửa hàng đang có của chi nhánh (lưu danh sách cửa hàng). */
export function ChonCaChiNhanh({ value, onChange, disabled }: { value: string[]; onChange: (codes: string[]) => void; disabled?: boolean }) {
  const api = useApi();
  const groups = useQuery({ queryKey: ['km', 'limit-groups'], queryFn: () => api.get<{ groups: BranchGroup[] }>(`${M}/promo/limits/log`, { only: 'groups' }), staleTime: 60_000 }).data?.groups ?? [];
  const [g, setG] = useState('');
  if (!groups.length) return null;
  return (
    <span className="row" style={{ gap: 6, alignItems: 'center' }} title="Nhóm cửa hàng theo đơn vị cấp trên của cơ cấu tổ chức (DM16). Lưu đúng danh sách cửa hàng đang có — cửa hàng mở sau không tự vào">
      <select className="select input" disabled={disabled} value={g} onChange={(e) => setG(e.target.value)}>
        <option value="">— chi nhánh —</option>
        {groups.map((x) => <option key={x.code} value={x.code}>{x.code} — {x.name} ({x.shops.length} cửa hàng)</option>)}
      </select>
      <button type="button" className="btn btn-xs" disabled={disabled || !g} onClick={() => onChange(pickBranchGroup(value, groups.find((x) => x.code === g)))}>Chọn cả chi nhánh</button>
    </span>
  );
}
