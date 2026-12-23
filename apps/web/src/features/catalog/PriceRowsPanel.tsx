/**
 * Lưới giá của MỘT bảng giá (DM14, phần dưới): mọi mặt hàng × đơn vị tính, sửa giá ngay trên ô rồi bấm "Ghi giá".
 *   - Cột "Giá công ty" để so (bảng giá chi nhánh); hàng chính chỉ bán theo giá công ty nên ô giá chi nhánh của hàng chính
 *     tô mờ (khai cũng không dùng).
 *   - Lọc nhanh: chỉ ô đã có giá / chỉ ô còn trống / chỉ ô đang sửa; lọc, sắp xếp, xuất Excel theo cột như mọi lưới.
 *   - Bấm đúp một dòng: mở form mặt hàng (khai thêm đơn vị tính, cờ…).
 *   - NT-DM-032: đang sửa thì có thêm cột Giá vốn BQ / Giá mua cuối (chỉ đọc); ô giá thấp hơn mốc nào tô cảnh báo + chú thích; Ghi giá có dòng
 *     thấp hơn giá nhập thì hỏi lại (Vẫn ghi / Xem lại) — chỉ cảnh báo, vẫn ghi được.
 * API: GET /api/v1/catalog/price-lists/:code/rows · PUT /api/v1/catalog/price-lists/:code/prices · GET /api/v1/catalog/price-lists/:code/cost-refs
 */
import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText, newIdempotencyKey } from '@/lib/api';
import { ErrorBox, Loading } from '@/components/ui';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: lưới giá DM14 cùng khuôn MH11 (§3g) — ThanhDanhSach thứ hai (không thay đầu trang), lọc vào Bộ lọc, Sửa giá trên dòng đã tích (đóng góp)
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { nhapGiaBan } from '@/lib/nhapExcelDanhMuc';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ProductFullForm } from './ProductFullForm';
import { TinhGiaTheoLai } from './GiaTheoTyLeLai';
import { LichSuGiaBan } from './LichSuGiaBan'; // [2026-12-23 02:26 PM Võ Hoàng] NGHIEM-THU — NT-DM-031 (đóng góp)
import { chuMoc, dongDuoiGiaNhap, duoiMoc, khoaMoc, taiMocGiaNhap, type DongDuoiGiaNhap } from './canhBaoGiaNhap'; // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 (đóng góp)
import { HopDuoiGiaNhap, NhacDuoiGiaNhap } from './HopDuoiGiaNhap';
import type { NhapLoaiChan } from '@/lib/nhapExcelChan';
import { useT } from '@bizcity/web-shell/i18n';
import { pathOf, useClasses } from './ProductsPage';
import { num, parseNum as docSoNhap } from '@/lib/format';

interface Row {
  sku: string; name: string; groupCode: string | null; isMain: boolean; isActive: boolean; noSale: boolean;
  unit: string; ratio: number; isDefault: boolean; price: number | null; isDefaultUnit: boolean; companyPrice: number | null;
}
interface RowsResponse { code: string; isCompany: boolean; companyCode: string | null; rows: Row[] }
type Show = 'all' | 'priced' | 'empty' | 'dirty';

const keyOf = (r: { sku: string; unit: string }) => `${r.sku}|${r.unit}`;
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '' : num(n));
// [2026-12-19 11:59 PM Võ Hoàng] PHASE-047 — I18N đợt 2: ô nhập đọc số theo ngôn ngữ đang chọn (parseNum của lib/format), khớp số đang hiện (đóng góp)
const parseNum = (s: string): number | null => {
  const n = docSoNhap(s);
  return n !== null && n >= 0 ? n : null;
};

