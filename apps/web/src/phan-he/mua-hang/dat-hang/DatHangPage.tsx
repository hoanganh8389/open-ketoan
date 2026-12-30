/**
 * PHÂN TÍCH ĐẶT HÀNG (MH02) — theo công thức của chi nhánh (MH18): mỗi mã một dòng, nhóm theo NHÃN + NCC
 * (dòng tiêu đề kiểu "Nutricare │ NC100625 – Công ty …"), các cột tồn tô màu như bảng phân tích quen dùng:
 *   SL cần nhập (cam) · BH tháng liền kề (tham khảo) · Doanh số N ngày · Tồn max kho · Tồn kho (vàng) · Hàng đi đường ·
 *   SL mua chưa nhập kho (xanh: đơn đặt đang mở của MỌI NCC, trừ để không đặt trùng) · Tồn max shop · Tồn shop.
 * Lọc nhanh mã cần nhập / đang dư; bấm SL cần nhập xem "vì sao ra số này". Chọn dòng → Lập đơn đặt: mỗi NCC một đơn nháp,
 * SL gợi ý làm tròn theo thùng (chọn lại xuống / lên), mang ghi chú mặt hàng NCC, quy cách, số liệu tồn để in đơn.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShoppingCart } from 'lucide-react';
import type { PDoc, PLine } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { errorText } from '@/lib/api';
import { purchaseApi, today, useMuaHang, useNames, type SupplierRow } from '../du-lieu';
import { PhieuMuaForm, type GiuPhieuMua } from '../chung-tu/PhieuMuaForm';
import { restoreDock, useMoLaiHopThoai } from '@/layout/WindowDock';
import { useLocation } from 'react-router-dom';
import { factsText, fold, num, qtyFmt, stockApi, stockSnapshot, useHierarchy, type AnalysisRow } from '../ton-max/api';
import { ChuaPhanCap, useMotChiNhanh } from '../ton-max/chung';
// [2026-11-26 kiennt] NT-MH-022 — bảng tham số + thanh lọc chuẩn (Chi nhánh · Nhóm hàng) như MH11 / MH17 (đóng góp)
// [2026-12-15 01:35 AM Võ Hoàng] PHASE-047 S047-32 — bố cục chung như MH11: một thẻ, thanh ThanhDanhSach (Chi nhánh · Hiện · Tìm | Lập đơn đặt · Công thức · Xuất Excel · Bộ lọc Nhóm hàng · Cột), bảng gọn; bỏ FilterLayout + dải nút riêng (đóng góp)
import { ThanhDanhSach, useBoLoc, useNutBang } from '@/components/khung';
import { ChonNhomHang, useLocNhomHang } from '@/components/CayNhomHang';
import { roundPrice, num as soTheoNgonNgu } from '@/lib/format';
import '../mua-hang.css';

type Row = AnalysisRow & { _group?: string; _key: string };
type Quick = '' | 'need' | 'over' | 'pending' | 'nopartner';

export function DatHangPage() {
  const qc = useQueryClient();
  const names = useNames();
  const h = useHierarchy();
  // [2026-11-26 kiennt] NT-MH-022 — ô Chi nhánh chung, MỘT chi nhánh một lúc (cả chi nhánh); bỏ xem gộp nhiều chi nhánh (đóng góp)
  const cn = useMotChiNhanh({ caNhom: true });
  const parent = cn.parent;
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('ncc') ?? '');
  const [quick, setQuick] = useState<Quick>('need');
  // [2026-11-26 kiennt] NT-MH-025 — mỗi NCC một tab (như các sheet Bỉm Dokma / Bỉm Huggies… của file Excel công thức đặt hàng); '' = tất cả, '~' = chưa rõ NCC (đóng góp)
  const [ncc, setNcc] = useState('');
  // [2026-11-03 04:30 PM Nguyễn Văn Thủy] NHOM — lọc theo nhóm hàng (tích nhóm cha = cả nhánh con)
  const [nhom, setNhom] = useState('');
  const ln = useLocNhomHang(nhom);
  // [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: Hiện · Tìm vào ngăn Bộ lọc cùng Nhóm hàng (đóng góp)
  const bl = useBoLoc({ nhom, quick, search }, (v) => { setNhom(v.nhom); setQuick(v.quick); setSearch(v.search); }, { nhom: '', quick: 'need' as Quick, search: '' });
  const navigate = useNavigate();
  const nb = useNutBang();
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [buy, setBuy] = useState<Record<string, number>>({});
  // Đổi chi nhánh thì bỏ các mã đã chọn / SL đã sửa (như trước khi chọn chi nhánh khác).
  useEffect(() => { setSel({}); setBuy({}); }, [parent]);
  const [why, setWhy] = useState<AnalysisRow | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: React.ReactNode } | null>(null);
  // Lập đơn xong mở xem trước ngay tại chỗ (form đơn đặt: sửa, duyệt, xem mẫu gửi NCC) — không phải sang MH11.
  const mh = useMuaHang();
  // [2026-11-27 kiennt] NT-MH-028 — mở được NHIỀU đơn đặt cùng lúc: lập nhiều NCC thì mỗi đơn một hộp thoại, mỗi hộp một ô ở thanh
  // dưới đáy (WindowDock); đơn đầu hiện ra, các đơn khác thu nhỏ sẵn — bấm ô để chuyển qua lại (đóng góp)
  type MoDon = { doc: PDoc; khoiPhuc?: { dirty: boolean; viewing: boolean } };
  const [openDocs, setOpenDocs] = useState<MoDon[]>([]);
  /** Thêm đơn vào danh sách đang mở; đơn đã mở rồi thì chỉ đưa lên. Hộp thoại dựng SAU cùng hiện ra, các hộp khác tự thu nhỏ. */
  const moDon = (docs: MoDon[]) => setOpenDocs((cur) => {
    const moi = docs.filter((d, i) => !cur.some((c) => c.doc.id === d.doc.id) && docs.findIndex((x) => x.doc.id === d.doc.id) === i);
    docs.filter((d) => cur.some((c) => c.doc.id === d.doc.id)).forEach((d) => restoreDock(`mh:${d.doc.id}`));
    return [...cur, ...moi];
  });
  // [2026-11-26 06:10 PM Nguyễn Văn Thủy] DOCK — tải lại trang: mở lại đơn đặt đang dở (đóng góp)
  const loc = useLocation();
  useMoLaiHopThoai('mh', loc.pathname, (list) => {
    // Tải lại trang: mở lại MỌI đơn đặt đang dở (mỗi đơn tự nhớ đang thu nhỏ hay không).
    const ds = list.map((x) => x.draft as GiuPhieuMua | null).filter((g): g is GiuPhieuMua => Boolean(g?.v?.id));
    if (ds.length) moDon(ds.map((g) => ({ doc: g.v, khoiPhuc: { dirty: g.dirty, viewing: g.viewing } })));
  });
  const openById = async (id: string) => { const r = await mh.refetch(); const d = r.data?.docs.find((x) => x.id === id); if (d) moDon([{ doc: d }]); };
  /** Mở mọi đơn vừa lập: dựng theo thứ tự ngược để đơn ĐẦU TIÊN dựng sau cùng → hiện ra, các đơn khác nằm ở thanh dưới. */
  const openMany = async (ids: string[]) => {
    const r = await mh.refetch();
    const ds: PDoc[] = [];
    for (const id of ids) { const d = r.data?.docs.find((x) => x.id === id); if (d) ds.push(d); }
    moDon(ds.reverse().map((doc) => ({ doc })));
  };
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['ton-max', 'analysis', parent], enabled: Boolean(parent), queryFn: () => stockApi.analysis(parent) });
  const data = q.data?.rows ?? [];
  const banDays = q.data?.formula.terms.find((t) => t.key === 'banShop')?.days ?? 7;
  const coverDays = q.data?.formula.coverDays ?? 7;
  // Công nợ, hạn mức, điều khoản của từng NCC — hiện ở dòng tiêu đề nhóm để xem trước khi lập đơn (đang vướng nợ / hạn mức thì biết ngay).
  const sup = useQuery({ queryKey: ['mua-hang', 'suppliers', 'active'], queryFn: () => purchaseApi.suppliers('active') });
  const supOf = useMemo(() => new Map((sup.data ?? []).map((x) => [x.code, x])), [sup.data]);
  /** Bán bình quân 1 ngày (mọi shop) và số ngày đủ bán = (tồn kho + tồn shop + đang đi đường xuống shop) ÷ bán / ngày. */
  const perDay = (r: AnalysisRow) => (banDays > 0 ? r.banShop / banDays : 0);
  const coverOf = (r: AnalysisRow) => { const d = perDay(r); return d > 0 ? (r.tonKho + r.tonShop + r.diDuongShop) / d : null; };
  const nccKey = (r: AnalysisRow) => r.partnerCode || '~';
  const base = useMemo(() => {
    const f = fold(search.trim());
    const list = ln.loc(data).filter((r) => (!f || fold(`${r.sku} ${r.name} ${r.barcode} ${r.partnerCode} ${r.partnerName} ${r.brandName} ${r.nccSku} ${(r.members ?? []).map((m) => `${m.sku} ${m.name}`).join(' ')}`).includes(f))
      // [2026-11-03 02:10 PM Nguyễn Văn Thủy] SDTC — đang gõ tìm thì tìm trên MỌI mã (kể cả mã đủ hàng, cần nhập = 0), không bị bộ lọc nhanh che
      && (Boolean(f) || quick === '' || (quick === 'need' ? r.need > 0 : quick === 'over' ? r.need < 0 : quick === 'pending' ? r.dangDat > 0 : !r.partnerCode)));
    return list;
  }, [data, search, quick, ln]);
  /** Tab NCC: đếm theo các mã đang hiện (sau ô Hiện / tìm / nhóm hàng); NCC theo tên, Chưa rõ NCC cuối. */
  const nccTabs = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>();
    for (const r of base) { const k = nccKey(r); const x = m.get(k) ?? { name: r.partnerCode ? (r.partnerName || names.partnerName(r.partnerCode) || r.partnerCode) : 'Chưa rõ NCC', n: 0 }; x.n++; m.set(k, x); }
    return [...m].sort(([a, x], [b, y]) => Number(a === '~') - Number(b === '~') || x.name.localeCompare(y.name, 'vi'));
  }, [base]); // eslint-disable-line react-hooks/exhaustive-deps
  const curNcc = nccTabs.some(([k]) => k === ncc) ? ncc : '';
  const rows = useMemo(() => {
    const list = curNcc ? base.filter((r) => nccKey(r) === curNcc) : base;
    // Dòng tiêu đề nhóm: nhãn + NCC (giữ thứ tự máy chủ đã sắp).
    const out: Row[] = [];
    let last = '';
    for (const r of list) {
      const g = `${r.brandName || 'Chưa có nhãn'}|${r.partnerCode}`;
      if (g !== last) { out.push({ ...r, _group: g, _key: `g:${g}:${out.length}` }); last = g; }
      out.push({ ...r, _key: r.sku });
    }
    return out;
  }, [base, curNcc]);
  const qtyOf = (r: AnalysisRow) => buy[r.sku] ?? r.suggest;
  /** Đủ bán bao nhiêu ngày NẾU đặt đúng SL ở cột SL đặt: hàng hiện có + đi đường về kho + đơn chưa về + SL đặt. */
  const afterOf = (r: AnalysisRow) => { const d = perDay(r); return d > 0 ? (r.tonKho + r.tonShop + r.diDuongShop + r.diDuongKho + r.dangDat + Math.max(0, qtyOf(r))) / d : null; };
  const chosen = data.filter((r) => sel[r.sku] && qtyOf(r) > 0 && (!curNcc || nccKey(r) === curNcc)); // đang mở tab NCC: chỉ lập đơn cho NCC đó
  const stats = { all: data.length, need: data.filter((r) => r.need > 0).length, over: data.filter((r) => r.need < 0).length, pending: data.filter((r) => r.dangDat > 0).length, nopartner: data.filter((r) => !r.partnerCode).length };
  const money = chosen.reduce((s, r) => s + qtyOf(r) * (r.price ?? 0), 0);

  const cols: Column<Row>[] = [
    { key: 'pick', header: <input type="checkbox" title="Chọn mọi mã cần nhập đang hiện" checked={rows.some((r) => !r._group && r.need > 0) && rows.filter((r) => !r._group && r.need > 0).every((r) => sel[r.sku])} onChange={(e) => setSel((x) => ({ ...x, ...Object.fromEntries(rows.filter((r) => !r._group && r.need > 0).map((r) => [r.sku, e.target.checked])) }))} />, title: 'Chọn', width: 34, noFilter: true, noSort: true,
      render: (r) => <input type="checkbox" checked={Boolean(sel[r.sku])} onChange={(e) => setSel({ ...sel, [r.sku]: e.target.checked })} /> },
    { key: 'sku', header: 'Mã hàng', title: 'Mã hàng trong danh mục. Mã có đuôi (Q, T…) đặt riêng hay gộp vào mã gốc theo cấu hình Biến thể mặt hàng (MH26)', type: 'code', width: 96 },
    { key: 'name', header: 'Tên hàng', title: 'Tên hàng; dòng mã gốc có gộp mã con thì ghi thêm từng mã con (tồn kho · shop · bán · đang đặt). Rê chuột lên tên xem tên hàng bên NCC', width: 260, value: (r) => r.name + ((r.members ?? []).length ? ` — gồm ${r.members.map((m) => m.sku).join(', ')}` : ''),
      render: (r) => <span title={r.nccName ? `Tên bên NCC: ${r.nccName}` : undefined}>{r.name}{(r.members ?? []).length > 0 && (
        // Họ mã: số của dòng đã cộng dồn mọi mã con — chi tiết từng mã để người mua biết hàng tặng / kẹp quà còn bao nhiêu.
        <span className="tm-fam" title="Số của dòng đã cộng dồn cả họ mã (mã chính + mã con có đuôi)">{r.members.map((m) => (
          <span key={m.sku} className="tm-fam-row"><b className="mono">{m.sku}</b> {m.kind}: {factsText(m, banDays)}</span>))}</span>)}</span> },
    // [2026-12-23 03:50 PM Nguyễn Văn Thủy] LOI-HDSD-#40 — lời nhắc khai giá trỏ đúng chỗ đang có: Hợp đồng mua hàng (MH29) → Giá mua / DM10 thẻ Mua hàng (đóng góp)
    { key: 'price', header: 'Đơn giá chưa VAT', title: 'Giá mua chưa thuế theo ĐVT nhỏ nhất: giá đã khai của NCC (Hợp đồng mua hàng MH29 → Giá mua), chưa thiết lập thì lấy lần nhập gần nhất', type: 'price', width: 92 },
    { key: 'promo', header: 'CTKM', title: 'Chương trình khuyến mại / chiết khấu của NCC đang áp cho mã này (rê chuột lên ô xem đủ)', width: 80, render: (r) => (r.promo ? <span title={r.promo} style={{ fontSize: 11.5 }}>{r.promo}</span> : '-') },
    { key: 'baseUnit', header: 'ĐVT', width: 56, title: 'ĐVT nhỏ nhất (tỉ lệ 1) — các cột số lượng của màn này đều theo ĐVT này; cột Quy cách cho biết 1 thùng bao nhiêu' },
    { key: 'need', header: 'SL cần nhập', type: 'qty', width: 92, showZero: true, className: 'tm-need', bold: true, title: 'Số lượng cần nhập tháng này (theo công thức), theo ĐVT nhỏ nhất',
      render: (r) => <button className="tm-opt" style={{ border: 0, background: 'transparent', fontWeight: 800, color: r.need < 0 ? '#b45309' : undefined }} title="Bấm xem vì sao ra số này" onClick={() => setWhy(r)}>{r.need < 0 ? `(${qtyFmt(-r.need)})` : qtyFmt(r.need)}</button> },
    { key: 'banThangTruoc', header: 'BH tháng liền kề', type: 'qty', width: 82, className: 'tm-ref', title: 'Bán tháng trước của mọi shop — tham khảo' },
    { key: 'banShop', header: `Doanh số ${banDays} ngày`, type: 'qty', width: 82, className: 'tm-ref', title: `Bán ${banDays} ngày gần nhất của mọi shop (phần dự phòng)` },
    { key: 'maxKho', header: 'Tồn max kho', title: 'Tổng tồn max của các kho chọn ở cột "Lấy max" của công thức (MH18)', type: 'qty', width: 80, className: 'tm-ref' },
    { key: 'tonKho', header: 'Tồn kho', title: 'Tồn hiện tại của các kho chi nhánh chọn ở cột "Tính tồn" của công thức (MH18)', type: 'qty', width: 80, className: 'tm-stock', showZero: true },
    { key: 'diDuong', header: 'Hàng đang đi đường', title: 'Đã xuất nhưng nơi nhận chưa xác nhận: về kho chi nhánh + xuống shop (rê chuột lên ô xem tách)', type: 'qty', width: 82, value: (r) => r.diDuongKho + r.diDuongShop, render: (r) => <span title={`Về kho: ${qtyFmt(r.diDuongKho)} · xuống shop: ${qtyFmt(r.diDuongShop)}`}>{qtyFmt(r.diDuongKho + r.diDuongShop) || ''}</span> },
    { key: 'dangDat', header: 'SL mua chưa nhập kho', title: 'Phần chưa về của mọi đơn đặt đang mở, của mọi NCC — trừ đi để không đặt trùng (rê chuột lên ô xem từng đơn)', type: 'qty', width: 86, className: 'tm-pend', render: (r) => (r.dangDat ? <span title={r.orders.map((o) => `${o.docNo} (${o.partnerCode}, ${o.date}) còn ${qtyFmt(o.remaining)}`).join('\n')}>{qtyFmt(r.dangDat)}</span> : '') },
    { key: 'maxShop', header: 'Tồn max shop', title: 'Tổng tồn max của mọi shop con tính vào công thức (rê chuột lên ô xem số shop có max / đang dưới max)', type: 'qty', width: 80, className: 'tm-stock', render: (r) => <span title={`${r.shopsWithMax} shop có max, ${r.shopsBelowMax} shop đang dưới max`}>{qtyFmt(r.maxShop)}</span> },
    { key: 'tonShop', header: 'Tồn shop', title: 'Tổng tồn hiện tại của mọi shop con tính vào công thức', type: 'qty', width: 80 },
    { key: 'buy', header: 'SL đặt', type: 'qty', width: 150, value: (r) => qtyOf(r), title: 'SL đặt (gợi ý làm tròn theo thùng — bấm số để chọn)',
      render: (r) => (r.need > 0 || buy[r.sku] ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, whiteSpace: 'nowrap' }}>
        <input className={`tm-input${buy[r.sku] !== undefined ? ' dirty' : ''}`} style={{ width: 62 }} value={qtyOf(r) || ''} onChange={(e) => { setBuy({ ...buy, [r.sku]: num(e.target.value) }); setSel({ ...sel, [r.sku]: true }); }} />
        {/* [2026-11-27 kiennt] NT-MH-029 — chỉ một gợi ý và đang đúng bằng số nhập (mã không có thùng) thì không hiện nút trùng — cột hẹp hơn (đóng góp) */}
        {!(r.options.length === 1 && r.options[0] === qtyOf(r)) && r.options.map((o) => <button key={o} className={`tm-opt${qtyOf(r) === o ? ' on' : ''}`} title={r.pack ? `${o / r.pack} ${r.packUnit}` : ''} onClick={() => { setBuy({ ...buy, [r.sku]: o }); setSel({ ...sel, [r.sku]: true }); }}>{qtyFmt(o)}</button>)}
      </span> : '') },
    // Gộp 3 số vòng quay vào một cột nhiều dòng (đỡ nhiều cột): tốc độ bán, đủ bán với hàng hiện có, đủ bán nếu đặt đúng số ở cột SL đặt.
    { key: 'turn', header: 'Tốc độ & vòng quay', width: 150,
      title: `Bán/ngày = bán ${banDays} ngày của mọi shop ÷ ${banDays}. Hiện có = (tồn kho + tồn shop + đi đường xuống shop) ÷ bán/ngày. `
        + `Sau đặt = (hàng hiện có + đi đường về kho + đơn chưa về + SL đặt) ÷ bán/ngày — đổi ngay khi gõ / chọn SL đặt. `
        + `Màu: đỏ dưới ${coverDays} ngày (số ngày cần đủ hàng ở MH18), xanh vừa đủ, vàng trên ${coverDays * 4} ngày (đặt / tồn nhiều).`,
      value: (r) => { const c = coverOf(r), a = afterOf(r); return `Bán/ngày ${qtyFmt(Math.round(perDay(r) * 100) / 100)} · hiện có ${c === null ? '—' : dayFmt(c)} · sau đặt ${a === null ? '—' : dayFmt(a)}`; },
      render: (r) => {
        const pd = perDay(r);
        if (!pd) return <span className="muted" title="Chưa bán trong kỳ đo — chưa tính được vòng quay">chưa bán trong {banDays} ngày</span>;
        return (
          <span style={{ display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 6, rowGap: 1, fontSize: 11.5, lineHeight: 1.35, whiteSpace: 'nowrap' }}>
            <span className="muted">Bán/ngày</span><b>{qtyFmt(Math.round(pd * 100) / 100)}</b>
            <span className="muted">Hiện có</span><DayChip d={coverOf(r)} cover={coverDays} />
            <span className="muted">Sau đặt</span><DayChip d={afterOf(r)} cover={coverDays} strong={qtyOf(r) > 0} />
          </span>
        );
      } },
    { key: 'pack', header: 'Quy cách', title: 'Số ĐVT nhỏ nhất trong 1 thùng / lốc — SL đặt gợi ý làm tròn theo quy cách này', width: 72, value: (r) => r.pack ?? 0, render: (r) => (r.pack ? `${r.pack}/${r.packUnit}` : r.baseUnit) },
    { key: 'partnerCode', header: 'NCC', title: 'Nhà cung cấp của mã: NCC lần nhập gần nhất; chưa nhập lần nào thì NCC có bảng giá đang hiệu lực', type: 'code', width: 100, hidden: true },
    { key: 'partnerSource', header: 'NCC chọn theo', width: 110, title: 'Mã có lần nhập → NCC lần nhập gần nhất; chưa nhập lần nào → NCC có bảng giá đang hiệu lực mới nhất (Hợp đồng mua hàng MH29 → Giá mua)', value: (r) => (r.partnerSource === 'lan_nhap' ? 'lần nhập gần nhất' : r.partnerSource === 'bang_gia' ? 'bảng giá NCC' : 'chưa rõ') + (r.nccCount > 1 ? ` · ${r.nccCount} NCC` : ''),
      render: (r) => <span style={{ fontSize: 11.5 }} className={r.partnerSource ? '' : 'mh-bad'} title={r.nccCount > 1 ? `Có ${r.nccCount} NCC khai bán mã này — đang chọn ${r.partnerCode}` : undefined}>{r.partnerSource === 'lan_nhap' ? 'lần nhập gần nhất' : r.partnerSource === 'bang_gia' ? 'bảng giá NCC' : 'chưa rõ'}{r.nccCount > 1 ? <b> · {r.nccCount} NCC</b> : null}</span> },
    { key: 'brandName', header: 'Nhãn', title: 'Nhãn hàng của mã (Danh mục mặt hàng)', width: 110, hidden: true },
    { key: 'nccNote', header: 'Ghi chú NCC', title: 'Ghi chú khai ở mặt hàng của NCC — tự chép vào dòng đơn đặt', width: 140, hidden: true },
  ];

  const makeOrders = async () => {
    const byNcc = new Map<string, AnalysisRow[]>();
    for (const r of chosen) byNcc.set(r.partnerCode, [...(byNcc.get(r.partnerCode) ?? []), r]);
    if (byNcc.has('')) { setMsg({ ok: false, text: `${byNcc.get('')!.length} mã chưa rõ NCC (chưa nhập lần nào, chưa thiết lập NCC bán mã này) — khai giá ở Hợp đồng mua hàng (MH29) → Giá mua, hoặc Danh sách hàng hoá, dịch vụ (DM10) → thẻ Mua hàng, hoặc bỏ chọn.` }); return; }
    setBusy(true); setMsg(null);
    try {
      // [2026-12-05 03:00 AM Nguyễn Văn Thủy] MH02 — không tự lưu đơn nháp: mở đơn đặt ĐIỀN SẴN chưa ghi (mỗi NCC một đơn ở thanh dưới), người dùng xem rồi Ghi từng đơn (đóng góp)
      const made: PDoc[] = [];
      let k = 0;
      for (const [ncc, list] of byNcc) {
        const lines: PLine[] = list.map((r, i) => {
          const qty = qtyOf(r);
          const asPack = r.pack && r.pack > 1 && qty % r.pack === 0;
          return {
            lineKey: `A${i}${Date.now().toString(36)}`, sku: r.sku, name: r.name, unit: asPack ? r.packUnit! : r.baseUnit, qty: asPack ? qty / r.pack! : qty,
            price: roundPrice(asPack ? (r.packPrice ?? (r.price ?? 0) * r.pack!) : (r.price ?? 0)), taxCode: r.taxCode || 'V08', lineType: 'buy', note: r.nccNote || undefined, pack: r.pack, barcode: r.barcode || undefined, nccSku: r.nccSku || undefined, nccName: r.nccName || undefined,
            // Chụp số liệu tồn lúc lập đơn (cả họ mã) — lưu cùng dòng đơn.
            ...stockSnapshot(new Map([[r.sku, r]]), r.sku),
          };
        });
        const doc: PDoc = { id: `new-${Date.now()}-${k++}`, kind: 'order', status: 'draft', docNo: '', docDate: today(), branchCode: parent, partnerCode: ncc, priceIncludesVat: false, lines,
          deliveryWarehouse: undefined, note: `Đơn đặt theo phân tích đặt hàng (công thức ${parent})` };
        made.push(doc);
      }
      setMsg({ ok: true, text: <>Đã mở {made.length} đơn đặt điền sẵn ({made.map((m) => names.partnerName(m.partnerCode)).join(', ')}) — xem, sửa rồi Ghi từng đơn; đơn chưa ghi thì chưa có.</> });
      moDon(made.reverse().map((doc) => ({ doc })));
    } catch (e) { setMsg({ ok: false, text: errorText(e) }); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Phân tích đặt hàng" code="MH02" helpKey="mua-hang-dat-hang" subtitle="SL cần nhập từng mã theo công thức của chi nhánh: tồn max kho + shop, tồn, đi đường, đơn đang đặt, doanh số dự phòng. Chọn mã → lập đơn đặt cho từng NCC" />
      <div className="card">
        <ChuaPhanCap branches={h.data?.branches} />
        <ThanhDanhSach huongDan="mua-hang-dat-hang" lamMoi={() => void q.refetch()} bang={nb} inDs={false}
          chiNhanh={{ value: cn.value, onChange: cn.onChange }}
          /* [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: §3g — Hiện · Tìm từ `trai` vào Bộ lọc; Công thức (MH18) vào mũi tên Thêm; Lập đơn đặt trên thanh "Đã chọn N" (đóng góp) */
          them={{ luaChon: [{ key: 'cong-thuc', label: 'Công thức (MH18)', onClick: () => navigate('/mua-hang/cong-thuc') }] }}
          chon={{ so: Object.values(sel).filter(Boolean).length, boChon: () => setSel({}), thaoTac: <button className="btn btn-sm btn-primary" disabled={!chosen.length || busy || parent.includes(',')} title={parent.includes(',') ? 'Đang xem gộp nhiều chi nhánh — chọn một chi nhánh để lập đơn đặt (hàng về kho của chi nhánh đó)' : undefined} onClick={() => void makeOrders()}><ShoppingCart size={15} /> Lập đơn đặt ({chosen.length} mã{money ? ` · ${soTheoNgonNgu(Math.round(money))}đ` : ''})</button> }}
          boLoc={bl.boLoc(<>
            <div className="field"><label title="Lọc nhanh theo SL cần nhập (công thức MH18)">Hiện</label><select className="select input" value={bl.nhap.quick} onChange={(e) => bl.dat('quick', e.target.value as Quick)}>
              <option value="need">Mã cần nhập ({soTheoNgonNgu(stats.need)})</option>
              <option value="over">Mã đang dư ({soTheoNgonNgu(stats.over)})</option>
              <option value="pending">Đang có đơn chưa về ({soTheoNgonNgu(stats.pending)})</option>
              <option value="nopartner">Chưa rõ NCC ({soTheoNgonNgu(stats.nopartner)})</option>
              <option value="">Tất cả mã ({soTheoNgonNgu(stats.all)})</option>
            </select></div>
            <input className="input" type="search" placeholder="Tìm mã, tên, mã vạch, NCC…" value={bl.nhap.search} onChange={(e) => bl.dat('search', e.target.value)} />
            <ChonNhomHang value={bl.nhap.nhom} onChange={(v) => bl.dat('nhom', v)} />
          </>)} />
        {/* [2026-11-27 kiennt] NT-MH-028 — tên NCC dài cắt bằng "…" trong tab (không đè tab bên), rê chuột xem đủ tên (đóng góp) */}
        {nccTabs.length > 0 && <div className="mh02-tabs" role="tablist" title="Mỗi NCC một tab — Lập đơn đặt chỉ lấy các mã đã chọn của tab đang mở">
          <button type="button" role="tab" className={curNcc ? '' : 'on'} onClick={() => setNcc('')}>Tất cả NCC <span>{soTheoNgonNgu(base.length)}</span></button>
          {nccTabs.map(([k, x]) => <button key={k} type="button" role="tab" className={`${curNcc === k ? 'on' : ''}${k === '~' ? ' none' : ''}`} title={k === '~' ? 'Mã chưa nhập lần nào và chưa NCC nào khai bán' : `${x.name} (${k}) — ${x.n} mã`} onClick={() => setNcc(k)}><b>{x.name}</b><span>{soTheoNgonNgu(x.n)}</span></button>)}
        </div>}
        {/* [2026-11-25 kiennt] NT-MH-010 — bỏ dải ô đếm (Tổng mã / Cần nhập / Đang dư / Đơn chưa về / Chưa rõ NCC); lọc nhanh chuyển thành ô chọn "Hiện" trên hàng công cụ, có số mã từng loại (đóng góp) */}
        {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-bad'}`} style={{ margin: '0 12px 8px' }}>{msg.text}</div>}
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading text="Đang tính tồn, bán, đi đường của mọi shop…" /> : (
          <div className="tm-grid"><DataGrid gon columnsRef={nb.cot} rows={rows} columns={cols} rowKey={(r) => r._key} storageKey="phan-tich-dat-hang" exportRef={nb.xuat} exportName={`phan-tich-dat-hang-${parent}${curNcc && curNcc !== '~' ? `-${curNcc}` : ''}-${today()}`}
            exportTitle={`Phân tích đặt hàng ${q.data?.parent.name ?? parent} ngày ${today()}`}
            rowKind={(r) => (r._group ? 'group' : 'data')}
            groupLabel={(r) => <span className="tm-group-label"><span className="brand">{r.brandName || 'Chưa có nhãn'}</span><span className="ncc">{r.partnerCode ? `${r.partnerCode} - ${r.partnerName || names.partnerName(r.partnerCode)}` : 'Chưa rõ nhà cung cấp'}</span>{!r.partnerCode && <span className="muted" style={{ fontSize: 11.5, fontWeight: 400, marginLeft: 10 }}>— mã chưa nhập lần nào và chưa NCC nào khai bán: khai giá ở Hợp đồng mua hàng (MH29) → Giá mua, hoặc DM10 → thẻ Mua hàng (hoặc Nhập dữ liệu khởi đầu MH20, thẻ giá mua)</span>}{r.partnerCode && <NccNo s={supOf.get(r.partnerCode)} />}</span>}
            emptyText={!parent ? 'Chọn chi nhánh.' : search.trim() ? 'Không thấy mã khớp: mã chưa có tồn max, tồn, bán hay đơn đặt ở chi nhánh này.' : quick === 'need' ? 'Không có mã nào cần nhập theo công thức hiện tại.' : 'Không có mã nào.'} /></div>
        )}
      </div>
      {why && <Modal title={`Vì sao ${why.sku} cần nhập ${qtyFmt(why.need)} ${why.baseUnit}`} onClose={() => setWhy(null)} footer={<button className="btn" onClick={() => setWhy(null)}>Đóng</button>}>
        <div className="full"><div className="muted" style={{ marginBottom: 6 }}>{why.name}</div>
          {/* vf-ngoai-le: bảng giải thích phép tính SL cần nhập (nhãn · số, không tiêu đề cột) — không phải danh sách dữ liệu — [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 S047-15 (đóng góp) */}
          <table className="tm-terms tm-example"><tbody>
            {/* [2026-12-23 03:45 PM Nguyễn Văn Thủy] LOI-HDSD-#39 — dấu theo chiều của thành phần (bị trừ thì "−" kể cả khi bằng 0) (đóng góp) */}
            {why.parts.map((p) => <tr key={p.key}><td>{(p.sign ?? Math.sign(p.signed)) < 0 ? '−' : '+'} {p.label}</td><td className="num">{qtyFmt(Math.abs(p.signed))}</td></tr>)}
            <tr><td><b>= SL cần nhập</b></td><td className={`num ${why.need > 0 ? 'tm-need' : 'tm-need-neg'}`}><b>{qtyFmt(why.need)}</b></td></tr>
            {why.pack && <tr><td>Quy cách</td><td className="num">1 {why.packUnit} = {why.pack} {why.baseUnit} → gợi ý {why.options.map(qtyFmt).join(' / ') || '—'}</td></tr>}
          </tbody></table>
          {why.orders.length > 0 && <div style={{ marginTop: 8, fontSize: 12.5 }}><b>Đơn đặt chưa về:</b> {why.orders.map((o) => `${o.docNo} (${names.partnerName(o.partnerCode)}, ${o.date}) còn ${qtyFmt(o.remaining)}`).join('; ')}</div>}
          <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>{why.shopsWithMax} shop có max, {why.shopsBelowMax} shop đang dưới max. Đổi cách tính ở <Link to="/mua-hang/cong-thuc">Công thức đặt hàng</Link>.</div>
        </div>
      </Modal>}
      {mh.data && openDocs.map((o) => <PhieuMuaForm key={o.doc.id} value={o.doc} khoiPhuc={o.khoiPhuc} data={mh.data!} onClose={() => setOpenDocs((cur) => cur.filter((c) => c.doc.id !== o.doc.id))} onSaved={() => { void mh.refresh(); void qc.invalidateQueries({ queryKey: ['ton-max'] }); }} onOpen={(d) => moDon([{ doc: d }])} />)}
    </>
  );
}

