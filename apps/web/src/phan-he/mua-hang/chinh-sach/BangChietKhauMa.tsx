/**
 * BẢNG CHIẾT KHẤU THEO MÃ HÀNG (chính sách item_discount) — một chính sách chứa cả nghìn mã, không phải khai từng mã:
 *   - thêm từ danh mục (bộ chọn dùng chung: bấm dòng là thêm, lọc nhãn, thêm tất cả, ghi % một lần), dán nhiều dòng (copy từ Excel: Mã | % CK | Giảm tiền | ĐVT | SL tối thiểu | Ghi chú), nhập Excel có hướng dẫn cột
 *     + file mẫu + xem trước (mã chưa có trong danh mục báo đỏ, dòng trùng báo vàng), xuất Excel cả bảng;
 *   - tìm theo mã / tên, áp cùng % / số tiền cho các dòng đang lọc, xoá các dòng đang lọc;
 *   - mỗi dòng tích Áp riêng / đặt Ưu tiên riêng được (như mua X tặng Y) — ưu tiên dòng chỉ dùng khi tranh áp riêng;
 *   - cuộn trong khung, tiêu đề đứng yên, hiện 200 dòng mỗi lần (bấm "Hiện thêm") — nhẹ cả khi có hàng nghìn mã.
 * Một mã nhiều dòng (khác SL tối thiểu) = bậc chiết khấu theo số lượng của riêng mã đó.
 */
import { laMaZ } from '@ketoan/contracts';
import { docThuTu, priorityOf, thuTuOf } from './thuTu';
import { useT } from '@bizcity/web-shell/i18n';
import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileUp, Plus } from 'lucide-react';
import { readTable, type ItemDiscount, type ProductUnit } from '@bizcity/mua-hang-domain';
import { Modal } from '@/components/ui';
import { api } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
import { P, purchaseApi } from '../du-lieu';
import { ExcelGuide, type GuideColumn } from '../thanh-phan/ExcelGuide';
import { ChonMatHang } from '../thanh-phan/ChonMatHang';
import { XuatVatO } from '@/components/XuatVatO';
import { ChonTim } from './ChonTim';
import { num, parseNum } from '@/lib/format';
import { BangDong } from '@/components/khung';

const COLS: GuideColumn[] = [
  { name: 'Mã hàng', required: true, aliases: 'Mã SP, SKU', example: '130181002', note: 'Mã trong danh mục mặt hàng (mã chưa có báo đỏ, không lấy)' },
  { name: '% chiết khấu', aliases: 'CK %, Chiết khấu', example: 3, note: 'Phần trăm trừ trên dòng hàng. Ghi % HOẶC Giảm tiền, không ghi cả hai' },
  { name: 'Giảm tiền', aliases: 'Giảm giá, Số tiền giảm', example: '', note: 'Số tiền giảm trên 1 ĐVT (theo ĐVT ở cột bên)' },
  { name: 'ĐVT', aliases: 'Đơn vị tính', example: 'Thùng', note: 'Trống = mọi ĐVT. Ghi ĐVT thì chỉ áp khi dòng phiếu đúng ĐVT đó' },
  { name: 'SL tối thiểu', aliases: 'Mua từ, Số lượng từ', example: 10, note: 'Mua từ số lượng này mới được. Một mã nhiều dòng khác SL = bậc chiết khấu theo SL' },
  { name: 'Ghi chú', example: 'CTKM tháng 11', note: 'Tuỳ ý' },
  // [2026-11-20 khanhtd] TRA-CUU — áp riêng + ưu tiên theo từng dòng (đóng góp)
  { name: 'Áp riêng', aliases: 'Ap rieng', example: 'có', note: '"có" = mã nhận dòng này thì không nhận chương trình chiết khấu / khuyến mại nào khác. Trống = theo ô Áp riêng của chính sách' },
  { name: 'Thứ tự áp', aliases: 'Thu tu ap', example: '', note: 'Chỉ dùng khi dòng áp riêng tranh với chương trình áp riêng khác ở cùng mã: 1 = áp trước. Trống = theo thứ tự áp của chính sách' },
];
const SPEC: ['sku' | 'pct' | 'amount' | 'unit' | 'minQty' | 'note' | 'apply' | 'priority', string[]][] = [
  ['sku', ['ma hang', 'ma sp', 'sku']], ['pct', ['% chiet khau', 'ck %', 'chiet khau', 'ck']], ['amount', ['giam tien', 'giam gia', 'so tien giam']],
  ['unit', ['dvt', 'don vi tinh']], ['minQty', ['sl toi thieu', 'mua tu', 'so luong tu']], ['note', ['ghi chu']],
  ['apply', ['ap rieng']], ['priority', ['thu tu ap', 'thu tu', 'uu tien']],
];
// [2026-12-19 11:59 PM Võ Hoàng] PHASE-047 — I18N đợt 2: ô nhập đọc số theo ngôn ngữ đang chọn (parseNum của lib/format), khớp số đang hiện (đóng góp)
const n = (v: unknown) => { const x = parseNum(String(v ?? '').replace('%', '')); return x === null ? undefined : x || undefined; };
const clean = (i: ItemDiscount): ItemDiscount => ({ sku: i.sku.trim(), ...(i.pct ? { pct: i.pct } : {}), ...(i.amount ? { amount: i.amount } : {}), ...(i.unit?.trim() ? { unit: i.unit.trim() } : {}), ...(i.minQty ? { minQty: i.minQty } : {}), ...(i.note?.trim() ? { note: i.note.trim() } : {}),
  ...(i.apply === 'exclusive' ? { apply: 'exclusive' as const } : {}), ...(i.priority != null && Number.isInteger(i.priority) ? { priority: i.priority } : {}),
  ...(i.xuatVat === false ? { xuatVat: false } : {}) }); // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: giữ ô Xuất VAT bỏ tích (đóng góp)
