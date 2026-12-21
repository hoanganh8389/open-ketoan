/**
 * ĐIỀN MẶT HÀNG CỦA NCC vào đơn đặt / phiếu nhập: NCC quản lý danh mục mã hàng → mở hộp này là có sẵn mọi mã của NCC
 * (đã khai + đã từng mua), kèm gợi ý:
 *   - số lượng: SL cần nhập theo Phân tích đặt hàng (công thức chi nhánh cha, MH02) → không có thì để trống, bấm "Điền SL lần trước";
 *   - ĐVT: chọn trong ĐVT của mặt hàng, mặc định = ĐVT NCC hay giao (Hợp đồng & giá → Mặt hàng & giá) → ĐVT mua mặc định của mặt hàng;
 *   - đơn giá: giá mua cố định (của NCC, không có thì giá chung) đúng ĐVT, quy đổi theo tỉ lệ nếu khai ĐVT khác → không có thì
 *     đơn giá lần gần nhất (quy về loại giá của phiếu và ĐVT đang chọn).
 * Tích chọn / sửa số rồi "Thêm vào phiếu" — dòng SL 0 bỏ qua. Không tự động thì vẫn gõ tay từng dòng hoặc Nhập Excel.
 */
import { maThueMoi } from '@/lib/thueGtgt';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ngayCT, TAX_RATE, defaultUnitFor, priceFor, ratioOf, supplierItemsOf, type PDoc, type PLine } from '@bizcity/mua-hang-domain';
import { Modal, NumInput } from '@/components/ui';
import { price as donGia, roundPrice, num } from '@/lib/format';
import { purchaseApi, type MhData } from '../du-lieu';
import { useNeedOf } from '../ton-max/api';
import { BangDong } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';

