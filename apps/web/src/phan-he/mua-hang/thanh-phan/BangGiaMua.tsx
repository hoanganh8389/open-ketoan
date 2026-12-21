/**
 * BẢNG "MẶT HÀNG & GIÁ MUA" — MỘT nơi cho "NCC bán mã nào, theo ĐVT nào, giá bao nhiêu" (bảng supplier_products):
 *   - theo NCC (hồ sơ NCC): mỗi dòng một mã × ĐVT — kèm mã đã từng mua mà chưa thiết lập (bấm "Khai");
 *   - theo mã (form Mặt hàng → thẻ Mua hàng): mỗi dòng một NCC × ĐVT; NCC trống = giá chung mọi NCC.
 * ĐVT CHỌN trong danh sách ĐVT của mặt hàng (khai ở Danh mục mặt hàng), không gõ tay; tỉ lệ quy đổi lấy từ đó.
 * Giá hiện CẢ HAI: chưa thuế và gồm thuế (theo thuế suất đầu vào của mặt hàng) — gõ ô nào cũng được, ô kia tự quy đổi; lưu theo ô vừa gõ.
 * Sửa ngay trên bảng → "Lưu thay đổi"; mỗi dòng có người sửa + lúc sửa; lịch sử ở thẻ Nhật ký. Một nút XOÁ = xoá vĩnh viễn (hỏi lại);
 * đổi giá theo đợt thì thêm dòng mới với "Hiệu lực từ" mới. Lưu dòng trùng NCC × mã × ĐVT cùng giá với dòng đang có → nhắc trước.
 * Thêm nhanh: chọn mã / dán nhiều mã / nhập Excel (hướng dẫn cột + file mẫu + xem trước).
 */
import { useCayDonVi } from '@/lib/cayDonVi';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileUp, Pencil, Plus } from 'lucide-react';
import { defaultUnitFor, ratioOf, readTable, supplierItemsOf, type ProductUnit, type SupplierProduct } from '@bizcity/mua-hang-domain';
import { Modal, NumInput } from '@/components/ui';
import { price as donGia, roundPrice } from '@/lib/format';
import { PartnerPicker } from '@/components/pickers';
import { errorText } from '@/lib/api';
import { purchaseApi, today, useNames, useSupplierBrands, type MhData } from '../du-lieu';
import { ChonMatHang } from './ChonMatHang';
import { ExcelGuide, type GuideColumn } from './ExcelGuide';
import { ProductEditor } from '../../../features/catalog/ProductsPage';
import { NccInfo } from './NccInfo';
import { ChonThue, nhanLoai, useLoaiThue } from '@/lib/thueGtgt';
import { NgayInput } from '@/components/NgayInput';
import { BangDong } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-21 10:39 AM Võ Hoàng] PHASE-047 — SC-UI-4 / SC-UI-1 đợt I: bảng giá mua và bảng xem trước sang BangDong chung (dòng mờ = off, dòng đang sửa = mh-row-pick); ô / nút bị khoá nói lý do qua t() (đóng góp)

type Row = SupplierProduct & { key: string; dirty?: boolean; fromHistory?: boolean; lastText?: string };
const dmy = (iso?: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
let seq = 0;
const k = () => `n${Date.now().toString(36)}${(seq++).toString(36)}`;

const COLS: GuideColumn[] = [
  { name: 'Mã hàng', required: true, aliases: 'Mã SP, SKU', example: '130181002', note: 'Mã trong danh mục mặt hàng (mã chưa có báo đỏ, không lưu)' },
  { name: 'ĐVT', aliases: 'Đơn vị tính', example: 'Thùng', note: 'Một ĐVT đã khai của mặt hàng (Hộp / Lốc / Thùng…); trống = ĐVT mua mặc định' },
  { name: 'Giá mua', aliases: 'Đơn giá, Giá', example: 258711, note: 'Giá mua cố định theo ĐVT trên; trống = chỉ khai NCC có bán' },
  { name: 'Gồm thuế', aliases: 'Giá gồm VAT', example: 'không', note: 'có / không (mặc định: giá chưa thuế)' },
  { name: 'Mã hàng NCC', aliases: 'Mã bên NCC', example: 'TH-ST110-D', note: 'Mã của NCC trên báo giá / hoá đơn' },
  { name: 'Tên hàng NCC', aliases: 'Tên bên NCC', example: 'Sữa tươi TH 110ml (thùng 48)', note: 'Tên NCC ghi trên báo giá / hoá đơn — để sau nhận diện hoá đơn tự động' },
  { name: 'Hiệu lực từ', aliases: 'Từ ngày', example: '01/11/2026', note: 'Đổi giá theo đợt: mỗi đợt một dòng' },
  { name: 'Ghi chú', example: '', note: 'Tuỳ ý' },
];
const SPEC: ['sku' | 'unit' | 'price' | 'vat' | 'nccSku' | 'nccName' | 'from' | 'note', string[]][] = [
  ['sku', ['ma hang', 'ma sp', 'sku']], ['unit', ['dvt', 'don vi tinh']], ['price', ['gia mua', 'don gia', 'gia']], ['vat', ['gom thue', 'gia gom vat']], ['nccSku', ['ma hang ncc', 'ma ben ncc']], ['nccName', ['ten hang ncc', 'ten ben ncc']], ['from', ['hieu luc tu', 'tu ngay']], ['note', ['ghi chu']],
];
const isoOf = (s: string) => { const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s.trim()); return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : undefined; };

