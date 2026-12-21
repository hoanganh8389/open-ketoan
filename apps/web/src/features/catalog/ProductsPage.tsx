/**
 * Danh mục mặt hàng (DM10). Cây nhóm hàng (DM11) ở NhomHangPage.tsx.
 * DM10: cây nhóm hàng bên trái; lưới Mã hàng · Tên hàng · Ghi chú · Nhóm hàng · ĐVT · Ngành hàng · Nhãn hàng · Mã VAT ra ·
 * Mã VAT vào · Theo dõi. Đây là danh mục hàng CHUẨN: thêm / sửa ở form trọn (ProductFullForm — thông tin,
 * đơn vị tính + tỉ lệ, giá bảng giá công ty / chi nhánh, cờ trạng thái); hệ thống bán hàng kéo về qua /api/v1/catalog/feed.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Tag } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { SHELF_LIFE_UNITS, type ShelfLife } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { VAI_TRO_TAI_SAN } from '@/components/CayNhomHang';
import { useAuth } from '@/lib/auth';
import { useThemTuDiaChi } from '@/lib/themNhanh';
import { useMaLoi } from '@/components/QuyTacDanhMuc';
import { PageHeader } from '@/components/PageHeader';
import { TinhTrang, useQuyTac } from '@/components/KetQuaKiem';
import { ErrorBox, Field, Loading, Modal, Pager } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach + cột tích chọn thay CatalogToolbar; cây Nhóm hàng + Thùng rác vào Bộ lọc;
//   Sửa / Sửa thuế GTGT / In tem / Xoá là việc trên dòng đã tích (đóng góp)
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { OXemThungRac, useThungRacDanhSach } from './thungRacDanhSach';
import { nhapLoai } from '@/lib/nhapExcel';
import { GroupTree } from './GroupTree';
import { ProductFullForm, VAI_TRO, type GoiYThemHang } from './ProductFullForm';
import { ThanhSuaThue, type KetQuaSuaThue } from './SuaThueHangLoat';
// [2026-11-07 05:50 PM Nguyễn Văn Thủy] PHASE-026 — mã số cha – con GĐ 1: cột Biến thể cạnh mã, lọc theo biến thể, Loại hàng (đóng góp)
import { PrintButton, resolveScreen, useEffectivePrintSettings } from '@/components/print';
import { PRODUCT_LABEL_TEMPLATES, loadLabelItems, type LabelItem } from './productPrint';
// [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — D024-3: dải báo cáo mặt hàng tự thêm, kích hoạt hàng loạt mặt hàng nháp
import { AutoCreatedBanner } from './autoCreate';
import { num } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-11-03 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — W1: nút Hành trình (truy vết vòng đời) cho mặt hàng đang chọn

export type ClassKind = 'brand' | 'industry' | 'group' | 'type';
interface ItemClass { code: string; name: string; parentCode: string | null; isActive: boolean; products: number; skuCode?: string; flexibleCode?: boolean; isFixed?: boolean; role?: string | null }
const trangThai = (p: { isActive: boolean; isDraft?: boolean }) => (!p.isActive ? 'Ngừng hoạt động' : p.isDraft ? 'Chờ duyệt' : 'Đang hoạt động');

interface Product {
  sku: string; name: string; unit: string; createdAt?: string; createdBy?: string; updatedAt?: string; updatedBy?: string;
  brandCode: string | null; industryCode: string | null; groupCode: string | null; typeCode: string | null; isActive: boolean; sourceSystem: string;
  barcode?: string;
  /** Thời hạn sử dụng (0194). [2026-11-30 11:17 AM kiennt] NT-DM-020 (đóng góp) */
  shelfLife?: ShelfLife | null;
  /** Nháp (PHASE-024 S024-28): còn lỗi chặn, chưa dùng được trên chứng từ. */
  isDraft?: boolean; draftCodes?: string[];
  note: string; exciseRate: number | null; taxOutCode: string | null; taxInCode: string | null;
  /** Mã hàng cha (họ mã 1 cấp). */
  parentSku?: string | null;
  variantCode?: string;
  sendToTax?: boolean; // [2026-11-09 07:30 PM Nguyễn Văn Thủy] PHASE-026 — ô Gửi lên thuế (0093) (đóng góp)
  declareTax?: boolean; // [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: ô Khai thuế (0246) (đóng góp)
}