// [2026-12-14 07:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 (luồng khai giá DM14 14/12): isAuto → cột "Giá bán cố định", chỉ xem; sku → lọc sẵn mã (mở từ DM10);
// onDirty báo số ô đang sửa (màn cha hỏi trước khi rời bảng); Ghi giá gửi kèm giá lúc xem (expected) + khoá chống gửi lặp; nút "Nhập Excel đơn giá" (đóng góp)
export function PriceRowsPanel({ code, name, canWrite, isAuto, sku, onClearSku, onDirty }: { code: string; name: string; canWrite: boolean; isAuto?: boolean; sku?: string; onClearSku?: () => void; onDirty?: (n: number) => void }) {
  const qc = useQueryClient();
  const [dirty, setDirtyRaw] = useState<Map<string, number | null>>(new Map());
  const setDirty = (f: Map<string, number | null> | ((m: Map<string, number | null>) => Map<string, number | null>)) => setDirtyRaw((m) => { const n = typeof f === 'function' ? f(m) : f; onDirty?.(n.size); return n; });
  const khoaGhi = useRef(newIdempotencyKey());
  // [2026-11-17 11:48 AM kiennt] DM14 — ô giá chỉ xem; bấm Sửa giá mới sửa, Ghi giá lưu rồi quay về xem (đóng góp)
  const [dangSua, setDangSua] = useState(false);
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Sửa giá chỉ mở ô của các dòng đã tích lúc bấm (tích ô tiêu đề = mọi dòng đang hiện) (đóng góp)
  const [suaKeys, setSuaKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [nhapExcel, setNhapExcel] = useState(false);
  // [2026-12-11 06:00 PM Nguyễn Văn Thủy] GIABAN — #20b mở hộp Tính giá theo tỷ lệ lãi (đóng góp)
  const [tinhGia, setTinhGia] = useState(false);
  const [lichSu, setLichSu] = useState<{ sku?: string } | null>(null);
  const { t } = useT();
  const [show, setShow] = useState<Show>('all');
  const [open, setOpen] = useState<string | null>(null);
  const nb = useNutBang();
  // [2026-11-18 03:30 PM kiennt] NT-DM-008 — nhập giá bằng trình nhập chung (lib/nhapExcelDanhMuc.ts nhapGiaBan) thay hộp xem trước tự viết (đóng góp)
  // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 (9b ③) — nhập Excel đơn giá: sau bước kiểm tra tra mốc giá nhập; có dòng thấp hơn thì nhắc ở bước kiểm tra và hỏi lại khi ghi (vẫn ghi được) (đóng góp)
  const duoiExcel = useRef<DongDuoiGiaNhap[]>([]);
  const loaiNhap = useMemo((): NhapLoaiChan => {
    const goc = nhapGiaBan(code, name);
    return {
      ...goc,
      run: async (rows, opt) => {
        const kq = await goc.run(rows, opt);
        if (opt.dryRun) {
          duoiExcel.current = [];
          const seGhi = goc.dongSeGhi();
          // nuot-loi: mốc giá nhập chỉ để cảnh báo — tải lỗi thì bỏ cảnh báo, trình nhập vẫn chạy như cũ (lỗi mạng đã hiện ở lần ghi nếu còn)
          if (seGhi.length) duoiExcel.current = dongDuoiGiaNhap(seGhi, await taiMocGiaNhap(code).catch(() => new Map()));
        }
        return kq;
      },
      canhBaoGhi: () => (duoiExcel.current.length ? {
        nhac: <NhacDuoiGiaNhap so={duoiExcel.current.length} />,
        hop: (xong) => <HopDuoiGiaNhap dong={duoiExcel.current} onGhi={() => xong(true)} onXemLai={() => xong(false)} />,
      } : null),
    };
  }, [code, name]);
  const q = useQuery({ queryKey: ['price-rows', code], queryFn: () => api.get<RowsResponse>(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/rows`) });
  // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — mốc giá nhập (giá vốn BQ + giá mua lần cuối theo ĐVT) chỉ tải khi đang sửa: màn xem giữ gọn như cũ, không đọc giá vốn khi không cần (đóng góp)
  const moc = useQuery({ queryKey: ['price-cost-refs', code], enabled: dangSua && !isAuto, staleTime: 60_000, queryFn: () => taiMocGiaNhap(code) });
  const [hoiDuoi, setHoiDuoi] = useState<DongDuoiGiaNhap[] | null>(null);
  const classes = { brand: useClasses('brand'), industry: useClasses('industry'), group: useClasses('group'), type: useClasses('type') };
  const groupPath = useMemo(() => pathOf(classes.group.data ?? []), [classes.group.data]);

  const data = q.data;
  const priceOf = (r: Row) => (dirty.has(keyOf(r)) ? dirty.get(keyOf(r))! : r.price);
  const rows = useMemo(() => (data?.rows ?? []).filter((r) => {
    if (sku && r.sku !== sku) return false;
    if (show === 'dirty') return dirty.has(keyOf(r));
    const p = dirty.has(keyOf(r)) ? dirty.get(keyOf(r)) : r.price;
    return show === 'priced' ? p !== null && p !== undefined : show === 'empty' ? p === null || p === undefined : true;
  }), [data, show, dirty, sku]);
  const ch = useChonDong(rows, keyOf);
  const bl = useBoLoc({ show }, (v) => setShow(v.show), { show: 'all' as Show });
  const counts = useMemo(() => {
    const all = data?.rows ?? [];
    return { all: all.length, priced: all.filter((r) => r.price !== null).length, skus: new Set(all.map((r) => r.sku)).size };
  }, [data]);

  const edit = (r: Row, v: number | null) => setDirty((m) => {
    const next = new Map(m);
    if (v === r.price) next.delete(keyOf(r)); else next.set(keyOf(r), v);
    return next;
  });
  const save = useMutation({
    mutationFn: () => api.put<{ saved: number; removed: number }>(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/prices`, {
      rows: [...dirty.entries()].map(([k, price]) => { const [ma, ...u] = k.split('|'); return { sku: ma, unit: u.join('|'), price, expected: data?.rows.find((r) => keyOf(r) === k)?.price ?? null }; }),
      source: 'sua-gia',
    }, { idempotencyKey: khoaGhi.current }),
    onSuccess: () => {
      setDirty(new Map());
      setDangSua(false);
      setSuaKeys(new Set());
      ch.boChon();
      khoaGhi.current = newIdempotencyKey();
      void qc.invalidateQueries({ queryKey: ['price-rows', code] });
      void qc.invalidateQueries({ queryKey: ['price-lists'] });
      void qc.invalidateQueries({ queryKey: ['catalog-product'] });
    },
  });
  /** Điền ô trống của các mặt hàng đang hiện theo tỉ lệ, từ ĐVT đã có giá của cùng mặt hàng. */
  const fillByRatio = () => {
    const bySku = new Map<string, Row[]>();
    rows.filter((r) => suaKeys.has(keyOf(r))).forEach((r) => bySku.set(r.sku, [...(bySku.get(r.sku) ?? []), r]));
    const next = new Map(dirty);
    let n = 0;
    for (const list of bySku.values()) {
      const known = list.find((r) => (priceOf(r) ?? 0) > 0);
      if (!known) continue;
      const perBase = priceOf(known)! / known.ratio;
      list.forEach((r) => { if (priceOf(r) === null) { next.set(keyOf(r), Math.round(perBase * r.ratio)); n++; } });
    }
    setDirty(next);
    window.alert(n ? `Đã điền ${n} ô theo tỉ lệ — kiểm tra rồi bấm Ghi giá.` : 'Không có ô trống nào điền được (mặt hàng chưa có giá ĐVT nào).');
  };

  // [2026-12-23 02:26 PM Võ Hoàng] NGHIEM-THU — NT-DM-031 (góp ý 23/12): từ S047-37 nút Sửa giá chỉ hiện sau khi tích dòng → người dùng không thấy chỗ sửa giá.
  //   Đưa nút Sửa giá lên thanh, luôn hiện: không tích dòng = mở ô giá của MỌI dòng đang hiện (lọc / tìm trước để sửa hàng loạt), có tích = chỉ các dòng đã tích.
  //   Nút Lịch sử giá: tích đúng một dòng = lọc sẵn mã đó (đóng góp)
  const moSua = () => { save.reset(); setSuaKeys(new Set((ch.so ? ch.daChon : rows).map(keyOf))); setDangSua(true); };
  const thaoTacThanh = [
    ...(canWrite && !dangSua ? [{ id: 'sua-gia', label: t('ketoan:price.edit.button'), title: t('ketoan:price.edit.tip'), run: moSua,
      ...(rows.length ? {} : { disabledReason: t('ketoan:price.edit.no_rows') }) }] : []),
    ...(!isAuto && !dangSua ? [{ id: 'lich-su-gia', label: t('ketoan:price.history.button'), title: t('ketoan:price.history.tip'),
      run: () => setLichSu({ sku: ch.so === 1 ? ch.daChon[0]?.sku : sku }) }] : []),
  ];
  // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — Ghi giá: còn dòng thấp hơn giá nhập thì hỏi lại trước (Vẫn ghi / Xem lại); mốc chưa tải xong / lỗi thì ghi như cũ (đóng góp)
  const ghiGia = () => {
    if (!dirty.size) { setDangSua(false); setSuaKeys(new Set()); return; }
    const duoi = moc.data ? dongDuoiGiaNhap([...dirty.entries()].map(([k, price]) => { const [ma, ...u] = k.split('|'); return { sku: ma!, unit: u.join('|'), price }; }), moc.data) : [];
    if (duoi.length) setHoiDuoi(duoi); else save.mutate();
  };
  const mocOf = (r: Row) => moc.data?.get(khoaMoc(r.sku, r.unit));
  const isCompany = data?.isCompany ?? false;
  const columns: Column<Row>[] = [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 120 },
    { key: 'name', header: 'Tên hàng', width: 300 },
    { key: 'unit', header: 'ĐVT', width: 80 },
    // [2026-11-17 11:44 AM kiennt] DM14 — cột Tỉ lệ đổi tên thành Quy đổi (đóng góp)
    { key: 'ratio', header: 'Quy đổi', type: 'number', width: 80, showZero: true, title: 'Số đơn vị tính nhỏ nhất trong một đơn vị tính này' },
    { key: 'isDefault', header: 'Bán chính', type: 'check', width: 75 },
    ...(!isCompany ? [{ key: 'companyPrice', header: 'Giá công ty', type: 'money', width: 120 } as Column<Row>] : []),
    {
      key: 'price', header: isAuto ? 'Giá bán cố định' : 'Đơn giá', type: 'money', width: 140, value: (r) => priceOf(r),
      render: (r) => {
        if (!(canWrite && dangSua && suaKeys.has(keyOf(r)))) return fmt(priceOf(r));
        // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — ô thấp hơn giá vốn BQ / giá mua lần cuối: viền + nền cảnh báo, chú thích nói rõ mốc (đóng góp)
        const m = mocOf(r); const d = duoiMoc(priceOf(r), m);
        const tipDuoi = d && m ? t('ketoan:price.below_cost.cell_tip', { refs: chuMoc(t, m, d) }) : undefined;
        const tipChinh = !isCompany && r.isMain ? 'Hàng chính: cửa hàng chỉ bán theo giá công ty, giá chi nhánh không dùng' : undefined;
        return (
          <input className={`input num ${dirty.has(keyOf(r)) ? 'dirty' : ''}${d ? ' duoi-gia-nhap' : ''}`} data-duoi-gia-nhap={d ? '1' : undefined}
            style={{ height: 22, width: '100%', background: d ? 'var(--danger-50, #fdecea)' : dirty.has(keyOf(r)) ? 'var(--warn-50, #fff7e0)' : undefined, borderColor: d ? 'var(--danger, #d93025)' : undefined, opacity: !isCompany && r.isMain ? 0.5 : 1 }}
            value={fmt(priceOf(r))} onChange={(e) => edit(r, parseNum(e.target.value))} onDoubleClick={(e) => e.stopPropagation()}
            title={[tipDuoi, tipChinh].filter(Boolean).join(' · ') || undefined} />
        );
      },
    },
    // [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — hai mốc giá nhập chỉ đọc, chỉ hiện khi đang sửa (đóng góp)
    ...(dangSua && !isAuto ? [
      { key: 'avgCost', header: t('ketoan:price.below_cost.col_avg'), title: t('ketoan:price.below_cost.col_avg_tip'), type: 'money', width: 110, noExport: true, value: (r) => mocOf(r)?.avgCost ?? null } as Column<Row>,
      { key: 'lastPurchase', header: t('ketoan:price.below_cost.col_last'), title: t('ketoan:price.below_cost.col_last_tip'), type: 'money', width: 110, noExport: true, value: (r) => mocOf(r)?.lastPurchase ?? null } as Column<Row>,
    ] : []),
    { key: 'isMain', header: 'Hàng chính', type: 'check', width: 80 },
    { key: 'group', header: 'Nhóm hàng', width: 260, hidden: true, value: (r) => groupPath(r.groupCode) },
    { key: 'noSale', header: 'Không bán', type: 'check', width: 75, hidden: true },
    { key: 'isActive', header: 'Theo dõi', type: 'check', width: 70, hidden: true },
  ];

  return (
    <div className="card" style={{ marginTop: 10 }}>
      {/* [2026-11-17 11:32 AM kiennt] DM14 — tiêu đề gọn, nút lọc thành một nhóm liền; bỏ nút Hướng dẫn thứ hai và dòng nhắc trên lưới (đã ở hướng dẫn) (đóng góp) */}
      {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: dòng tiêu đề nhỏ (tên bảng giá, số ô có giá) trên thanh danh sách của lưới giá (đóng góp) */}
      <div className="row" style={{ gap: 8, alignItems: 'baseline', padding: '2px 8px' }}>
        <b>{name}</b>
        <span className="muted" style={{ fontSize: 12 }} title={`${num(counts.skus)} mã hàng`}>{num(counts.priced)}/{num(counts.all)} ô có giá</span>
      </div>
      {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm ▾ (Tính giá theo tỷ lệ lãi — hộp tự chọn dòng, không theo dòng tích) · Làm mới · Nhập Excel đơn giá · Xuất Excel · In · Bộ lọc (Tất cả / Đã có giá / Còn trống / Đang sửa) · Cột;
          tích dòng → Sửa giá; đang sửa → Điền theo tỉ lệ · Bỏ sửa · Ghi giá (đóng góp) */}
      <ThanhDanhSach thayDauTrang={false}
        them={canWrite && !dangSua ? { luaChon: [{ key: 'tinh-gia', label: 'Tính giá theo tỷ lệ lãi (giá vốn × (1 + % lãi) × (1 + thuế))', onClick: () => setTinhGia(true) }] } : undefined}
        thaoTac={thaoTacThanh}
        lamMoi={() => void q.refetch()}
        nhapExcel={canWrite && !dangSua ? () => setNhapExcel(true) : undefined}
        bang={nb}
        boLoc={bl.boLoc(<div className="field"><label>Lọc dòng theo giá</label>
          <select className="select input" value={bl.nhap.show} onChange={(e) => bl.dat('show', e.target.value as Show)}>
            <option value="all">Tất cả</option><option value="priced">Đã có giá</option><option value="empty">Còn trống</option>
            {dirty.size > 0 && <option value="dirty">Đang sửa ({dirty.size})</option>}
          </select></div>)}
        chon={!canWrite ? undefined : dangSua ? { so: suaKeys.size, boChon: () => { if (!dirty.size || window.confirm(`Bỏ ${dirty.size} ô giá đang sửa chưa ghi?`)) { setDirty(new Map()); setDangSua(false); setSuaKeys(new Set()); } }, thaoTac: <>
          <button type="button" className="btn btn-sm" onClick={fillByRatio} title="Ô trống của các dòng đang sửa = giá ĐVT đã có ÷ tỉ lệ × tỉ lệ cần">Điền theo tỉ lệ</button>
          <button type="button" className="btn btn-sm" onClick={() => { setDirty(new Map()); setDangSua(false); setSuaKeys(new Set()); }} title="Bỏ các ô đang sửa, quay về xem">Bỏ sửa</button>
          <button type="button" className="btn btn-sm btn-primary" disabled={save.isPending} onClick={ghiGia}>Ghi giá{dirty.size ? ` (${dirty.size} ô)` : ''}</button>
        </> } : { so: ch.so, boChon: ch.boChon, thaoTac: <>
          <button type="button" className="btn btn-sm btn-primary" onClick={moSua} title="Mở ô giá của các dòng đã chọn để sửa">Sửa giá</button>
          {!isAuto && ch.so === 1 && <button type="button" className="btn btn-sm" onClick={() => setLichSu({ sku: ch.daChon[0]?.sku })} title={t('ketoan:price.history.tip')}>{t('ketoan:price.history.button')}</button>}
        </> }} />
      {isAuto && <div className="alert alert-info" style={{ marginBottom: 6 }}>Giá bán cố định — phần mềm tự ghi theo giá vốn × (1 + tỷ lệ lãi yêu cầu) × (1 + thuế bán ra), làm tròn gần nhất 500 đ (giá đã gồm thuế). Chỉ xem: đổi tỷ lệ lãi ở mặt hàng (DM10) hoặc nhóm hàng; giá vốn kỳ mới tự ghi lại.</div>}
      {sku && <div className="alert alert-info" style={{ marginBottom: 6, display: 'flex', gap: 8, alignItems: 'center' }}>Đang lọc mã hàng <b>{sku}</b> (mở từ DM10).{onClearSku && <button className="btn btn-xs" onClick={onClearSku}>Bỏ lọc</button>}</div>}
      <ErrorBox error={q.error ? errorText(q.error) : save.error ? errorText(save.error) : null} />
      {save.isSuccess && !dirty.size && <div className="alert alert-info" style={{ marginBottom: 6 }}>Đã ghi {save.data.saved} ô{save.data.removed ? `, bỏ giá ${save.data.removed} ô` : ''}. Cửa hàng nhận giá mới sau vài phút.</div>}
      {q.isLoading ? <Loading /> : (
        <DataGrid gon columnsRef={nb.cot} storageKey="dm14-gia-v1" exportName={`gia-${code}`} exportRef={nb.xuat} rows={rows} rowKey={keyOf} maxHeight="55vh"
          onRowDoubleClick={(r) => setOpen(r.sku)} rowClassName={(r) => (r.isActive ? '' : 'muted')} footerLabel={false}
          emptyText={show === 'all' ? 'Chưa có mặt hàng nào khai đơn vị tính.' : 'Không có dòng nào.'} columns={canWrite ? [ch.cot, ...columns] : columns} />
      )}
      {nhapExcel && <NhapExcelWizard loai={loaiNhap} onClose={() => setNhapExcel(false)} />}
      {tinhGia && <TinhGiaTheoLai code={code} name={name} onClose={() => setTinhGia(false)} />}
      {hoiDuoi && <HopDuoiGiaNhap dong={hoiDuoi} onXemLai={() => setHoiDuoi(null)} onGhi={() => { setHoiDuoi(null); save.mutate(); }} />}
      {lichSu && <LichSuGiaBan code={code} name={name} sku={lichSu.sku} onClose={() => setLichSu(null)} />}
      {open && (
        <ProductFullForm sku={open} classes={{ brand: classes.brand.data ?? [], industry: classes.industry.data ?? [], group: classes.group.data ?? [], type: classes.type.data ?? [] }}
          groupPath={groupPath} onClose={() => { setOpen(null); void qc.invalidateQueries({ queryKey: ['price-rows', code] }); }} />
      )}
    </div>
  );
}
