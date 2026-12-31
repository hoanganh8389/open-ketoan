/**
 * BẢNG MUA – TẶNG (chính sách "Khuyến mại mua X tặng Y" nhiều dòng): mỗi dòng "mua <SL> <ĐVT> mã A → tặng <SL> <ĐVT> mã B"
 * với ô tích Cộng dồn / Áp riêng của riêng dòng đó, cột "Nghĩa là" đọc thành câu (kèm quy đổi về ĐVT nhỏ nhất).
 *   - Thêm dòng trống, thêm nhiều mã từ danh mục, nhập Excel (có hướng dẫn cột + file mẫu + xem trước), xuất Excel;
 *   - ĐVT chọn trong ĐVT đã khai của mã (không gõ tay) — máy chủ ghi kèm tỉ lệ quy đổi khi lưu, phiếu ghi ĐVT nào cũng tính đúng.
 */
import { laMaZ } from '@ketoan/contracts';
import { useMemo, useState } from 'react';
import { useT } from '@bizcity/web-shell/i18n';
import { useQuery } from '@tanstack/react-query';
import { Download, FileUp, Plus } from 'lucide-react';
import type { GiftItem, ProductUnit } from '@bizcity/mua-hang-domain';
import { api } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
import { ItemPicker } from '@/components/pickers';
import { P, purchaseApi } from '../du-lieu';
import { ChonMatHang } from '../thanh-phan/ChonMatHang';
import { XuatVatO } from '@/components/XuatVatO';
import { NhapExcelChung, xuatExcel, type ExcelImportSpec } from '../thanh-phan/NhapExcelChung';
import type { GuideColumn } from '../thanh-phan/ExcelGuide';
import { ChonTim } from './ChonTim';
import { num as soTheoNgonNgu } from '@/lib/format';
import { BangDong } from '@/components/khung';

const vn = (n: number) => soTheoNgonNgu(n);
const lc = (u?: string) => (u ?? '').trim().toLowerCase();
const PAGE = 200;
type Units = Record<string, ProductUnit[]>;
/** ĐVT nhỏ nhất (tỉ lệ 1) và ĐVT mua mặc định của một mã. */
const baseOf = (us: ProductUnit[]) => us.find((u) => u.ratio === 1) ?? us[0];
const buyDefault = (us: ProductUnit[]) => us.find((u) => u.isPurchaseDefault) ?? us.find((u) => u.isDefault) ?? baseOf(us);

/** "Mua 1 Thùng (= 24 Lon) 140221001 → tặng 2 Lon cùng mã · mua 2 Thùng tặng 4 Lon · áp riêng". */
export function giftSentence(it: GiftItem, units: Units): string {
  const bu = units[it.sku] ?? [];
  const gs = it.giftSku || it.sku;
  const r = bu.find((u) => lc(u.unit) === lc(it.buyUnit))?.ratio ?? 1;
  const base = baseOf(bu);
  const conv = it.buyUnit && r !== 1 && base ? ` (= ${vn(it.buyQty * r)} ${base.unit})` : '';
  const getU = it.getUnit || it.buyUnit || 'ĐVT trên phiếu';
  const head = `Mua ${vn(it.buyQty || 0)} ${it.buyUnit || 'ĐVT trên phiếu'}${conv} ${it.sku || '?'} → tặng ${vn(it.getQty || 0)} ${getU} ${it.giftSku && it.giftSku !== it.sku ? gs : 'cùng mã'}`;
  const rep = it.repeat === false ? 'chỉ tặng một lần' : `cộng dồn: mua ${vn((it.buyQty || 0) * 2)} tặng ${vn((it.getQty || 0) * 2)}`;
  return `${head} · ${rep}${it.apply === 'exclusive' ? ' · áp riêng' : ''}`;
}