export const useClasses = (kind: ClassKind) => useQuery({ queryKey: ['item-classes', kind], queryFn: () => api.get<ItemClass[]>(`/api/v1/item-classes/${kind}`), staleTime: 60_000 });
const SOURCE: Record<string, string> = { document: 'Tự thêm từ chứng từ', manual: 'Kế toán thêm', default: 'Dữ liệu gốc' };

/** Đường dẫn cây (cha / con / …) của một mã phân loại. */
/** Form mặt hàng mở được từ bất kỳ màn nào (phiếu, bảng giá…): tự tải phân loại hàng. sku null = thêm mới. */
export function ProductEditor({ sku, onClose, startTab, startEditing, initial, onSaved, goiY, khaiBanDau }: { sku: string | null; onClose: () => void; startTab?: string; startEditing?: boolean; khaiBanDau?: string; initial?: { name?: string; groupCode?: string | null; units?: { unit: string; ratio: number; isDefault: boolean; isPurchaseDefault?: boolean; weightKg: number | null; note: string }[] }; onSaved?: (sku: string) => void; goiY?: GoiYThemHang }) {
  const classes = { brand: useClasses('brand'), industry: useClasses('industry'), group: useClasses('group'), type: useClasses('type') };
  const groupPath = useMemo(() => pathOf(classes.group.data ?? []), [classes.group.data]);
  return <ProductFullForm sku={sku} classes={{ brand: classes.brand.data ?? [], industry: classes.industry.data ?? [], group: classes.group.data ?? [], type: classes.type.data ?? [] }} groupPath={groupPath} onClose={onClose} startTab={startTab} startEditing={startEditing} initial={initial} onSaved={onSaved} goiY={goiY} {...(khaiBanDau ? { khaiBanDau } : {})} />;
}

/** Đường dẫn trong cây: cấp 1 / cấp 2 / … — ghép theo tên (mặc định) hoặc theo mã. */
export function pathOf(list: { code: string; name: string; parentCode: string | null }[], by: 'name' | 'code' = 'name') {
  const byCode = new Map(list.map((c) => [c.code, c]));
  const memo = new Map<string, string>();
  const path = (code: string | null, depth = 0): string => {
    if (!code) return '';
    if (memo.has(code)) return memo.get(code)!;
    const c = byCode.get(code);
    if (!c) return code;
    const p = c.parentCode && c.parentCode !== code && depth < 20 ? path(c.parentCode, depth + 1) : '';
    const own = by === 'code' ? c.code : c.name;
    const out = p ? `${p} / ${own}` : own;
    memo.set(code, out);
    return out;
  };
  return path;
}

/** Danh mục lớn không tải hết về trình duyệt: mỗi trang tối đa ngần này mặt hàng, ít hơn thì không hiện thanh trang. */
const TRANG_MAT_HANG = 5000;

