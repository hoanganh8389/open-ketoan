/**
 * Form trọn một mặt hàng (DM10) — khai ở phần mềm kế toán làm chuẩn, hệ thống bán hàng kéo về để hiển thị / bán.
 * Gộp các màn lẻ của hệ thống bán hàng vào một chỗ, bốn thẻ:
 *   Thông tin        mã hàng (sinh theo 3 cấp nhóm + số thứ tự), tên, nhóm / ngành / nhãn, barcode, xuất xứ, khối lượng,
 *                    ảnh, mô tả, ghi chú
 *   ĐVT & giá bán    đơn vị tính + tỉ lệ quy đổi (tỉ lệ 1 = đơn vị nhỏ nhất, chọn đơn vị bán chính) và giá theo từng đơn vị ở
 *                    bảng giá công ty + các bảng giá chi nhánh (thêm cột bảng giá cần khai; nút điền theo tỉ lệ)
 *   Trạng thái       hàng chính (chỉ bán theo giá công ty), sữa < 24 tháng, không được bán, BIT1, đang theo dõi
 *   Kế toán          thuế suất GTGT (tự đặt mã VAT ra / vào chuẩn; mã chi tiết gập lại), thuế TTĐB (tài khoản theo ACC41, không khai trên mặt hàng).
 *                    Không chịu thuế (KCT) là một lựa chọn thuế suất — máy chủ suy cờ KCT từ mã VAT ra.
 * Lưu một lần: PUT /api/v1/catalog/products/:sku (đơn vị tính thay cả bộ; ô giá để trống = chưa khai giá).
 */
import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@bizcity/web-shell/i18n';
import { CayNhomHang, VAI_TRO_TAI_SAN, capToiThieu, indexNhom, useCapNhom, useNhomHang } from '@/components/CayNhomHang';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Field, Loading, Modal, NumInput, useViewAgain } from '@/components/ui';
import { AnhMatHang } from './AnhMatHang';
import { ItemPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { GroupTree } from './GroupTree';
import { ChonThue, nhanLoai } from '@/lib/thueGtgt';
import { HelpDrawer } from '@/components/HelpDrawer';
// [2026-11-05 02:20 PM Nguyễn Văn Thủy] PHASE-026 — S026-23: đổi mã, gộp mã, lịch sử (đóng góp)
import { LichSuMatHang } from './DoiMaGopMa';
// [2026-11-07 05:50 PM Nguyễn Văn Thủy] PHASE-026 — mã số cha – con GĐ 1: ô Biến thể, Loại hàng ở thẻ Thông tin, nút Thêm sản phẩm con (đóng góp)
// [2026-11-09 10:00 AM Nguyễn Văn Thủy] PHASE-026 — bỏ tạo mã có đuôi (chọn đuôi, ChonDuoiMa): mọi biến thể là sản phẩm con; ô Biến thể sửa được (đóng góp)
// [2026-11-09 07:00 PM Nguyễn Văn Thủy] PHASE-026 — mã cha không có ô Biến thể; thẻ Thông tin gọn: giải thích vào rê chuột, ẩn ngành / nhãn khi đã theo nhóm (đóng góp)
import { TrungTen, useSameName } from './TenTrung';
import { PRODUCT_TABS } from '../../phan-he/product-tabs';
import { useEnabledModules } from '../../layout/useAppMenu';
import { DvtQuyDoi, GiaBan } from './DvtGiaBan';
import { skuInfo, shelfLifeText, SHELF_LIFE_BASES, SHELF_LIFE_UNITS, type ShelfLife, type ShelfLifeUnit } from '@bizcity/mua-hang-domain';
import { flashSaved, savedNote, useCatalogWhy, useWarnAck } from '@/components/WhyPanel';
import { KetQuaKiem } from '@/components/KetQuaKiem';
import { boKiemForm, ghiLoiForm } from '@/lib/kiemForm';
import type { CatalogWarnAck } from '@ketoan/contracts';
import { NgayInput } from '@/components/NgayInput';
import { useGoiYLai } from './GiaTheoTyLeLai';
import { num, parseNum as docSoNhap } from '@/lib/format';
import { BangDong } from '@/components/khung';

type ClassKind = 'brand' | 'industry' | 'group' | 'type';
export interface ItemClassLite { code: string; name: string; parentCode: string | null; isActive: boolean; skuCode?: string; /** Loại hàng (0201): mặc định theo dõi lô cho mặt hàng mới. */ trackIdentifier?: boolean; nature?: string | null; purchasePurposeCode?: string | null; /** Nhóm mã linh động / cố định / vai trò cây (0222). */ flexibleCode?: boolean; isFixed?: boolean; role?: string | null }
interface TaxCode { code: string; name: string; direction: string; isActive: boolean; rate?: number; isLegacy?: boolean; reportGroup: string }
interface PriceList { code: string; name: string; isCompany: boolean; isActive: boolean; branchCodes: string[] }
interface Unit { unit: string; ratio: number; isDefault: boolean; isPurchaseDefault?: boolean; weightKg: number | null; note: string }
interface Price { priceListCode: string; unit: string; price: number | null; isDefaultUnit: boolean; note: string }
interface FullProduct {
  sku: string; name: string; unit: string; note: string;
  groupCode: string | null; industryCode: string | null; brandCode: string | null; typeCode: string | null;
  taxOutCode: string | null; taxInCode: string | null; exciseRate: number | null; isActive: boolean;
  barcode: string; imageUrl: string; description: string; weightKg: number | null; origin: string;
  isMain: boolean; isUnder24m: boolean; noSale: boolean; exportAdjust: boolean; isKct: boolean; trackIdentifier: boolean;
  /** Mã hàng cha (họ mã 1 cấp); null = không có. */
  parentSku?: string | null;
  /** Biến thể: phần mềm tự suy theo mã (0111), không sửa trên form. */
  variantCode?: string;
  /** Gửi lên thuế; Biến thể Nội bộ luôn tắt. [2026-11-09 07:30 PM Nguyễn Văn Thủy] PHASE-026 — ô Gửi lên thuế (0093) (đóng góp) */
  sendToTax?: boolean;
  /** Đã có nhập xuất: khoá ô Gửi lên thuế. [2026-11-10 09:00 AM Nguyễn Văn Thủy] PHASE-026 — khoá ô Gửi lên thuế khi mặt hàng đã có nhập xuất (đóng góp) */
  hasMovements?: boolean;
  /** Khai thuế (0246): true = khai thuế, false = không khai thuế; mã đuôi Z luôn không. [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026 (đóng góp) */
  declareTax?: boolean;
  /** Thời hạn sử dụng (0194); null = không khai. [2026-11-30 11:17 AM kiennt] NT-DM-020 (đóng góp) */
  shelfLife?: ShelfLife | null;
  /** Tỷ lệ lãi yêu cầu (%) — bảng giá tự động; null = lấy nhóm / nhãn / ngành. [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN (0242) (đóng góp) */
  saleMarkupPct?: number | null;
  units: Unit[]; prices: Price[];
  /** Nháp (PHASE-024): khai báo còn lỗi chặn, chưa dùng được trên chứng từ. */
  isDraft?: boolean; draftCodes?: string[];
}
interface SkuPreview { sku: string; prefix: string; segments: { level: number; code: string; name: string; skuCode: string; source?: 'declared' | 'inferred' | 'new' }[]; industryCode: string; brandCode: string }

const EMPTY: FullProduct = {
  sku: '', name: '', unit: '', note: '', groupCode: null, industryCode: null, brandCode: null, typeCode: null,
  taxOutCode: null, taxInCode: null, exciseRate: null, isActive: true,
  barcode: '', imageUrl: '', description: '', weightKg: null, origin: '', shelfLife: null,
  // [2026-12-11 10:00 PM Nguyễn Văn Thủy] GIABAN — mặt hàng mới mặc định Hàng chính (bán theo giá công ty); người khai bỏ tích nếu cần giá chi nhánh (đóng góp)
  isMain: true, isUnder24m: false, noSale: false, exportAdjust: false, isKct: false, trackIdentifier: false,
  declareTax: true, // [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: mặt hàng mới mặc định Khai thuế (đóng góp)
  units: [{ unit: '', ratio: 1, isDefault: true, weightKg: null, note: '' }], prices: [],
};

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '' : num(n));
// [2026-12-19 11:59 PM Võ Hoàng] PHASE-047 — I18N đợt 2: ô nhập đọc số theo ngôn ngữ đang chọn (parseNum của lib/format), khớp số đang hiện (đóng góp)
const parseNum = (s: string): number | null => {
  const n = docSoNhap(s);
  return n;
};

/** startTab / startEditing: mở thẳng một thẻ ở chế độ sửa (ví dụ "+ĐVT" trên phiếu mua mở thẻ ĐVT). */
// [2026-11-19 Nguyễn Văn Thủy] câu báo của form → mã trong bộ quy tắc mặt hàng (docs/nghiep-vu/25): form và máy chủ thống kê chung một bộ mã (đóng góp)
const MA_FORM: [RegExp, string][] = [
  [/Mã mới hay Mã biến thể/, 'ITEM-BLOCK-021'], [/mã cha|Mã cha|biến thể/, 'ITEM-BLOCK-008'], [/nhóm hàng|Nhóm hàng/, 'ITEM-BLOCK-010'],
  [/Chưa có mã hàng|Chưa nhập mã hàng/, 'ITEM-BLOCK-019'], [/chỉ gồm chữ số và chữ cái/, 'ITEM-BLOCK-020'], [/chữ ở đầu|chữ ở cuối/, 'ITEM-BLOCK-007'],
  [/Chưa nhập tên/, 'ITEM-BLOCK-003'], [/Tên hàng tối đa/, 'ITEM-BLOCK-004'], [/Tên hàng trùng/, 'ITEM-BLOCK-005'], [/thuế suất/, 'ITEM-HINT-004'],
  [/đơn vị tính nhỏ nhất|Chưa khai đơn vị tính/, 'ITEM-BLOCK-001'], [/Tối đa 10 đơn vị tính/, 'ITEM-BLOCK-017'], [/chưa chọn nhà cung cấp/, 'ITEM-BLOCK-022'], [/giá bán/, 'ITEM-BLOCK-023'],
];
const maLoiForm = (msg: string) => MA_FORM.find(([re]) => re.test(msg))?.[1] ?? 'ITEM-FORM';

