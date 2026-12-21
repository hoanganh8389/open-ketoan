// [2026-11-12 Nguyễn Văn Thủy] giá mua theo NCC ở form mặt hàng: nhóm theo NCC, 3 đợt giá gần nhất, + Giá mới, hộp khai giá, lịch sử thay đổi (đóng góp)
// [2026-11-30 kiennt] NT-MH-031 — hộp khai giá: gõ 0 hiện 0 (blankZero=false) (đóng góp)
/**
 * GIÁ MUA THEO NHÀ CUNG CẤP (form Mặt hàng → thẻ Mua hàng). Cùng bảng supplier_products với hồ sơ NCC.
 *   - Mỗi NCC một khối: 3 đợt giá gần nhất (mới nhất trên cùng), các đợt cũ hơn bấm "Xem thêm".
 *   - "+ Giá mới" của NCC: thêm đợt giá mới (điền sẵn ĐVT, mã / tên bên NCC, hiệu lực từ hôm nay); bấm một dòng để sửa / xoá.
 *   - "+ Thêm nhà cung cấp": hộp khai chọn NCC ngay trong hộp.
 *   - Lịch sử thay đổi: mọi lần thêm / sửa / xoá giá của mã này (ai, lúc nào, trước → sau).
 */
import { useMemo, useState } from 'react';
import { ThemHopDongNhanh } from '../hop-dong/ChonHopDong';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { type SupplierProduct } from '@bizcity/mua-hang-domain';
import { Field, Modal, NumInput } from '@/components/ui';
import { ListPicker, PartnerPicker } from '@/components/pickers';
import { errorText } from '@/lib/api';
import { price as donGia, roundPrice } from '@/lib/format';
import { purchaseApi, today, useNames } from '../du-lieu';
import { ChonThue, nhanLoai, useLoaiThue, type LoaiThue } from '@/lib/thueGtgt';
import { BangDong } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-21 10:43 AM Võ Hoàng] PHASE-047 — SC-UI-4 đợt I: bảng đợt giá và bảng lịch sử của từng NCC sang BangDong chung (dòng ngừng / hết hạn = off, bấm dòng để sửa); tiêu đề qua t() (đóng góp)
import { NgayInput } from '@/components/NgayInput';