export function ProductsPage() {
  // [2026-12-15 10:21 AM Võ Hoàng] PHASE-047 — S047-38: nút "Mã lỗi" rời dòng tiêu đề (bị ẩn theo §3g) thành mục "Mã lỗi…" của Thêm ▾ (useMaLoi); người chỉ xem vẫn mở được (đóng góp)
  const maLoi = useMaLoi({ entity: 'item', logEntity: 'catalog/products', ten: 'mặt hàng' });
  const { can } = useAuth();
  const canWrite = can('catalog:write');
  const [group, setGroup] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<(Partial<Product> & { isNew?: boolean; khai?: string }) | null>(null);
  const [nhapExcel, setNhapExcel] = useState(false);
  useThemTuDiaChi(() => setEditing({ isNew: true, groupCode: group }), canWrite);
  const nb = useNutBang();
  const viewRef = useRef<Product[]>([]);
  const classes = { brand: useClasses('brand'), industry: useClasses('industry'), group: useClasses('group'), type: useClasses('type') };
  // [2026-11-16 kiennt] bỏ thanh lọc trên (tìm, ngày thêm, trạng thái): lọc theo từng cột ở bảng (đóng góp)
  const params = { page, pageSize: TRANG_MAT_HANG, group: group ?? undefined, status: 'all', anTaiSan: '1' };
  const q = useQuery({ queryKey: ['products', params], queryFn: () => api.getPage<Product[]>('/api/v1/products', params), placeholderData: keepPreviousData });
  const groupPath = useMemo(() => pathOf(classes.group.data ?? []), [classes.group.data]);
  // [2026-12-08 09:30 AM Nguyễn Văn Thủy] DM — mũi tên ▾ nút Thêm: chọn thẳng kiểu khai báo (Hàng hoá, từng nhóm mã linh động cấp 1, Mã biến thể)
  //   hoặc thêm vào nhóm đang chọn ở cây bên trái; bấm thẳng nút Thêm vẫn như cũ (đóng góp)
  const menuThem = useMemo(() => {
    const ds = classes.group.data ?? [];
    const by = new Map(ds.map((c) => [c.code, c]));
    const linhDongTren = (code: string | null) => { for (let x = code ? by.get(code) : undefined, n = 0; x && n < 50; x = x.parentCode ? by.get(x.parentCode) : undefined, n++) if (x.parentCode && by.get(x.parentCode)?.flexibleCode) return true; return false; };
    const thuTu = (r?: string | null) => { const i = VAI_TRO.indexOf(r ?? ''); return i < 0 ? 99 : i; };
    const goc = ds.filter((c) => c.flexibleCode && c.isActive && !linhDongTren(c.code) && !VAI_TRO_TAI_SAN.has(c.role ?? '')).sort((a, b) => thuTu(a.role) - thuTu(b.role) || a.name.localeCompare(b.name, 'vi'));
    const m = [
      ...(group && by.get(group) ? [{ key: 'nhom', label: `Vào nhóm đang chọn: ${by.get(group)!.name}`, onClick: () => setEditing({ isNew: true, groupCode: group }) }] : []),
      { key: 'HH', label: 'Hàng hoá', onClick: () => setEditing({ isNew: true, khai: 'HH' }) },
      ...goc.map((g) => ({ key: g.code, label: g.name, onClick: () => setEditing({ isNew: true, khai: g.code }) })),
      { key: 'BT', label: 'Mã biến thể', onClick: () => setEditing({ isNew: true, khai: 'BT' }) },
    ];
    return m;
  }, [classes.group.data, group]);

  // HỌ MÃ (1 cấp, mã cha lưu ở mặt hàng — quét theo mã hoặc chọn tay): mã con xếp ngay dưới mã cha, thụt vào; mã cha ghi số mã con.
  // Mã cha không có trong danh sách đang lọc thì mã con hiện như thường. Phân tích đặt hàng cộng dồn cả họ vào mã cha.
  const fam = useMemo(() => {
    const list = q.data?.data ?? [];
    const cat = new Set(list.map((p) => p.sku));
    const parent = new Map(list.map((p) => [p.sku, p.parentSku && cat.has(p.parentSku) ? p.parentSku : p.sku]));
    const kids = new Map<string, Product[]>();
    for (const p of list) { const par = parent.get(p.sku)!; if (par !== p.sku) kids.set(par, [...(kids.get(par) ?? []), p]); }
    const rows: Product[] = [];
    for (const p of list) if (parent.get(p.sku) === p.sku) rows.push(p, ...(kids.get(p.sku) ?? []));
    return { rows, parent, kids };
  }, [q.data]);
  const isChild = (p: Product) => fam.parent.get(p.sku) !== p.sku;
  // [2026-11-17 05:37 PM kiennt] DM10 — chế độ sửa thuế GTGT: lưới thêm cột tích, tích mặt hàng cần sửa, chọn thuế, Ghi xong ẩn (đóng góp)
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: cột tích luôn có (useChonDong); Sửa thuế GTGT là việc trên dòng đã tích, mở thanh chọn thuế (đóng góp)
  const ch = useChonDong(fam.rows, (p) => p.sku);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: In tem cho các mặt hàng đã tích (trước: mã đang chọn) hoặc mọi dòng đang hiện (đóng góp)
  // In tem: mặt hàng đang chọn hoặc mọi dòng đang hiện trên lưới (sau tìm, lọc); số tem mỗi mã.
  const [labelScope, setLabelScope] = useState<'sel' | 'view'>('sel');
  const [labelCopies, setLabelCopies] = useState(1);
  const labelDocs = async () => {
    const list = labelScope === 'sel' ? ch.daChon : viewRef.current;
    if (!list.length) return [];
    if (list.length > 200 && !window.confirm(`In tem cho ${num(list.length)} mặt hàng (× ${labelCopies} tem)? Phải nạp chi tiết từng mặt hàng nên hơi lâu.`)) return [];
    return loadLabelItems(list.map((p) => p.sku), labelCopies);
  };
  const [suaThue, setSuaThue] = useState(false);
  const [kqThue, setKqThue] = useState<KetQuaSuaThue | null>(null);
  const thoatSuaThue = () => setSuaThue(false);
  const tr = useThungRacDanhSach('products', 'Mặt hàng');
  const bl = useBoLoc({ xem: tr.xem, group }, (v) => { tr.setXem(v.xem); setGroup(v.group); setPage(1); ch.boChon(); }, { xem: 'dung' as const, group: null as string | null });
  const tongMH = Number(q.data?.meta?.total ?? 0);
  const quyTac = useQuyTac('item').data ?? [];
  const columns: Column<Product>[] = [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 150, render: (p) => (isChild(p)
      ? <span style={{ paddingLeft: 14 }} title={`Mã con của ${fam.parent.get(p.sku)} (họ mã)`}><span className="muted">└ </span>{p.sku}</span>
      : <span>{p.sku}{fam.kids.get(p.sku)?.length ? <span className="badge badge-gray" style={{ marginLeft: 4, fontSize: 10 }} title={`Mã cha của: ${fam.kids.get(p.sku)!.map((k) => k.sku).join(', ')}`}>+{fam.kids.get(p.sku)!.length}</span> : null}</span>) },
    { key: 'name', header: 'Tên hàng', width: 280, render: (p) => <>{p.isDraft && <span className="badge badge-warn" style={{ marginRight: 6 }} title={`Nháp — chưa dùng được trên chứng từ. Còn thiếu: ${(p.draftCodes ?? []).join(', ')}`}>Nháp</span>}{isChild(p) ? <span style={{ paddingLeft: 14 }} className="muted">{p.name}</span> : p.name}</> },
    // [2026-11-19 Nguyễn Văn Thủy] Tình trạng theo bộ quy tắc: Đủ / Thiếu N, rê chuột thấy quy tắc chưa đạt ✗ và đã qua ✓ (docs/nghiep-vu/25) (đóng góp)
    { key: 'tinhTrang', header: 'Tình trạng', width: 95, hidden: true, title: 'Theo bộ quy tắc khai báo mặt hàng: Đủ / Thiếu N (rê chuột xem quy tắc chưa đạt và đã qua; mã lỗi tra ở HT19)', value: (p) => ((p.draftCodes ?? []).length ? `Thiếu ${(p.draftCodes ?? []).length}` : 'Đủ'), render: (p) => <TinhTrang codes={p.draftCodes ?? []} rules={quyTac} draft={p.isDraft} /> },
    // [2026-11-16 kiennt] dễ nhìn: Nhóm hàng hiện tên nhóm cuối (rê chuột xem đường dẫn; lọc vẫn theo cả đường dẫn); cột tạo ẩn, "Lúc" → "Ngày" (đóng góp)
    { key: 'groupCode', header: 'Nhóm hàng', width: 200, value: (p) => groupPath(p.groupCode), render: (p) => { const full = groupPath(p.groupCode); return <span title={full}>{full.split(' / ').pop()}</span>; } },
    // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — bỏ cột Loại hàng: cột Phân loại = nhóm cấp 1 của danh mục hàng hoá, dịch vụ (ngành hàng / Dịch vụ / CCDC / TSCĐ…), lọc theo cột (đóng góp)
    { key: 'phanLoai', header: 'Phân loại', width: 150, title: 'Nhóm cấp 1 của danh mục hàng hoá, dịch vụ (ngành hàng, Dịch vụ, CCDC, TSCĐ…)', value: (p) => { const x = groupPath(p.groupCode).split(' / '); return (/^nhóm hàng$/i.test(x[0] ?? '') ? x[1] : x[0]) ?? ''; } },
    { key: 'unit', header: 'ĐVT', width: 70 },
    // [2026-11-20 kiennt] NT-DM-014 — cột Barcode, ẩn sẵn (bật ở nút Cột; bật thì tệp Xuất có cột này, nhập lại được) (đóng góp)
    { key: 'barcode', header: 'Barcode', type: 'code', width: 140, hidden: true, value: (p) => p.barcode ?? '' },
    // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng, ẩn sẵn; bật thì tệp Xuất có 2 cột này, nhập lại được (đóng góp)
    { key: 'shelfLife', header: 'Thời hạn sử dụng', width: 120, hidden: true, title: 'Khai ở form mặt hàng. Tháng = 30 ngày, năm = 365 ngày — phiếu nhập tự tính hạn dùng', value: (p) => (p.shelfLife ? `${p.shelfLife.value} ${SHELF_LIFE_UNITS[p.shelfLife.unit].label}` : '') },
    { key: 'shelfLifeBasis', header: 'HSD tính từ', width: 100, hidden: true, title: 'Mốc tính hạn dùng: NSX (ngày sản xuất trên dòng phiếu) hoặc Ngày nhập (ngày phiếu nhập)', value: (p) => (p.shelfLife ? (p.shelfLife.basis === 'mfg' ? 'NSX' : 'Ngày nhập') : '') },
    // [2026-11-12 Nguyễn Văn Thủy] một cột Thuế GTGT (%) thay Mã VAT ra / vào, TTĐB (đóng góp)
    // [2026-11-30 04:20 PM kiennt] NT-DM-021 — mặt hàng chưa khai thuế hiện "Chưa khai" để lọc theo cột (đóng góp)
    { key: 'taxOutCode', header: 'Thuế GTGT (%)', width: 100, title: 'Loại thuế GTGT (dùng chung bán và mua — NT-DM-012); "Chưa khai" = máy bán POS không bán được, chứng từ phải chọn thuế tay', value: (p) => !p.taxOutCode ? 'Chưa khai' : ({ KCT: 'KCT', '0': '0%', '5': '5%', '8': '8%', '10': '10%', KKKN: 'KKKN', R00K: 'KCT', R00: '0%', R05: '5%', R08: '8%', R10: '10%' } as Record<string, string>)[p.taxOutCode ?? ''] ?? (p.taxOutCode ?? '') },
    // [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: cột Khai thuế, ẩn sẵn; bật thì tệp Xuất có cột này (nhập Excel chưa nhận cột — đợt sau) (đóng góp)
    { key: 'declareTax', header: 'Khai thuế', width: 90, hidden: true, title: 'Có = Khai thuế (mặc định): lên hoá đơn điện tử, kê khai GTGT; Không = bán vẫn ghi doanh thu, giá vốn, tồn nhưng không lên hoá đơn. Khai ở form mặt hàng; mã đuôi Z luôn Không', value: (p) => (p.declareTax === false ? 'Không' : 'Có') },
    // [2026-11-26 07:20 PM Nguyễn Văn Thủy] DM10 — bỏ hẳn cột 'Nhóm hạch toán (cũ)' khỏi danh sách và nút Cột (tài khoản theo Nhóm hàng / Quy tắc hạch toán ACC41), tránh bật nhầm gây khó hiểu (đóng góp)
    // [2026-11-12 Nguyễn Văn Thủy] Trạng thái sản phẩm thay ô Theo dõi: Đang hoạt động / Chờ duyệt / Ngừng hoạt động (đóng góp)
    // [2026-11-12 Nguyễn Văn Thủy] truy vết: người tạo, lúc tạo (0114) (đóng góp)
    { key: 'isActive', header: 'Trạng thái', width: 130, title: 'Đang hoạt động · Chờ duyệt (mặt hàng nháp, chưa dùng được trên chứng từ) · Ngừng hoạt động', value: (p) => trangThai(p), render: (p) => <span className={`badge ${!p.isActive ? 'badge-gray' : p.isDraft ? 'badge-warn' : 'badge-ok'}`}>{trangThai(p)}</span> },
    { key: 'createdBy', header: 'Người tạo', width: 140, hidden: true, title: 'Người thêm mặt hàng; "Hệ thống (…)" = thêm tự động', value: (p) => p.createdBy ?? '' },
    { key: 'createdAt', header: 'Ngày tạo', width: 140, hidden: true, title: 'Thời điểm thêm mặt hàng', value: (p) => (p.createdAt ? new Date(p.createdAt).toLocaleString('vi-VN', { hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '') },
    { key: 'updatedBy', header: 'Người sửa', width: 140, title: 'Người sửa lần cuối', value: (p) => p.updatedBy ?? '' },
    { key: 'updatedAt', header: 'Ngày sửa', width: 140, title: 'Thời điểm sửa lần cuối', value: (p) => (p.updatedAt ? new Date(p.updatedAt).toLocaleString('vi-VN', { hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '') },
    { key: 'sourceSystem', header: 'Nguồn', width: 130, hidden: true, value: (p) => SOURCE[p.sourceSystem] ?? p.sourceSystem },
  ];

  return (
    <>
      <PageHeader title="Danh sách hàng hoá, dịch vụ" code="DM10" subtitle="Danh mục hàng chuẩn: thông tin, đơn vị tính + tỉ lệ quy đổi, giá bán bảng giá công ty / chi nhánh, trạng thái bán — hệ thống bán hàng kéo về" helpKey="mat-hang" />
      {maLoi.hop}
      <div className="card">
          {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm ▾ (kiểu khai báo) · Làm mới · Nhập Excel · Xuất Excel · In · Bộ lọc (Nhóm hàng, Đang dùng / Đã xoá) · Cột · Hướng dẫn;
              khung Nhóm hàng kéo giãn bên trái thôi dùng — chọn nhóm trong ngăn Bộ lọc (đóng góp) */}
          <ThanhDanhSach huongDan="mat-hang"
            them={{ chinh: canWrite ? { key: 'them', label: 'Thêm mặt hàng', onClick: () => setEditing({ isNew: true, groupCode: group }) } : undefined, luaChon: [...(canWrite ? menuThem : []), maLoi.luaChon] }}
            lamMoi={() => { void q.refetch(); void tr.refetch(); }}
            nhapExcel={canWrite ? () => setNhapExcel(true) : undefined}
            bang={nb}
            boLoc={bl.boLoc(<>
              <OXemThungRac value={bl.nhap.xem} onChange={(v) => bl.dat('xem', v)} so={tr.so} />
              <div className="field"><label>Nhóm hàng</label>
                {classes.group.isLoading ? <Loading /> : <GroupTree classes={(classes.group.data ?? []).filter((c) => !VAI_TRO_TAI_SAN.has(c.role ?? ''))} value={bl.nhap.group} onChange={(g) => bl.dat('group', g)} />}
              </div>
            </>)}
            chon={tr.dangXoa ? tr.chon : { so: ch.so, boChon: () => { ch.boChon(); thoatSuaThue(); }, thaoTac: <>
              {canWrite && <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? 'Mở để sửa' : 'Chọn đúng một dòng để sửa'} onClick={() => mot && setEditing(mot)}>Sửa</button>}
              {canWrite && <button type="button" className={`btn btn-sm${suaThue ? ' btn-primary' : ''}`} onClick={() => { if (suaThue) thoatSuaThue(); else { setKqThue(null); setSuaThue(true); } }} title={suaThue ? 'Thoát chế độ sửa thuế' : 'Đổi thuế suất GTGT một lần cho các mặt hàng đã tích'}>Sửa thuế GTGT</button>}
              <NutInTem chon={ch.daChon} viewCount={() => viewRef.current.length} scope={labelScope} setScope={setLabelScope} copies={labelCopies} setCopies={setLabelCopies} getDocs={labelDocs} />
              {tr.nutXoa(ch.daChon.map((p) => ({ key: p.sku, label: p.name })), ch.so > 0 && ch.so === tongMH, ch.boChon)}
            </> }} />
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          <AutoCreatedBanner />
          {suaThue && ch.so > 0 && !tr.dangXoa && <ThanhSuaThue rows={ch.daChon} onBoTich={() => { ch.boChon(); thoatSuaThue(); }} onThoat={thoatSuaThue} onXong={(kq) => { setKqThue(kq); thoatSuaThue(); ch.boChon(); }} />}
          {kqThue && (
            <div className={`alert ${kqThue.loi.length ? 'alert-warn' : 'alert-info'}`} style={{ marginBottom: 6 }}>
              Đã đổi thuế suất {kqThue.nhan} cho {num(kqThue.tong - kqThue.loi.length)}/{num(kqThue.tong)} mặt hàng{kqThue.loi.length ? `, lỗi ${kqThue.loi.length}:` : '.'}
              <button type="button" className="btn btn-xs btn-ghost" style={{ marginLeft: 8 }} onClick={() => setKqThue(null)}>Đóng</button>
              {kqThue.loi.length > 0 && <ul style={{ maxHeight: 140, overflowY: 'auto', margin: '4px 0 0 18px', fontSize: 12 }}>{kqThue.loi.map((l) => <li key={l}>{l}</li>)}</ul>}
            </div>
          )}
          {tr.dangXoa ? tr.luoi(nb) : q.isLoading ? <Loading /> : (
            <DataGrid
              gon
              columnsRef={nb.cot}
              storageKey="dm10-v5"
              exportName="mat-hang"
              groupable
              exportRef={nb.xuat}
              viewRef={viewRef}
              rows={fam.rows}
              rowKey={(p) => p.sku}
              onRowDoubleClick={(p) => canWrite && setEditing(p)}
              rowClassName={(p) => (p.isActive ? '' : 'muted')}
              footerLabel={false}
              emptyText="Chưa có mặt hàng. Bấm Khôi phục dữ liệu chuẩn để nạp danh mục mặt hàng chuẩn của công ty; mặt hàng mới cũng tự thêm khi chứng từ mang mã hàng mới hoặc hệ thống bán hàng đồng bộ qua API."
              columns={[ch.cot, ...columns]}
            />
          )}
          {!tr.dangXoa && tongMH > TRANG_MAT_HANG && <Pager page={page} pageSize={TRANG_MAT_HANG} total={tongMH} onPage={setPage} />}
      </div>
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('mat-hang')!} onClose={() => setNhapExcel(false)} />}
      {editing && <ProductFullForm sku={editing.isNew ? null : editing.sku ?? null} initial={editing.isNew ? { groupCode: editing.groupCode ?? null } : undefined} {...(editing.isNew && editing.khai ? { khaiBanDau: editing.khai } : {})} classes={{ brand: classes.brand.data ?? [], industry: classes.industry.data ?? [], group: classes.group.data ?? [], type: classes.type.data ?? [] }} groupPath={groupPath} onClose={() => setEditing(null)} />}
    </>
  );
}