// [2026-11-27 03:55 PM Nguyễn Văn Thủy] MH22 — thêm nhanh mặt hàng từ dòng hoá đơn NCC: điền sẵn tên, ĐVT, thuế suất, giá mua theo NCC (đóng góp)
/** Gợi ý khi thêm mới từ chứng từ (vd dòng hoá đơn NCC): thuế suất % (tìm loại thuế cùng mức) và dòng giá mua theo NCC. */
export interface GoiYThemHang { taxRate?: number | null; ncc?: NccTam[] }
export function ProductFullForm({ sku, initial, classes, groupPath, onClose, startTab, startEditing, onSaved, goiY, khaiBanDau }: {
  sku: string | null; // null = thêm mới
  /** [2026-12-08 09:30 AM Nguyễn Văn Thủy] DM — mở thẳng một kiểu khai báo (chọn ở mũi tên nút Thêm): 'HH' hàng hoá, mã nhóm linh động, 'BT' mã biến thể (đóng góp) */
  khaiBanDau?: string;
  initial?: Partial<FullProduct>;
  classes: Record<ClassKind, ItemClassLite[]>;
  groupPath: (c: string | null) => string;
  onClose: () => void;
  startTab?: string;
  startEditing?: boolean;
  /** Thêm mới xong: báo mã vừa ghi (ô chọn mặt hàng trên chứng từ tự điền). */
  onSaved?: (sku: string) => void;
  goiY?: GoiYThemHang;
}) {
  const { t } = useT();
  const qc = useQueryClient();
  const isNew = sku === null;
  const [tab, setTab] = useState<string>(startTab ?? 'info');
  // [2026-11-12 Nguyễn Văn Thủy] thêm mới: chọn Mã mới hay Mã biến thể (theo mã cha) (đóng góp)
  // Mở từ nhóm hàng (đã có nhóm): vào thẳng Mã mới, mã tự sinh theo nhóm.
  const [kind, setKind] = useState<'' | 'new' | 'variant'>(isNew && !initial?.groupCode ? '' : 'new');
  const [parentErr, setParentErr] = useState('');
  // [2026-11-12 Nguyễn Văn Thủy] thêm mới: giá mua theo NCC khai trước khi ghi, ghi cùng mặt hàng (đóng góp)
  const [nccRows, setNccRows] = useState<NccTam[]>(() => (isNew ? goiY?.ncc ?? [] : []));
  const enabled = useEnabledModules();
  const extraTabs = PRODUCT_TABS.filter((t) => !enabled || enabled.has(t.module));
  const buyTab = extraTabs.find((t) => t.key === 'gia-mua');
  const [v, setV] = useState<FullProduct>({ ...EMPTY, ...initial });
  const [skuHint, setSkuHint] = useState<SkuPreview | null>(null);
  const [skuErr, setSkuErr] = useState('');
  // Mã tự sinh theo nhóm (auto) hay người dùng gõ tay (không ghi đè mã gõ tay khi đổi nhóm).
  const [skuAuto, setSkuAuto] = useState(!initial?.sku);
  const [help, setHelp] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [taxDetail, setTaxDetail] = useState(false);
  const set = (p: Partial<FullProduct>) => setV((x) => ({ ...x, ...p }));
  // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — DANH MỤC HÀNG HOÁ, DỊCH VỤ (0222), bỏ Loại hàng: thêm mới hỏi "Khai báo gì" — Hàng hoá (nhóm 3 cấp,
  //   mã số theo nhóm, có giá bán) hoặc một nhóm MÃ LINH ĐỘNG cấp 1 (Dịch vụ, CCDC, Chi phí trả trước, TSCĐ, TSCĐ vô hình, nhóm tự tạo…):
  //   chọn là điền sẵn nhóm, mã = ghép tiền tố + số thứ tự kế tiếp, không bắt khai giá bán (đóng góp)
  const byNhom = useMemo(() => new Map(classes.group.map((c) => [c.code, c])), [classes.group]);
  const duongLen = (code: string | null | undefined) => { const up: ItemClassLite[] = []; for (let x = code ? byNhom.get(code) : undefined, n = 0; x && n < 50; x = x.parentCode ? byNhom.get(x.parentCode) : undefined, n++) up.unshift(x); return up; };
  const tienTo = (code: string | null | undefined) => duongLen(code).filter((x) => x.flexibleCode && x.skuCode).map((x) => x.skuCode).join('');
  /** Nhóm linh động trên cùng của cây chứa nhóm này ('' = nhóm hàng hoá thường). */
  const gocLinhDong = (code: string | null | undefined) => duongLen(code).find((x) => x.flexibleCode)?.code ?? '';
  // [2026-12-08 09:00 PM Nguyễn Văn Thủy] DM — CCDC / TSCĐ / chi phí trả trước khai ở phân hệ Tài sản, không có ở đây (tài liệu 48) (đóng góp)
  const nhomKhai = classes.group.filter((c) => c.flexibleCode && c.isActive && !tienTo(c.parentCode) && !VAI_TRO_TAI_SAN.has(c.role ?? '')).sort((a, b) => thuTuVaiTro(a.role) - thuTuVaiTro(b.role) || a.name.localeCompare(b.name, 'vi'));
  const [khai, setKhai] = useState<string>(() => (isNew ? gocLinhDong(initial?.groupCode) || (initial?.groupCode ? 'HH' : '') : ''));
  const ngoaiHH = isNew && kind !== 'variant' ? Boolean(khai && khai !== 'HH') : Boolean(tienTo(v.groupCode));
  // [2026-12-11 11:30 PM Nguyễn Văn Thủy] DM10 — mã thuộc cây nhóm Dịch vụ: ĐVT không bắt buộc (không tồn kho) (đóng góp)
  const laDV = [...duongLen(v.groupCode), ...(khai ? [byNhom.get(khai)] : [])].some((x) => x?.role === 'service');
  const cayKhai = ngoaiHH ? classes.group.filter((c) => gocLinhDong(c.code) === (gocLinhDong(v.groupCode) || khai)) : classes.group.filter((c) => !gocLinhDong(c.code));
  const chonKhai = (code: string) => {
    setKhai(code); setKind('new');
    if (code !== 'HH') { set({ groupCode: code, industryCode: null, brandCode: null, noSale: true }); void genSku(code, true); }
  };
  const chonBienThe = () => { setKhai(''); setKind('variant'); set({ sku: '', groupCode: null }); };
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] DM — thêm nhanh từ phiếu mua: khai sẵn theo mục đích ('HH' hàng hoá, 'DICH_VU' = nhóm vai trò dịch vụ), bỏ bước "Khai báo gì?"; muốn đổi bấm Đổi (đóng góp)
  const daKhaiDau = useRef(false);
  useEffect(() => {
    if (!isNew || !khaiBanDau || daKhaiDau.current) return;
    if (khaiBanDau === 'BT') { daKhaiDau.current = true; chonBienThe(); return; }
    if (khaiBanDau === 'DICH_VU') { const dv = nhomKhai.find((c) => c.role === 'service'); if (!dv) return; daKhaiDau.current = true; chonKhai(dv.code); return; }
    daKhaiDau.current = true; chonKhai(khaiBanDau);
  }, [nhomKhai.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng: tích ô Thời hạn sử dụng mới khai; chọn mốc tính (radio) (NSX / ngày nhập) rồi mới khai số + đơn vị; mốc / đơn vị tạm giữ khi chưa gõ số (đóng góp)
  const [batHsd, setBatHsd] = useState(false);
  const [mocTam, setMocTam] = useState<ShelfLife['basis']>('mfg');
  const [dvTam, setDvTam] = useState<ShelfLifeUnit>('month');
  const coHsd = batHsd || Boolean(v.shelfLife);
  const mocHsd = v.shelfLife?.basis ?? mocTam;
  const dvHsd = v.shelfLife?.unit ?? dvTam;
  const tichHsd = (on: boolean) => { setBatHsd(on); if (!on) set({ shelfLife: null }); };
  const tichMoc = (b: ShelfLife['basis']) => { setMocTam(b); if (v.shelfLife) set({ shelfLife: { ...v.shelfLife, basis: b } }); };
  // [2026-12-05 02:20 AM Nguyễn Văn Thủy] DM10 — bỏ hẳn nhập dở / lưu nháp khi thêm mặt hàng: nháp giữ chỗ số mã, thêm mã mới bị nhảy số,
  // dễ nhầm. Thêm mới chỉ ghi khi đủ thông tin; đóng giữa chừng thì hỏi bỏ phần đang nhập (đóng góp)
  useEffect(() => { try { localStorage.removeItem('ketoan:nhap-mat-hang'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ → không có bản cũ để dọn */ } }, []);
  const daGo = isNew && Boolean(v.name.trim() || (v.sku.trim() && !skuAuto) || v.groupCode || v.units.some((u) => u.unit.trim()));
  const dong = () => {
    if (isNew && daGo && !window.confirm('Bỏ mặt hàng đang nhập?')) return;
    onClose();
  };

  const loaded = useQuery({ queryKey: ['catalog-product', sku], queryFn: () => api.get<FullProduct>(`/api/v1/catalog/products/${encodeURIComponent(sku!)}`), enabled: !isNew });
  const lists = useQuery({ queryKey: ['price-lists'], queryFn: () => api.get<PriceList[]>('/api/v1/catalog/price-lists'), staleTime: 60_000 }).data ?? [];
  const taxes = useQuery({ queryKey: ['tax-codes'], queryFn: () => api.get<TaxCode[]>('/api/v1/tax-codes'), staleTime: 60_000 }).data ?? [];

  // Mã mới chỉ gồm số (bỏ chữ cuối mã). Mã cũ có chữ vẫn sửa được, ô mã khoá.
  // [2026-12-21 06:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 D-MA-2: đơn vị giữ mã nguồn (next-sku trả free) — mã gõ tay, nhận cả dấu -, không bắt nhóm cấp 3 (đóng góp)
  const quyTacMa = useQuery({ queryKey: ['catalog-code-rule'], queryFn: () => api.get<{ rule: 'segmented' | 'free' }>('/api/v1/catalog/code-rule'), staleTime: 60_000 });
  const maTuDo = quyTacMa.data?.rule === 'free' && !ngoaiHH;
  // [2026-12-23 11:45 AM Nguyễn Văn Thủy] TRIEN-KHAI-DM — mặt hàng chọn tới cấp cuối theo cài đặt cấp nhóm (3 cấp → 3, 5 cấp → 5) (đóng góp)
  const capMin = capToiThieu(useCapNhom());
  const skuLetters = (ngoaiHH || maTuDo ? /[^0-9A-Z-]/ : /[^0-9A-Z]/).test(v.sku); // [2026-11-12 Nguyễn Văn Thủy] mã gồm chữ số và chữ in hoa, không dấu cách / ký tự lạ (đóng góp)
  // Tên trùng: chỉ kiểm khi thêm mới / đổi tên — dữ liệu cũ đã trùng vẫn sửa được các ô khác (máy chủ kiểm y hệt).
  const norm = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const tenDai = v.name.trim().length > 50 && (isNew || norm(v.name) !== norm(loaded.data?.name));
  const sameName = useSameName(isNew || norm(v.name) !== norm(loaded.data?.name) ? v.name : '', isNew ? '' : v.sku);

  useEffect(() => {
    if (!loaded.data) return;
    const d = loaded.data;
    setV({ ...d, units: d.units.length ? d.units : [{ unit: d.unit || '', ratio: 1, isDefault: true, weightKg: null, note: '' }] });
  }, [loaded.data]);

  // Mã con tạo mới: kéo sẵn đa ĐVT của mã cha (Thùng, Lốc…) khi mã con chưa khai thêm ĐVT nào — máy chủ cũng kế thừa khi lưu.
  const parentData = useQuery({ queryKey: ['catalog-product', v.parentSku], enabled: isNew && Boolean(v.parentSku), staleTime: 60_000,
    queryFn: () => api.get<FullProduct>(`/api/v1/catalog/products/${encodeURIComponent(v.parentSku!)}`) });
  useEffect(() => {
    const pu = parentData.data?.units;
    if (!isNew || !pu?.length || parentData.data?.sku !== v.parentSku) return;
    setV((x) => {
      const mine = x.units.filter((u) => u.unit.trim());
      if (mine.length > 1) return x;
      const base = mine[0], pBase = pu.find((u) => Number(u.ratio) === 1);
      const rest = pu.filter((u) => Number(u.ratio) !== 1 && (!base || u.unit.toLowerCase() !== base.unit.trim().toLowerCase()));
      const b0 = base ? { ...base, ratio: 1, isDefault: pBase?.isDefault ?? base.isDefault, isPurchaseDefault: pBase?.isPurchaseDefault ?? base.isPurchaseDefault } : pBase;
      return { ...x, units: [...(b0 ? [b0] : []), ...rest.map((u) => ({ ...u }))] };
    });
  }, [isNew, parentData.data, v.parentSku]);
  // Mã biến thể: nhóm hàng, thuế theo mã cha (không đổi được); mã mặc định = mã cha + Z, sửa mã cuối tuỳ ý (NT-DM-018: không còn chữ đầu).
  useEffect(() => {
    const p = parentData.data;
    if (!isNew || kind !== 'variant' || !p || p.sku !== v.parentSku) return;
    if (p.parentSku || parentFromSku(p.sku)) { setParentErr(`${p.sku} là mã biến thể${p.parentSku ? ` của ${p.parentSku}` : ''} — chọn mã chính làm mã cha.`); return; }
    setParentErr('');
    setV((x) => ({ ...x, groupCode: p.groupCode, industryCode: p.industryCode, brandCode: p.brandCode, taxOutCode: p.taxOutCode, taxInCode: p.taxInCode, origin: x.origin || p.origin, shelfLife: x.shelfLife ?? p.shelfLife ?? null,
      sku: parentFromSku(x.sku) === p.sku && x.sku.startsWith(p.sku) ? x.sku : `${p.sku}${laMaLinhDong(p.sku) ? '-A' : 'Z'}`, name: x.name.trim() ? x.name : `${p.name} ${laMaLinhDong(p.sku) ? 'A' : 'Z'}` }));
    setSkuAuto(false);
  }, [parentData.data, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tên mã biến thể = tên mã cha + chữ thêm vào mã; sửa tay rồi thì thôi không đổi theo.
  const tenBienThe = (code: string) => (parentData.data ? `${parentData.data.name} ${code.replace(parentData.data.sku, '').replace(/^-/, '')}`.trim() : '');
  const lockedGroup = isNew ? kind === 'variant' : Boolean(v.parentSku);
  const skuBad = !isNew || !v.sku ? ''
    : ngoaiHH ? (/^[A-Z]{2,30}[0-9]{6}(-[A-Z0-9]{1,2})?$/.test(v.sku) ? '' : `Mã linh động = tiền tố ${tienTo(v.groupCode) || 'của nhóm'} + 6 số (bấm Sinh mã); biến thể thêm "-" + 1–2 ký tự.`)
    // [2026-11-21 kiennt] NT-DM-018 — mã biến thể chỉ thêm ở cuối mã cha (bỏ chữ đầu) (đóng góp)
    : kind === 'variant' ? (v.parentSku && v.sku === v.parentSku ? 'Nhập mã cuối (chữ hoặc số, tối đa 2 ký tự).' : '')
    : !maTuDo && (/[A-Z]$/.test(v.sku) || (/^[A-Z]/.test(v.sku) && !/^[A-Z][0-9]{8}$/.test(v.sku))) ? 'Mã mới không được có chữ ở đầu hoặc cuối. Muốn tạo mã biến thể: bấm Đổi → Mã biến thể.' : '';

  const setUnit = (i: number, p: Partial<Unit>) => setV((x) => {
    const units = x.units.map((u, j) => (j === i ? { ...u, ...p } : { ...u, ...(p.isDefault ? { isDefault: false } : {}), ...(p.isPurchaseDefault ? { isPurchaseDefault: false } : {}) }));
    // Đổi tên đơn vị: dời giá theo tên mới.
    const prices = p.unit !== undefined ? x.prices.map((pr) => (pr.unit === x.units[i]!.unit ? { ...pr, unit: p.unit! } : pr)) : x.prices;
    return { ...x, units, prices };
  });

  /**
   * Chọn nhóm hàng (cây ngành → nhãn → nhóm, quy tắc mã hàng) là đủ: ngành, nhãn tự lấy theo cây (mã ngành = mã nhóm
   * cấp 1, mã nhãn = mã nhóm cấp 2); mặt hàng mới thì mã hàng tự sinh (ngành + nhãn + nhóm + số thứ tự). Mã SKU của nhóm
   * chưa khai thì máy chủ tự suy từ mã đang có / tự cấp số kế tiếp.
   */
  // [2026-11-18 Nguyễn Văn Thủy] chỉ nhận ngành / nhãn cùng mã VÀ cùng tên nút cây (mã nút trùng mã ngành / nhãn cũ khác tên thì không gán nhầm) (đóng góp)
  const cungTen = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
  const fromGroup = (r: Pick<SkuPreview, 'industryCode' | 'brandCode'> & { segments?: SkuPreview['segments'] }) => ({
    ...(classes.industry.some((c) => c.code === r.industryCode && (!r.segments || cungTen(c.name, r.segments.find((x) => x.level === 1)?.name))) ? { industryCode: r.industryCode } : {}),
    ...(classes.brand.some((c) => c.code === r.brandCode && (!r.segments || cungTen(c.name, r.segments.find((x) => x.level === 2)?.name))) ? { brandCode: r.brandCode } : {}),
  });
  /** Mã thường (9 ký tự) của một mã — bỏ chữ đuôi nếu có. */
  /**
   * Sinh mã theo nhóm. force = bấm "Sinh mã" (luôn lấy mã mới); không force (đổi nhóm) thì chỉ thay khi mã đang là mã tự sinh /
   * còn trống — mã gõ tay giữ nguyên. Lỗi (chọn nhóm chưa tới cấp 3…) thì xoá mã tự sinh cũ và ngành / nhãn đã tự điền theo
   * nhóm trước, không để lại số cũ gây nhầm.
   */
  const genSku = async (groupCode = v.groupCode, force = false) => {
    setSkuErr('');
    const prev = skuHint;
    setSkuHint(null);
    const clearOld = () => set({ ...((skuAuto || force) && isNew ? { sku: '' } : {}), ...(prev && v.industryCode === prev.industryCode ? { industryCode: null } : {}), ...(prev && v.brandCode === prev.brandCode ? { brandCode: null } : {}) });
    if (!groupCode) { clearOld(); return setSkuErr(`Chọn nhóm hàng (tới nhóm cấp ${capMin}) trước`); }
    try {
      const r = await api.get<SkuPreview>('/api/v1/catalog/next-sku', { groupCode });
      setSkuHint(r);
      const take = isNew && Boolean(r.sku) && (force || skuAuto || !v.sku.trim());
      set({ ...(take ? { sku: r.sku } : {}), ...fromGroup(r) });
      if (take) setSkuAuto(true);
    } catch (e) { setSkuErr(errorText(e)); clearOld(); }
  };
  const pickGroup = (c: string) => { set({ groupCode: c || null }); void genSku(c || null); };
  // [2026-11-12 Nguyễn Văn Thủy] thêm mặt hàng từ nhóm cấp 3 (DM11): sinh mã ngay theo nhóm đã chọn (đóng góp)
  useEffect(() => { if (isNew && initial?.groupCode) void genSku(initial.groupCode, true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Danh sách nhóm: chỉ nhóm sản phẩm (cấp 3 trở xuống) — không chọn nhầm ngành / nhãn (cấp 1, 2).
  const depth = useMemo(() => {
    const by = new Map(classes.group.map((c) => [c.code, c]));
    const d = new Map<string, number>();
    const of = (code: string, seen = new Set<string>()): number => {
      if (d.has(code)) return d.get(code)!;
      const c = by.get(code);
      if (!c || seen.has(code)) return 0;
      seen.add(code);
      const root = !c.parentCode;
      const n = root ? (/^nhóm hàng$/i.test(c.name.trim()) ? 0 : 1) : of(c.parentCode!, seen) + 1;
      d.set(code, n);
      return n;
    };
    classes.group.forEach((c) => of(c.code));
    return d;
  }, [classes.group]);

  const viewAgain = useViewAgain();
  // Cổng danh mục (PHASE-024 S024-28): còn lỗi chặn → lưu NHÁP (chưa dùng được trên chứng từ); cảnh báo mềm → ghi lý do.
  const baseUnit = v.units.find((u) => Number(u.ratio) === 1 && u.unit.trim())?.unit.trim() ?? v.unit;
  const why = useCatalogWhy('/api/v1/products/validate', { sku: v.sku.trim(), unit: baseUnit || null, groupCode: v.groupCode || null, taxOutCode: v.taxOutCode || null, barcode: v.barcode ?? '' }, Boolean(v.sku.trim()));
  const ack = useWarnAck(why.findings);
  const blockCount = why.findings.filter((f) => f.level === 'block').length;
  const save = useMutation({
    mutationFn: (warnAck?: CatalogWarnAck) => {
      const units = v.units.filter((u) => u.unit.trim()).map((u) => ({ unit: u.unit.trim(), ratio: Number(u.ratio), isDefault: u.isDefault, isPurchaseDefault: Boolean(u.isPurchaseDefault), weightKg: u.weightKg, note: u.note }));
      // [2026-12-14 07:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-025: form DM10 KHÔNG gửi giá khi lưu — giá khai ở DM14 (máy chủ chặn đường ghi giá qua lưu mặt hàng) (đóng góp)
      const { sku: _s, unit: _u, units: _us, prices: _ps, variantCode: _vc, sendToTax: _st, ...rest } = v;
      // [2026-11-12 Nguyễn Văn Thủy] bỏ nút Đổi mã / Gộp mã: sửa thẳng ô Mã hàng, lưu thì đổi mã ngầm (giữ định danh, lịch sử) rồi lưu (đóng góp)
      const newSku = v.sku.trim();
      return (async () => {
        if (!isNew && sku && newSku !== sku) await api.post('/api/v1/items/rename-code', { sku, newSku, reason: 'Sửa mã trên form mặt hàng' });
        const saved = await api.put<FullProduct>(`/api/v1/catalog/products/${encodeURIComponent(newSku)}${isNew ? '?new=1' : ''}`, { ...rest, units, warnAck });
        const ncc = isNew ? nccRows.filter((r) => r.partnerCode && r.unit) : [];
        if (ncc.length) await api.post('/api/v1/purchase/supplier-products', { rows: ncc.map((r) => ({ partnerCode: r.partnerCode, sku: newSku, unit: r.unit, price: r.price, priceIncludesVat: r.incVat, validFrom: r.validFrom || undefined, nccSku: r.nccSku, nccName: '', note: '', isActive: true, warnPct: 2, isDefaultUnit: false, ...(r.contractCode ? { contractCode: r.contractCode } : {}) })) });
        // [2026-12-14 12:05 PM Võ Hoàng] NGHIEM-THU — NT-DM-024: giá mua NCC ghi sau mặt hàng → ghi lại giá của mã ở bảng giá tự động (mã chưa có giá vốn lấy giá mua) (đóng góp)
        if (ncc.some((r) => r.price)) await api.post('/api/v1/catalog/price-lists/auto-refresh', { skus: [newSku] });
        return saved;
      })();
    },
    onSuccess: () => {
      flashSaved(savedNote(why.findings, { draft: blockCount > 0 }));
      void qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['catalog-product'] });
      void qc.invalidateQueries({ queryKey: ['price-lists'] });
      void qc.invalidateQueries({ queryKey: ['item-classes'] });
      void qc.invalidateQueries({ queryKey: ['unit-names'] });
      void qc.invalidateQueries({ queryKey: ['inventory-items'] });
      // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — sửa ĐVT mặt hàng xong, hộp khai báo mã hoá đơn / phiếu nhập đang mở lấy ĐVT mới ngay (trước giữ đệm 60 giây) (đóng góp)
      void qc.invalidateQueries({ queryKey: ['mua-hang', 'units'] });
      void qc.invalidateQueries({ queryKey: ['mua-hang', 'invoice'] });
      if (isNew) onSaved?.(v.sku.trim());
      if (isNew || v.sku.trim() !== sku) onClose(); else viewAgain[1]();
    },
  });

  // [2026-11-19 kiennt] NT-DM-012 — loại thuế cố định dùng chung mua / bán: mặt hàng một loại thuế (VAT ra = VAT vào) (đóng góp)
  const pickTax = (code: string) => set({ taxOutCode: code || null, taxInCode: code || null });
  // Gợi ý thuế suất từ chứng từ: chọn loại thuế đang dùng cùng mức % (chưa chọn thuế mới điền; KCT / không rõ thì để người dùng chọn).
  const gyRate = goiY?.taxRate;
  useEffect(() => {
    if (!isNew || v.taxOutCode || gyRate === undefined || gyRate === null || !taxes.length) return;
    const t = taxes.find((x) => x.isActive && !x.isLegacy && x.direction !== 'input' && Number(x.rate ?? -1) === gyRate) ?? taxes.find((x) => x.isActive && !x.isLegacy && Number(x.rate ?? -1) === gyRate);
    if (t) pickTax(t.code);
  }, [taxes.length, gyRate]); // eslint-disable-line react-hooks/exhaustive-deps
  const taxLabel = (t: TaxCode) => (t.isLegacy ? `${t.code} — ${t.name} (mã cũ)` : nhanLoai(t));
  const vatRate = (() => { const t = taxes.find((x) => x.code === v.taxOutCode); return t ? { label: taxLabel(t), rate: Number(t.rate ?? 0) || 0 } : v.taxOutCode ? { label: v.taxOutCode, rate: 0 } : undefined; })();
  // [2026-12-11 08:30 PM Nguyễn Văn Thủy] GIABAN — gợi ý giá bán theo tỷ lệ lãi nhóm hàng ở bước Bán hàng & giá / thẻ Giá bán (đóng góp)
  const lai = useGoiYLai({ sku: v.sku.trim(), isNew, ownPct: v.saleMarkupPct, groupCode: v.groupCode, brandCode: v.brandCode, industryCode: v.industryCode, taxRate: vatRate?.rate ?? 0,
    units: v.units.map((u) => ({ unit: u.unit.trim(), ratio: Number(u.ratio) || 1 })), ncc: isNew ? nccRows : [], rateOf: (c) => Number(taxes.find((x) => x.code === c)?.rate ?? 0) || 0 });
  // [2026-11-12 Nguyễn Văn Thủy] Thêm mặt hàng theo từng bước, kiểm bắt buộc ở mỗi bước (đóng góp)
  const STEPS = [
    { k: 'info', t: 'Thông tin chung' },
    { k: 'units', t: 'Đơn vị tính' },
    ...(buyTab ? [{ k: 'mua', t: 'Khai báo giá mua' }] : []),
    // [2026-12-05 02:40 AM Nguyễn Văn Thủy] DM10 — vật phẩm theo thẻ (CCDC / TSCĐ / chờ phân bổ) không bán: bỏ bước giá bán (đóng góp)
    ...(ngoaiHH ? [] : [{ k: 'status', t: 'Bán hàng & giá' }]),
    { k: 'review', t: 'Xem lại & ghi' },
  ];
  const stepIdx = Math.max(0, STEPS.findIndex((x) => x.k === tab));
  const stepErr = (k: string): string => {
    if (k === 'info' && isNew && !kind) return 'Chọn khai báo gì (Hàng hoá, Dịch vụ, CCDC…) hoặc Mã biến thể.';
    if (k === 'info' && kind === 'variant' && (!v.parentSku || parentErr)) return parentErr || 'Chọn mã cha.';
    if (k === 'info' && skuBad) return skuBad;
    if (k === 'info') return ngoaiHH ? (!v.groupCode ? 'Chọn nhóm.' : !v.sku.trim() ? 'Chưa có mã (bấm Sinh mã).' : skuLetters ? 'Mã chỉ gồm chữ in hoa, số và dấu -' : !v.name.trim() ? 'Chưa nhập tên.' : tenDai ? 'Tên hàng tối đa 50 ký tự.' : sameName ? `Tên trùng với mã ${sameName.sku}.` : '') : !v.groupCode ? `Chọn nhóm hàng (tới nhóm cấp ${capMin}).` : kind !== 'variant' && !maTuDo && (depth.get(v.groupCode) ?? 0) < capMin ? `Nhóm hàng phải chọn tới cấp ${capMin}.` : !v.sku.trim() ? (maTuDo ? 'Chưa có mã hàng (gõ mã của đơn vị).' : 'Chưa có mã hàng (chọn nhóm là tự sinh).') : skuLetters ? 'Mã hàng chỉ gồm chữ số và chữ cái, không dấu cách.'
      : !v.name.trim() ? 'Chưa nhập tên hàng.' : tenDai ? 'Tên hàng tối đa 50 ký tự.' : sameName ? `Tên hàng trùng với mã ${sameName.sku}.` : '';
    if (k === 'units') return !baseUnit && !laDV ? 'Chưa khai đơn vị tính nhỏ nhất (vd Hộp, Lon, Cái).' : v.units.filter((u) => u.unit.trim()).length > 10 ? 'Tối đa 10 đơn vị tính.' : '';
    if (k === 'mua') return nccRows.some((r) => !r.partnerCode) ? 'Còn dòng chưa chọn nhà cung cấp (chọn hoặc bỏ dòng đó).' : '';
    if (k === 'status') return giaThieu;
    return '';
  };
  // [2026-11-16 Nguyễn Văn Thủy] bước đã từng tới thì bấm qua lại tự do (quay lại xem rồi nhảy thẳng về bước đang làm); bước chưa tới thì khoá (đóng góp)
  const [reached, setReached] = useState<string[]>(['info']);
  const reachedIdx = Math.max(stepIdx, ...STEPS.map((x, i) => (reached.includes(x.k) ? i : 0)));
  // [2026-11-19 Nguyễn Văn Thủy] lỗi bước bị form chặn → ghi nhật ký kiểm; máy tắt kiểm form thì cho qua (trừ chưa chọn loại mã) để máy chủ tự kiểm (đóng góp)
  const loiBuoc = (k: string) => {
    const e = stepErr(k);
    if (e) ghiLoiForm('catalog/products', [e], { key: v.sku.trim(), code: maLoiForm(e) });
    return e && boKiemForm() && !(k === 'info' && isNew && !kind) ? '' : e;
  };
  const next = () => {
    const e = loiBuoc(tab); setErrMsg(e);
    if (!e) { const k = STEPS[stepIdx + 1]!.k; setReached((r) => (r.includes(k) ? r : [...r, k])); setTab(k); }
  };
  const goStep = (i: number) => {
    if (i > reachedIdx) return; // bước chưa từng tới: đi bằng Tiếp tục
    // nhảy tới bước sau: các bước ở giữa phải còn hợp lệ, lỗi thì dừng ở bước lỗi
    for (let j = stepIdx; j < i; j++) { const e = loiBuoc(STEPS[j]!.k); if (e) { setErrMsg(e); setTab(STEPS[j]!.k); return; } }
    setErrMsg(''); setTab(STEPS[i]!.k);
  };
  const companyList = lists.find((l) => l.isCompany);
  const mainUnit = v.units.find((u) => u.isDefault)?.unit ?? baseUnit;
  const companyPrice = companyList ? v.prices.find((pr) => pr.priceListCode === companyList.code && pr.unit === mainUnit)?.price : undefined;
  // [2026-11-17 11:52 AM kiennt] DM10 — giá ĐVT bán chính ở bảng giá công ty là bắt buộc (trừ hàng Không bán) (đóng góp)
  // [2026-12-11 11:30 PM Nguyễn Văn Thủy] DM10 — giá bán KHÔNG bắt buộc khi khai mặt hàng: khai sau ở Bảng giá bán (DM14) được (đóng góp)
  const giaThieu = '';
  const pick = (k: ClassKind) => classes[k].filter((c) => (c.isActive && (k !== 'group' || maTuDo || (depth.get(c.code) ?? 0) >= capMin)) || c.code === v[`${k}Code` as const]).map((c) => ({ code: c.code, name: k === 'group' ? groupPath(c.code) : c.name }));
  const tabBtn = (k: typeof tab, label: string) => <button key={k} role="tab" className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</button>;
  const flag = (k: 'isMain' | 'isUnder24m' | 'noSale' | 'exportAdjust' | 'isActive', label: string, hint: string) => (
    <label className="checkbox" style={{ alignItems: 'flex-start', display: 'flex', gap: 8, padding: '6px 0' }}>
      <input type="checkbox" checked={Boolean(v[k])} onChange={(e) => set({ [k]: e.target.checked } as Partial<FullProduct>)} />
      <span><b>{label}</b><br /><span className="muted" style={{ fontSize: 12 }}>{hint}</span></span>
    </label>
  );

  if (!isNew && loaded.isLoading) return <Modal key="dang-tai" wide title="Mặt hàng" onClose={onClose} footer={null}><Loading /></Modal>;

  return (<>
    <Modal key="form" viewAgain={viewAgain} viewFirst={!isNew && !startEditing} wide title={isNew ? 'Thêm hàng hoá, dịch vụ' : `${v.sku} — ${v.name}`} helpKey="mat-hang" onClose={dong}
      footer={isNew ? (
        <>
          {errMsg ? <span className="neg" style={{ marginRight: 'auto', fontSize: 13, fontWeight: 600 }}>{errMsg} <span className="mono" style={{ fontWeight: 400, fontSize: 11.5 }}>({maLoiForm(errMsg)})</span></span>
            : <span className="muted" style={{ marginRight: 'auto', fontSize: 12.5 }}>Bước {stepIdx + 1} / {STEPS.length} · {STEPS[stepIdx]!.t}</span>}
          {stepIdx > 0 && <button className="btn" onClick={() => { setErrMsg(''); setTab(STEPS[stepIdx - 1]!.k); }}>‹ Quay lại</button>}
          {tab !== 'review' && <button className="btn btn-primary" onClick={next}>Tiếp tục ›</button>}
          {tab === 'review' && <button className="btn btn-primary" disabled={save.isPending} onClick={() => {
            const bad = ['info', 'units', 'mua', 'status'].find((k) => loiBuoc(k)); const e = bad ? stepErr(bad) : ''; setErrMsg(e);
            if (bad) { setTab(bad); return; }
            // thêm mới: còn thiếu theo bộ quy tắc danh mục thì báo, không ghi thành nháp (nháp giữ chỗ số mã)
            const chan = why.findings.filter((f) => f.level === 'block');
            if (chan.length) { setErrMsg(`Còn thiếu: ${chan.map((f) => f.title).join('; ')}`); return; }
            ack.request((a) => save.mutate(a));
          }}>{save.isPending ? 'Đang ghi…' : 'Ghi mặt hàng'}</button>}
          <button className="btn" onClick={dong}>Huỷ bỏ</button>
        </>
      ) : <>
        <button className="btn btn-primary" disabled={save.isPending}
          onClick={() => {
            // [2026-11-12 Nguyễn Văn Thủy] bấm Ghi luôn được; thiếu gì báo rõ ở đầu form (đóng góp)
            const loi = !v.sku.trim() ? 'Chưa nhập mã hàng.' : skuLetters ? 'Mã hàng chỉ gồm chữ số và chữ cái, không dấu cách.' : !v.name.trim() ? 'Chưa nhập tên hàng.' : tenDai ? 'Tên hàng tối đa 50 ký tự.' : v.units.filter((u) => u.unit.trim()).length > 10 ? 'Tối đa 10 đơn vị tính.'
              : sameName ? `Tên hàng trùng với mã ${sameName.sku}.` : !baseUnit && !laDV ? 'Chưa khai đơn vị tính: gõ tên ĐVT nhỏ nhất (vd Hộp, Lon, Cái) ở thẻ Đơn vị tính.' : giaThieu;
            if (loi) ghiLoiForm('catalog/products', [loi], { key: v.sku.trim(), code: maLoiForm(loi) });
            if (loi && boKiemForm()) { setErrMsg(''); ack.request((a) => save.mutate(a)); return; }
            setErrMsg(loi);
            if (loi) { setTab(loi === giaThieu ? 'prices' : !baseUnit && v.sku.trim() && v.name.trim() && !sameName && !skuLetters ? 'units' : 'info'); return; }
            ack.request((a) => save.mutate(a));
          }}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <ErrorBox error={loaded.error ? errorText(loaded.error) : null} />
      {errMsg && <div className="alert alert-bad full" style={{ marginBottom: 8 }}>{errMsg} <span className="mono" style={{ fontSize: 11.5 }}>({maLoiForm(errMsg)})</span></div>}
      {/* [2026-11-19 Nguyễn Văn Thủy] lỗi máy chủ theo bộ quy tắc: N chưa đạt, ✗ / ✓, mã tra cứu + Chép (docs/nghiep-vu/25) (đóng góp) */}
      <KetQuaKiem error={save.error} entity="item" />
      <i className="sp-form-mark" hidden />
      {isNew ? (
        <div className="full nx-steps them-mh-steps">
          {STEPS.map((x, i) => <span key={x.k} role="button" tabIndex={-1} onClick={() => goStep(i)} className={i === stepIdx ? 'on' : i <= reachedIdx ? 'xong' : undefined} title={i < stepIdx ? 'Quay lại bước này' : i > stepIdx && i <= reachedIdx ? 'Đi tới bước đã làm' : i > reachedIdx ? 'Bấm Tiếp tục để tới bước này' : undefined}><b>{i !== stepIdx && i <= reachedIdx ? '✓' : i + 1}</b>{x.t}</span>)}
        </div>
      ) : <div className="tabs full" role="tablist" style={{ marginBottom: 8 }}>
        {tabBtn('info', 'Thông tin')}{tabBtn('units', `Đơn vị tính (${v.units.filter((u) => u.unit.trim()).length})`)}{tabBtn('status', 'Trạng thái')}{extraTabs.map((t) => tabBtn(t.key, t.label))}{tabBtn('prices', 'Giá bán')}{!isNew && tabBtn('history', 'Lịch sử')}
        <span className="spacer" style={{ flex: 1 }} />
      </div>}
      {help && <HelpDrawer guideKey="mat-hang" onClose={() => setHelp(false)} />}

      {tab === 'history' && !isNew && <LichSuMatHang sku={v.sku} />}
      {tab === 'info' && isNew && !kind && (
        <div className="full">
          <div className="muted" style={{ fontSize: 12.5, margin: '2px 0 6px' }}>Khai báo gì?</div>
          <div className="kieu-ma chon-loai-hang">
            <button type="button" onClick={() => chonKhai('HH')}><b>Hàng hoá</b><span>{`Chọn nhóm cấp ${capMin}, mã số theo nhóm, khai giá bán.`}</span></button>
            {nhomKhai.map((g) => <button key={g.code} type="button" onClick={() => chonKhai(g.code)}><b>{g.name}</b><span>Mã {g.skuCode}000001… tự tăng{g.isFixed ? '' : ' · nhóm tự tạo'}.</span></button>)}
            <button type="button" onClick={chonBienThe}><b>Mã biến thể</b><span>Theo một mã đã có: giữ mã cha, nhóm theo mã cha.</span></button>
          </div>
        </div>
      )}
      {tab === 'info' && (!isNew || kind) && (
        <fieldset className="fgroup">
          <legend>Thông tin mặt hàng</legend>
          {isNew && <div className="full kieu-ma-bar">Đang tạo: <b>{kind === 'variant' ? 'Mã biến thể' : ngoaiHH ? byNhom.get(khai)?.name ?? 'Mã linh động' : 'Hàng hoá'}</b>
            <button type="button" className="btn btn-xs" onClick={() => { setKind(''); setKhai(''); setParentErr(''); set({ sku: '', groupCode: null, parentSku: null, name: '' }); setSkuHint(null); setErrMsg(''); }}>Đổi</button></div>}
          {kind === 'variant' && isNew && (
            <Field label="Mã cha (*)" full tip="Mã chính đã có; mã biến thể giữ nguyên mã này">
              <ItemPicker only={(c) => /^[0-9]{9}$|^[A-Z][0-9]{8}$|^[A-Z]{2,30}[0-9]{6}$/.test(c)} value={v.parentSku ?? ''} onChange={(c) => { setParentErr(''); set({ parentSku: c || null }); }} placeholder="Gõ mã hoặc tên mặt hàng chính" />
              {parentErr && <div className="alert alert-bad" style={{ marginTop: 6 }}>{parentErr}</div>}
            </Field>
          )}
          {(kind !== 'variant' || v.groupCode) && <Field truong="groupCode" label={isNew ? 'Nhóm hàng (*)' : 'Nhóm hàng'} full tip={lockedGroup ? 'Theo mã cha, không đổi được' : ngoaiHH ? 'Chọn nhóm con (tuỳ chọn): nhóm con có mã linh động thì ghép thêm tiền tố' : 'Chọn nhóm là xong: mã hàng tự sinh theo nhóm'} hint={isNew && !v.groupCode ? `Chọn nhóm hàng cấp ${capMin} trước — mã hàng tự sinh theo nhóm, các ô khác hiện ra sau khi chọn` : undefined}>
            {lockedGroup
              ? <div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }} title="Mã biến thể luôn cùng nhóm với mã cha">{v.groupCode ? groupPath(v.groupCode) : <span className="muted">Theo mã cha</span>}</div>
              : <ChonNhomCay classes={cayKhai} anyLevel={ngoaiHH} value={v.groupCode} label={v.groupCode ? groupPath(v.groupCode) : ''} onChange={pickGroup} defaultOpen={isNew && !v.groupCode} />}
          </Field>}
          {/* [2026-11-12 Nguyễn Văn Thủy] thêm mới: chọn nhóm hàng trước, các ô khác hiện sau (đóng góp) */}
          {(!isNew || v.groupCode || ngoaiHH) && <>
          {/* [2026-11-10 03:00 PM Nguyễn Văn Thủy] PHASE-026 — rà form mặt hàng (đóng góp): Nhóm → Mã → Tên lên đầu; thêm mới = mã cha toàn số, không chọn mã cha;
              tên không trùng (báo ngay); Biến thể không cho đổi sang Nội bộ khi đã có nhập xuất. */}
          <Field truong="sku" label="Mã hàng (*)" hint={skuErr || (skuLetters ? (ngoaiHH ? 'Mã chỉ gồm chữ in hoa, số và dấu -' : 'Mã chỉ gồm chữ số và chữ cái, không dấu cách') : ngoaiHH && isNew && kind === 'new' ? `Tiền tố ${tienTo(v.groupCode)} + số thứ tự kế tiếp` : undefined)}>
            <div className="row" style={{ gap: 4 }}>
              {kind === 'variant' && isNew && v.parentSku ? <MaBienThe parent={v.parentSku} sku={v.sku} onChange={(x) => set({ sku: x, ...(!v.name.trim() || v.name === tenBienThe(v.sku) ? { name: tenBienThe(x) } : {}) })} /> : <input className="input mono" value={v.sku} placeholder={isNew ? (kind === 'variant' ? 'Mã cha + mã cuối' : (ngoaiHH ? 'Bấm Sinh mã' : 'Chọn nhóm hàng là tự sinh — gõ tay được')) : ''} onChange={(e) => { set({ sku: e.target.value.trim().toUpperCase() }); setSkuAuto(false); }} style={{ flex: 1 }} />}
              {isNew && kind === 'new' && <button type="button" className="btn btn-sm" onClick={() => void genSku(v.groupCode, true)} title="Lấy mã kế tiếp theo nhóm hàng đã chọn (thay mã đang có)">Sinh mã</button>}
              <button type="button" className="btn btn-sm btn-help" onClick={() => setHelp(true)} title="Quy tắc mã hàng, sản phẩm con, cách kiểm tra">?</button>
            </div>
            {skuBad && <div className="neg" style={{ fontSize: 12.5, marginTop: 4, fontWeight: 600 }}>{skuBad}</div>}
            {isNew && kind === 'new' && !skuLetters && !ngoaiHH && !maTuDo && <MaHangGiaiThich sku={v.sku} hint={skuHint} auto={skuAuto} isNew={isNew} />}
          </Field>
          <Field truong="name" label="Tên hàng (*)" full tip="Không được trùng tên mặt hàng khác. Mã con: ghi phần phân biệt">
            <input className="input" value={v.name} maxLength={255} placeholder={kind === 'variant' && parentData.data ? `Mã cha: ${parentData.data.name}` : undefined} onChange={(e) => set({ name: e.target.value })} />
            {/* [2026-11-12 Nguyễn Văn Thủy] tên hàng tối đa 50 ký tự, có bộ đếm (đóng góp) */}
            <div className={tenDai ? 'neg' : 'muted'} style={{ fontSize: 12, marginTop: 3, fontWeight: tenDai ? 600 : 400 }}>{v.name.trim().length}/50 ký tự{tenDai ? ' — vượt quá, rút gọn tên' : ''}</div>
          </Field>
          <TrungTen same={sameName} />
          {/* [2026-11-12 Nguyễn Văn Thủy] bỏ khai báo cha – con (ô Mã hàng cha, nút Thêm sản phẩm con): phần mềm tự gom theo mã (0112) (đóng góp) */}
          {/* [2026-11-12 Nguyễn Văn Thủy] bỏ ô Biến thể và Gửi lên thuế: hệ thống tự suy theo mã, đuôi Z = không gửi thuế (0111) (đóng góp) */}
          {/* [2026-11-12 Nguyễn Văn Thủy] bỏ ô Loại hàng: đã có Nhóm hàng, bớt khai báo; giá trị cũ giữ nguyên (đóng góp) */}
          <Field truong="barcode" label="Barcode" tip="Nhiều mã cách nhau dấu /"><input className="input mono" value={v.barcode} onChange={(e) => set({ barcode: e.target.value })} /></Field>
          {/* [2026-11-12 Nguyễn Văn Thủy] thẻ Thông tin tối giản: nhóm, mã, tên, barcode, xuất xứ, ảnh, mô tả; ngành / nhãn tự theo nhóm (đóng góp) */}
          {/* [2026-11-12 Nguyễn Văn Thủy] một ô Thuế suất GTGT (%) — đặt cặp mã thuế ra / vào chuẩn; bỏ thẻ Kế toán (đóng góp) */}
          {/* [2026-11-30 04:20 PM kiennt] NT-DM-021 — thuế suất GTGT không bắt buộc; chưa khai thì nhắc hệ quả (POS chặn, chứng từ chọn tay) (đóng góp) */}
          <Field truong="taxOutCode" label="Thuế suất GTGT (%)">
            <ChonThue value={v.taxOutCode} trong onChange={(c) => pickTax(c)} title="Loại thuế GTGT theo quy định — dùng chung cho bán và mua" />
            {!v.taxOutCode && <span className="muted" style={{ fontSize: 12 }}>Chưa khai: máy bán POS không bán được mã này; phiếu bán / phiếu mua phải chọn thuế tay trên dòng.</span>}
          </Field>
          {/* [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: ô Khai thuế — tích = khai thuế (mặc định), bỏ tích = không khai thuế; mã đuôi Z (Nội bộ) luôn không khai, khoá ô (đóng góp) */}
          <Field truong="declareTax" label={t('ketoan:tax.declare')} tip={t('ketoan:tax.declare_tip')}>
            <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: /Z$/i.test(v.sku.trim()) ? 'not-allowed' : 'pointer' }}>
              <input type="checkbox" checked={!/Z$/i.test(v.sku.trim()) && v.declareTax !== false} disabled={/Z$/i.test(v.sku.trim())} title={/Z$/i.test(v.sku.trim()) ? t('ketoan:tax.declare_z_locked') : t('ketoan:tax.declare_box_tip')} onChange={(e) => set({ declareTax: e.target.checked })} />
              {/Z$/i.test(v.sku.trim()) || v.declareTax === false ? t('ketoan:tax.no_declare') : t('ketoan:tax.declare')}
            </label>
            {/Z$/i.test(v.sku.trim()) && <span className="muted" style={{ fontSize: 12 }}>{t('ketoan:tax.declare_z_note')}</span>}
          </Field>
          <Field label="Trạng thái" tip="Mặt hàng tạo mới mặc định Đang hoạt động. Ngừng hoạt động: không dùng trên chứng từ mới, dữ liệu cũ giữ nguyên">
            {v.isDraft ? <input className="input" readOnly value="Chờ duyệt (còn thiếu thông tin — sửa rồi Ghi là hoạt động)" />
              : <select className="select input" value={v.isActive ? '1' : '0'} onChange={(e) => set({ isActive: e.target.value === '1' })}><option value="1">Đang hoạt động</option><option value="0">Ngừng hoạt động</option></select>}
          </Field>
          <Field label="Xuất xứ"><input className="input" value={v.origin} onChange={(e) => set({ origin: e.target.value })} /></Field>
          {/* [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng: số + ngày / tháng (30 ngày) / năm (365 ngày) + tính từ NSX hoặc ngày nhập → phiếu nhập tự tính hạn dùng (đóng góp) */}
          <div className="field full" title="Tích ô Thời hạn sử dụng thì mới khai: chọn mốc tính (ngày sản xuất / ngày nhập hàng), gõ số + ngày / tháng / năm. Phiếu nhập tự tính hạn dùng = mốc + thời hạn (1 tháng = 30 ngày, 1 năm = 365 ngày); hạn dùng vẫn sửa tay được. Bỏ tích = không khai">
            <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}><input type="checkbox" checked={coHsd} onChange={(e) => tichHsd(e.target.checked)} />Thời hạn sử dụng</label>
            {coHsd && <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              {(Object.keys(SHELF_LIFE_BASES) as ShelfLife['basis'][]).map((b) => (
                <label key={b} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <input type="radio" name="moc-hsd" checked={mocHsd === b} onChange={() => tichMoc(b)} />Tính từ {SHELF_LIFE_BASES[b]}
                </label>
              ))}
              <input className="input num" style={{ width: 80 }} inputMode="numeric" value={v.shelfLife?.value ?? ''}
                onChange={(e) => { const n = Number.parseInt(e.target.value.replace(/\D/g, ''), 10); set({ shelfLife: n > 0 ? { value: Math.min(n, 36500), unit: dvHsd, basis: mocHsd } : null }); }} />
              <select className="select input" style={{ width: 90 }} value={dvHsd}
                onChange={(e) => { const u = e.target.value as ShelfLifeUnit; setDvTam(u); if (v.shelfLife) set({ shelfLife: { ...v.shelfLife, unit: u } }); }}>
                {(Object.keys(SHELF_LIFE_UNITS) as ShelfLifeUnit[]).map((u) => <option key={u} value={u}>{SHELF_LIFE_UNITS[u].label}</option>)}
              </select>
            </div>}
          </div>
          <Field label="Ảnh" full tip="Dán đường dẫn ảnh hoặc tải ảnh từ máy lên; nhận ra ảnh thì hiện ảnh xem trước">
            <AnhMatHang value={v.imageUrl} sku={v.sku} onChange={(url) => set({ imageUrl: url })} />
          </Field>
          <Field label="Mô tả" full><textarea className="input" rows={3} value={v.description} onChange={(e) => set({ description: e.target.value })} /></Field>
          </>}
        </fieldset>
      )}

      {tab === 'units' && (<>
        {laDV && <div className="full muted" style={{ fontSize: 12.5, margin: '2px 0 6px' }}>Dịch vụ: đơn vị tính không bắt buộc.</div>}
        <DvtQuyDoi units={v.units} onUnit={setUnit} tuyChon={laDV}
          onAdd={(u) => set({ units: [...v.units, u] })}
          onRemove={(i) => setV((x) => ({ ...x, units: x.units.filter((_, j) => j !== i), prices: x.prices.filter((p) => p.unit !== x.units[i]!.unit) }))} />
      </>)}
      {isNew && tab === 'status' && <div className="full muted" style={{ fontSize: 12.5, margin: '2px 0 6px' }}>Tích các trạng thái cần. Giá bán khai ngay hoặc khai sau ở Bảng giá bán.</div>}
      {(tab === 'prices' || (isNew && tab === 'status')) && <GiaBan sku={isNew ? undefined : v.sku.trim()} units={v.units} prices={v.prices} lists={lists} onlyCompany={v.isMain} lai={lai} tyLe={{ value: v.saleMarkupPct ?? null, set: (n) => set({ saleMarkupPct: n }) }} />}

      {isNew && tab === 'mua' && <NccTamBang rows={nccRows} setRows={setNccRows} units={v.units.map((u) => u.unit.trim()).filter(Boolean)} mainUnit={v.units.find((u) => u.isPurchaseDefault)?.unit ?? v.units.find((u) => u.isDefault)?.unit ?? baseUnit} taxCode={v.taxOutCode ?? ''} rateOf={(c) => Number(taxes.find((x) => x.code === c)?.rate ?? 0) || 0} />}
      {tab === 'review' && <XemLai v={v} groupLabel={v.groupCode ? groupPath(v.groupCode) : ''} vatLabel={vatRate?.label ?? v.taxOutCode ?? ''} baseUnit={baseUnit} companyPrice={companyPrice} companyName={companyList?.name} ncc={nccRows} />}
      {extraTabs.filter((t) => t.key === tab).map((t) => <t.Component key={t.key} sku={isNew ? '' : v.sku} name={v.name} units={v.units.map((u) => u.unit.trim()).filter(Boolean)} />)}

      {tab === 'status' && (
        <fieldset className="fgroup">
          <legend>Trạng thái bán / xuất</legend>
          <div className="full">
            {flag('isMain', 'Hàng chính', 'Bán theo giá bảng giá công ty, không lấy giá chi nhánh. Bỏ tích: ưu tiên giá chi nhánh rồi tới giá công ty.')}
            {flag('isUnder24m', 'Sữa cho trẻ dưới 24 tháng (Luật thuế)', 'Nghiêm cấm mọi chương trình khuyến mại cho mặt hàng này.')}
            {flag('noSale', 'Không được bán (vật tư chỉ nhập)', 'Không hiện ở màn bán hàng; chỉ nhập kho / dùng nội bộ.')}
            {/* [2026-12-11 10:00 PM Nguyễn Văn Thủy] GIABAN — bỏ ô "Được xuất điều chỉnh dù vẫn bán (BIT1)": xuất điều chỉnh lấy ở chương trình khuyến mại riêng; giá trị cũ giữ nguyên khi ghi (đóng góp) */}
          </div>
        </fieldset>
      )}

      {v.isDraft && <div className="alert alert-warn full"><b>Chờ duyệt</b> — mặt hàng chưa hoạt động, chưa dùng được trên chứng từ (cửa nạp giữ chứng từ ở Trạm kiểm tra với mã IN-ITEM-009). Sửa các lỗi chặn bên dưới, Ghi → tự kích hoạt.</div>}

    </Modal>
  </>);
}

/**
 * Giải thích mã hàng ngay dưới ô mã (để người dùng / người kiểm thử đọc được mã đúng quy tắc chưa):
 *   [Ngành 17] [Nhãn 167] [Nhóm 6] [Số 005] [Đuôi K — chia giá] · nguồn mã SKU nhóm · mã gõ tay / khác tiền tố của nhóm.
 */
function MaHangGiaiThich({ sku, hint, auto, isNew }: { sku: string; hint: SkuPreview | null; auto: boolean; isNew: boolean }) {
  const cap = useCapNhom();
  if (!sku) return null;
  const info = skuInfo(sku);
  const src = (lv: number) => { const x = hint?.segments[lv]; return x ? `${x.name}${x.source === 'new' ? ' · mã mới cấp' : x.source === 'inferred' ? ' · theo mã đang có' : ''}` : ''; };
  const chip = (label: string, val: string | undefined, title = '') => val ? <span className="sku-chip" title={title}><small>{label}</small><b className="mono">{val}</b></span> : null;
  const diff = hint && isNew && info.base && !info.base.startsWith(hint.prefix);
  // [2026-12-23 12:10 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — mã theo nhóm: tách đúng đoạn mã hoá từng cấp + tên cấp theo cài đặt cấp nhóm (không cố định 2·3·1) (đóng góp)
  const theoNhom = /^\d+$/.test(sku) && sku.length === cap.lens.reduce((s, n) => s + n, 0) + 3 ? cap.lens.map((n, i) => sku.slice(cap.lens.slice(0, i).reduce((s, x) => s + x, 0), cap.lens.slice(0, i + 1).reduce((s, x) => s + x, 0))) : null;
  return (
    <div className="sku-explain">
      {theoNhom ? <>{theoNhom.map((x, i) => <Fragment key={i}>{chip(cap.names[i] ?? `Cấp ${i + 1}`, x, src(i))}</Fragment>)}{chip('Số', sku.slice(-3), 'Số tự sinh: số lớn nhất đang có của cùng tiền tố + 1')}</>
      : info.kind === 'other'
        ? (/^\d{10,}$/.test(sku) ? <span className="muted">Sản phẩm con toàn số</span> : <span className="mh-warn">Mã không theo quy tắc mã hàng (9 ký tự: ngành 2 + nhãn 3 + nhóm 1 + số 3) — vẫn lưu được nếu là mã đặc biệt</span>)
        : <>
          {chip(info.kind === 'gift' ? 'Quà' : 'Ngành', info.industry, src(0))}{chip('Nhãn', info.brand, src(1))}{chip('Nhóm', info.group, src(2))}{chip('Số', info.seq, 'Số tự sinh: số lớn nhất đang có của cùng tiền tố + 1')}
          {info.suffix && chip('Đuôi', `${info.suffix} · ${info.label}`, info.hint)}
          {info.child && chip('Con', info.child, 'Số thứ tự sản phẩm con, không mang nghĩa')}
          {info.kind === 'combo' && <span className="badge badge-warn" title={info.hint}>Combo (nhóm 8)</span>}
        </>}
      {isNew && <span className="muted">{auto ? '· tự sinh theo nhóm' : '· gõ tay'}</span>}
      {diff && <span className="mh-warn"> · khác tiền tố của nhóm đã chọn ({hint!.prefix})</span>}
    </div>
  );
}

// [2026-11-12 Nguyễn Văn Thủy] ô chọn Nhóm hàng dạng cây cha – con có ô tìm; chỉ chọn nhóm cuối (đóng góp)
function ChonNhomCay({ classes, value, label, onChange, defaultOpen, anyLevel }: { classes: ItemClassLite[]; value: string | null; label: string; onChange: (c: string) => void; defaultOpen?: boolean; /** Nhóm mã linh động: chọn nhóm cấp nào cũng được. */ anyLevel?: boolean }) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  const [msg, setMsg] = useState('');
  // [2026-11-25 Nguyễn Văn Thủy] thẻ "+ Thêm nhóm mới" ngay trong ô chọn: không phải mở màn DM11 (đóng góp)
  const [the, setThe] = useState<'chon' | 'them'>('chon');
  const [cha, setCha] = useState<string | null>(null);
  const nh = useNhomHang();
  const nix = useMemo(() => indexNhom(nh.data), [nh.data]);
  // Cấp của từng nhóm (1 = gốc); chỉ cho chọn từ cấp 3.
  const lv = useMemo(() => {
    const by = new Map(classes.map((c) => [c.code, c]));
    const m = new Map<string, number>();
    const of = (code: string, seen = new Set<string>()): number => {
      if (m.has(code)) return m.get(code)!;
      const c = by.get(code); if (!c || seen.has(code)) return 0;
      seen.add(code);
      const d = c.parentCode && by.has(c.parentCode) && c.parentCode !== code ? of(c.parentCode, seen) + 1 : 1;
      m.set(code, d); return d;
    };
    classes.forEach((c) => of(c.code));
    return m;
  }, [classes]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // Bấm trong hộp thoại khác mở chồng lên (vd thêm nhóm) không tính là bấm ra ngoài.
    const hopKhac = (el: Element | null) => { const m = el?.closest('.modal-mask'); return Boolean(m && m !== box.current?.closest('.modal-mask')); };
    const off = (e: MouseEvent) => { if (!hopKhac(e.target as Element) && box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ![...document.querySelectorAll('.modal-mask')].some((m) => m !== box.current?.closest('.modal-mask') && !m.contains(box.current))) { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', off); window.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', off); window.removeEventListener('keydown', esc, true); };
  }, [open]);
  const capCha = cha ? nix.level(cha) : 0;
  // [2026-12-24 12:30 AM Nguyễn Văn Thủy] TRIEN-KHAI-DM — mặt hàng chọn tới cấp cuối theo cài đặt cấp nhóm của đơn vị (3 cấp → cấp 3, 5 cấp → cấp 5), không cố định 3 (đóng góp)
  const cap = useCapNhom();
  const capMin = capToiThieu(cap);
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className="input" style={{ textAlign: 'left', width: '100%', cursor: 'pointer' }} onClick={() => setOpen((x) => !x)}>
        {label || <span className="muted">Bấm để chọn nhóm hàng</span>}
      </button>
      {!open && msg && <div className="neg" style={{ fontSize: 12.5, marginTop: 4, fontWeight: 600 }}>{msg}</div>}
      {open && (
        <div className="cay-nhom-drop">
          <button type="button" className="btn btn-sm cay-nhom-x" onClick={() => setOpen(false)} title="Đóng (Esc)">✕ Đóng</button>
          <div className="tabs" style={{ margin: '0 0 6px' }}>
            <button type="button" className={`tab ${the === 'chon' ? 'active' : ''}`} onClick={() => setThe('chon')}>Chọn nhóm</button>
            <button type="button" className={`tab ${the === 'them' ? 'active' : ''}`} onClick={() => setThe('them')} title="Chưa có nhóm phù hợp: tạo nhóm mới ngay tại đây (không phải mở Danh mục nhóm hàng)">+ Thêm nhóm mới</button>
          </div>
          {the === 'them' ? (
            <div>
              <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>{`Chọn ${cap.names.join(' → ')} như ở Danh mục nhóm hàng; chưa có thì bấm nút thêm ở cột tương ứng. Nhóm cấp ${capMin} vừa thêm được chọn luôn cho mặt hàng.`}</div>
              <Suspense fallback={null}>
                <BaCotLazy sel={cha} onSel={setCha} chieuCao={220}
                  onDaThem={(code, capMoi) => { if (capMoi >= capMin || anyLevel) { setMsg(''); onChange(code); setOpen(false); setThe('chon'); } }} />
              </Suspense>
              <div className="row" style={{ gap: 6, marginTop: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                <span className="muted" style={{ fontSize: 12.5 }}>{cha ? nix.path(cha) : 'Chưa chọn nhóm'}</span>
                <button type="button" className="btn btn-sm btn-primary" disabled={!cha || (!anyLevel && capCha < capMin)} onClick={() => { if (cha) { setMsg(''); onChange(cha); setOpen(false); setThe('chon'); } }}
                  title={!cha || capCha < capMin ? `Chọn tới nhóm cấp ${capMin}` : ''}>Dùng nhóm này cho mặt hàng</button>
              </div>
            </div>
          ) : <>
          {msg && <div className="alert alert-bad cay-nhom-msg">{msg}</div>}
          <GroupTree classes={classes.filter((c) => c.isActive || c.code === value).map((c) => ({ ...c, products: (c as { products?: number }).products ?? 0 })) as never} value={value} onChange={(c) => {
            if (!c) return;
            if (!anyLevel && (lv.get(c) ?? 0) < capMin) { setMsg(`"${classes.find((x) => x.code === c)?.name ?? c}" mới là nhóm cấp ${lv.get(c) ?? 0} — phải chọn tới nhóm cấp ${capMin}.`); return; }
            setMsg(''); onChange(c); setOpen(false);
          }} leafOnly={!anyLevel} autoFocus />
          </>}
        </div>
      )}
    </div>
  );
}
const BaCotLazy = lazy(() => import('./NhomHangPage').then((m) => ({ default: m.BaCotNhomHang })));