const dmy = (iso?: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

// [2026-11-19 Nguyễn Văn Thủy] theoHopDong: chỉ mã của hợp đồng (mã ghi trong hợp đồng + mã có giá thuộc hợp đồng), giá theo hợp đồng (đóng góp)
export function DienMatHang({ doc, data, onClose, onAdd, theoHopDong }: { doc: PDoc; data: MhData; onClose: () => void; onAdd: (lines: PLine[]) => void; /** Lấy từ hợp đồng: số hợp đồng + danh sách mã ghi trong hợp đồng. */ theoHopDong?: { code: string; skus: string[] } }) {
  const { t } = useT();
  const sp = useQuery({ queryKey: ['mua-hang', 'supplier-products', doc.partnerCode, 'general'], queryFn: () => purchaseApi.supplierProducts({ partnerCode: doc.partnerCode, withGeneral: true }) });
  const prices = sp.data?.rows ?? [];
  const items = useMemo(() => {
    const all = supplierItemsOf(doc.partnerCode, sp.data?.rows ?? [], data.docs.filter((d) => d.id !== doc.id));
    if (!theoHopDong) return all;
    const hd = new Set([...theoHopDong.skus, ...(sp.data?.rows ?? []).filter((r) => r.contractCode === theoHopDong.code).map((r) => r.sku)]);
    const have = new Set(all.map((x) => x.sku));
    return [...all.filter((x) => hd.has(x.sku)), ...[...hd].filter((s) => !have.has(s)).map((s) => ({ sku: s, unit: '', declared: true }) as (typeof all)[number])];
  }, [doc.partnerCode, doc.id, data, sp.data, theoHopDong]);
  const uq = useQuery({ queryKey: ['mua-hang', 'units', items.map((x) => x.sku).join(',')], queryFn: () => purchaseApi.units(items.map((x) => x.sku)), enabled: items.length > 0 });
  const unitsOf = (sku: string) => uq.data?.[sku] ?? sp.data?.units[sku] ?? [];
  const [unitPick, setUnitPick] = useState<Record<string, string>>({});
  const cat = useQuery({ queryKey: ['mua-hang', 'lookup', items.map((x) => x.sku).join(',')], queryFn: () => purchaseApi.lookupProducts(items.map((x) => x.sku)), enabled: items.length > 0 });
  const need = useNeedOf(doc.branchCode, true);
  const cay = useCayDonVi();
  // Tồn theo phân tích đặt hàng (chi nhánh cha): mã cha = cộng dồn cả họ mã; mã con (đuôi Z / Q / K…) = số riêng của mã đó.
  const stockOf = (sku: string): { kho: number; shop: number; note: string } | undefined => {
    const r = need.rows.get(sku);
    if (r) return { kho: r.tonKho, shop: r.tonShop, note: (r.members ?? []).length ? `Cả họ mã: ${r.members.map((m) => `${m.sku} kho ${m.tonKho} · shop ${m.tonShop}`).join('; ')}` : '' };
    for (const x of need.rows.values()) { const m = (x.members ?? []).find((y) => y.sku === sku); if (m) return { kho: m.tonKho, shop: m.tonShop, note: `Mã con của ${x.sku} — phân tích đặt hàng tính theo mã cha (cả họ: kho ${x.tonKho} · shop ${x.tonShop})` }; }
    return undefined;
  };
  const [qty, setQty] = useState<Record<string, number>>({});
  const [price, setPrice] = useState<Record<string, number>>({});
  const [pick, setPick] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');
  const catOf = (sku: string) => cat.data?.find((p) => p.sku === sku);
  const basis = (p: number, inc: boolean, taxCode: string) => { const r = TAX_RATE[taxCode] ?? 0; return inc === doc.priceIncludesVat ? p : inc ? roundPrice(p / (1 + r / 100)) : roundPrice(p * (1 + r / 100)); };
  const rows = items.filter((x) => !search || `${x.sku} ${x.nccSku ?? ''} ${catOf(x.sku)?.name ?? x.name ?? ''}`.toLowerCase().includes(search.toLowerCase())).map((x) => {
    const c = catOf(x.sku);
    const us = unitsOf(x.sku);
    const unit = unitPick[x.sku] ?? defaultUnitFor(us, prices, doc.partnerCode, x.sku, x.unit || c?.unit || '');
    const f = priceFor(prices, { date: ngayCT(doc), partnerCode: doc.partnerCode, sku: x.sku, unit, contractCode: theoHopDong?.code ?? doc.contractCode, branchCodes: cay.upOf(doc.workBranchCode || doc.branchCode) }, us);
    // [2026-11-30 04:20 PM kiennt] NT-DM-021 — mặt hàng chưa khai thuế: dòng để trống thuế, chọn tay trên phiếu (đóng góp)
    // [2026-12-01 09:44 AM kiennt] NT-MH-033 — có dòng giá (hợp đồng / NCC) thì lấy thuế của dòng giá trước, rồi thuế mặt hàng (đóng góp)
    const tax = maThueMoi(f?.row.taxCode || c?.taxInCode || '');
    // Giá lần trước quy về ĐVT đang chọn (lần trước mua Thùng, giờ đặt Lốc → chia theo tỉ lệ).
    const last = x.lastPrice ? roundPrice((x.lastPrice / ratioOf(us, x.lastUnit)) * ratioOf(us, unit)) : 0;
    const suggestedPrice = f ? basis(f.price, f.row.priceIncludesVat, tax) : last ? basis(last, Boolean(x.lastIncludesVat), tax) : 0;
    const s = need.rows.get(x.sku);
    return { ...x, name: c?.name ?? x.name ?? x.sku, unit, tax, us, priceSource: f ? (f.row.contractCode ? `giá hợp đồng / ${f.row.unit}` : f.row.partnerCode ? `giá NCC / ${f.row.unit}` : `giá chung / ${f.row.unit}`) : x.lastPrice ? `lần ${x.lastDocNo}` : '', suggestedPrice, suggest: s && s.suggest > 0 ? Math.ceil(s.suggest / ratioOf(us, unit)) : undefined, lastQtyU: x.lastQty ? Math.ceil((x.lastQty * ratioOf(us, x.lastUnit)) / ratioOf(us, unit)) : undefined, reason: s ? `cần nhập ${s.need} (${s.parts.map((p) => `${p.signed < 0 ? '−' : '+'}${Math.abs(p.signed)} ${p.label}`).join(' ')})` : undefined, inCatalog: Boolean(c) };
  });
  const q = (sku: string, suggest?: number) => qty[sku] ?? suggest ?? 0;
  const chosen = rows.filter((r) => (pick[r.sku] ?? q(r.sku, r.suggest) > 0) && q(r.sku, r.suggest) > 0);
  // [2026-11-25 Nguyễn Văn Thủy] chọn hết / bỏ hết một lần: dòng chưa có SL thì lấy SL lần mua trước (không có thì 1) (đóng góp)
  const hetChon = rows.length > 0 && rows.every((r) => (pick[r.sku] ?? q(r.sku, r.suggest) > 0) && q(r.sku, r.suggest) > 0);
  const chonHet = (b: boolean) => {
    setPick((x) => ({ ...x, ...Object.fromEntries(rows.map((r) => [r.sku, b])) }));
    if (b) setQty((x) => ({ ...x, ...Object.fromEntries(rows.filter((r) => !q(r.sku, r.suggest)).map((r) => [r.sku, r.lastQtyU || 1])) }));
  };
  const add = () => {
    onAdd(chosen.map((r, i) => ({ lineKey: `F${Date.now().toString(36)}${i}`, sku: r.sku, name: r.name, unit: r.unit, qty: q(r.sku, r.suggest), price: price[r.sku] ?? r.suggestedPrice, taxCode: r.tax, lineType: 'buy' })));
  };
  return (
    <Modal wide title={theoHopDong ? `Lấy mặt hàng từ hợp đồng ${theoHopDong.code}` : `Điền mặt hàng của NCC vào ${doc.kind === 'order' ? 'đơn đặt hàng' : 'phiếu'}`} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={!chosen.length} title={!chosen.length ? t("bang:khoa.none_selected") : undefined} onClick={add}>Thêm {chosen.length} dòng vào phiếu</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      {!items.length ? (
        <div className="full empty">{theoHopDong ? `Hợp đồng ${theoHopDong.code} chưa ghi mặt hàng và chưa có giá mua — mở hợp đồng › bước 2 / bước 4. ` : ''}NCC này chưa có danh mục mặt hàng và chưa mua lần nào. Thiết lập giá mua tại <Link to="/mua-hang/hop-dong">Hợp đồng mua hàng</Link> (thẻ Giá và chính sách), hoặc nhập tay từng dòng / Nhập Excel.</div>
      ) : <>
        <div className="full row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input className="input" style={{ width: 240 }} placeholder="Tìm mã, tên, mã bên NCC" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn btn-sm btn-primary" title="Chọn mọi mã đang hiện: mã chưa có số lượng lấy SL lần mua trước (chưa mua thì 1) — sửa lại được trước khi thêm" onClick={() => chonHet(true)}>Chọn hết ({rows.length} mã)</button>
          <button className="btn btn-sm" onClick={() => setQty(Object.fromEntries(rows.map((r) => [r.sku, r.lastQtyU ?? 0])))}>Điền SL lần mua trước</button>
          {doc.kind === 'order' && <button className="btn btn-sm" onClick={() => setQty(Object.fromEntries(rows.map((r) => [r.sku, r.suggest ?? 0])))}>Điền SL cần nhập (phân tích)</button>}
          <button className="btn btn-sm" onClick={() => { setQty({}); setPick({}); }}>Xoá số đã nhập</button>
          <span className="muted" style={{ fontSize: 12 }}>{items.length} mã ({items.filter((x) => x.declared).length} đã khai, còn lại từ lịch sử mua) · đơn giá theo {doc.priceIncludesVat ? 'giá gồm thuế' : 'giá chưa thuế'} của phiếu</span>
        </div>
        <div className="full" style={{ maxHeight: 440, overflow: 'auto', marginTop: 6 }}>
          <BangDong
            rows={rows}
            rowKey={(r) => r.sku}
            rowClass={(r) => (q(r.sku, r.suggest) > 0 ? 'mh-row-pick' : undefined)}
            cot={[
              { key: 'chon', ten: <input type="checkbox" title={hetChon ? 'Bỏ chọn hết' : 'Chọn hết'} checked={hetChon} onChange={(e) => chonHet(e.target.checked)} />, o: (r) => <input type="checkbox" aria-label={r.sku} checked={pick[r.sku] ?? q(r.sku, r.suggest) > 0} onChange={(e) => { setPick({ ...pick, [r.sku]: e.target.checked }); if (e.target.checked && !q(r.sku, r.suggest)) setQty({ ...qty, [r.sku]: r.lastQtyU || 1 }); }} /> },
              { key: 'ma', ten: 'Mã', oClass: () => 'mono', o: (r) => <>{r.sku}{r.nccSku ? <div className="muted" style={{ fontSize: 10.5 }}>NCC: {r.nccSku}</div> : null}</> },
              { key: 'ten', ten: 'Tên hàng', o: (r) => <>{r.name}{!r.declared && <span className="badge badge-gray" style={{ marginLeft: 4 }} title="Chưa khai trong danh mục mặt hàng của NCC — lấy từ lịch sử mua">lịch sử</span>}{!r.inCatalog && cat.data && <span className="badge badge-warn" style={{ marginLeft: 4 }}>chưa có trong danh mục hàng</span>}</> },
              { key: 'dvt', ten: 'ĐVT', o: (r) => (r.us.length > 1 ? <select className="select input" style={{ width: 118 }} aria-label={t('ketoan:item.unit_short')} value={r.us.find((u) => u.unit.toLowerCase() === r.unit.toLowerCase())?.unit ?? r.unit} onChange={(e) => { setUnitPick({ ...unitPick, [r.sku]: e.target.value }); setPrice(({ [r.sku]: _x, ...rest }) => rest); setQty(({ [r.sku]: _q, ...rest }) => rest); }}>{r.us.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (×${u.ratio})` : ''}</option>)}</select> : r.unit) },
              { key: 'ton', ten: 'Tồn (kho · shop)', so: true, title: 'Tồn kho chi nhánh cha · tồn các shop (ĐVT nhỏ nhất). Mã cha cộng dồn cả họ mã (mã con đuôi Z / Q / K…) — rê chuột xem chi tiết', oTitle: (r) => stockOf(r.sku)?.note || undefined, o: (r) => <span style={{ fontSize: 12 }}>{stockOf(r.sku) ? <>{num(stockOf(r.sku)!.kho)} · {num(stockOf(r.sku)!.shop)}{stockOf(r.sku)!.note ? <span className="muted"> *</span> : null}</> : <span className="muted">—</span>}</span> },
              { key: 'lan', ten: 'Lần mua gần nhất', o: (r) => <span style={{ fontSize: 11.5 }}>{r.lastDate ? `${dmy(r.lastDate)} · ${num(r.lastQty)} ${r.lastUnit ?? ''} × ${donGia(r.lastPrice)}` : <span className="muted">chưa mua</span>}</span> },
              { key: 'de', ten: 'Đề xuất', so: true, an: doc.kind !== 'order', oTitle: (r) => r.reason, o: (r) => (r.suggest ? <b>{num(r.suggest)} {r.unit}</b> : <span className="muted">—</span>) },
              { key: 'sl', ten: 'Số lượng', so: true, o: (r) => <NumInput style={{ width: 90 }} value={q(r.sku, r.suggest)} placeholder="0" onChange={(n) => setQty({ ...qty, [r.sku]: n ?? 0 })} /> },
              { key: 'gia', ten: 'Đơn giá', so: true, o: (r) => <NumInput style={{ width: 100 }} value={price[r.sku] ?? r.suggestedPrice} onChange={(n) => setPrice({ ...price, [r.sku]: n ?? 0 })} /> },
              { key: 'nguon', ten: 'Giá lấy từ', oClass: () => 'muted', o: (r) => <span style={{ fontSize: 11 }}>{r.priceSource}</span> },
            ]}
          />
        </div>
        <div className="full muted" style={{ fontSize: 12, marginTop: 6 }}>Dòng có số lượng &gt; 0 được chọn sẵn. Chiết khấu, hàng tặng, hạn trả phần mềm tự áp theo chính sách của NCC sau khi thêm. Thêm mã vào danh mục NCC: Hồ sơ NCC → Hợp đồng & giá → Mặt hàng & giá.</div>
      </>}
    </Modal>
  );
}