/** Dòng tiêu đề nhóm NCC: nợ hiện tại, phần quá hạn, hạn mức còn lại, điều khoản thanh toán — xem trước khi lập đơn. */
function NccNo({ s }: { s?: SupplierRow }) {
  if (!s) return null;
  const vn = (n: number) => soTheoNgonNgu(Math.round(n));
  const left = s.creditLimit ? s.creditLimit - s.creditUsed : null;
  return (
    <span className="muted" style={{ fontSize: 11.5, fontWeight: 400, marginLeft: 12 }}
      title="Công nợ của NCC tính đến hôm nay (Hạn mức & công nợ đến hạn MH05); hạn mức đã dùng gồm cả đơn đặt đang chờ giao">
      Nợ {vn(s.debt)}
      {s.overdue > 0 && <b style={{ color: '#dc2626' }}> · quá hạn {vn(s.overdue)}</b>}
      {s.dueSoon > 0 && <span style={{ color: '#b45309' }}> · sắp đến hạn {vn(s.dueSoon)}</span>}
      {left !== null ? <span style={{ color: left < 0 ? '#dc2626' : undefined }}> · hạn mức {left < 0 ? `vượt ${vn(-left)}` : `còn ${vn(left)}`}</span> : <span> · chưa thiết lập hạn mức</span>}
      {s.term && <span> · {s.term}</span>}
    </span>
  );
}

const dayFmt = (d: number) => `${soTheoNgonNgu(d, d < 10 ? 1 : 0)} ngày`;
/** Số ngày đủ bán, tô màu: đỏ dưới số ngày cần đủ hàng (MH18), xanh vừa đủ, vàng nhiều hơn 4 lần (đặt / tồn nhiều). */
function DayChip({ d, cover, strong }: { d: number | null; cover: number; strong?: boolean }) {
  if (d === null) return <span className="muted">—</span>;
  const [bg, fg] = d < cover ? ['#fee2e2', '#b91c1c'] : d > cover * 4 ? ['#fef3c7', '#92400e'] : ['#dcfce7', '#166534'];
  return <span style={{ background: bg, color: fg, borderRadius: 8, padding: '0 6px', fontWeight: strong ? 800 : 600, justifySelf: 'start' }}>{dayFmt(d)}</span>;
}