// [2026-11-16 kiennt] In tem gọn: một nút "In tem ▾" mở bảng nhỏ chọn phạm vi, số tem mỗi mã, mẫu tem (đóng góp)
/**
 * Bảng luôn gắn trong cây (chỉ ẩn / hiện) để lệnh in đang chạy của PrintButton không bị gỡ khi đóng bảng.
 * Bấm ra ngoài thì đóng. Mẫu tem chọn ở ô Mẫu tem (nhớ làm mặc định khi in).
 */
function NutInTem({ chon, viewCount, scope, setScope, copies, setCopies, getDocs }: {
  chon: Product[]; viewCount: () => number; scope: 'sel' | 'view'; setScope: (s: 'sel' | 'view') => void;
  copies: number; setCopies: (n: number) => void; getDocs: () => Promise<LabelItem[]>;
}) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  // Mẫu tem chọn ngay trong bảng (ô chọn), không mở thêm danh sách mẫu thứ hai; mẫu tắt ở HT05 không hiện.
  const resolved = resolveScreen('DM10', PRODUCT_LABEL_TEMPLATES, useEffectivePrintSettings().data);
  // Thứ tự: mẫu vừa chọn ở ô → mặc định đặt ở HT05 → mẫu nhớ trên máy → mẫu đầu (như PrintButton).
  const [mau, setMau] = useState('');
  const coMau = (id: string | null | undefined) => (id && resolved.templates.some((x) => x.template.id === id) ? id : undefined);
  const nho = (() => { try { return window.localStorage.getItem('print-default:DM10'); } catch { return null; } })();
  const mauId = coMau(mau) ?? coMau(resolved.defaultId) ?? coMau(nho) ?? resolved.templates[0]?.template.id ?? '';
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { const t = e.target as HTMLElement; if (!box.current?.contains(t)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const n = scope === 'sel' ? chon.length : viewCount();
  return (
    <span className="in-tem" ref={box}>
      <button type="button" className={`btn btn-sm${open ? ' active' : ''}`} aria-expanded={open} title="In tem mã vạch / tem kệ" onClick={() => setOpen((o) => !o)}><Tag size={14} /> In tem <ChevronDown size={13} /></button>
      <div className="in-tem-pop" hidden={!open} data-view-ok>
        <b>In tem mã vạch</b>
        <label className="radio"><input type="radio" name="in-tem-pham-vi" checked={scope === 'sel'} onChange={() => setScope('sel')} /> {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: các mã đã tích (đóng góp) */}Mã đã chọn{chon.length === 1 ? <span className="muted mono"> {chon[0]!.sku}</span> : <span className="muted"> ({num(chon.length)})</span>}</label>
        <label className="radio"><input type="radio" name="in-tem-pham-vi" checked={scope === 'view'} onChange={() => setScope('view')} /> Mọi dòng đang hiện <span className="muted">({num(viewCount())})</span></label>
        <label className="in-tem-so">Mẫu tem
          <select className="select input" value={mauId} onChange={(e) => setMau(e.target.value)}>
            {resolved.templates.map((x) => <option key={x.template.id} value={x.template.id}>{x.template.name}</option>)}
          </select>
        </label>
        <label className="in-tem-so">Số tem mỗi mã
          <input className="input num" type="number" min={1} max={500} value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(500, Math.floor(Number(e.target.value)) || 1)))} />
        </label>
        <div className="in-tem-foot">
          <span className="muted">{n ? `${num(n * copies)} tem` : 'Chưa có mã để in'}</span>
          <PrintButton screen="DM10" label="In tem" small templateId={mauId} templates={PRODUCT_LABEL_TEMPLATES} disabled={!n} title={!n ? t("bang:khoa.none_selected") : undefined} getDocs={getDocs} />
        </div>
      </div>
    </span>
  );
}