/** Ô "Áp riêng" của Excel / dán: có, x, 1, true, áp riêng → áp riêng. */
const yes = (v: unknown) => (/^(c[oó]|x|1|true|yes|a[pá]p ri[eê]ng)$/i.test(String(v ?? '').trim()) ? ('exclusive' as const) : undefined);
/** Ô Thứ tự áp của dòng (1 = áp trước) → priority lưu (số lớn thắng); trống = theo chính sách. Trước đây biểu thức thiếu "\\d" nên không đọc được số nào. */
const int = (v: unknown) => { const t = docThuTu(v); return t === null ? undefined : priorityOf(t); };
const PAGE = 200;

// [2026-11-19 Nguyễn Văn Thủy] khoanh vùng theo hàng hoá của hợp đồng + nút điền nhanh các mã đã khai (đóng góp)
export function BangChietKhauMa({ items, onChange: onChange0, prefer, brands, onlySkus, allExclusive }: { items: ItemDiscount[]; onChange: (items: ItemDiscount[]) => void; prefer?: { brandCode: string; skus: number }[]; brands?: string[]; /** Chỉ các mã này (hàng hoá của hợp đồng). */ onlySkus?: string[]; /** Chính sách tích Áp riêng: mọi dòng áp riêng, ô của dòng khoá. */ allExclusive?: boolean }) {
  const xuatDuoc = useQuyenMan('mua-hang.chinh-sach').co('export'); // [2026-12-29 06:48 PM Nguyễn Văn Thủy] VFER-G4 — Xuất Excel bảng trong form chính sách theo mã export MH04 (đóng góp)
  const { t } = useT();
  /** Hợp đồng ghi mã: mã ngoài hợp đồng (dán / nhập Excel) bị bỏ, báo lại. */
  const onChange = (list: ItemDiscount[]) => { if (!onlySkus?.length) return onChange0(list); const bad = [...new Set(list.filter((i) => i.sku && !onlySkus.includes(i.sku)).map((i) => i.sku))]; if (bad.length) window.alert(`Bỏ qua ${bad.length} mã không thuộc hàng hoá của hợp đồng: ${bad.slice(0, 10).join(', ')}`); onChange0(list.filter((i) => !i.sku || onlySkus.includes(i.sku))); };
  const thieuMa = (onlySkus ?? []).filter((s) => !items.some((i) => i.sku === s));
  const [find, setFind] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [paste, setPaste] = useState(false);
  const [excel, setExcel] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [bulk, setBulk] = useState('');
  const [val, setVal] = useState('');
  const skus = useMemo(() => [...new Set(items.map((i) => i.sku).filter(Boolean))], [items]);
  const names = useQuery({ queryKey: ['mua-hang', 'lookup-ck', skus.join(',')], queryFn: () => purchaseApi.lookupProducts(skus), enabled: skus.length > 0, staleTime: 60_000 });
  const nameOf = (s: string) => names.data?.find((p) => p.sku === s)?.name;
  const rows = items.map((it, idx) => ({ it, idx })).filter(({ it }) => !find || `${it.sku} ${nameOf(it.sku) ?? ''} ${it.note ?? ''}`.toLowerCase().includes(find.toLowerCase()));
  const dupKey = (i: ItemDiscount) => `${i.sku}|${(i.unit ?? '').toLowerCase()}|${i.minQty ?? 0}`;
  const dups = new Set(items.map(dupKey).filter((k, i, a) => a.indexOf(k) !== i));
  // ĐVT chọn trong danh sách ĐVT đã khai của mã (không gõ tay) — chỉ tải cho các dòng đang hiện.
  const shown = useMemo(() => [...new Set(rows.slice(0, limit).map((r) => r.it.sku).filter(Boolean))], [rows, limit]);
  const units = useQuery({ queryKey: ['mua-hang', 'units-ck', shown.join(',')], enabled: shown.length > 0, staleTime: 60_000,
    queryFn: () => api.post<Record<string, ProductUnit[]>>(`${P}/units`, { skus: shown }) });
  const set = (idx: number, p: Partial<ItemDiscount>) => onChange(items.map((x, j) => (j === idx ? { ...x, ...p } : x)));
  const exportXlsx = async () => {
    const XLSX = await import('@/lib/excelChuan').then((m) => m.xlsxChuan()); // [2026-11-11 Nguyễn Văn Thủy] xuất Excel định dạng chuẩn (đóng góp)
    const ws = XLSX.utils.json_to_sheet(items.map((i) => ({ 'Mã hàng': i.sku, 'Tên hàng': nameOf(i.sku) ?? '', '% chiết khấu': i.pct ?? '', 'Giảm tiền': i.amount ?? '', 'ĐVT': i.unit ?? '', 'SL tối thiểu': i.minQty ?? '', 'Ghi chú': i.note ?? '', 'Áp riêng': i.apply === 'exclusive' ? 'có' : '', 'Thứ tự áp': i.priority === undefined ? '' : thuTuOf(i.priority) ?? '' })));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Chiet khau theo ma'); XLSX.writeFile(wb, 'chiet-khau-theo-ma-hang.xlsx');
  };
  const applyBulk = () => {
    const v = bulk.trim();
    if (!v) return;
    const isPct = v.endsWith('%') || Number(v.replace(',', '.')) <= 100;
    const val = n(v);
    if (!val) return;
    const ids = new Set(rows.map((r) => r.idx));
    onChange(items.map((x, j) => (ids.has(j) ? (isPct ? { ...x, pct: val, amount: undefined } : { ...x, amount: val, pct: undefined }) : x)));
    setBulk('');
  };
  const kiemDong = (it: ItemDiscount) => { const nm = nameOf(it.sku); const bad = !it.sku.trim() ? 'Chưa ghi mã' : names.data && !nm ? 'Mã chưa có trong danh mục' : !it.pct === !it.amount && !(it.xuatVat === false && !it.pct && !it.amount) ? 'Ghi % HOẶC giảm tiền' : dups.has(dupKey(it)) ? 'Trùng dòng khác' : ''; return { nm, bad }; };
  return (
    <div className="full ckma">
      <div className="ckma-bar">
        {thieuMa.length > 0 && <button type="button" className="btn btn-sm btn-primary" title="Thêm vào bảng mọi mã đã khai ở bước Hàng hoá theo hợp đồng mà bảng chưa có — gõ % / tiền sau" onClick={() => onChange([...items.filter((i) => i.sku), ...thieuMa.map((s) => ({ sku: s }))])}><Plus size={13} /> Điền {thieuMa.length} mã của hợp đồng</button>}
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setPick('')}><Plus size={13} /> Thêm từ danh mục…</button>
        <input className="input" style={{ width: 220 }} placeholder="Lọc dòng trong bảng: mã / tên" value={find} onChange={(e) => { setFind(e.target.value); setLimit(PAGE); }} />
        <span className="ckma-count"><b>{num(items.length)}</b> dòng{find ? ` · đang lọc ${num(rows.length)}` : ''}</span>
        <button type="button" className="btn btn-sm" onClick={() => setPaste(true)}>Dán nhiều dòng…</button>
        <button type="button" className="btn btn-sm" onClick={() => setExcel(true)}><FileUp size={13} /> Nhập Excel…</button>
        {xuatDuoc && <button type="button" className="btn btn-sm" disabled={!items.length} title={items.length ? undefined : t('bang:export.empty')} onClick={() => void exportXlsx()}><Download size={13} /> Xuất Excel</button>}
        <span className="ckma-bulk">
          <input className="input num" style={{ width: 90 }} placeholder="3% / 500" value={bulk} onChange={(e) => setBulk(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && applyBulk()} title="Ghi 3 hoặc 3% = chiết khấu %, số lớn hơn 100 = giảm tiền / ĐVT" />
          <button type="button" className="btn btn-sm" disabled={!bulk.trim() || !rows.length} title={!bulk.trim() || !rows.length ? t('bang:bulk.need') : undefined} onClick={applyBulk}>Áp cho {find ? `${rows.length} dòng đang lọc` : 'tất cả'}</button>
          {find && rows.length > 0 && <button type="button" className="btn btn-sm" onClick={() => { if (window.confirm(`Xoá ${rows.length} dòng đang lọc?`)) { const ids = new Set(rows.map((r) => r.idx)); onChange(items.filter((_, j) => !ids.has(j))); } }}>Xoá dòng đang lọc</button>}
        </span>
      </div>
      <div className="ckma-scroll">
        <BangDong
          className="ckma-table"
          rows={rows.slice(0, limit)}
          rowKey={({ idx }) => String(idx)}
          rowClass={({ it }) => (kiemDong(it).bad ? 'mh-row-bad' : undefined)}
          rowTitle={({ it }) => kiemDong(it).bad || undefined}
          trong={find ? <>Bảng chưa có dòng nào khớp "{find}". <button type="button" className="btn btn-xs btn-primary" onClick={() => setPick(find)}>Tìm "{find}" trong danh mục mặt hàng để thêm →</button></>
                : 'Chưa có mã nào — bấm "Thêm từ danh mục…" (tìm, lọc theo nhãn, chọn nhiều) hoặc "Nhập Excel…" (có file mẫu) để thêm hàng loạt.'}
          cot={[
            { key: 'stt', ten: 'STT', rong: 50, o: (_r, k) => k + 1 },
            { key: 'sku', ten: 'Mã hàng', rong: 130, oClass: () => 'mono', o: ({ it }) => it.sku || <span className="mh-bad">—</span> },
            { key: 'ten', ten: 'Tên hàng', o: ({ it }) => { const { nm, bad } = kiemDong(it); return nm ?? (bad ? <span className="mh-bad">{bad}</span> : ''); } },
            { key: 'pct', ten: '% CK', so: true, rong: 90, o: ({ it, idx }) => <><input className="input num" value={it.pct ?? ''} title="% chiết khấu trên dòng phiếu (0–100). Gõ % thì ô Giảm tiền tự xoá — mỗi dòng một kiểu" onChange={(e) => { const v = n(e.target.value); set(idx, { pct: v === undefined ? undefined : Math.min(100, v), ...(v ? { amount: undefined } : {}) }); }} /></> },
            { key: 'amount', ten: 'Giảm tiền / ĐVT', so: true, rong: 120, o: ({ it, idx }) => <><input className="input num" value={it.amount ? num(it.amount) : ''} title="Số tiền giảm trên 1 ĐVT (ĐVT ở cột bên). Gõ tiền thì ô % tự xoá — mỗi dòng một kiểu" onChange={(e) => { const v = n(e.target.value); set(idx, { amount: v, ...(v ? { pct: undefined } : {}) }); }} /></> },
            { key: 'unit', ten: 'ĐVT', rong: 90, o: ({ it, idx }) => (() => {
                    const us = units.data?.[it.sku] ?? [];
                    const cur = us.find((u) => u.unit.toLowerCase() === (it.unit ?? '').toLowerCase())?.unit ?? it.unit ?? '';
                    return <ChonTim className="input" value={cur} title="Trống = mọi ĐVT; chọn ĐVT thì chỉ áp khi dòng phiếu đúng ĐVT đó" onChange={(e) => set(idx, { unit: e.target.value || undefined })}>
                      <option value="">mọi ĐVT</option>
                      {cur && !us.some((u) => u.unit === cur) && <option value={cur}>{cur} (chưa thiết lập)</option>}
                      {us.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` ×${u.ratio}` : ''}</option>)}
                    </ChonTim>;
                  })() },
            { key: 'min', ten: 'SL tối thiểu', so: true, rong: 100, o: ({ it, idx }) => <><input className="input num" aria-label={t('bang:col.min_qty')} value={it.minQty ?? ''} onChange={(e) => set(idx, { minQty: n(e.target.value) })} /></> },
            { key: 'note', ten: 'Ghi chú', rong: 160, o: ({ it, idx }) => <><input className="input" aria-label={t('bang:col.note')} value={it.note ?? ''} onChange={(e) => set(idx, { note: e.target.value })} /></> },
            { key: 'ap', ten: 'Áp riêng', rong: 66, title: 'Mã nhận dòng này thì không nhận chương trình chiết khấu / khuyến mại nào khác (mã khác vẫn áp). Trống = theo ô Áp riêng của chính sách', o: ({ it, idx }) => <span style={{ display: 'block', textAlign: 'center' }}><input type="checkbox" checked={allExclusive || it.apply === 'exclusive'} disabled={allExclusive}
                    title={allExclusive ? 'Chính sách đang tích Áp riêng: mọi dòng áp riêng — bỏ tích ở "Cách áp" để chọn theo từng dòng' : 'Áp riêng riêng dòng này'}
                    onChange={(e) => set(idx, { apply: e.target.checked ? 'exclusive' : undefined, ...(e.target.checked ? {} : { priority: undefined }) })} /></span> },
            { key: 'tt', ten: 'Thứ tự áp', so: true, rong: 66, title: 'Chỉ dùng khi dòng áp riêng tranh với chương trình áp riêng khác ở cùng mã: 1 = áp trước. Trống = theo thứ tự áp của chính sách', o: ({ it, idx }) => <><input className="input num" value={it.priority === undefined ? '' : thuTuOf(it.priority) ?? ''} disabled={!allExclusive && it.apply !== 'exclusive'} placeholder={allExclusive || it.apply === 'exclusive' ? 'theo CS' : ''}
                    title={allExclusive || it.apply === 'exclusive' ? 'Thứ tự áp của dòng khi tranh áp riêng (1 = áp trước). Trống = theo chính sách' : 'Tích Áp riêng ở dòng này mới đặt được thứ tự áp của dòng'}
                    onChange={(e) => set(idx, { priority: int(e.target.value) })} /></> },
            // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Xuất VAT của mã (mặc định tích) — đơn đặt / phiếu mua áp chính sách này kế thừa; bỏ tích thì được để trống % / giảm tiền (đóng góp)
            { key: 'vat', ten: t('ketoan:vat.export'), title: t('ketoan:vat.policy_item_tip'), rong: 60, o: ({ it }) => <><XuatVatO value={!laMaZ(it.sku)} khoa lyDoKhoa={t(laMaZ(it.sku) ? 'ketoan:vat.z_item_locked' : 'ketoan:vat.item_code_locked')} onChange={() => undefined} /></> }, // [2026-12-31 09:27 AM Nguyễn Văn Thủy] MA-Z — Xuất VAT theo mã hàng (mã đuôi Z = không xuất VAT), không chỉnh tay (đóng góp)
            { key: 'bo', ten: '', rong: 40, o: ({ idx }) => <><button type="button" className="btn btn-xs" title="Bỏ dòng" onClick={() => onChange(items.filter((_, j) => j !== idx))}>×</button></> },
          ]}
        />
        {rows.length > limit && <button type="button" className="btn btn-sm ckma-more" onClick={() => setLimit((x) => x + PAGE)}>Hiện thêm {Math.min(PAGE, rows.length - limit)} dòng (còn {num(rows.length - limit)})</button>}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>Dòng phiếu đúng mã (và đúng ĐVT nếu có ghi, SL đạt mức tối thiểu) tự được chiết khấu. Một mã ghi nhiều dòng khác "SL tối thiểu" = bậc chiết khấu theo số lượng của mã đó. Tích <b>Áp riêng</b> ở dòng: mã nhận dòng đó thì không nhận chương trình nào khác; <b>Thứ tự áp</b> của dòng chỉ dùng khi tranh áp riêng.</div>
      {pick !== null && (() => {
        const v = n(val), isPct = val.trim().endsWith('%') || (v !== undefined && v <= 100);
        const make = (sku: string) => clean({ sku, ...(v ? (isPct ? { pct: v } : { amount: v }) : {}) });
        return <ChonMatHang brands={brands} skus={onlySkus} title="Thêm mã vào bảng chiết khấu — bấm vào dòng để thêm" initial={pick} prefer={prefer}
          existing={new Map(items.map((i) => [i.sku, 'đã có']))} onClose={() => { setPick(null); setFind(''); }}
          onPick={(p) => onChange([...items.filter((i) => i.sku), make(p.sku)])}
          onPickAll={(ps) => onChange([...items.filter((i) => i.sku), ...ps.map((p) => make(p.sku))])}
          footer={<span className="row" style={{ gap: 6, alignItems: 'center', marginRight: 'auto' }}>Chiết khấu cho mã thêm vào: <input className="input num" style={{ width: 100 }} placeholder="3% / 500" value={val} onChange={(e) => setVal(e.target.value)} /><span className="muted" style={{ fontSize: 12 }}>(≤ 100 hoặc có % = chiết khấu %, lớn hơn = giảm tiền / ĐVT; để trống thì điền sau)</span></span>} />;
      })()}
      {paste && <DanNhieuDong onClose={() => setPaste(false)} onAdd={(list) => { setPaste(false); onChange([...items.filter((i) => i.sku), ...list]); }} />}
      {excel && <NhapExcel onClose={() => setExcel(false)} onAdd={(list, replace) => { setExcel(false); onChange(replace ? list : [...items.filter((i) => i.sku), ...list]); }} />}
    </div>
  );
}