// [2026-11-18 Nguyễn Văn Thủy] contractCode: chỉ dòng giá của hợp đồng đó ('' = ngoài hợp đồng); dòng thêm mới thuộc hợp đồng đó (đóng góp)
// [2026-11-30 10:00 AM Nguyễn Văn Thủy] GĐ16 giá mua theo đơn vị: donVi = đơn vị đang khai ('' = Công ty). Dòng đơn vị khác chỉ xem, cột Đơn vị khai (đóng góp)
// [2026-11-30 kiennt] NT-MH-031 — ô giá gõ 0 hiện 0 (blankZero=false); chỉ ô trống mới "chưa thiết lập" (đóng góp)
export function BangGiaMua({ partnerCode, sku, skuName, data, onChanged, contractCode, brands, skus: maHd, gomThue, batDauSua, moExcel, timSan, donVi, tenDv, chiGom = null }: { /** Đơn vị đang khai giá (hợp đồng): '' = Công ty. */ donVi?: string;
  /** [2026-12-10 kiennt] NT-MH-056 — đơn vị trong phạm vi áp dụng của hợp đồng (gồm đơn vị con); ô Đơn vị khai chỉ cho chọn các đơn vị này, cấp trên hiện mờ. null = mọi đơn vị (đóng góp) */
  chiGom?: string[] | null; tenDv?: (code: string) => string; /** Mở sẵn chế độ sửa / hộp nhập Excel; ô tìm điền sẵn (hộp thoại sửa giá từ bảng gọn). */ batDauSua?: boolean; moExcel?: boolean; timSan?: string; /** Hợp đồng ghi giá gồm thuế: Excel không có cột Gồm thuế thì hiểu là gồm thuế; lưu vẫn quy về chưa thuế. */ gomThue?: boolean; partnerCode?: string; sku?: string; skuName?: string; data: MhData; onChanged?: () => void; contractCode?: string; /** Chỉ thêm mã thuộc các nhãn này (hợp đồng có ghi nhãn). */ brands?: string[]; /** Chỉ thêm các mã này (hàng hoá của hợp đồng). */ skus?: string[] }) {
  const { t } = useT(); // [2026-12-21 10:41 AM Võ Hoàng] PHASE-047 — đợt I: tiêu đề / lý do khoá qua t() (đóng góp)
  const theoHd = contractCode !== undefined;
  const byPartner = Boolean(partnerCode);
  const names = useNames();
  const q = useQuery({ queryKey: ['mua-hang', 'supplier-products', partnerCode ?? '', sku ?? ''], queryFn: () => purchaseApi.supplierProducts(byPartner ? { partnerCode, withGeneral: true } : { sku }) });
  const [rows, setRows] = useState<Row[]>([]);
  const [units, setUnits] = useState<Record<string, ProductUnit[]>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Mở ra là XEM; bấm "Sửa bảng" mới sửa / thêm / bỏ dòng, Lưu xong về lại chế độ xem.
  const [edit, setEdit] = useState(Boolean(batDauSua || moExcel));
  const [find, setFind] = useState(timSan ?? '');
  const [nhan, setNhan] = useState('');
  const [dot, setDot] = useState<'hien' | 'tat'>('hien');
  const [locDv, setLocDv] = useState<'tat' | 'cua' | 'cty'>('tat');
  const dvKhac = (r: Row) => theoHd && donVi !== undefined && (r.branchCode ?? '') !== donVi;
  const cayDv = useCayDonVi();
  const gomDv = useMemo(() => (chiGom ? new Set(chiGom) : null), [chiGom]);
  const chaGomDv = useMemo(() => { const out = new Set<string>(); if (gomDv) for (const c of gomDv) for (let p = cayDv.index.get(c)?.parentCode ?? null, n = 0; p && n < 30; p = cayDv.index.get(p)?.parentCode ?? null, n++) out.add(p); return out; }, [gomDv, cayDv]);
  const tenKhai = (c?: string) => (c ? `${c}${(tenDv?.(c) || cayDv.index.get(c)?.name) ? ` — ${tenDv?.(c) || cayDv.index.get(c)?.name}` : ''}` : 'Công ty');
  const [gioiHan, setGioiHan] = useState(200);
  const [reset, setReset] = useState(0);
  // Mã chưa thiết lập ĐVT: mở form mặt hàng (thẻ ĐVT) ngay tại bảng, khai xong tải lại ĐVT của mã.
  const [productSku, setProductSku] = useState<string | null>(null);
  const closeProduct = async () => { const sku = productSku; setProductSku(null); if (sku) { const u = await purchaseApi.units([sku]); setUnits((x) => ({ ...x, ...u })); } };
  const [pick, setPick] = useState(false);
  const nccBrands = useSupplierBrands(partnerCode);
  // [2026-11-18 Nguyễn Văn Thủy] dòng giá thuộc hợp đồng mua nào (0163) (đóng góp)
  const hds = useQuery({ queryKey: ['mua-hang', 'contracts', partnerCode ?? ''], enabled: byPartner && !theoHd, staleTime: 60_000, queryFn: () => purchaseApi.contracts(partnerCode) }).data ?? [];
  const [paste, setPaste] = useState(false);
  const [excel, setExcel] = useState(Boolean(moExcel));
  const hist = useMemo(() => (byPartner ? supplierItemsOf(partnerCode!, q.data?.rows ?? [], data.docs) : []), [byPartner, partnerCode, q.data, data.docs]);
  useEffect(() => {
    if (!q.data) return;
    setUnits((u) => ({ ...u, ...q.data.units }));
    const declared: Row[] = q.data.rows.filter((r) => (byPartner ? r.partnerCode === partnerCode : r.partnerCode) && (!theoHd || (r.contractCode ?? '') === contractCode)).map((r) => ({ ...r, key: r.id ?? k() }));
    const fromHist: Row[] = (contractCode ? [] : hist).filter((h) => !h.declared).map((h) => ({ key: k(), partnerCode, sku: h.sku, unit: h.lastUnit ?? h.unit ?? '', price: null, priceIncludesVat: false, warnPct: 2, isActive: true, fromHistory: true, lastText: h.lastDate ? `${dmy(h.lastDate)} · ${h.lastQty?.toLocaleString('vi-VN')} ${h.lastUnit} × ${donGia(h.lastPrice)} (${h.lastIncludesVat ? 'gồm' : 'chưa'} thuế)` : '' }));
    setRows([...declared.map((r) => { const h = hist.find((x) => x.sku === r.sku); return { ...r, lastText: h?.lastDate ? `${dmy(h.lastDate)} · ${h.lastQty?.toLocaleString('vi-VN')} ${h.lastUnit} × ${donGia(h.lastPrice)} (${h.lastIncludesVat ? 'gồm' : 'chưa'} thuế)` : '' }; }), ...fromHist]);
    // Mã đã mua nhưng chưa thiết lập giá: tải ĐVT luôn (bấm "Khai" là chọn được ĐVT, không hiện nhầm "Khai ĐVT").
    const miss = fromHist.map((r) => r.sku).filter((x) => x && !q.data.units[x]);
    if (miss.length) void purchaseApi.units(miss).then((u) => setUnits((x) => ({ ...x, ...u })));
  }, [q.data, hist, partnerCode, reset]);
  const loadUnits = async (skus: string[]) => { const miss = skus.filter((s) => s && !units[s]); if (miss.length) { const u = await purchaseApi.units(miss); setUnits((x) => ({ ...x, ...u })); return { ...units, ...u }; } return units; };
  const set = (key: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p, dirty: true } : r)));
  const addRows = async (list: { sku: string; unit?: string; price?: number | null; priceIncludesVat?: boolean; nccSku?: string; nccName?: string; validFrom?: string; note?: string }[]) => {
    // Hợp đồng có ghi mã: dán / nhập Excel mã ngoài hợp đồng thì bỏ qua, báo lại.
    if (maHd?.length && list.length) {
      const bad = list.filter((x) => !maHd.includes(x.sku));
      if (bad.length) setMsg({ ok: false, text: `Bỏ qua ${bad.length} mã không thuộc hàng hoá của hợp đồng: ${[...new Set(bad.map((x) => x.sku))].slice(0, 10).join(', ')} — thêm ở bước "Hàng hoá theo hợp đồng" hoặc khai ở thẻ "Giao dịch ngoài hợp đồng" của NCC` });
      list = list.filter((x) => maHd.includes(x.sku));
      if (!list.length) return;
    } else
    // Hợp đồng có ghi nhãn: dán / nhập Excel mã khác nhãn thì bỏ qua, báo lại (chọn từ danh mục đã chỉ hiện mã đúng nhãn).
    if (brands?.length && list.length) {
      const info = await purchaseApi.lookupProducts([...new Set(list.map((x) => x.sku))]);
      const ok = new Set(info.filter((i) => brands.includes(i.brandCode ?? '')).map((i) => i.sku));
      const bad = list.filter((x) => !ok.has(x.sku));
      if (bad.length) setMsg({ ok: false, text: `Bỏ qua ${bad.length} mã không thuộc nhãn của hợp đồng: ${[...new Set(bad.map((x) => x.sku))].slice(0, 10).join(', ')}` });
      list = list.filter((x) => ok.has(x.sku));
      if (!list.length) return;
    }
    const u = await loadUnits(list.map((x) => x.sku));
    setRows((rs) => [...list.map((x) => ({ key: k(), partnerCode: byPartner ? partnerCode : null, sku: x.sku, unit: x.unit || defaultUnitFor(u[x.sku] ?? [], [], partnerCode ?? '', x.sku), price: x.price ?? null, priceIncludesVat: x.priceIncludesVat ?? false, warnPct: 2, nccSku: x.nccSku ?? '', nccName: x.nccName ?? '', validFrom: x.validFrom, note: x.note ?? '', isActive: true, dirty: true, ...(theoHd ? { contractCode } : {}), ...(donVi ? { branchCode: donVi } : {}) })), ...rs]);
  };
  const dirty = rows.filter((r) => r.dirty);
  const removeRow = async (r: Row) => {
    if (!r.id) { setRows((rs) => rs.filter((x) => x.key !== r.key)); return; }
    if (!window.confirm(`Xoá VĨNH VIỄN dòng giá ${r.partnerCode || 'giá chung'} · ${r.sku} · ${r.unit}${r.validFrom ? ` (hiệu lực từ ${dmy(r.validFrom)})` : ''}?
Không khôi phục được. Phiếu đã lập không bị ảnh hưởng.`)) return;
    try { await purchaseApi.deleteSupplierProduct(r.id); setRows((rs) => rs.filter((x) => x.key !== r.key)); setMsg({ ok: true, text: `Đã xoá dòng ${r.sku} · ${r.unit}.` }); onChanged?.(); }
    catch (e) { setMsg({ ok: false, text: errorText(e) }); }
  };
  const save = async (list = dirty) => {
    // Trùng: cùng NCC × mã × ĐVT, cùng giá với một dòng khác đang có → thường là khai lặp (mỗi đợt giá chỉ cần một dòng).
    const sig = (x: Row) => `${x.partnerCode ?? ''}|${x.branchCode ?? ''}|${x.sku}|${x.unit.toLowerCase()}|${x.price ?? ''}|${Boolean(x.priceIncludesVat)}`;
    const dup = list.filter((x) => x.price !== null && x.price !== undefined && rows.some((o) => o.key !== x.key && !o.fromHistory && sig(o) === sig(x)));
    if (dup.length && !window.confirm(`Trùng giá đợt trước: ${dup.map((x) => `${x.sku} · ${x.unit} · ${x.price!.toLocaleString('vi-VN')}`).join('; ')} — đã có dòng cùng NCC, cùng mã, cùng ĐVT, cùng giá.
Không cần thêm dòng (chỉ thêm khi đổi giá theo đợt). Vẫn lưu = thêm dòng mới, dòng cũ giữ nguyên?`)) return;
    // Dòng MỚI cùng NCC × mã × ĐVT với một dòng đã lưu mà không ghi "Hiệu lực từ": coi là đợt giá mới từ hôm nay — thêm dòng,
    // không ghi đè dòng cũ (mất ngày hết hiệu lực, ghi chú).
    const key3 = (x: Row) => `${x.partnerCode ?? ''}|${x.branchCode ?? ''}|${x.sku}|${x.unit.toLowerCase()}`;
    const homNay = today(); // ngày theo giờ máy (giờ VN), không theo UTC
    list = list.map((x) => (!x.id && !x.validFrom && rows.some((o) => o.id && key3(o) === key3(x)) ? { ...x, validFrom: homNay } : x));
    // Chồng hiệu lực: cùng NCC × mã × ĐVT, khoảng [Từ, Đến] giao nhau (trống = vô hạn). Được phép, nhưng hỏi lại — trong khoảng chồng,
    // đơn / phiếu lấy dòng có "Hiệu lực từ" muộn hơn (cùng ngày: dòng khai sau).
    const span = (x: Row) => [x.validFrom || '0000-00-00', x.validTo || '9999-12-31'] as const;
    const all = [...rows.filter((o) => !o.fromHistory && o.isActive && !list.some((l) => l.key === o.key)), ...list.filter((x) => x.isActive)];
    const overlap = list.filter((x) => x.isActive).flatMap((x) => all.filter((o) => o.key !== x.key && key3(o) === key3(x) && span(o)[0] <= span(x)[1] && span(x)[0] <= span(o)[1])
      .map((o) => `${x.sku} · ${x.unit}: ${x.validFrom ? dmy(x.validFrom) : 'không ghi Từ'} → ${x.validTo ? dmy(x.validTo) : 'vô hạn'} chồng với dòng ${o.validFrom ? dmy(o.validFrom) : 'không ghi Từ'} → ${o.validTo ? dmy(o.validTo) : 'vô hạn'}${o.price !== null && o.price !== undefined ? ` (${o.price.toLocaleString('vi-VN')})` : ''}`));
    if (overlap.length && !window.confirm(`Hiệu lực giá bị chồng ngày:
${[...new Set(overlap)].slice(0, 8).join('\n')}

Trong khoảng chồng, đơn / phiếu lấy dòng có "Hiệu lực từ" muộn hơn (cùng ngày bắt đầu: dòng khai sau). Vẫn lưu?`)) return;
    // NT-MH-032: dòng chưa có thuế (mã chưa khai thuế ở danh mục, chưa chọn trên dòng) → không lưu
    const thieuThue = list.filter((x) => !thueDong(x) || !loaiCuaDong(x));
    if (thieuThue.length) { setMsg({ ok: false, text: thieuThue.slice(0, 5).map((x) => `Mã ${x.sku} (${x.unit}): ${thueDong(x) ? `thuế suất ${thueDong(x)} không có trong danh mục loại thuế` : 'chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn ở cột Thuế'}`).join('; ') }); return; }
    if (!byPartner && list.some((x) => !x.partnerCode)) { setMsg({ ok: false, text: 'Chọn nhà cung cấp cho mọi dòng (giá chung của sản phẩm khai ở khối "Giá mua tham khảo")' }); return; }
    setBusy(true); setMsg(null);
    try {
      // [2026-11-25 Nguyễn Văn Thủy] giá CHƯA THUẾ là chuẩn ở mọi khai báo / phiếu / báo cáo (đối chiếu, chênh lệch theo một chuẩn); gồm thuế chỉ là quy đổi phụ (đóng góp)
      const r = await purchaseApi.saveSupplierProducts(list.map((x) => ({ id: x.id, partnerCode: x.partnerCode || null, sku: x.sku, unit: x.unit, isDefaultUnit: Boolean(x.isDefaultUnit), nccSku: x.nccSku ?? '', nccName: x.nccName ?? '', price: priceAs(x, false), priceIncludesVat: false, warnPct: x.warnPct, validFrom: x.validFrom || undefined, validTo: x.validTo || undefined, note: x.note ?? '', isActive: x.isActive, contractCode: x.contractCode ?? '', branchCode: x.branchCode ?? '', taxCode: thueDong(x) })));
      setMsg({ ok: true, text: `Đã lưu: thêm ${r.added}, cập nhật ${r.updated} dòng.` });
      await q.refetch(); onChanged?.(); setEdit(false);
    } catch (e) { setMsg({ ok: false, text: errorText(e) }); } finally { setBusy(false); }
  };
  const unitSel = (r: Row) => {
    const us = units[r.sku] ?? [];
    return us.length ? (
      <select className="select input" style={{ width: 110 }} value={us.find((u) => u.unit.toLowerCase() === r.unit.toLowerCase())?.unit ?? ''} onChange={(e) => set(r.key, { unit: e.target.value })}>
        {!us.some((u) => u.unit.toLowerCase() === r.unit.toLowerCase()) && <option value="">— chọn —</option>}
        {us.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (×${u.ratio})` : ''}</option>)}
      </select>
    ) : <span className="mh-warn">{r.unit || 'chưa có ĐVT'} <button type="button" className="btn btn-xs" onClick={() => setProductSku(r.sku)} title="Khai ĐVT và tỉ lệ của mặt hàng ngay tại đây">Khai ĐVT</button></span>;
  };
  // Hiện cả dòng đã ngừng áp (từ trước) để xoá được; dòng ngừng áp hiện mờ.
  const active = rows;
  const skus = [...new Set(active.map((r) => r.sku))];
  const cat = useQuery({ queryKey: ['mua-hang', 'lookup', skus.join(',')], queryFn: () => purchaseApi.lookupProducts(skus), enabled: skus.length > 0 });
  // [2026-12-01 09:02 AM kiennt] NT-MH-032 — thuế của dòng giá (0195) → thuế mặt hàng → TRỐNG (không tự lấy 8%); mức % lấy từ danh mục loại thuế.
  // Chưa có thuế thì không quy đổi (ô kia trống) và không cho Lưu (đóng góp)
  const loaiThue = useLoaiThue();
  const thueDong = (r: Pick<Row, 'sku' | 'taxCode'>) => r.taxCode || cat.data?.find((c) => c.sku === r.sku)?.taxInCode || '';
  const loaiCuaDong = (r: Pick<Row, 'sku' | 'taxCode'>) => loaiThue.find((t) => t.code === thueDong(r));
  const rateOf = (r: Pick<Row, 'sku' | 'taxCode'>) => { const t = loaiCuaDong(r); return t ? Number(t.rate) / 100 : null; };
  const priceAs = (r: Row, inc: boolean) => {
    if (r.price === null || r.price === undefined) return null;
    if (Boolean(r.priceIncludesVat) === inc) return r.price;
    const rate = rateOf(r);
    return rate === null ? null : inc ? roundPrice(r.price * (1 + rate)) : roundPrice(r.price / (1 + rate));
  };
  // Ô giá trống (dòng Thùng tạo sẵn ở MH27, mã đã mua chưa thiết lập giá…): lập đơn tự lấy giá theo thứ tự — dòng ĐVT khác của chính NCC
  // này, rồi giá chung mọi NCC — quy về ĐVT của dòng. Hiện mờ số đó trong ô giá để thấy ngay (giá tham khảo, chưa phải giá đã khai).
  const general = useMemo(() => (byPartner ? (q.data?.rows ?? []).filter((r) => !r.partnerCode && r.isActive) : []), [byPartner, q.data]);
  const derivedAs = (r: Row, inc: boolean) => {
    if (r.price !== null && r.price !== undefined) return null;
    const us = units[r.sku] ?? [];
    const rt = (u: string) => us.find((x) => x.unit.toLowerCase() === u.toLowerCase())?.ratio;
    const ok = (o: Partial<Row>) => o.sku === r.sku && o.isActive && o.price !== null && o.price !== undefined && Boolean(rt(o.unit ?? ''));
    // Như lúc lập đơn: chỉ dòng còn hiệu lực hôm nay; chồng ngày thì "Hiệu lực từ" muộn nhất, rồi dòng khai sau.
    const d0 = today();
    const live = (o: Partial<Row>) => (!o.validFrom || o.validFrom <= d0) && (!o.validTo || o.validTo >= d0);
    const latest = <T extends Partial<Row>>(xs: T[]) => [...xs].sort((a, b) => (b.validFrom ?? '').localeCompare(a.validFrom ?? '') || (Number(b.id) || 0) - (Number(a.id) || 0))[0];
    const own = latest(rows.filter((o) => o.key !== r.key && !o.fromHistory && (o.partnerCode ?? null) === (r.partnerCode ?? null) && ok(o) && live(o) && o.unit.toLowerCase() !== r.unit.toLowerCase()));
    const src = own ?? latest(general.filter((o) => ok(o as Partial<Row>) && live(o as Partial<Row>)));
    const to = rt(r.unit), from = src ? rt(src.unit) : undefined;
    const p = src && to && from ? priceAs(src as Row, inc) : null;
    if (p !== null && src) return { value: roundPrice((p / from!) * to!), label: own ? `từ ${src.unit}` : `giá chung${from === to ? '' : `, từ ${src.unit}`}` };
    // Không có dòng giá nào: lấy đơn giá lần mua gần nhất của NCC này (trên phiếu / đơn), quy về ĐVT của dòng và đúng loại giá cột.
    const h = hist.find((x) => x.sku === r.sku && x.lastPrice);
    const hr = h?.lastUnit ? rt(h.lastUnit) : undefined;
    if (!h || !to || !hr) return null;
    const rate = rateOf(r), lp = Number(h.lastPrice);
    if (rate === null && Boolean(h.lastIncludesVat) !== inc) return null;
    const v = Boolean(h.lastIncludesVat) === inc ? lp : inc ? lp * (1 + rate!) : lp / (1 + rate!);
    return { value: roundPrice((v / hr) * to), label: `lần mua ${dmy(h.lastDate!)}` };
  };
  // Mã chưa thiết lập giá nhưng đã từng mua của NCC này: điền giá lần mua gần nhất (quy về ĐVT của dòng, giữ loại giá của phiếu đó).
  const lastFill = rows.filter((r) => (r.price === null || r.price === undefined) && hist.some((h) => h.sku === r.sku && h.lastPrice));
  const fillLast = () => setRows((rs) => rs.map((r) => {
    const h = hist.find((x) => x.sku === r.sku);
    if ((r.price !== null && r.price !== undefined) || !h?.lastPrice) return r;
    const us = units[r.sku] ?? [];
    const price = us.length ? roundPrice((h.lastPrice / (ratioOf(us, h.lastUnit) || 1)) * (ratioOf(us, r.unit) || 1)) : h.lastPrice;
    return { ...r, price, priceIncludesVat: Boolean(h.lastIncludesVat), fromHistory: false, dirty: true };
  }));
  // Hợp đồng có ghi mã: điền một lần mọi mã đã khai ở bước "Hàng hoá" mà bảng giá chưa có dòng.
  const thieuMa = theoHd && maHd?.length ? maHd.filter((s) => !active.some((r) => r.sku === s)) : [];
  const dienMaHd = () => { setEdit(true); void addRows(thieuMa.map((s) => ({ sku: s }))); };
  // [2026-11-30 03:00 AM Nguyễn Văn Thủy] GĐ14 tài liệu 31 §2.1: hợp đồng lớn — lọc Nhãn, Đợt giá (mặc định chỉ đợt đang áp dụng), vẽ 200 dòng / lần (đóng góp)
  const catMap = new Map((cat.data ?? []).map((c) => [c.sku, c]));
  const hn = today();
  const khoaDot = (r: Row) => `${r.partnerCode ?? ''}|${r.branchCode ?? ''}|${r.sku}|${r.unit}`;
  const nhieuDot = new Set<string>();
  const hienHanh = new Set<string>();
  {
    const dem = new Map<string, number>();
    const tot = new Map<string, Row>();
    for (const r of active) {
      if (!r.id || r.fromHistory) continue;
      const k = khoaDot(r);
      dem.set(k, (dem.get(k) ?? 0) + 1);
      if ((r.validFrom ?? '') > hn || (r.validTo && r.validTo < hn) || !r.isActive) continue;
      const b = tot.get(k);
      if (!b || (r.validFrom ?? '') > (b.validFrom ?? '')) tot.set(k, r);
    }
    for (const [k, n] of dem) if (n > 1) nhieuDot.add(k);
    for (const r of tot.values()) hienHanh.add(r.key);
  }
  const nhanCo = [...new Set(active.map((r) => catMap.get(r.sku)?.brandCode ?? '').filter(Boolean))].sort();
  const visible = active.filter((r) => (dot === 'tat' || !r.id || r.dirty || r.fromHistory || hienHanh.has(r.key) || !nhieuDot.has(khoaDot(r)))
    && (!nhan || catMap.get(r.sku)?.brandCode === nhan) && (locDv === 'tat' || (locDv === 'cua' ? (r.branchCode ?? '') === (donVi ?? '') : !r.branchCode))).filter((r) => !find || `${r.sku} ${r.nccSku ?? ''} ${r.nccName ?? ''} ${r.partnerCode ?? ''} ${cat.data?.find((c) => c.sku === r.sku)?.name ?? ''}`.toLowerCase().includes(find.toLowerCase()));
  return (
    <div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        {active.length > 0 && <input className="input" style={{ width: 200 }} placeholder="Tìm mã / tên / mã NCC" value={find} onChange={(e) => { setFind(e.target.value); setGioiHan(200); }} />}
        {nhanCo.length > 1 && <select className="select input" style={{ width: 160 }} value={nhan} title="Lọc theo nhãn hàng" onChange={(e) => { setNhan(e.target.value); setGioiHan(200); }}><option value="">Mọi nhãn</option>{nhanCo.map((b) => <option key={b} value={b}>{b}</option>)}</select>}
        {nhieuDot.size > 0 && <select className="select input" style={{ width: 190 }} value={dot} title="Mã có nhiều đợt giá: mặc định chỉ hiện đợt đang áp dụng hôm nay" onChange={(e) => setDot(e.target.value as 'hien' | 'tat')}><option value="hien">Đợt giá đang áp dụng</option><option value="tat">Tất cả đợt giá</option></select>}
        {theoHd && donVi !== undefined && active.some((r) => (r.branchCode ?? '') !== (active[0]?.branchCode ?? '')) && <select className="select input" style={{ width: 200 }} value={locDv} title="Lọc theo đơn vị đã khai giá" onChange={(e) => setLocDv(e.target.value as 'tat' | 'cua' | 'cty')}><option value="tat">Giá mọi đơn vị khai</option><option value="cua">Chỉ giá {donVi ? `của ${donVi}` : 'Công ty'}</option>{donVi && <option value="cty">Chỉ giá Công ty</option>}</select>}
        {active.length > 0 && <span className="muted" style={{ fontSize: 12 }}>{visible.length.toLocaleString('vi-VN')} / {active.length.toLocaleString('vi-VN')} dòng</span>}
        {thieuMa.length > 0 && <button className="btn btn-sm btn-primary" title="Thêm vào bảng mọi mã đã khai ở bước Hàng hoá theo hợp đồng mà chưa có dòng giá — gõ giá rồi Lưu" onClick={dienMaHd}><Plus size={13} /> Điền {thieuMa.length} mã của hợp đồng</button>}
        {!edit ? <button className="btn btn-sm btn-primary" onClick={() => setEdit(true)}><Pencil size={13} /> Sửa bảng</button> : byPartner ? <>
          <button className="btn btn-sm btn-primary" onClick={() => setPick(true)}><Plus size={13} /> Thêm mã từ danh mục…</button>
          <button className="btn btn-sm" onClick={() => setPaste(true)}>Dán nhiều mã…</button>
          <button className="btn btn-sm" onClick={() => setExcel(true)}><FileUp size={13} /> Nhập Excel…</button>
          {lastFill.length > 0 && <button className="btn btn-sm" title="Mã chưa thiết lập giá: lấy đơn giá lần mua gần nhất của NCC này (sửa lại được trước khi Lưu)" onClick={fillLast}>Điền giá lần mua gần nhất ({lastFill.length} mã)</button>}
          {rows.some((r) => r.fromHistory) && <button className="btn btn-sm" title="Các mã đã từng mua của NCC nhưng chưa thiết lập giá (dòng mờ): đưa hết vào bảng để gõ giá" onClick={() => setRows((rs) => rs.map((r) => (r.fromHistory ? { ...r, fromHistory: false, dirty: true } : r)))}>Khai giá {rows.filter((r) => r.fromHistory).length} mã đã mua</button>}
        </> : <button className="btn btn-sm" onClick={() => setRows((rs) => [{ key: k(), partnerCode: null, sku: sku!, unit: defaultUnitFor(units[sku!] ?? [], [], '', sku!), price: null, priceIncludesVat: false, warnPct: 2, isActive: true, dirty: true }, ...rs])}><Plus size={13} /> Thêm nhà cung cấp</button>}
        {edit && <button className="btn btn-sm btn-primary" disabled={busy || !dirty.length} title={busy ? t("bang:busy") : !dirty.length ? t("bang:khoa.no_changes_save") : undefined} onClick={() => void save()}>Lưu thay đổi ({dirty.length})</button>}
        {edit && <button className="btn btn-sm" onClick={() => { setEdit(false); setMsg(null); setReset((x) => x + 1); }}>Huỷ sửa</button>}
        <span className="hoi-dau" style={{ cursor: 'help', fontSize: 12 }} title={`ĐVT chọn trong ĐVT của mặt hàng (×tỉ lệ về ĐVT nhỏ nhất). ${byPartner ? 'Lập đơn / phiếu với NCC này dùng đúng ĐVT ghi trên dòng (NCC bán theo Thùng thì khai dòng ĐVT Thùng). Mã chưa thiết lập ở đây thì dùng "Mua mặc định" của mặt hàng.' : 'Giá riêng từng NCC — NCC chưa thiết lập giá thì phiếu nhập so với giá mua riêng của sản phẩm.'}`}>ⓘ Cách dùng</span>
      </div>
      {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-bad'}`} style={{ marginBottom: 8 }}>{msg.text}</div>}
      <fieldset disabled={!edit} className={edit ? '' : 'view-plain'} title={edit ? undefined : 'Bấm đúp hoặc nút "Sửa bảng" để sửa'} onDoubleClick={() => !edit && setEdit(true)} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}><div className="scroll-box" style={{ maxHeight: 480 }}>
        <BangDong className="bang-gia-mua" rongToiThieu={1050} rows={visible.slice(0, gioiHan)} rowKey={(r) => r.key}
          rowClass={(r) => (r.dirty ? 'mh-row-pick' : r.fromHistory || !r.isActive || dvKhac(r) ? 'off' : undefined)}
          trong={q.isLoading ? t('bang:gia_mua.loading') : byPartner ? t('bang:gia_mua.empty_partner') : t('bang:gia_mua.empty_item', { name: skuName ?? t('bang:gia_mua.this_item') })}
          dongThem={visible.length > gioiHan ? <tr><td colSpan={19}><button type="button" className="btn btn-sm" onClick={() => setGioiHan((n) => n + 500)}>{t('bang:gia_mua.show_more', { n: (visible.length - gioiHan).toLocaleString('vi-VN') })}</button> <span className="muted" style={{ fontSize: 12 }}>{t('bang:gia_mua.or_filter')}</span></td></tr> : undefined}
          cot={[
            { key: 'stt', ten: t('ketoan:field.index'), o: (_r, i) => i + 1 },
            { key: 'sku', ten: t('bang:gia_mua.sku'), an: !byPartner, o: (r) => <span className="mono">{r.sku}</span> },
            { key: 'ten', ten: t('bang:gia_mua.item_name'), an: !byPartner, rong: 200, o: (r) => cat.data?.find((c) => c.sku === r.sku)?.name ?? '' },
            { key: 'ncc', ten: t('bang:gia_mua.supplier'), an: byPartner, rong: 220, o: (r) => (r.id ? (r.partnerCode ? <NccInfo code={r.partnerCode} /> : <b>{t('bang:gia_mua.all_suppliers')}</b>) : <PartnerPicker kind="supplier" value={r.partnerCode ?? ''} onChange={(c) => set(r.key, { partnerCode: c || null })} placeholder={t('bang:gia_mua.pick_supplier')} />) },
            { key: 'dvt', ten: t('bang:gia_mua.unit'), o: (r) => (r.fromHistory ? r.unit : unitSel(r)) },
            { key: 'nccSku', ten: t('bang:gia_mua.ncc_sku'), o: (r) => <input className="input mono" style={{ width: 110 }} value={r.nccSku ?? ''} disabled={r.fromHistory} title={r.fromHistory ? t('bang:khoa.from_history') : undefined} onChange={(e) => set(r.key, { nccSku: e.target.value })} /> },
            { key: 'nccName', ten: t('bang:gia_mua.ncc_name'), title: 'Tên NCC ghi trên báo giá / hoá đơn — dùng nhận diện hoá đơn đầu vào', o: (r) => <input className="input" style={{ width: 180 }} value={r.nccName ?? ''} placeholder="tên theo NCC" disabled={r.fromHistory} title={r.fromHistory ? t('bang:khoa.from_history') : undefined} onChange={(e) => set(r.key, { nccName: e.target.value })} /> },
            { key: 'thue', ten: t('bang:gia_mua.tax'), title: 'Thuế suất GTGT của dòng giá: mặc định theo mặt hàng (Danh mục mặt hàng), đổi được; mặt hàng chưa khai thuế thì phải chọn', o: (r) => (edit && !r.fromHistory && !dvKhac(r) ? <ChonThue value={thueDong(r) || null} trong={!thueDong(r)} style={{ width: 120, ...(thueDong(r) ? {} : { borderColor: 'var(--bad, #c0392b)' }) }} onChange={(c) => set(r.key, { taxCode: c })} title={thueDong(r) ? (r.taxCode ? 'Thuế của dòng giá — đổi được' : 'Theo thuế của mặt hàng — đổi được') : 'Mặt hàng chưa khai thuế: chọn thuế suất cho dòng giá này'} />
              : <span style={{ fontSize: 12 }} className={thueDong(r) ? 'muted' : 'mh-warn'}>{loaiCuaDong(r) ? nhanLoai(loaiCuaDong(r)!) : thueDong(r) || (cat.data ? 'Chưa chọn' : '')}</span>) },
            ...[false, true].map((inc) => ({ key: inc ? 'giaGom' : 'giaChua', ten: inc ? t('bang:gia_mua.price_inc') : t('bang:gia_mua.price_ex'), so: true,
              title: inc ? 'Quy đổi phụ: giá chưa thuế × (1 + thuế suất). Gõ vào đây thì phần mềm quy ra giá chưa thuế để lưu — giá lưu luôn là chưa thuế' : 'Giá mua theo ĐVT của dòng, chưa thuế GTGT',
              o: (r: Row) => { const v = priceAs(r, inc); const d = derivedAs(r, inc); return (<>
                <NumInput style={{ width: 110, fontWeight: r.price !== null && r.price !== undefined && Boolean(r.priceIncludesVat) === inc ? 600 : undefined }}
                  title={r.price !== null && r.price !== undefined && Boolean(r.priceIncludesVat) !== inc ? (loaiCuaDong(r) ? `Tự quy đổi từ giá ${inc ? 'chưa' : 'gồm'} thuế (thuế ${nhanLoai(loaiCuaDong(r)!)})` : 'Chưa có thuế suất — chọn ở cột Thuế để quy đổi') : d ? `Chưa khai giá theo ${r.unit} cho NCC này: lập đơn tự lấy ≈ ${donGia(d.value)} (${d.label}). NCC báo giá riêng thì gõ thẳng vào đây` : undefined}
                  value={v} blankZero={false} placeholder="chưa thiết lập" disabled={r.fromHistory} onChange={(n) => set(r.key, { price: n, priceIncludesVat: inc })} />
                {v === null && d && <div className="muted" style={{ fontSize: 11, marginTop: 2, whiteSpace: 'nowrap' }} title={`Giá tham khảo — lập đơn tự lấy số này (${d.label}). Chưa phải giá đã khai cho NCC`}>≈ {donGia(d.value)} <i>({d.label})</i></div>}</>); } })),
            { key: 'tu', ten: t('bang:gia_mua.valid_from'), o: (r) => <NgayInput className="input" style={{ width: 128 }} value={r.validFrom ?? ''} disabled={r.fromHistory} title={r.fromHistory ? t('bang:khoa.from_history') : undefined} onChange={(e) => set(r.key, { validFrom: e.target.value || undefined })} /> },
            { key: 'den', ten: t('bang:gia_mua.valid_to'), o: (r) => <NgayInput className="input" style={{ width: 128 }} value={r.validTo ?? ''} disabled={r.fromHistory} title={r.fromHistory ? t('bang:khoa.from_history') : undefined} onChange={(e) => set(r.key, { validTo: e.target.value || undefined })} /> },
            { key: 'dv', ten: t('bang:gia_mua.branch'), an: !(theoHd && donVi !== undefined), title: 'Đơn vị đã khai dòng giá. Công ty = áp mọi đơn vị; giá đơn vị được ưu tiên khi đơn vị đó (hoặc đơn vị cấp dưới) lập phiếu', o: (r) => (!edit || r.fromHistory ? <span style={{ fontSize: 12 }}>{dvKhac(r) ? <span className="muted">{tenKhai(r.branchCode)}</span> : <b>{tenKhai(r.branchCode)}</b>}</span>
              : <select className="select input" style={{ width: 230 }} value={r.branchCode ?? ''} title="Đơn vị khai dòng giá: Công ty = áp mọi đơn vị; chọn chi nhánh = giá riêng của chi nhánh (chi nhánh thấy và dùng ngay ở màn của mình)" onChange={(e) => set(r.key, { branchCode: e.target.value || undefined })}>
                <option value="">Công ty (áp mọi đơn vị)</option>
                {cayDv.list.filter((u) => u.parentCode && (u.isActive || u.code === r.branchCode) && (!gomDv || gomDv.has(u.code) || chaGomDv.has(u.code) || u.code === r.branchCode)).map((u) => <option key={u.code} value={u.code} disabled={Boolean(gomDv) && !gomDv!.has(u.code) && u.code !== r.branchCode} title={gomDv && !gomDv.has(u.code) && u.code !== r.branchCode ? 'Ngoài phạm vi áp dụng của hợp đồng — chọn đơn vị con trong phạm vi, hoặc mở rộng Phạm vi áp dụng' : undefined}>{'  '.repeat(Math.max(0, u.depth - 1))}{u.code} — {u.name}</option>)}
              </select>) },
            { key: 'hd', ten: t('bang:gia_mua.contract'), an: !(byPartner && !theoHd), title: 'Giá ghi trong hợp đồng mua nào (đơn theo hợp đồng lấy giá này trước). Trống = giá chung của NCC', o: (r) => <select className="select input" style={{ width: 150 }} value={r.contractCode ?? ''} disabled={r.fromHistory} title={r.fromHistory ? t('bang:khoa.from_history') : undefined} onChange={(e) => set(r.key, { contractCode: e.target.value })}><option value="">—</option>{hds.filter((c) => c.status !== 'liquidated' || c.code === r.contractCode).map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}{r.contractCode && !hds.some((c) => c.code === r.contractCode) && <option value={r.contractCode}>{r.contractCode}</option>}</select> },
            { key: 'lanMua', ten: t('bang:gia_mua.last_buy'), an: !byPartner, o: (r) => <span style={{ fontSize: 11.5 }}>{r.lastText || <span className="muted">chưa mua</span>}</span> },
            { key: 'note', ten: t('ketoan:field.notes'), title: 'Ghi chú mặt hàng của NCC — tự điền vào ghi chú dòng khi lập đơn đặt', o: (r) => <input className="input" style={{ width: 160 }} value={r.note ?? ''} placeholder="vd giao thứ 3" disabled={r.fromHistory} title={r.fromHistory ? t('bang:khoa.from_history') : undefined} onChange={(e) => set(r.key, { note: e.target.value })} /> },
            { key: 'tao', ten: t('bang:gia_mua.created'), title: 'Người tạo dòng giá · thời gian tạo', o: (r) => <span style={{ fontSize: 11 }}>{r.createdBy ? `${r.createdBy} · ${new Date(r.createdAt!).toLocaleString('vi-VN', { hour12: false })}` : ''}</span> },
            { key: 'sua', ten: t('bang:gia_mua.updated'), o: (r) => <span style={{ fontSize: 11 }}>{r.updatedBy ? `${r.updatedBy} · ${new Date(r.updatedAt!).toLocaleString('vi-VN', { hour12: false })}` : r.dirty ? <span className="mh-warn">chưa lưu</span> : ''}</span> },
            { key: 'cn', ten: '', o: (r) => (!edit ? (r.isActive ? null : <span className="muted" style={{ fontSize: 11 }}>ngừng áp</span>) : r.fromHistory ? <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}><span className="muted" style={{ fontSize: 11 }}>đã mua, chưa thiết lập giá</span><button className="btn btn-xs btn-primary" title="Mã này NCC đã bán (có phiếu) nhưng chưa có dòng giá: bấm để mở ô giá, gõ giá rồi Lưu" onClick={() => set(r.key, { fromHistory: false })}>Khai giá</button></span> : <span style={{ display: 'inline-flex', gap: 4 }}>{theoHd && <button className="btn btn-xs" title="Thêm một dòng giá nữa cho mã này (đợt giá mới, ĐVT khác hoặc đơn vị khai khác) — nhập hiệu lực từ / đến" onClick={() => setRows((rs) => { const i = rs.findIndex((x) => x.key === r.key); const moi: Row = { key: k(), partnerCode: r.partnerCode, sku: r.sku, unit: r.unit, price: null, priceIncludesVat: false, warnPct: r.warnPct, nccSku: r.nccSku, nccName: r.nccName, validFrom: today(), note: '', isActive: true, dirty: true, contractCode: r.contractCode, ...(r.branchCode ? { branchCode: r.branchCode } : {}) }; return [...rs.slice(0, i + 1), moi, ...rs.slice(i + 1)]; })}>+ Dòng giá</button>}{r.id ? null : <button className="btn btn-xs" title="Bỏ dòng chưa lưu này" onClick={() => void removeRow(r)}>Bỏ</button>}</span>) },
          ]} />
      </div></fieldset>
      {productSku && <ProductEditor sku={productSku} startTab="units" startEditing onClose={() => void closeProduct()} />}
      {paste && <DanMa onClose={() => setPaste(false)} onAdd={(list) => { setPaste(false); void addRows(list); }} />}
      {pick && <ChonMatHang brands={brands} skus={maHd} title="Thêm mã NCC bán — bấm vào dòng để thêm" prefer={nccBrands} repeat existing={new Map(active.map((r) => [r.sku, 'đã có · chọn để thêm dòng (đợt giá / ĐVT khác)']))}
        onPick={(p) => void addRows([{ sku: p.sku }])} onPickAll={(ps) => void addRows(ps.map((p) => ({ sku: p.sku })))} onClose={() => setPick(false)} />}
      {excel && <NhapExcel gomThue={gomThue} partnerName={names.partnerName(partnerCode ?? '')} onClose={() => setExcel(false)} onAdd={(list) => { setExcel(false); void addRows(list); }} />}
    </div>
  );
}