// [2026-11-12 Nguyễn Văn Thủy] bước Xem lại khi thêm mặt hàng (đóng góp)
function XemLai({ v, groupLabel, vatLabel, baseUnit, companyPrice, companyName, ncc }: { v: FullProduct; groupLabel: string; vatLabel: string; baseUnit: string; companyPrice?: number | null; companyName?: string; ncc: NccTam[] }) {
  const { t } = useT();
  const units = v.units.filter((u) => u.unit.trim());
  const flags = [v.isMain && 'Hàng chính', v.isUnder24m && 'Sữa trẻ dưới 24 tháng', v.noSale && 'Không được bán'].filter(Boolean) as string[];
  const row = (k: string, val: React.ReactNode) => <div className="xl-row"><span>{k}</span><b>{val || <span className="muted" style={{ fontWeight: 400 }}>—</span>}</b></div>;
  return (
    <div className="full xem-lai">
      <section><h4>Thông tin chung</h4>{row('Nhóm hàng', groupLabel)}{row('Mã hàng', <span className="mono">{v.sku}</span>)}{row('Tên hàng', v.name)}{row('Thuế suất GTGT', vatLabel)}{row(t('ketoan:tax.declare'), /Z$/i.test(v.sku.trim()) || v.declareTax === false ? t('ketoan:tax.no_declare') : t('ketoan:tax.declare'))}{row('Barcode', v.barcode)}{row('Xuất xứ', v.origin)}{row('Thời hạn sử dụng', shelfLifeText(v.shelfLife))}{row('Trạng thái', v.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động')}</section>
      <section><h4>Đơn vị tính</h4>{row('Nhỏ nhất', baseUnit)}{units.filter((u) => Number(u.ratio) !== 1).map((u) => <div key={u.unit} className="xl-row"><span>{u.unit}</span><b>= {u.ratio} {baseUnit}</b></div>)}{row('Bán chính', units.find((u) => u.isDefault)?.unit ?? baseUnit)}</section>
      <section><h4>Giá mua</h4>{ncc.filter((r) => r.partnerCode).length ? ncc.filter((r) => r.partnerCode).map((r, i) => <div key={i} className="xl-row"><span className="mono">{r.partnerCode}</span><b>{r.price !== null ? `${num(r.price)} / ${r.unit} (${r.incVat ? 'gồm' : 'chưa'} thuế)` : `chưa khai giá · ${r.unit}`}</b></div>) : row('Nhà cung cấp', '')}</section>
      <section><h4>Bán hàng & giá</h4>{row('Trạng thái bán', flags.join(' · '))}{row(`Giá ${companyName ?? 'công ty'}`, companyPrice ? num(companyPrice) : '')}</section>
    </div>
  );
}

// [2026-11-12 Nguyễn Văn Thủy] bước Mua hàng khi thêm mặt hàng: nhà cung cấp + giá mua khai trước, ghi cùng mặt hàng (đóng góp)
// [2026-11-15 Nguyễn Văn Thủy] giá mua nhập theo chưa thuế HOẶC gồm thuế (NCC báo giá kiểu nào nhập kiểu đó); lưu đúng ô đã nhập (đóng góp)
// [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11: giá mua một nguồn — NCC có hợp đồng đang hiệu lực thì giá tự gắn hợp đồng (mã tự vào hàng hoá hợp đồng); undefined = chưa chọn (tự lấy) (đóng góp)
// [2026-11-30 04:20 PM kiennt] NT-DM-021 — thuế % của dòng giá mua: mặc định theo bước 1, đổi được từng dòng (chỉ để quy chưa thuế ↔ gồm thuế; giá lưu đúng ô đã nhập); undefined = theo bước 1 (đóng góp)
export interface NccTam { partnerCode: string; unit: string; price: number | null; incVat: boolean; validFrom: string; nccSku: string; contractCode?: string; taxCode?: string }
type HdNcc = { code: string; type: string; status: string; name: string; endDate: string | null };
function HopDongNcc({ r, onChange }: { r: NccTam; onChange: (code: string) => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'contracts', r.partnerCode, 'purchase'], enabled: Boolean(r.partnerCode), staleTime: 60_000, queryFn: () => api.get<HdNcc[]>('/api/v1/purchase/contracts', { partnerCode: r.partnerCode, type: 'purchase' }) });
  const ds = (q.data ?? []).filter((c) => c.status === 'active');
  const macDinh = ds.find((c) => c.type !== 'retail') ?? ds[0];
  useEffect(() => { if (r.partnerCode && q.data && r.contractCode === undefined) onChange(macDinh?.code ?? ''); }, [r.partnerCode, q.data, r.contractCode]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r.partnerCode) return <span className="muted" style={{ fontSize: 12 }}>chọn NCC trước</span>;
  return (
    <select className="select input" value={r.contractCode ?? ''} title={ds.length ? 'Giá gắn hợp đồng: phiếu theo hợp đồng lấy giá này, mã tự vào hàng hoá hợp đồng. Chọn "Không theo hợp đồng" nếu giá này ngoài hợp đồng' : 'NCC chưa có hợp đồng đang hiệu lực — giá ghi "chưa theo hợp đồng"; lập hợp đồng sau thì bấm "Đưa giá vào hợp đồng" ở bước Giá mua của hợp đồng, không phải khai lại'} onChange={(e) => onChange(e.target.value)}>
      <option value="">{ds.length ? 'Không theo hợp đồng' : 'NCC chưa có hợp đồng'}</option>
      {ds.map((c) => <option key={c.code} value={c.code}>{c.type === 'retail' ? 'Mua lẻ · ' : ''}{c.code}{c.name ? ` · ${c.name}` : ''}</option>)}
    </select>
  );
}
function NccTamBang({ rows, setRows, units, mainUnit, taxCode, rateOf }: { rows: NccTam[]; setRows: (f: (r: NccTam[]) => NccTam[]) => void; units: string[]; mainUnit: string; taxCode: string; rateOf: (code: string) => number }) {
  const { t } = useT();
  const thue = (r: NccTam) => r.taxCode ?? taxCode;
  const k = (r: NccTam) => 1 + rateOf(thue(r)) / 100;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  // Chưa có thuế: ô tự tính để trống (không quy theo 0%)
  const net = (r: NccTam) => (r.price === null ? null : !r.incVat ? r.price : thue(r) ? r2(r.price / k(r)) : null);
  const gross = (r: NccTam) => (r.price === null ? null : r.incVat ? r.price : thue(r) ? r2(r.price * k(r)) : null);
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const set = (i: number, p: Partial<NccTam>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const add = () => setRows((rs) => [...rs, { partnerCode: '', unit: mainUnit || units[0] || '', price: null, incVat: false, validFrom: today, nccSku: '' }]);
  return (
    <div className="full">
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <button type="button" className="btn btn-sm btn-primary" onClick={add}>+ Thêm nhà cung cấp</button>
        <span className="muted" style={{ fontSize: 12.5 }}>Nhà cung cấp nào bán mã này, giá mua theo ĐVT — nhập ô <b>chưa thuế</b> hoặc <b>gồm thuế</b>, ô kia tự tính theo cột <b>Thuế %</b> (mặc định theo bước 1, đổi được từng dòng). NCC có hợp đồng đang hiệu lực thì giá tự gắn hợp đồng. Không bắt buộc — khai sau ở thẻ Mua hàng cũng được.</span>
      </div>
      {rows.length > 0 && (
        <BangDong
          className="ncc-tam"
          rows={rows}
          rowKey={(_r, i) => String(i)}
          cot={[
            { key: 'ncc', ten: 'Nhà cung cấp (*)', o: (r, i) => <>{/* [2026-11-17 07:33 PM kiennt] NT-DM-002 L07 — chỉ gợi ý NCC đang giao dịch (đóng góp) */}<PartnerPicker activeOnly kind="supplier" value={r.partnerCode} onChange={(c) => set(i, { partnerCode: c, contractCode: undefined })} placeholder="Gõ mã, tên hoặc MST nhà cung cấp" addKind="supplier" /></> },
            { key: 'dvt', ten: 'ĐVT', rong: 130, o: (r, i) => <select className="select input" aria-label={t('ketoan:item.unit_short')} value={r.unit} onChange={(e) => set(i, { unit: e.target.value })}>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select> },
            { key: 'net', ten: 'Giá mua chưa thuế', so: true, rong: 160, title: 'Giá mua theo ĐVT, chưa thuế — nhập ô này thì ô gồm thuế tự tính', o: (r, i) => <NumInput value={net(r)} onChange={(n) => set(i, { price: n, incVat: false })} /> },
            // [2026-11-15 Nguyễn Văn Thủy] hiện thuế suất đã chọn ở đầu để thấy giá gồm thuế tính theo bao nhiêu % (đóng góp)
            { key: 'thue', ten: 'Thuế %', rong: 120, title: 'Mặc định theo thuế suất ở bước Thông tin chung — đổi được từng dòng; dùng để quy giá chưa thuế ↔ gồm thuế', o: (r, i) => <ChonThue value={thue(r) || null} trong onChange={(c) => set(i, { taxCode: c })} title={thue(r) ? (r.taxCode === undefined ? 'Theo thuế suất ở bước 1 — đổi được' : 'Đã đổi riêng cho dòng này') : 'Chưa có thuế suất — chọn để tự tính ô còn lại'} /> },
            { key: 'gross', ten: 'Giá mua gồm thuế', so: true, rong: 160, title: 'Giá mua theo ĐVT, gồm thuế — NCC báo giá gồm thuế thì nhập ô này', o: (r, i) => <NumInput value={gross(r)} onChange={(n) => set(i, { price: n, incVat: true })} /> },
            { key: 'hd', ten: 'Hợp đồng', rong: 230, title: 'Hợp đồng của NCC mà giá này thuộc về — tự chọn hợp đồng đang hiệu lực', o: (r, i) => <HopDongNcc r={r} onChange={(c) => set(i, { contractCode: c })} /> },
            { key: 'tu', ten: 'Hiệu lực từ', rong: 150, o: (r, i) => <NgayInput className="input" value={r.validFrom} onChange={(e) => set(i, { validFrom: e.target.value })} /> },
            { key: 'cn', ten: '', rong: 50, o: (_r, i) => <button type="button" className="btn btn-xs" title="Bỏ dòng" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>✕</button> },
          ]}
        />
      )}
      {!rows.length && <div className="muted" style={{ padding: '12px 4px' }}>Chưa có nhà cung cấp. Bấm <b>+ Thêm nhà cung cấp</b> để khai giá mua.</div>}
    </div>
  );
}

// [2026-11-12 Nguyễn Văn Thủy] mã cha suy theo mã: bỏ chữ đầu / cuối quanh mã chính — trùng máy chủ (0115) (đóng góp)
/** Thứ tự thẻ nhóm cố định: Dịch vụ, CCDC, Chi phí trả trước, TSCĐ, TSCĐ vô hình, rồi nhóm tự tạo. */
export const VAI_TRO = ['service', 'tool', 'prepaid', 'fixed_asset', 'intangible_asset'];
const thuTuVaiTro = (r?: string | null) => { const i = VAI_TRO.indexOf(r ?? ''); return i < 0 ? 99 : i; };
const laMaLinhDong = (sku: string) => /^[A-Z]{2,30}[0-9]{6}$/.test(sku);
function parentFromSku(sku: string): string | null {
  const t = sku.trim().toUpperCase();
  // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — mã linh động: tiền tố + 6 số + "-" + 1–2 ký tự → mã cha = phần trước "-" (0222) (đóng góp)
  const ld = /^([A-Z]{2,30}[0-9]{6})-[A-Z0-9]{1,2}$/.exec(t);
  if (ld) return ld[1]!;
  const m = /^([A-Z]{0,3})([0-9]{9})([A-Z]{0,3})$/.exec(t);
  if (m && (m[1] || m[3])) return m[2]!;
  // [2026-11-20 kiennt] NT-DM-013 — phần cuối có chữ số (không chữ đầu): mã cha = 9 số đầu — trùng máy chủ (0170) (đóng góp)
  const d = /^([0-9]{9})[A-Z0-9]{1,3}$/.exec(t);
  if (d) return d[1]!;
  const g = /^([A-Z][0-9]{8})[A-Z]{1,3}$/.exec(t);
  return g ? g[1]! : null;
}

// [2026-11-12 Nguyễn Văn Thủy] mã biến thể: phần mã cha khoá cứng, chỉ gõ chữ ở đầu / cuối, tổng tối đa 2 chữ (đóng góp)
// [2026-11-21 kiennt] NT-DM-018 — bỏ ô chữ đầu: mã biến thể mới chỉ thêm ở CUỐI mã cha (tối đa 2 ký tự; mã cha 9 số nhận cả chữ số) (đóng góp)
function MaBienThe({ parent, sku, onChange }: { parent: string; sku: string; onChange: (sku: string) => void }) {
  const ld = laMaLinhDong(parent);
  const head = ld ? `${parent}-` : parent;
  const suf = sku.startsWith(head) ? sku.slice(head.length) : ld ? 'A' : 'Z';
  const soCuoi = ld || /^[0-9]{9}$/.test(parent);
  const put = (s: string) => {
    s = s.toUpperCase().replace(soCuoi ? /[^A-Z0-9]/g : /[^A-Z]/g, '');
    if (s.length > 2) return;
    onChange(head + s);
  };
  return (
    <div className="row ma-bien-the" style={{ flex: 1, gap: 4, alignItems: 'center' }}>
      <span className="input mono" style={{ background: 'var(--surface-2, #f4f6f9)', width: 'auto', padding: '0 10px', display: 'flex', alignItems: 'center' }} title="Mã cha — giữ nguyên">{head}</span>
      <input className="input mono" style={{ width: 80 }} value={suf} placeholder="mã cuối" title={soCuoi ? 'Chữ hoặc số thêm ở cuối mã cha — tối đa 2 ký tự' : 'Chữ cái thêm ở cuối mã cha — tối đa 2 ký tự'} onChange={(e) => put(e.target.value)} />
      <span className="muted" style={{ fontSize: 12.5 }}>= <b className="mono">{sku}</b></span>
    </div>
  );
}