const dmy = (iso?: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
const SHOW = 3;
type Form = Partial<SupplierProduct> & { partnerCode: string | null; unit: string };

export function GiaNccTheoMa({ sku, name, onChanged }: { sku: string; name: string; onChanged?: () => void }) {
  const { t } = useT(); // [2026-12-21 10:44 AM Võ Hoàng] PHASE-047 — đợt I: tiêu đề qua t() (đóng góp)
  const qc = useQueryClient();
  const names = useNames();
  const q = useQuery({ queryKey: ['mua-hang', 'supplier-products', 'by-ncc', sku], queryFn: () => purchaseApi.supplierProducts({ sku, all: true }) });
  const cat = useQuery({ queryKey: ['mua-hang', 'lookup', sku], queryFn: () => purchaseApi.lookupProducts([sku]) });
  const log = useQuery({ queryKey: ['mua-hang', 'sp-log', sku], queryFn: () => purchaseApi.history({ event: 'supplier_products', sku }) });
  const [open, setOpen] = useState<Form | null>(null);
  const [more, setMore] = useState<Record<string, boolean>>({});
  const [showLog, setShowLog] = useState<Record<string, boolean>>({});
  const units = q.data?.units[sku] ?? [];
  // [2026-12-01 09:02 AM kiennt] NT-MH-032 — thuế của dòng giá → thuế mặt hàng → trống (không tự lấy 8%); mức % theo danh mục loại thuế (đóng góp)
  const loaiThue = useLoaiThue();
  const thueMh = cat.data?.[0]?.taxInCode ?? '';
  const asPrice = (r: SupplierProduct, inc: boolean) => quyDoi(r, inc, loaiThue.find((t) => t.code === (r.taxCode || thueMh)));

  // Nhóm theo NCC (dòng giá chung không có NCC xếp cuối); trong nhóm: hiệu lực từ mới nhất trước.
  const groups = useMemo(() => {
    const m = new Map<string, SupplierProduct[]>();
    for (const r of (q.data?.rows ?? []).filter((x) => x.partnerCode)) { const key = r.partnerCode ?? ''; m.set(key, [...(m.get(key) ?? []), r]); }
    for (const list of m.values()) list.sort((a, b) => (b.validFrom ?? '').localeCompare(a.validFrom ?? '') || Number(b.id) - Number(a.id));
    return [...m.entries()].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || a[0].localeCompare(b[0]));
  }, [q.data]);

  const d0 = today();
  const live = (r: SupplierProduct) => r.isActive && (!r.validFrom || r.validFrom <= d0) && (!r.validTo || r.validTo >= d0);
  const refresh = () => { void q.refetch(); void log.refetch(); void qc.invalidateQueries({ queryKey: ['mua-hang', 'supplier-products'] }); onChanged?.(); };
  // Lịch sử theo từng NCC: các dòng thay đổi của mã này, nhóm theo NCC (mới nhất trước).
  const logOf = useMemo(() => {
    const m = new Map<string, { ts: string; user: string; text: string }[]>();
    for (const e of log.data ?? []) {
      const d = e.data as { partnerCode?: string; changes?: { sku: string; text: string }[]; rows?: string[] };
      const items = d.changes ? d.changes.filter((c) => c.sku === sku).map((c) => c.text) : (d.rows ?? []).filter((x) => String(x).startsWith(`${sku} `)).map((x) => String(x).slice(sku.length + 1));
      const key = d.partnerCode ?? '';
      m.set(key, [...(m.get(key) ?? []), ...items.map((text) => ({ ts: e.ts, user: e.user, text }))]);
    }
    return m;
  }, [log.data, sku]);
  const newFor = (pc: string | null, last?: SupplierProduct): Form => ({ partnerCode: pc, sku, unit: last?.unit ?? units.find((u) => u.isPurchaseDefault)?.unit ?? units[0]?.unit ?? '', nccSku: last?.nccSku ?? '', nccName: last?.nccName ?? '', contractCode: last?.contractCode ?? '', price: null, priceIncludesVat: last?.priceIncludesVat ?? false, validFrom: d0, note: '', isActive: true });

  return (
    <div>
      <div className="row" style={{ gap: 6, marginBottom: 8, alignItems: 'center' }}>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setOpen(newFor(null))} disabled={!units.length} title={units.length ? 'Khai giá mua của một nhà cung cấp cho mã này' : 'Mặt hàng chưa có ĐVT: khai ở thẻ Đơn vị tính trước'}><Plus size={13} /> Thêm nhà cung cấp</button>
      </div>
      {q.isLoading && <div className="muted">Đang tải…</div>}
      {!q.isLoading && !groups.length && <div className="muted">Chưa nhà cung cấp nào khai giá {name}. Bấm <b>Thêm nhà cung cấp</b>.</div>}
      {groups.map(([pc, list]) => {
        const shown = more[pc] ? list : list.slice(0, SHOW);
        return (
          <div key={pc || '-'} className="ncc-gia">
            <div className="ncc-gia-head">
              <b title={pc}>{pc ? names.partnerName(pc) || pc : 'Giá chung mọi nhà cung cấp'}</b>
              {pc && <span className="muted mono" style={{ fontSize: 11.5 }}>{pc}</span>}
              <span style={{ flex: 1 }} />
              <button type="button" className="btn btn-xs" data-view-ok onClick={() => setShowLog((m) => ({ ...m, [pc]: !m[pc] }))} title="Các lần thêm / sửa / xoá giá của nhà cung cấp này">{showLog[pc] ? 'Ẩn lịch sử' : `Lịch sử (${logOf.get(pc)?.length ?? 0})`}</button>
              <button type="button" className="btn btn-xs" onClick={() => setOpen(newFor(pc || null, list[0]))} title="Thêm đợt giá mới cho nhà cung cấp này (giữ các đợt cũ)"><Plus size={12} /> Giá mới</button>
            </div>
            <BangDong rows={shown} rowKey={(r) => r.id!} rowClass={(r) => (live(r) ? undefined : 'off')} rowTitle={() => 'Bấm để sửa / xoá'} onRowClick={(r) => setOpen({ ...r, partnerCode: r.partnerCode ?? null })}
              cot={[
                { key: 'dvt', ten: t('bang:gia_mua.unit'), title: 'Đơn vị tính của giá', rong: 90, o: (r) => r.unit },
                { key: 'thue', ten: t('bang:gia_mua.tax'), title: 'Thuế suất của đợt giá (trống = theo mặt hàng)', rong: 130, o: (r) => { const lt = loaiThue.find((x) => x.code === (r.taxCode || thueMh)); return <span style={{ fontSize: 12 }}>{lt ? nhanLoai(lt) : <span className="mh-warn">Chưa chọn</span>}</span>; } },
                { key: 'giaChua', ten: t('bang:gia_mua.price_ex'), title: 'Giá mua theo ĐVT, chưa thuế GTGT', so: true, rong: 130, o: (r) => (asPrice(r, false) !== null ? donGia(asPrice(r, false)!) : <span className="muted">chưa thiết lập</span>) },
                { key: 'giaGom', ten: t('bang:gia_mua.price_inc_plain'), title: 'Giá mua theo ĐVT, gồm thuế GTGT', so: true, rong: 130, o: (r) => (asPrice(r, true) !== null ? donGia(asPrice(r, true)!) : '') },
                { key: 'hd', ten: t('bang:gia_mua.contract_short'), title: 'Giá thuộc hợp đồng mua nào của NCC (trống = giá ngoài hợp đồng)', o: (r) => (r.contractCode ? <span className="mono">{r.contractCode}</span> : <span className="muted">không theo HĐ</span>) },
                { key: 'hl', ten: t('bang:gia_mua.validity'), title: 'Khoảng ngày áp dụng giá', o: (r) => <>{r.validFrom || r.validTo ? `${dmy(r.validFrom) || '…'} → ${dmy(r.validTo) || 'nay'}` : 'mọi ngày'}{live(r) ? <span className="badge badge-ok" style={{ marginLeft: 6, fontSize: 10.5 }}>đang áp</span> : !r.isActive ? <span className="badge badge-gray" style={{ marginLeft: 6, fontSize: 10.5 }}>ngừng</span> : null}</> },
                { key: 'ncc', ten: t('bang:gia_mua.ncc_side'), title: 'Mã / tên hàng nhà cung cấp ghi trên hoá đơn', rong: 210, o: (r) => <span style={{ fontSize: 12 }}>{[r.nccSku, r.nccName].filter(Boolean).join(' · ')}</span> },
                { key: 'note', ten: t('ketoan:field.notes'), o: (r) => <span style={{ fontSize: 12 }}>{r.note}</span> },
                { key: 'sua', ten: t('bang:gia_mua.updated'), title: 'Người sửa, lúc sửa', o: (r) => <span className="muted" style={{ fontSize: 11 }}>{r.updatedBy ? `${r.updatedBy} · ${new Date(r.updatedAt!).toLocaleString('vi-VN', { hour12: false })}` : ''}</span> },
              ]} />
            {showLog[pc] && (
              <BangDong style={{ marginTop: 6 }} rows={logOf.get(pc) ?? []} rowKey={(_x, i) => String(i)} trong={t('bang:gia_mua.no_changes')}
                cot={[
                  { key: 'luc', ten: t('bang:gia_mua.at'), rong: 160, o: (x) => new Date(x.ts).toLocaleString('vi-VN', { hour12: false }) },
                  { key: 'nguoi', ten: t('bang:gia_mua.user'), rong: 140, o: (x) => x.user },
                  { key: 'doi', ten: t('ketoan:field.changes'), o: (x) => <span style={{ fontSize: 12, whiteSpace: 'normal' }}>{x.text}</span> },
                ]} />
            )}
            {list.length > SHOW && <button type="button" className="link" data-view-ok style={{ fontSize: 12, marginTop: 4 }} onClick={() => setMore((m) => ({ ...m, [pc]: !m[pc] }))}>{more[pc] ? 'Thu gọn' : `Xem thêm ${list.length - SHOW} đợt giá cũ`}</button>}
          </div>
        );
      })}
      {open && <HopGia v={open} units={units} thueMh={thueMh} loaiThue={loaiThue} onClose={() => setOpen(null)} onDone={() => { setOpen(null); refresh(); }} />}
    </div>
  );
}