/** Xem trước: mã có trong danh mục, ĐVT có ở mặt hàng. */
function usePreview(list: { sku: string; unit?: string }[]) {
  const q = useQuery({ queryKey: ['mua-hang', 'units', list.map((r) => r.sku).join(',')], queryFn: () => purchaseApi.units(list.map((r) => r.sku)), enabled: list.length > 0 });
  const check = (r: { sku: string; unit?: string }) => { const us = q.data?.[r.sku]; return !q.data ? '…' : !us?.length ? 'mã chưa có trong danh mục hàng' : r.unit && !us.some((u) => u.unit.toLowerCase() === r.unit!.toLowerCase()) ? `ĐVT "${r.unit}" không có (có: ${us.map((u) => u.unit).join(', ')})` : ''; };
  return { ready: Boolean(q.data), check, ok: list.filter((r, i) => q.data && !check(r) && list.findIndex((x) => x.sku === r.sku && (x.unit ?? '') === (r.unit ?? '')) === i) };
}
function PreviewTable({ list, check }: { list: { sku: string; unit?: string; price?: number | null; row?: number }[]; check: (r: { sku: string; unit?: string }) => string }) {
  const { t } = useT(); // [2026-12-21 10:41 AM Võ Hoàng] PHASE-047 — đợt I: tiêu đề / lý do khoá qua t() (đóng góp)
  return (
    <div className="full" style={{ maxHeight: 320, overflow: 'auto' }}>
      <BangDong rows={list} rowKey={(_r, i) => String(i)} rowClass={(r) => { const c = check(r); return c && c !== '…' ? 'mh-row-bad' : undefined; }}
        cot={[
          { key: 'dong', ten: t('ketoan:field.line'), o: (r, i) => r.row ?? i + 1 },
          { key: 'sku', ten: t('bang:gia_mua.sku'), o: (r) => <span className="mono">{r.sku}</span> },
          { key: 'dvt', ten: t('bang:gia_mua.unit'), o: (r) => r.unit || <span className="muted">mua mặc định</span> },
          { key: 'gia', ten: t('bang:gia_mua.price'), so: true, o: (r) => (r.price ? donGia(r.price) : '') },
          { key: 'kiem', ten: t('ketoan:action.check'), o: (r) => { const c = check(r); return c ? <span className="mh-bad">{c}</span> : '✓'; } },
        ]} />
    </div>
  );
}
function DanMa({ onClose, onAdd }: { onClose: () => void; onAdd: (l: { sku: string }[]) => void }) {
  const { t } = useT(); // [2026-12-21 10:41 AM Võ Hoàng] PHASE-047 — đợt I: tiêu đề / lý do khoá qua t() (đóng góp)
  const [text, setText] = useState('');
  const list = text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).map((sku) => ({ sku }));
  const p = usePreview(list);
  return (
    <Modal wide title="Thêm nhiều mã vào mặt hàng của NCC" onClose={onClose} footer={<><button className="btn btn-primary" disabled={!p.ok.length} title={p.ok.length ? undefined : t("bang:khoa.no_valid_rows")} onClick={() => onAdd(p.ok)}>Thêm {p.ok.length} mã hợp lệ vào bảng</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <div className="full"><textarea className="input" rows={5} style={{ width: '100%' }} placeholder="Dán danh sách mã — mỗi dòng một mã, hoặc cách nhau bằng dấu phẩy / khoảng trắng (copy cột mã từ Excel được)" value={text} onChange={(e) => setText(e.target.value)} /></div>
      {list.length > 0 && <><div className="full muted" style={{ fontSize: 12, margin: '6px 0' }}>Xem trước {list.length} mã — ĐVT lấy ĐVT mua mặc định của mặt hàng, sửa trên bảng rồi Lưu.</div><PreviewTable list={list} check={p.check} /></>}
    </Modal>
  );
}
function NhapExcel({ partnerName, onClose, onAdd, gomThue }: { gomThue?: boolean; partnerName: string; onClose: () => void; onAdd: (l: { sku: string; unit?: string; price?: number | null; priceIncludesVat?: boolean; nccSku?: string; nccName?: string; validFrom?: string; note?: string }[]) => void }) {
  const { t } = useT(); // [2026-12-21 10:41 AM Võ Hoàng] PHASE-047 — đợt I: tiêu đề / lý do khoá qua t() (đóng góp)
  const [list, setList] = useState<{ sku: string; unit?: string; price?: number | null; priceIncludesVat?: boolean; nccSku?: string; nccName?: string; validFrom?: string; note?: string; row: number }[]>([]);
  const [file, setFile] = useState('');
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const p = usePreview(list);
  const pick = async (f: File) => {
    setErr(''); setFile(f.name);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      for (const name of wb.SheetNames) {
        const t = readTable(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name]!, { header: 1, raw: true, defval: '' }), SPEC, 'sku');
        if (t.rows.length) { setList(t.rows.map((r) => ({ row: r.row, sku: r.sku, unit: r.unit || undefined, price: r.price === '' ? null : Number(String(r.price).replace(/\./g, '').replace(',', '.')) || null, priceIncludesVat: String(r.vat ?? '').trim() ? /^(c|co|có|x|1|true)/i.test(r.vat) : Boolean(gomThue), nccSku: r.nccSku || undefined, nccName: r.nccName || undefined, validFrom: isoOf(r.from), note: r.note || undefined }))); return; }
      }
      throw new Error('Không thấy bảng có cột "Mã hàng"');
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setList([]); }
  };
  return (
    <Modal wide title={`Nhập mặt hàng & giá mua của NCC ${partnerName} từ Excel`} onClose={onClose} footer={<><button className="btn btn-primary" disabled={!p.ok.length} title={p.ok.length ? undefined : t("bang:khoa.no_valid_rows")} onClick={() => onAdd(p.ok)}>Đưa {p.ok.length} dòng hợp lệ vào bảng</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <div className="full"><ExcelGuide columns={COLS} file="mau-mat-hang-gia-mua-ncc.xlsx" defaultOpen={!list.length} /></div>
      <div className="full mh-drop" style={{ marginTop: 8 }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void pick(f); }}>
        <FileUp size={18} /> <span>{file ? `Tệp: ${file}` : 'Kéo thả tệp Excel vào đây hoặc'}</span>
        <button type="button" className="btn btn-sm" onClick={() => input.current?.click()}>Chọn tệp…</button>
        <input ref={input} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); }} />
      </div>
      {err && <div className="alert alert-bad full" style={{ marginTop: 6 }}>{err}</div>}
      {list.length > 0 && <><div className="full muted" style={{ fontSize: 12, margin: '6px 0' }}>Xem trước {list.length} dòng — dòng đỏ bỏ qua. Bấm đưa vào bảng, kiểm lại rồi "Lưu thay đổi".</div><PreviewTable list={list} check={p.check} /></>}
    </Modal>
  );
}