/** Kiểm trước khi đưa vào bảng: mã có trong danh mục, ghi % hoặc giảm tiền, không trùng trong danh sách. */
function usePreview(list: ItemDiscount[]) {
  const skus = [...new Set(list.map((i) => i.sku))];
  const q = useQuery({ queryKey: ['mua-hang', 'lookup-ck-preview', skus.join(',')], queryFn: () => purchaseApi.lookupProducts(skus), enabled: skus.length > 0 });
  const key = (i: ItemDiscount) => `${i.sku}|${(i.unit ?? '').toLowerCase()}|${i.minQty ?? 0}`;
  const check = (i: ItemDiscount, idx: number) => !q.data ? '…' : !q.data.some((p) => p.sku === i.sku) ? 'mã chưa có trong danh mục hàng' : !i.pct === !i.amount ? 'ghi % HOẶC giảm tiền' : list.findIndex((x) => key(x) === key(i)) !== idx ? 'trùng dòng phía trên' : '';
  return { ready: Boolean(q.data), check, name: (s: string) => q.data?.find((p) => p.sku === s)?.name ?? '', ok: list.filter((i, idx) => q.data && !check(i, idx)) };
}
function Preview({ list, p }: { list: (ItemDiscount & { row?: number })[]; p: ReturnType<typeof usePreview> }) {
  return (
    <div className="full ckma-scroll" style={{ maxHeight: 320 }}>
      <BangDong
        rows={list.slice(0, 500)}
        rowKey={(_i, k) => String(k)}
        rowClass={(i, k) => { const c = p.check(i, k); return c && c !== '…' ? 'mh-row-bad' : undefined; }}
        cot={[
          { key: 'dong', ten: 'Dòng', o: (i, k) => i.row ?? k + 1 },
          { key: 'sku', ten: 'Mã', oClass: () => 'mono', o: (i) => i.sku },
          { key: 'ten', ten: 'Tên theo danh mục', o: (i) => p.name(i.sku) },
          { key: 'pct', ten: '% CK', so: true, o: (i) => i.pct ?? '' },
          { key: 'amount', ten: 'Giảm tiền', so: true, o: (i) => num(i.amount) ?? '' },
          { key: 'unit', ten: 'ĐVT', o: (i) => i.unit ?? '' },
          { key: 'min', ten: 'SL tối thiểu', so: true, o: (i) => i.minQty ?? '' },
          { key: 'ap', ten: 'Áp riêng', o: (i) => (i.apply === 'exclusive' ? 'có' : '') },
          { key: 'tt', ten: 'Thứ tự áp', so: true, o: (i) => (i.priority === undefined ? '' : thuTuOf(i.priority) ?? '') },
          { key: 'kt', ten: 'Kiểm tra', o: (i, k) => { const c = p.check(i, k); return c ? <span className="mh-bad">{c}</span> : '✓'; } },
        ]}
      />
      {list.length > 500 && <div className="muted" style={{ fontSize: 12 }}>Xem trước 500 dòng đầu — cả {num(list.length)} dòng vẫn được kiểm.</div>}
    </div>
  );
}
function DanNhieuDong({ onClose, onAdd }: { onClose: () => void; onAdd: (l: ItemDiscount[]) => void }) {
  const { t } = useT();
  const [text, setText] = useState('');
  const list = text.split(/\r?\n/).map((l) => l.split('\t')).filter((c) => c[0]?.trim()).map((c) => clean({ sku: c[0]!.trim(), pct: n(c[1]), amount: n(c[2]), unit: c[3], minQty: n(c[4]), note: c[5], apply: yes(c[6]), priority: int(c[7]) }));
  const p = usePreview(list);
  return (
    <Modal wide title="Dán nhiều dòng chiết khấu theo mã" onClose={onClose} footer={<><button className="btn btn-primary" disabled={!p.ok.length} title={p.ok.length ? undefined : t('bang:paste.none_valid')} onClick={() => onAdd(p.ok)}>Thêm {p.ok.length} dòng hợp lệ</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <div className="full muted" style={{ fontSize: 12 }}>Copy từ Excel theo thứ tự cột: <b>Mã hàng | % chiết khấu | Giảm tiền | ĐVT | SL tối thiểu | Ghi chú | Áp riêng | Thứ tự áp</b> (chỉ cần 2 cột đầu; Áp riêng ghi "có"). Mỗi dòng một mã.</div>
      <div className="full"><textarea className="input" rows={6} style={{ width: '100%' }} placeholder={'130181002\t3\n140181001\t\t500\tHộp\t48'} value={text} onChange={(e) => setText(e.target.value)} /></div>
      {list.length > 0 && <Preview list={list} p={p} />}
    </Modal>
  );
}
function NhapExcel({ onClose, onAdd }: { onClose: () => void; onAdd: (l: ItemDiscount[], replace: boolean) => void }) {
  const { t } = useT();
  const [list, setList] = useState<(ItemDiscount & { row: number })[]>([]);
  const [file, setFile] = useState('');
  const [err, setErr] = useState('');
  const [replace, setReplace] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const p = usePreview(list);
  const pick = async (f: File) => {
    setErr(''); setFile(f.name);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      for (const name of wb.SheetNames) {
        const t = readTable(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name]!, { header: 1, raw: true, defval: '' }), SPEC, 'sku');
        if (t.rows.length) { setList(t.rows.map((r) => ({ ...clean({ sku: String(r.sku), pct: n(r.pct), amount: n(r.amount), unit: r.unit ? String(r.unit) : undefined, minQty: n(r.minQty), note: r.note ? String(r.note) : undefined, apply: yes(r.apply), priority: int(r.priority) }), row: r.row }))); return; }
      }
      throw new Error('Không thấy bảng có cột "Mã hàng"');
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setList([]); }
  };
  return (
    <Modal wide title="Nhập chiết khấu theo mã hàng từ Excel" onClose={onClose}
      footer={<><label className="checkbox" style={{ marginRight: 'auto' }}><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Thay toàn bộ bảng hiện có (bỏ tích = thêm vào cuối)</label>
        <button className="btn btn-primary" disabled={!p.ok.length} title={p.ok.length ? undefined : t('bang:paste.none_valid')} onClick={() => onAdd(p.ok.map((x) => { const { row: _r, ...rest } = x as ItemDiscount & { row?: number }; return rest; }), replace)}>Đưa {num(p.ok.length)} dòng hợp lệ vào bảng</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <div className="full"><ExcelGuide columns={COLS} file="mau-chiet-khau-theo-ma-hang.xlsx" defaultOpen={!list.length} /></div>
      <div className="full mh-drop" style={{ marginTop: 8 }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void pick(f); }}>
        <FileUp size={18} /> <span>{file ? `Tệp: ${file}` : 'Kéo thả tệp Excel vào đây hoặc'}</span>
        <button type="button" className="btn btn-sm" onClick={() => input.current?.click()}>Chọn tệp…</button>
        <input ref={input} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); }} />
      </div>
      {err && <div className="alert alert-bad full" style={{ marginTop: 6 }}>{err}</div>}
      {list.length > 0 && <><div className="full muted" style={{ fontSize: 12, margin: '6px 0' }}>{num(list.length)} dòng — {p.ready ? `${num(p.ok.length)} hợp lệ, ${num(list.length - p.ok.length)} dòng đỏ bị bỏ qua` : 'đang kiểm…'}. Đưa vào bảng rồi bấm Ghi chính sách.</div><Preview list={list} p={p} /></>}
    </Modal>
  );
}