/** Quy đổi giá chưa thuế ↔ gồm thuế theo loại thuế của dòng; chưa có thuế thì không quy đổi (null). */
const quyDoi = (r: Pick<SupplierProduct, 'price' | 'priceIncludesVat'>, inc: boolean, t: LoaiThue | undefined) => {
  if (r.price === null || r.price === undefined) return null;
  if (Boolean(r.priceIncludesVat) === inc) return r.price;
  if (!t) return null;
  const rate = Number(t.rate) / 100;
  return inc ? roundPrice(r.price * (1 + rate)) : roundPrice(r.price / (1 + rate));
};

function HopGia({ v: init, units, thueMh, loaiThue, onClose, onDone }: { v: Form; units: { unit: string; ratio: number }[]; thueMh: string; loaiThue: LoaiThue[]; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState<Form>(init);
  const [themHd, setThemHd] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Form>) => setV((x) => ({ ...x, ...p }));
  const isNew = !v.id;
  // [2026-11-21 Nguyễn Văn Thủy] giá thuộc hợp đồng nào của NCC (gõ tìm); trống = giá ngoài hợp đồng (đóng góp)
  const hds = useQuery({ queryKey: ['mua-hang', 'contracts', v.partnerCode], enabled: Boolean(v.partnerCode), staleTime: 60_000, queryFn: () => purchaseApi.contracts(v.partnerCode!) }).data ?? [];
  const thue = v.taxCode || thueMh;
  const loai = loaiThue.find((t) => t.code === thue);
  const pAs = (inc: boolean) => quyDoi({ price: v.price, priceIncludesVat: Boolean(v.priceIncludesVat) }, inc, loai);
  const save = async () => {
    if (!v.partnerCode && isNew) { setErr('Chọn nhà cung cấp'); return; }
    if (!v.unit) { setErr('Chọn ĐVT'); return; }
    if (!thue) { setErr('Chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn ở ô Thuế suất'); return; }
    if (!loai) { setErr(`Thuế suất ${thue} không có trong danh mục loại thuế`); return; }
    setBusy(true); setErr('');
    try {
      // [2026-11-25 Nguyễn Văn Thủy] giá CHƯA THUẾ là chuẩn ở mọi khai báo / phiếu / báo cáo (đối chiếu, chênh lệch theo một chuẩn); gồm thuế chỉ là quy đổi phụ (đóng góp)
      await purchaseApi.saveSupplierProducts([{ id: v.id, partnerCode: v.partnerCode, sku: v.sku, unit: v.unit, nccSku: v.nccSku ?? '', nccName: v.nccName ?? '', price: pAs(false), priceIncludesVat: false, warnPct: v.warnPct ?? 2, contractCode: v.contractCode ?? '', validFrom: v.validFrom || undefined, validTo: v.validTo || undefined, note: v.note ?? '', isActive: v.isActive ?? true, taxCode: thue }]);
      onDone();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!v.id || !window.confirm('Xoá đợt giá này? Phiếu đã lập không bị ảnh hưởng.')) return;
    setBusy(true);
    try { await purchaseApi.deleteSupplierProduct(v.id); onDone(); } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <Modal title={isNew ? 'Khai giá mua' : 'Sửa giá mua'} onClose={onClose}
      footer={<>
        <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>Ghi</button>
        <button className="btn" onClick={onClose}>Thoát</button>
      </>}>
      {err && <div className="alert alert-bad full">{err}</div>}
      <Field label="Nhà cung cấp (*)" full>
        {isNew && init.partnerCode === null ? <PartnerPicker kind="supplier" value={v.partnerCode ?? ''} onChange={(c) => set({ partnerCode: c || null, contractCode: '' })} placeholder="Gõ mã, tên hoặc MST để tìm" addKind="supplier" /> : <input className="input" readOnly value={v.partnerCode ?? 'Giá chung'} />}
      </Field>
      <Field label="Thuộc hợp đồng" full tip="Giá theo hợp đồng mua đã ký với NCC: đơn / phiếu chọn hợp đồng này lấy đúng giá này. Để trống = giá ngoài hợp đồng">
        <ListPicker items={hds.filter((c) => c.status !== 'liquidated' || c.code === v.contractCode).map((c) => ({ code: c.code, name: `${c.name || ''}${c.endDate ? ` · đến ${dmy(c.endDate)}` : ''}`, hint: c.statusText }))}
          value={v.contractCode ?? ''} onChange={(c) => set({ contractCode: c || '' })} disabled={!v.partnerCode}
          placeholder={!v.partnerCode ? 'chọn nhà cung cấp trước' : hds.length ? '— ngoài hợp đồng —' : 'Nhà cung cấp chưa ký hợp đồng mua — giá ngoài hợp đồng'} emptyText="Không có hợp đồng khớp" onAdd={v.partnerCode ? () => setThemHd(true) : undefined} addLabel="Thêm hợp đồng" />
      </Field>
      {themHd && v.partnerCode && <ThemHopDongNhanh partnerCode={v.partnerCode} onClose={() => setThemHd(false)} onSaved={(c) => { setThemHd(false); set({ contractCode: c }); }} />}
      <Field label="ĐVT (*)">
        <select className="select input" value={v.unit} onChange={(e) => set({ unit: e.target.value })}>
          {units.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (×${u.ratio})` : ''}</option>)}
        </select>
      </Field>
      <Field label="Thuế suất (*)" tip="Mặc định theo thuế của mặt hàng, đổi được; mặt hàng chưa khai thuế thì phải chọn. Lưu riêng cho đợt giá này"><ChonThue value={thue || null} trong={!thue} onChange={(c) => set({ taxCode: c })} title={loai ? nhanLoai(loai) : 'Chọn thuế suất cho đợt giá này'} /></Field>
      <Field label="Giá chưa thuế" tip="Gõ ô nào cũng được, ô kia tự quy đổi"><NumInput blankZero={false} value={pAs(false)} onChange={(n) => set({ price: n, priceIncludesVat: false })} /></Field>
      <Field label="Giá gồm thuế (quy đổi)" tip="Chỉ để đối chiếu với báo giá gồm thuế — lưu luôn là giá chưa thuế"><NumInput blankZero={false} value={pAs(true)} onChange={(n) => set({ price: n, priceIncludesVat: true })} /></Field>
      <Field label="Hiệu lực từ"><NgayInput className="input" value={v.validFrom ?? ''} onChange={(e) => set({ validFrom: e.target.value || undefined })} /></Field>
      <Field label="Đến" tip="Trống = tới khi có giá mới"><NgayInput className="input" value={v.validTo ?? ''} onChange={(e) => set({ validTo: e.target.value || undefined })} /></Field>
      <Field label="Mã hàng bên NCC"><input className="input mono" value={v.nccSku ?? ''} onChange={(e) => set({ nccSku: e.target.value })} /></Field>
      <Field label="Tên hàng bên NCC"><input className="input" value={v.nccName ?? ''} onChange={(e) => set({ nccName: e.target.value })} placeholder="Tên NCC ghi trên hoá đơn" /></Field>
      <Field label="Ghi chú" full><input className="input" value={v.note ?? ''} maxLength={300} onChange={(e) => set({ note: e.target.value })} /></Field>
      {!isNew && <label className="checkbox full" style={{ display: 'flex', gap: 8 }}><input type="checkbox" checked={v.isActive === false} onChange={(e) => set({ isActive: !e.target.checked })} /><span>Ngừng áp giá này</span></label>}
    </Modal>
  );
}