// [2026-11-19 Nguyễn Văn Thủy] khoanh vùng theo hàng hoá của hợp đồng + nút điền nhanh các mã đã khai (đóng góp)
export function BangQuaTang({ items, onChange: onChange0, brands, onlySkus }: { items: GiftItem[]; onChange: (items: GiftItem[]) => void; /** Hàng mua chỉ thuộc các nhãn này; hàng tặng thì không giới hạn. */ brands?: string[]; /** Hàng mua chỉ các mã này (hàng hoá của hợp đồng); hàng tặng không khoanh. */ onlySkus?: string[] }) {
  const xuatDuoc = useQuyenMan('mua-hang.chinh-sach').co('export'); // [2026-12-29 06:48 PM Nguyễn Văn Thủy] VFER-G4 — Xuất Excel bảng trong form chính sách theo mã export MH04 (đóng góp)
  const { t } = useT();
  const onChange = (list: GiftItem[]) => { if (!onlySkus?.length) return onChange0(list); const bad = [...new Set(list.filter((i) => i.sku && !onlySkus.includes(i.sku)).map((i) => i.sku))]; if (bad.length) window.alert(`Bỏ qua ${bad.length} mã mua không thuộc hàng hoá của hợp đồng: ${bad.slice(0, 10).join(', ')}`); onChange0(list.filter((i) => !i.sku || onlySkus.includes(i.sku))); };
  const thieuMa = (onlySkus ?? []).filter((s) => !items.some((i) => i.sku === s));
  const [find, setFind] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [pick, setPick] = useState(false);
  const [excel, setExcel] = useState(false);
  const skus = useMemo(() => [...new Set(items.flatMap((i) => [i.sku, i.giftSku ?? '']).filter(Boolean))], [items]);
  const units = useQuery({ queryKey: ['mua-hang', 'units-qua', skus.join(',')], enabled: skus.length > 0, staleTime: 60_000, queryFn: () => api.post<Units>(`${P}/units`, { skus }) });
  const U: Units = units.data ?? {};
  const names = useQuery({ queryKey: ['mua-hang', 'lookup-qua', skus.join(',')], queryFn: () => purchaseApi.lookupProducts(skus), enabled: skus.length > 0, staleTime: 60_000 });
  const nameOf = (s: string) => names.data?.find((p) => p.sku === s)?.name ?? '';
  const rows = items.map((it, idx) => ({ it, idx })).filter(({ it }) => !find || `${it.sku} ${it.giftSku ?? ''} ${nameOf(it.sku)} ${it.note ?? ''}`.toLowerCase().includes(find.toLowerCase()));
  const set = (idx: number, p: Partial<GiftItem>) => onChange(items.map((x, j) => (j === idx ? { ...x, ...p } : x)));
  // Chọn mã mua: điền sẵn ĐVT mua mặc định; mã tặng / ĐVT tặng chưa ghi thì tặng ĐVT nhỏ nhất của chính mã đó.
  const pickBuy = async (idx: number, sku: string) => {
    const us = (await purchaseApi.units([sku]))[sku] ?? [];
    const it = items[idx]!;
    set(idx, { sku, buyUnit: buyDefault(us)?.unit ?? '', ...(!it.giftSku ? { getUnit: baseOf(us)?.unit ?? '' } : {}) });
  };
  const pickGift = async (idx: number, sku: string) => {
    const us = sku ? (await purchaseApi.units([sku]))[sku] ?? [] : U[items[idx]!.sku] ?? [];
    set(idx, { giftSku: sku, getUnit: baseOf(us)?.unit ?? '' });
  };
  const blank = (): GiftItem => ({ sku: '', buyQty: 1, buyUnit: '', giftSku: '', getQty: 1, getUnit: '', repeat: true });
  const unitSel = (sku: string, value: string, on: (u: string) => void, emptyLabel: string) => {
    const us = U[sku] ?? [];
    const cur = us.find((u) => lc(u.unit) === lc(value))?.unit ?? value;
    return (
      <ChonTim className="input" value={cur} onChange={(e) => on(e.target.value)} title="ĐVT đã khai của mã (Danh mục mặt hàng) — phần mềm quy về ĐVT nhỏ nhất khi tính">
        <option value="">{emptyLabel}</option>
        {cur && !us.some((u) => u.unit === cur) && <option value={cur}>{cur} (chưa thiết lập)</option>}
        {us.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (= ${u.ratio} ${baseOf(us)?.unit ?? ''})` : ''}</option>)}
      </ChonTim>
    );
  };
  const exportXlsx = () => xuatExcel('mua-tang.xlsx', 'Mua tang', items.map((i) => ({
    'Mã hàng mua': i.sku, 'Tên hàng mua': nameOf(i.sku), 'SL mua': i.buyQty, 'ĐVT mua': i.buyUnit, 'Mã hàng tặng': i.giftSku ?? '', 'SL tặng': i.getQty, 'ĐVT tặng': i.getUnit,
    'Cộng dồn': i.repeat === false ? 'không' : 'có', 'Áp riêng': i.apply === 'exclusive' ? 'có' : 'không', 'Ghi chú': i.note ?? '', 'Nghĩa là': giftSentence(i, U),
  })));
  const loiDong = (it: typeof items[number]) => (!it.sku ? 'Chưa chọn mã mua' : !(it.buyQty > 0) || !(it.getQty > 0) ? 'SL mua / SL tặng phải lớn hơn 0' : '');
  return (
    <div className="full ckma">
      <div className="ckma-bar">
        <button type="button" className="btn btn-sm btn-primary" onClick={() => onChange([...items, blank()])}><Plus size={13} /> Thêm dòng</button>
        {thieuMa.length > 0 && <button type="button" className="btn btn-sm btn-primary" title="Thêm một dòng cho mỗi mã của hợp đồng chưa có trong bảng — gõ SL mua / SL tặng sau" onClick={() => onChange([...items, ...thieuMa.map((s) => ({ ...blank(), sku: s }))])}>Điền {thieuMa.length} mã của hợp đồng</button>}
        <button type="button" className="btn btn-sm" onClick={() => setPick(true)}>Thêm nhiều mã từ danh mục…</button>
        <input className="input" style={{ width: 200 }} placeholder="Lọc dòng: mã / tên / ghi chú" value={find} onChange={(e) => { setFind(e.target.value); setLimit(PAGE); }} />
        <span className="ckma-count"><b>{vn(items.length)}</b> dòng{find ? ` · đang lọc ${vn(rows.length)}` : ''}</span>
        <button type="button" className="btn btn-sm" onClick={() => setExcel(true)}><FileUp size={13} /> Nhập Excel…</button>
        {xuatDuoc && <button type="button" className="btn btn-sm" disabled={!items.length} title={items.length ? undefined : t('bang:export.empty')} onClick={() => void exportXlsx()}><Download size={13} /> Xuất Excel</button>}
      </div>
      <div className="ckma-scroll">
        <BangDong
          className="ckma-table"
          rows={rows.slice(0, limit)}
          rowKey={({ idx }) => String(idx)}
          rowClass={({ it }) => (loiDong(it) ? 'mh-row-bad' : undefined)}
          rowTitle={({ it }) => loiDong(it) || undefined}
          trong={find ? `Không có dòng khớp "${find}".` : 'Chưa có dòng nào — bấm "Thêm dòng", "Thêm nhiều mã từ danh mục…" hoặc "Nhập Excel…".'}
          cot={[
            { key: 'stt', ten: 'STT', rong: 36, o: (_r, k) => k + 1 },
            { key: 'mua', ten: 'Mua mã', rong: 200, o: ({ it, idx }) => <ItemPicker brands={brands} skus={onlySkus} value={it.sku} onChange={(c) => void pickBuy(idx, c)} /> },
            { key: 'sl-mua', ten: 'SL mua', so: true, rong: 70, o: ({ it, idx }) => <input className="input num" aria-label={t('bang:col.buy_qty')} value={it.buyQty || ''} onChange={(e) => set(idx, { buyQty: Number(e.target.value.replace(',', '.')) || 0 })} /> },
            { key: 'dvt-mua', ten: 'ĐVT mua', rong: 130, o: ({ it, idx }) => unitSel(it.sku, it.buyUnit, (u) => set(idx, { buyUnit: u }), 'ĐVT trên phiếu') },
            { key: 'tang', ten: 'Tặng mã (trống = chính mã mua)', rong: 200, o: ({ it, idx }) => <ItemPicker value={it.giftSku ?? ''} onChange={(c) => void pickGift(idx, c)} /> },
            { key: 'sl-tang', ten: 'SL tặng', so: true, rong: 70, o: ({ it, idx }) => <input className="input num" aria-label={t('bang:col.gift_qty')} value={it.getQty || ''} onChange={(e) => set(idx, { getQty: Number(e.target.value.replace(',', '.')) || 0 })} /> },
            { key: 'dvt-tang', ten: 'ĐVT tặng', rong: 130, o: ({ it, idx }) => unitSel(it.giftSku || it.sku, it.getUnit, (u) => set(idx, { getUnit: u }), 'như ĐVT mua') },
            { key: 'cong-don', ten: 'Cộng dồn', rong: 62, title: 'Đủ điều kiện mấy lần tặng mấy lần (mua 2 tặng 1 → mua 4 tặng 2). Bỏ tích = chỉ tặng một lần', o: ({ it, idx }) => <span style={{ display: 'block', textAlign: 'center' }}><input type="checkbox" aria-label="Cộng dồn" checked={it.repeat !== false} onChange={(e) => set(idx, { repeat: e.target.checked })} /></span> },
            { key: 'ap-rieng', ten: 'Áp riêng', rong: 62, title: 'Mã nhận dòng này thì không nhận chương trình chiết khấu / khuyến mại nào khác', o: ({ it, idx }) => <span style={{ display: 'block', textAlign: 'center' }}><input type="checkbox" aria-label="Áp riêng" checked={it.apply === 'exclusive'} onChange={(e) => set(idx, { apply: e.target.checked ? 'exclusive' : undefined })} /></span> },
            // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT của mã hàng mua (mặc định tích) — đơn đặt / phiếu mua áp chính sách kế thừa (đóng góp)
            { key: 'vat', ten: t('ketoan:vat.export'), title: t('ketoan:vat.policy_gift_tip'), rong: 60, o: ({ it }) => <XuatVatO value={!laMaZ(it.giftSku || it.sku)} khoa lyDoKhoa={t(laMaZ(it.giftSku || it.sku) ? 'ketoan:vat.z_item_locked' : 'ketoan:vat.item_code_locked')} onChange={() => undefined} /> }, // [2026-12-31 09:27 AM Nguyễn Văn Thủy] MA-Z — Xuất VAT theo mã hàng (mã đuôi Z = không xuất VAT), không chỉnh tay (đóng góp)
            { key: 'nghia', ten: 'Nghĩa là', o: ({ it }) => { const bad = loiDong(it); return <span style={{ fontSize: 12 }}>{bad ? <span className="mh-bad">{bad}</span> : <>{giftSentence(it, U)}{nameOf(it.sku) ? <div className="muted">{nameOf(it.sku)}{it.giftSku && it.giftSku !== it.sku && nameOf(it.giftSku) ? ` → ${nameOf(it.giftSku)}` : ''}</div> : null}</>}</span>; } },
            { key: 'gc', ten: 'Ghi chú', rong: 120, o: ({ it, idx }) => <input className="input" aria-label={t('bang:col.note')} value={it.note ?? ''} onChange={(e) => set(idx, { note: e.target.value || undefined })} /> },
            { key: 'bo', ten: '', rong: 32, o: ({ idx }) => <button type="button" className="btn btn-xs" title="Bỏ dòng" onClick={() => onChange(items.filter((_, j) => j !== idx))}>×</button> },
          ]}
        />
        {rows.length > limit && <button type="button" className="btn btn-sm ckma-more" onClick={() => setLimit((x) => x + PAGE)}>Hiện thêm {Math.min(PAGE, rows.length - limit)} dòng</button>}
      </div>
      <details className="cstm-giai"><summary>Cách tính các dòng mua – tặng</summary><div>
        Mỗi dòng: mua đủ <b>SL mua</b> theo <b>ĐVT mua</b> thì được tặng <b>SL tặng</b> theo <b>ĐVT tặng</b>. Phiếu ghi ĐVT khác vẫn tính đúng (quy về ĐVT nhỏ nhất: mua 1 Thùng = 24 Lon thì phiếu 6 Lốc × 4 Lon cũng đủ).
        <b> ☑ Cộng dồn</b>: đủ mấy lần tặng mấy lần; bỏ tích = chỉ tặng một lần. <b>☑ Áp riêng</b>: mã nhận dòng này thì không nhận chương trình khác.
        Một mã nhiều dòng (vd mua 1 Thùng tặng 2 Lon, mua 5 Thùng tặng 1 bình) thì các dòng áp đồng thời — muốn chỉ lấy dòng lợi nhất thì tích Áp riêng.
      </div></details>
      {pick && <ChonMatHang brands={brands} skus={onlySkus} title="Thêm mã vào bảng mua – tặng — bấm vào dòng để thêm" initial="" existing={new Map(items.map((i) => [i.sku, 'đã có']))} onClose={() => setPick(false)}
        onPick={(p) => { onChange([...items, { ...blank(), sku: p.sku }]); }}
        onPickAll={(ps) => onChange([...items, ...ps.map((p) => ({ ...blank(), sku: p.sku }))])} />}
      {excel && <NhapExcelChung<K, GiftItem> s={NHAP} onClose={() => setExcel(false)} onAdd={(list) => { setExcel(false); onChange([...items.filter((i) => i.sku), ...list]); }} />}
    </div>
  );
}

type K = 'sku' | 'buyQty' | 'buyUnit' | 'giftSku' | 'getQty' | 'getUnit' | 'repeat' | 'apply' | 'note';
const COLS: GuideColumn[] = [
  { name: 'Mã hàng mua', required: true, aliases: 'Mã hàng, Mã SP', example: '140221001', note: 'Mã trong danh mục mặt hàng' },
  { name: 'SL mua', required: true, aliases: 'Mua', example: 1, note: 'Mua đủ số này (theo ĐVT mua) thì được tặng' },
  { name: 'ĐVT mua', example: 'Thùng', note: 'Một ĐVT đã khai của mã (Lon / Lốc / Thùng…); trống = theo ĐVT trên phiếu' },
  { name: 'Mã hàng tặng', aliases: 'Mã tặng, Hàng tặng', example: '', note: 'Trống = tặng chính mã mua' },
  { name: 'SL tặng', required: true, aliases: 'Tặng', example: 2, note: 'Số được tặng (theo ĐVT tặng) mỗi lần đủ điều kiện' },
  { name: 'ĐVT tặng', example: 'Lon', note: 'ĐVT đã khai của mã tặng; trống = như ĐVT mua' },
  { name: 'Cộng dồn', example: 'có', note: '"có" (mặc định) = đủ mấy lần tặng mấy lần; "không" = chỉ tặng một lần' },
  { name: 'Áp riêng', example: 'không', note: '"có" = mã nhận dòng này thì không nhận chương trình khác' },
  { name: 'Ghi chú', example: 'CTKM tháng 11', note: 'Tuỳ ý' },
];
const SPEC: [K, string[]][] = [
  ['sku', ['ma hang mua', 'ma hang', 'ma sp']], ['buyQty', ['sl mua', 'mua']], ['buyUnit', ['dvt mua']], ['giftSku', ['ma hang tang', 'ma tang', 'hang tang']],
  ['getQty', ['sl tang', 'tang']], ['getUnit', ['dvt tang']], ['repeat', ['cong don']], ['apply', ['ap rieng']], ['note', ['ghi chu']],
];
const no = (v: string) => /^(khong|không|0|no|false|x?k)$/i.test(v.trim());
const yes = (v: string) => /^(co|có|x|1|yes|true)$/i.test(v.trim());
const num = (v: string) => Number(String(v).replace(/\s/g, '').replace(',', '.'));
const NHAP: ExcelImportSpec<K, GiftItem> = {
  title: 'Nhập bảng mua – tặng từ Excel', file: 'mau-mua-tang.xlsx', keyField: 'sku', columns: COLS, spec: SPEC,
  map: (r) => {
    const buyQty = num(r.buyQty), getQty = num(r.getQty);
    if (!(buyQty > 0)) return { error: `SL mua "${r.buyQty}" không hợp lệ` };
    if (!(getQty > 0)) return { error: `SL tặng "${r.getQty}" không hợp lệ` };
    return { value: { sku: r.sku.trim(), buyQty, buyUnit: r.buyUnit.trim(), giftSku: r.giftSku.trim(), getQty, getUnit: r.getUnit.trim(), repeat: !no(r.repeat), ...(yes(r.apply) ? { apply: 'exclusive' as const } : {}), ...(r.note.trim() ? { note: r.note.trim() } : {}) } };
  },
  check: async (list) => {
    const skus = [...new Set(list.flatMap((x) => [x.sku, x.giftSku ?? '']).filter(Boolean))];
    const units = await api.post<Units>(`${P}/units`, { skus });
    const has = (s: string, u: string) => !u || (units[s] ?? []).some((x) => lc(x.unit) === lc(u));
    return list.map((x) => {
      if (!units[x.sku]?.length) return 'mã mua chưa có trong danh mục';
      if (!has(x.sku, x.buyUnit)) return `ĐVT mua "${x.buyUnit}" chưa thiết lập cho mã (có: ${units[x.sku]!.map((u) => u.unit).join(', ')})`;
      const g = x.giftSku || x.sku;
      if (x.giftSku && !units[x.giftSku]?.length) return 'mã tặng chưa có trong danh mục';
      if (!has(g, x.getUnit)) return `ĐVT tặng "${x.getUnit}" chưa thiết lập cho mã ${g}`;
      return undefined;
    });
  },
  head: ['Mua mã', 'SL', 'ĐVT', 'Tặng mã', 'SL', 'ĐVT', 'Cộng dồn', 'Áp riêng'],
  cells: (x) => [x.sku, vn(x.buyQty), x.buyUnit || '(trên phiếu)', x.giftSku || '(cùng mã)', vn(x.getQty), x.getUnit || '(như ĐVT mua)', x.repeat === false ? 'không' : 'có', x.apply ? 'có' : ''],
  note: 'Đưa vào là thêm dòng vào cuối bảng. Ghi chính sách để lưu.',
};
