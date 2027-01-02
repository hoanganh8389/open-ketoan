// [2026-11-11 Nguyễn Văn Thủy] NHẬP EXCEL DÙNG CHUNG — khai mỗi loại dữ liệu một bộ mô tả trường (đóng góp)
/**
 * Mỗi loại nhập (mặt hàng, khách hàng, nhà cung cấp, kho…) khai MỘT bộ mô tả trường. Từ bộ này trình nhập 4 bước
 * (components/NhapExcelWizard.tsx) tự sinh: tệp mẫu (kèm sheet Hướng dẫn), bảng ghép cột, ô ngầm định, bước kiểm tra, tệp lỗi.
 * `run(rows, { dryRun, mode })`: dryRun = chỉ kiểm từng dòng, không ghi; trả kết quả theo từng dòng Excel.
 * Thêm loại mới: viết một NhapLoai rồi thêm vào NHAP_LOAI (trang TI14 và nút "Nhập Excel" ở danh sách dùng chung danh sách này).
 */
import { api } from './api';
// [2026-11-18 10:40 AM kiennt] NT-DM-005 — các danh mục nhỏ ở tệp riêng (đóng góp)
import { NHAP_DANH_MUC } from './nhapExcelDanhMuc';
// [2026-12-31 10:30 AM Nguyễn Văn Thủy] MAU-2 — mẫu nhập thứ hai theo file báo cáo kế toán gửi (bán hàng, chuyển kho) (đóng góp)
import { BAN_FILE_KE_TOAN, CHUYEN_KHO_FILE_KE_TOAN } from './nhapExcelFileKeToan';
import { num } from '@/lib/format';
import { fromCents, toCents } from '@ketoan/contracts';

export interface NhapTruong {
  key: string;
  /** Tiêu đề cột trong tệp mẫu (cũng là tên dùng để tự ghép cột). */
  header: string;
  /** true = mọi dòng phải có; 'moi' = chỉ dòng thêm mới phải có. */
  required?: boolean | 'moi';
  /** Tên cột khác hay gặp để tự ghép (không dấu, không phân biệt hoa thường). */
  aliases?: string[];
  /** Diễn giải cách điền (sheet Hướng dẫn, chú thích ở bước ghép cột). */
  note?: string;
  /** Giá trị ví dụ ở dòng mẫu. */
  example?: string;
  /** Giá trị ngầm định khi tệp không có cột / ô trống (người dùng sửa được ở bước ghép cột). */
  defaultValue?: string;
}

export type NhapCheDo = 'create' | 'update' | 'both';
export interface NhapDong { row: number; key: string; action: 'create' | 'update' | 'error'; errors: string[]; values: Record<string, string | undefined>; before?: Record<string, string | undefined> }
export interface NhapKetQua { created: number; updated: number; failed: number; rows: NhapDong[] }

export interface NhapLoai {
  id: string;
  /** Nhóm trên trang Nhập Excel: Danh mục, Chứng từ, Số dư… */
  nhom: string;
  title: string;
  desc: string;
  /** Câu giải thích cách nhập ở bước chọn tệp (thay câu mặc định "Mã đã có → cập nhật…" khi loại này không theo mã). */
  ghiChuNhap?: string;
  keyField: string;
  fields: NhapTruong[];
  /** Cho chọn Thêm mới / Cập nhật / Cả hai (mặc định có). */
  modes?: boolean;
  /** Chế độ mặc định khi chưa chọn lần nào (mặc định chung: thêm mới + cập nhật). */
  cheDoMacDinh?: NhapCheDo;
  // [2026-11-18 02:00 PM kiennt] NT-DM-007 — tệp nhiều sheet: tự chọn sheet trùng tên này (đóng góp)
  /** Tên sheet tự chọn khi tệp có sheet trùng tên (không phân biệt hoa thường, dấu). */
  sheet?: string;
  // [2026-11-20 kiennt] NT-DM-017 — tệp mẫu có sẵn dữ liệu (vd mẫu nhập giá liệt kê sẵn mọi mặt hàng / ĐVT của bảng giá) (đóng góp)
  /** Dòng dữ liệu điền sẵn vào tệp mẫu (mỗi dòng theo thứ tự `fields`), thay dòng ví dụ. */
  mau?: () => Promise<string[][]>;
  /** Danh sách để xem sau khi nhập. */
  listPath: string;
  /** Khoá dữ liệu cần tải lại sau khi ghi. */
  invalidate: string[];
  run: (rows: Record<string, string>[], opt: { dryRun: boolean; mode: NhapCheDo }) => Promise<NhapKetQua>;
}

const rowsOut = (rows: Record<string, string>[]) => rows.map(({ _row, ...r }) => ({ ...r, row: Number(_row) }) as Record<string, string | number> & { row: number });

/* ------------------------------------------------------------------ Mặt hàng */
const MAT_HANG: NhapLoai = {
  id: 'mat-hang', nhom: 'Danh mục', title: 'Hàng hoá, dịch vụ', desc: 'Mã, tên, ĐVT, ngành / nhãn / nhóm hàng (cả Dịch vụ, CCDC, TSCĐ…), barcode, thời hạn sử dụng, thuế suất GTGT, trạng thái', keyField: 'sku',
  listPath: '/danh-muc/mat-hang', invalidate: ['products', 'inventory-items'], modes: false,
  fields: [
    { key: 'sku', header: 'Mã hàng', required: true, aliases: ['ma', 'ma vthh', 'ma hang hoa', 'ma san pham', 'sku', 'ma hang hoa, dich vu'], example: '100021099', note: 'Mã đã có → cập nhật; chưa có → thêm mới. Hàng hoá: mã mới không có chữ ở đầu hoặc cuối; mã biến thể giữ nguyên mã cha (đã có hoặc có ở dòng khác trong tệp), thêm tối đa 2 ký tự ở CUỐI (NT-DM-018: không thêm ở đầu). Nhóm mã linh động (Dịch vụ, CCDC, Chi phí trả trước, TSCĐ, TSCĐ vô hình…): để TRỐNG thì tự cấp tiền tố + số thứ tự (vd DV000001); mã biến thể = mã cha + "-" + 1–2 ký tự (vd CCDC000001-A).' },
    { key: 'name', header: 'Tên hàng', required: 'moi', aliases: ['ten', 'ten vthh', 'ten hang hoa', 'ten san pham', 'ten hang hoa, dich vu'], example: 'Sữa bột mẫu 400g' },
    { key: 'unit', header: 'ĐVT', required: 'moi', aliases: ['don vi tinh', 'dvt chinh', 'don vi', 'don vi tinh chinh'], example: 'Hộp', note: 'ĐVT chính (nhỏ nhất). Mặt hàng đã có: đang trống thì khai được; ghi ĐVT khác thì đổi được khi mã chưa có nhập xuất (giá theo ĐVT cũ chuyển sang ĐVT mới), đã có nhập xuất thì đổi ở form mặt hàng.' }, // [2026-12-30 02:48 PM Võ Hoàng] NGHIEM-THU — NT-DM-034 (đóng góp)
    // [2026-12-29 03:05 PM Nguyễn Văn Thủy] NHAP-DAU-KY — cột Quy đổi ĐVT (đóng góp)
    { key: 'quyDoi', header: 'Quy đổi ĐVT', aliases: ['quy doi', 'don vi quy doi', 'dvt quy doi'], example: 'Thùng=24; Lốc=6', note: 'ĐVT lớn = số ĐVT chính, cách nhau dấu ;. Thêm hoặc sửa tỉ lệ; ĐVT khác đang có giữ nguyên.' },
    // [2026-11-20 kiennt] NT-DM-014 — ghép nhóm hàng theo cây: Ngành / Nhãn / Nhóm (tên, mã hoặc mã hoá như tệp Xuất DM11); nhãn tra dưới ngành, nhóm dưới nhãn (đóng góp)
    { key: 'industrySku', header: 'Mã ngành', aliases: ['ma hoa nganh'], note: 'Mã hoá ngành (2 số, như tệp Xuất DM11). Dùng cùng / thay cột Ngành hàng.' },
    { key: 'industryCode', header: 'Ngành hàng', aliases: ['nganh', 'ten nganh', 'nganh hang'], note: 'Tên nhóm cấp 1 (ngành hàng, hoặc Dịch vụ / CCDC / TSCĐ…). Có Ngành thì Nhãn / Nhóm chỉ tra trong ngành đó. Nhóm mã linh động: chỉ ghi cột này là đủ.' },
    { key: 'brandSku', header: 'Mã nhãn', aliases: ['ma hoa nhan'], note: 'Mã hoá nhãn (3 ký tự).' },
    { key: 'brandCode', header: 'Nhãn hàng', aliases: ['nhan', 'ten nhan', 'nhan hang'], note: 'Tên nhãn (cấp 2). Có Nhãn thì Nhóm chỉ tra dưới nhãn đó; nhãn không có dưới ngành → lỗi.' },
    { key: 'groupSku', header: 'Mã nhóm', aliases: ['ma hoa nhom'], note: 'Mã hoá nhóm (1 ký tự), tra dưới nhãn của dòng.' },
    { key: 'groupCode', header: 'Nhóm hàng', aliases: ['nhom', 'ten nhom', 'nhom vthh', 'ma nhom vthh', 'nhom vat tu, hang hoa'], example: '', note: 'Tên nhóm cấp 3 (dưới nhãn của dòng), hoặc đường dẫn "Ngành / Nhãn / Nhóm" như tệp xuất DM10. Nhóm không có dưới nhãn / ngành đã ghi → lỗi, không tự gán sang nhóm khác. Mã biến thể theo nhóm của mã cha. Mặt hàng mới bắt buộc có nhóm (hàng hoá tới cấp 3; nhóm mã linh động cấp nào cũng được).' },
    { key: 'barcode', header: 'Barcode', aliases: ['ma vach', 'ma barcode', 'ean'], note: 'Trống = giữ nguyên.' },
    // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng + mốc tính (như cột của tệp Xuất DM10) (đóng góp)
    { key: 'shelfLife', header: 'Thời hạn sử dụng', aliases: ['thoi han su dung', 'thoi han', 'han su dung', 'shelf life'], example: '2 tháng', note: 'Số + ngày / tháng / năm (tháng = 30 ngày, năm = 365 ngày), vd "3 ngày", "18 tháng". Không = bỏ khai. Trống = giữ nguyên.' },
    { key: 'shelfLifeBasis', header: 'HSD tính từ', aliases: ['hsd tinh tu', 'tinh tu', 'moc tinh hsd'], example: 'NSX', note: 'NSX (ngày sản xuất) hoặc Ngày nhập. Trống: mặt hàng mới tính từ NSX, mặt hàng đã có giữ nguyên.' },
    // [2026-11-17 09:11 PM kiennt] NT-DM-003 E2, E3 — ghép cột "Thuế GTGT (%)" của tệp xuất DM10 (đóng góp)
    // [2026-11-30 04:20 PM kiennt] NT-DM-021 — thuế suất không bắt buộc: bỏ required (đóng góp)
    { key: 'vatRate', header: 'Thuế suất GTGT (%)', aliases: ['thue suat', 'thue gtgt', 'thue gtgt %', 'vat', 'thue suat gtgt'], example: '8', note: 'KCT, 0, 5, 8 (hoặc 8%), 10 hoặc mã thuế đầu ra khác — phải có ở danh mục Biểu thuế. Không bắt buộc: chưa khai thì máy bán POS không bán được, phiếu bán / mua phải chọn thuế tay.' },
    { key: 'isActive', header: 'Trạng thái', aliases: ['theo doi', 'dang theo doi'], note: 'Đang hoạt động (hoặc Chờ duyệt) / Ngừng hoạt động. Trống = giữ nguyên (mới: Đang hoạt động).' },
  ],
  run: async (rows, { dryRun }) => {
    const o = await api.post<{ created: number; updated: number; failed: number; rows: { row: number; sku: string; action: NhapDong['action']; errors: string[]; values: Record<string, string>; before?: Record<string, string> }[] }>(
      '/api/v1/catalog/products/import', { dryRun, rows: rowsOut(rows).map((r) => ({ ...r, sku: r.sku ?? '' })) });
    return { ...o, rows: o.rows.map((r) => ({ ...r, key: r.sku })) };
  },
};

/* ------------------------------------------------------------------ Khách hàng / Nhà cung cấp */
// [2026-12-29 02:17 PM Nguyễn Văn Thủy] NHAP-DAU-KY — thêm loại Nhân viên (đối tượng công nợ 141, 334…) và Đối tượng nội bộ (chi nhánh, công ty cùng hệ thống), cùng khuôn cột NCC (đóng góp)
type KieuDoiTuong = 'customer' | 'supplier' | 'employee' | 'internal';
const DT_TEN: Record<KieuDoiTuong, { id: string; title: string; ab: string }> = {
  customer: { id: 'khach-hang', title: 'Khách hàng', ab: 'khách hàng' },
  supplier: { id: 'nha-cung-cap', title: 'Nhà cung cấp', ab: 'nhà cung cấp' },
  employee: { id: 'doi-tuong-nhan-vien', title: 'Nhân viên (đối tượng công nợ)', ab: 'nhân viên' },
  internal: { id: 'doi-tuong-noi-bo', title: 'Đối tượng nội bộ', ab: 'đối tượng' },
};
const doiTuong = (kind: KieuDoiTuong): NhapLoai => {
  const kh = kind === 'customer';
  const { ab } = DT_TEN[kind];
  return {
    id: DT_TEN[kind].id, nhom: 'Danh mục', title: DT_TEN[kind].title,
    desc: `Gần đủ các ô của form ${ab}: mã, tên, nhóm, MST, địa chỉ, điện thoại, thông tin công ty, ngân hàng, hạn nợ, người / chi nhánh quản lý`, keyField: 'code',
    listPath: kh ? '/danh-muc/khach-hang' : kind === 'supplier' ? '/danh-muc/nha-cung-cap' : '/danh-muc/doi-tuong', invalidate: ['partners'],
    fields: [
      { key: 'code', header: `Mã ${ab}`, aliases: ['ma', 'ma kh', 'ma ncc', 'ma doi tuong', 'ma khach hang', 'ma nha cung cap'], example: '', note: 'Để trống khi thêm mới: phần mềm tự cấp mã nối dãy của nhóm. Mã đã có → cập nhật.' },
      { key: 'name', header: `Tên ${ab}`, required: 'moi', aliases: ['ten', 'ten kh', 'ten ncc', 'ten doi tuong', 'ten khach hang', 'ten nha cung cap'], example: kh ? 'Nguyễn Văn A' : 'Công ty CP Sữa Mẫu' },
      // [2026-11-20 kiennt] NT-DM-016 (bảng theo dõi dòng 42) — bỏ cột Kiểu khỏi tệp mẫu: màn đang nhập quyết định kiểu của dòng mới (đóng góp)
      // [2026-11-20 kiennt] NT-DM-016 — đủ các ô của form; cột liên kết (Nhóm, Người quản lý, Chi nhánh QL, Đơn vị cha) tra theo TÊN (nhận cả mã) — không khớp thì không nhập dòng (đóng góp)
      { key: 'groupCode', header: `Nhóm ${ab}`, required: 'moi', aliases: ['nhom', 'nhom kh', 'nhom ncc', 'nhom kh/ncc', 'thuoc nhom', 'ma nhom', 'ma nhom khach hang', 'ma nhom nha cung cap', 'ma nhom kh, ncc'], note: 'Liên kết: TÊN nhóm (hoặc mã) trong danh mục nhóm đối tượng. Không có / trùng tên → dòng không nhập. Dòng mới bắt buộc (như form).' },
      { key: 'taxCode', header: 'Mã số thuế', aliases: ['mst', 'ma so thue/cccd', 'ma so thue cccd'], example: '0100000000', note: '10 số, 10 số-3 số hoặc 12 số CCCD; không trùng đối tượng khác.' },
      { key: 'address', header: kh ? 'Địa chỉ NR' : 'Địa chỉ', aliases: ['dia chi', 'dia chi nr', 'dia chi nha rieng'], example: 'Hà Nội' },
      { key: 'phone', header: 'Điện thoại', aliases: ['dien thoai co dinh', 'so dien thoai', 'sdt', 'telephone', ...(kh ? ['di dong', 'dtdd', 'mobile'] : [])], note: kh ? 'Ghi cả điện thoại và di động như form khách hàng.' : undefined },
      ...(kh ? [] : [{ key: 'mobile', header: 'Di động người liên hệ', aliases: ['di dong', 'dtdd', 'mobile', 'dien thoai di dong'] }]),
      { key: 'email', header: 'Email', aliases: ['thu dien tu'] },
      ...(kh ? [
        { key: 'birthDate', header: 'Ngày sinh', aliases: ['ngay thang nam sinh'], note: 'dd/mm/yyyy.' },
        { key: 'gender', header: 'Giới tính', aliases: ['gioi'], note: 'Nam / Nữ.' },
        { key: 'customerType', header: 'Loại khách hàng', aliases: ['loai kh'], note: 'KH cá nhân / KH doanh nghiệp.' },
        { key: 'isProspect', header: 'Khách hàng tiềm năng', aliases: ['tiem nang', 'kh tiem nang'], note: 'Có / Không.' },
      ] : []),
      { key: 'companyName', header: 'Tên công ty', aliases: ['ten cty', 'ten cong ty tren hoa don'] },
      { key: 'shortName', header: 'Tên viết tắt', aliases: ['viet tat'] },
      { key: 'alias', header: 'Alias', aliases: ['ten khac', 'biet danh'] },
      { key: 'companyAddress', header: 'Địa chỉ Cty', aliases: ['dia chi cty', 'dia chi cong ty'] },
      { key: 'fax', header: 'Fax' },
      { key: 'website', header: 'Website', aliases: ['trang web'] },
      // [2026-11-20 kiennt] NT-DM-016 (bảng theo dõi dòng 42) — tệp mẫu khách hàng bỏ cột Người đại diện (giữ Email); NCC giữ Người liên hệ (đóng góp)
      ...(kh ? [] : [{ key: 'contactName', header: 'Người liên hệ', aliases: ['nguoi dai dien', 'nguoi lien he', 'nguoi lien he / dai dien', 'ho va ten nguoi lien he', 'ten nguoi lien he'] }]),
      { key: 'position', header: 'Chức vụ', aliases: ['chuc danh'] },
      { key: 'bankAccountNo', header: 'Tài khoản NH', aliases: ['so tai khoan', 'tai khoan ngan hang', 'stk', 'so tai khoan ngan hang'] },
      { key: 'bankAccountHolder', header: 'Chủ TK', aliases: ['chu tai khoan'] },
      { key: 'bankName', header: 'Mở tại', aliases: ['ngan hang', 'mo tai ngan hang', 'ten ngan hang'] },
      { key: 'creditLimit', header: 'Giới hạn nợ', aliases: ['so no toi da', 'han muc', 'han muc no', 'gioi han no vnd'], note: 'Số không âm.' },
      { key: 'paymentTermDays', header: 'Giới hạn ngày nợ', aliases: ['han thanh toan', 'so ngay no', 'so ngay duoc no'], note: 'Số nguyên 0 – 3650.' },
      { key: 'maxOpenDocs', header: 'Giới hạn số phiếu nợ', aliases: ['so phieu no toi da'], note: 'Số nguyên không âm.' },
      { key: 'managerCode', header: 'Người QL', aliases: ['nguoi quan ly', 'nhan vien quan ly'], note: 'Liên kết: TÊN nhân viên (hoặc mã). Không có / trùng tên → dòng không nhập.' },
      { key: 'branchCode', header: 'Chi nhánh QL', aliases: ['chi nhanh quan ly', 'chi nhanh'], note: 'Liên kết: TÊN chi nhánh (hoặc mã). Không có → dòng không nhập.' },
      { key: 'parentCode', header: 'Thuộc đơn vị cha', aliases: ['ma don vi cha', 'don vi cha', 'ma cha', 'ma don vi me'], note: 'Liên kết: mã hoặc TÊN đối tượng cha (có sẵn hoặc ở dòng trên). Thêm mới để trống mã thì mã tự cấp mã cha-001…' },
      { key: 'isActive', header: 'Theo dõi', aliases: ['trang thai', 'dang giao dich'], note: 'Có / Không.' },
      { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
    ],
    run: async (rows, { dryRun, mode }) => {
      const o = await api.post<{ created: number; updated: number; failed: number; rows: (Omit<NhapDong, 'key'> & { code: string })[] }>('/api/v1/partners/import', { dryRun, mode, kind, rows: rowsOut(rows) });
      return { ...o, rows: o.rows.map((r) => ({ ...r, key: r.code })) };
    },
  };
};

/* ------------------------------------------------------------------ Kho (ít dòng: kiểm ở trình duyệt, ghi từng kho) */
interface KhoRow { code: string; branchCode: string; name: string; address: string; isActive: boolean; isDefault: boolean; isPromo: boolean; account: string; note: string }
const YES = ['có', 'co', 'x', '1', 'true', 'yes'];
const NO = ['không', 'khong', '0', 'false', 'no'];
const yn = (v: string | undefined) => { const s = (v ?? '').trim().toLowerCase(); return !s ? undefined : YES.includes(s) ? true : NO.includes(s) ? false : null; };
const KHO: NhapLoai = {
  id: 'kho', nhom: 'Danh mục', title: 'Kho', desc: 'Mã kho, chi nhánh, tên, địa chỉ, kho mặc định', keyField: 'code',
  listPath: '/danh-muc/kho', invalidate: ['warehouses'],
  fields: [
    { key: 'code', header: 'Mã kho', required: true, aliases: ['ma'], example: '01-HH' },
    { key: 'branchCode', header: 'Chi nhánh', required: 'moi', aliases: ['ma chi nhanh', 'don vi'], example: '00001', note: 'Mã chi nhánh trong sơ đồ tổ chức.' },
    { key: 'name', header: 'Tên kho', required: 'moi', aliases: ['ten'], example: 'Kho hàng' },
    { key: 'address', header: 'Địa chỉ', aliases: ['dia chi kho'] },
    { key: 'isDefault', header: 'Kho mặc định', aliases: ['mac dinh'], note: 'Có / Không: nhận dòng hàng không ghi mã kho.' },
    { key: 'isPromo', header: 'Kho khuyến mại', aliases: ['khuyen mai'] },
    { key: 'isActive', header: 'Theo dõi', aliases: ['trang thai'] },
    { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
  ],
  run: async (rows, { dryRun, mode }) => {
    const [ws, bs] = await Promise.all([api.get<KhoRow[]>('/api/v1/warehouses'), api.get<{ code: string }[]>('/api/v1/branches')]);
    const have = new Map(ws.map((w) => [w.code, w]));
    const branches = new Set(bs.map((b) => b.code));
    const seen = new Map<string, number>();
    const out: NhapDong[] = [];
    for (const r of rows) {
      const row = Number(r._row);
      const code = (r.code ?? '').trim();
      const before = have.get(code);
      const errors: string[] = [];
      if (!code) errors.push('Thiếu mã kho');
      if (code.length > 12) errors.push('Mã kho tối đa 12 ký tự');
      if (code && seen.has(code)) errors.push(`Trùng mã với dòng ${seen.get(code)} trong tệp`); else if (code) seen.set(code, row);
      if (mode === 'create' && before) errors.push(`Kho ${code} đã có — chọn "Cập nhật" nếu muốn sửa`);
      if (mode === 'update' && !before) errors.push(`Kho ${code} chưa có`);
      const branchCode = (r.branchCode ?? '').trim();
      if (!before && !branchCode) errors.push('Kho mới phải có chi nhánh');
      if (branchCode && !branches.has(branchCode)) errors.push(`Chi nhánh "${branchCode}" chưa có`);
      if (!before && !(r.name ?? '').trim()) errors.push('Kho mới phải có tên');
      const flags = { isDefault: yn(r.isDefault), isPromo: yn(r.isPromo), isActive: yn(r.isActive) };
      for (const [k, v] of Object.entries(flags)) if (v === null) errors.push(`Cột ${k === 'isDefault' ? 'Kho mặc định' : k === 'isPromo' ? 'Kho khuyến mại' : 'Theo dõi'} ghi Có / Không`);
      const values = { ...r, code };
      if (errors.length || dryRun) { out.push({ row, key: code, action: errors.length ? 'error' : before ? 'update' : 'create', errors, values, before: before ? { ...before, isActive: before.isActive ? 'Có' : 'Không', isDefault: before.isDefault ? 'Có' : 'Không', isPromo: before.isPromo ? 'Có' : 'Không' } as never : undefined }); continue; }
      const body = {
        branchCode: branchCode || before!.branchCode, name: (r.name ?? '').trim() || before!.name, address: (r.address ?? '').trim() || before?.address || '',
        account: before?.account || '', note: (r.note ?? '').trim() || before?.note || '',
        isActive: flags.isActive ?? before?.isActive ?? true, isDefault: flags.isDefault ?? before?.isDefault ?? false, isPromo: flags.isPromo ?? before?.isPromo ?? false,
      };
      try {
        if (before) await api.patch(`/api/v1/warehouses/${encodeURIComponent(code)}`, body); else await api.post('/api/v1/warehouses', { ...body, code });
        out.push({ row, key: code, action: before ? 'update' : 'create', errors: [], values });
      } catch (e) { out.push({ row, key: code, action: 'error', errors: [e instanceof Error ? e.message : String(e)], values }); }
    }
    const n = (a: NhapDong['action']) => out.filter((x) => x.action === a).length;
    return { created: n('create'), updated: n('update'), failed: n('error'), rows: out };
  },
};


/* ------------------------------------------------------------------ Chi nhánh / cửa hàng */
// [2026-11-13 Nguyễn Văn Thủy] nhập chi nhánh từ Excel: mã, tên, thuộc sơ đồ tổ chức, MST, thông tin in; ít dòng → kiểm ở trình duyệt, ghi từng dòng (đóng góp)
interface ChiNhanhRow { code: string; name: string; orgUnitCode: string | null; taxCode: string; companyName: string; address: string; phone: string; note: string; isActive: boolean }
const CHI_NHANH: NhapLoai = {
  id: 'chi-nhanh', nhom: 'Danh mục', title: 'Chi nhánh, cửa hàng', desc: 'Mã, tên, thuộc cơ cấu tổ chức, MST, tên công ty, địa chỉ, điện thoại', keyField: 'code',
  listPath: '/danh-muc/chi-nhanh', invalidate: ['branches', 'org-tree', 'warehouses'],
  fields: [
    { key: 'code', header: 'Mã chi nhánh', required: true, aliases: ['ma', 'ma cua hang', 'ma shop'], example: '26001' },
    { key: 'name', header: 'Tên chi nhánh', required: 'moi', aliases: ['ten', 'ten cua hang', 'mo ta'], example: 'Cửa hàng Bảo Hà' },
    { key: 'orgUnitCode', header: 'Thuộc cơ cấu', aliases: ['ma nut', 'thuoc sdtc', 'so do to chuc', 'thuoc so do to chuc', 'co cau to chuc'], example: '1101', note: 'Mã nút trên Cơ cấu tổ chức (thường là tỉnh). Trống = giữ như cũ.' },
    { key: 'taxCode', header: 'MST', aliases: ['ma so thue', 'so dang ky kinh doanh/mst'] },
    { key: 'companyName', header: 'Tên công ty', aliases: ['ten cong ty in'] },
    { key: 'address', header: 'Địa chỉ', aliases: ['dia chi'] },
    { key: 'phone', header: 'Điện thoại', aliases: ['dien thoai', 'sdt'] },
    { key: 'isActive', header: 'Theo dõi', aliases: ['trang thai'], note: 'Có / Không.' },
    { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
  ],
  run: async (rows, { dryRun, mode }) => {
    const [bs, org] = await Promise.all([api.get<ChiNhanhRow[]>('/api/v1/branches'), api.get<{ nodes: { code: string }[] }>('/api/v1/org-units/tree')]);
    const have = new Map(bs.map((b) => [b.code, b]));
    const nodes = new Set((org.nodes ?? []).map((n) => n.code));
    const seen = new Map<string, number>();
    const out: NhapDong[] = [];
    for (const r of rows) {
      const row = Number(r._row);
      const code = (r.code ?? '').trim();
      const before = have.get(code);
      const errors: string[] = [];
      if (!code) errors.push('Thiếu mã chi nhánh');
      if (code.length > 32) errors.push('Mã chi nhánh tối đa 32 ký tự');
      if (code && seen.has(code)) errors.push(`Trùng mã với dòng ${seen.get(code)} trong tệp`); else if (code) seen.set(code, row);
      if (mode === 'create' && before) errors.push(`Chi nhánh ${code} đã có — chọn "Cập nhật" nếu muốn sửa`);
      if (mode === 'update' && !before) errors.push(`Chi nhánh ${code} chưa có`);
      if (!before && !(r.name ?? '').trim()) errors.push('Chi nhánh mới phải có tên');
      const org1 = (r.orgUnitCode ?? '').trim();
      if (org1 && !nodes.has(org1)) errors.push(`Nút "${org1}" chưa có trên Cơ cấu tổ chức`);
      const active = yn(r.isActive);
      if (active === null) errors.push('Cột Theo dõi ghi Có / Không');
      const values = { ...r, code };
      if (errors.length || dryRun) { out.push({ row, key: code, action: errors.length ? 'error' : before ? 'update' : 'create', errors, values, before: before ? { ...before, isActive: before.isActive ? 'Có' : 'Không' } as never : undefined }); continue; }
      const t = (k: keyof ChiNhanhRow) => (r[k] ?? '').trim() || String(before?.[k] ?? '');
      const body = { name: t('name'), taxCode: t('taxCode'), companyName: t('companyName'), address: t('address'), phone: t('phone'), note: t('note') };
      try {
        if (before) await api.patch(`/api/v1/branches/${encodeURIComponent(code)}`, { ...body, isActive: active ?? before.isActive, ...(org1 && org1 !== before.orgUnitCode ? { orgUnitCode: org1 } : {}) });
        else {
          await api.post('/api/v1/branches', { ...body, code });
          if (org1 || active === false) await api.patch(`/api/v1/branches/${encodeURIComponent(code)}`, { ...(org1 ? { orgUnitCode: org1 } : {}), ...(active === false ? { isActive: false } : {}) });
        }
        out.push({ row, key: code, action: before ? 'update' : 'create', errors: [], values });
      } catch (e) { out.push({ row, key: code, action: 'error', errors: [e instanceof Error ? e.message : String(e)], values }); }
    }
    const n = (a: NhapDong['action']) => out.filter((x) => x.action === a).length;
    return { created: n('create'), updated: n('update'), failed: n('error'), rows: out };
  },
};

/* ------------------------------------------------------------------ Nhóm hàng (cây cha – con) */
// [2026-11-12 Nguyễn Văn Thủy] cột tệp giống màn DM11: Nhóm cha (đường dẫn hoặc tên), Mã nhóm hàng, Mã ngắn, Tên nhóm hàng, Đang dùng;
//   không cần mã nội bộ — dòng trùng (nhóm cha + mã nhóm hàng) là cập nhật; nhóm đã có mặt hàng không đổi mã ngắn / không chuyển nhóm (đóng góp)
interface NhomRow { code: string; name: string; parentCode: string | null; isActive: boolean; skuCode?: string; fullName?: string; products: number }
/** Độ dài mã ngắn theo cấp (giống DM11): cấp 1 = 2 chữ số, cấp 2 = 3, cấp 3 = 1 ký tự; cấp sâu hơn không ghép vào mã hàng. */
const MA_NGAN: Record<number, number> = { 1: 2, 2: 3, 3: 1 };
const NHOM_HANG: NhapLoai = {
  id: 'nhom-hang', nhom: 'Danh mục', title: 'Nhóm hàng', desc: 'Cây nhóm hàng: mã / tên ngành, nhãn, nhóm (như tệp Xuất của DM11), mô tả', keyField: 'name',
  listPath: '/danh-muc/phan-loai-hang', invalidate: ['item-classes'], modes: false,
  fields: [
    // [2026-11-20 kiennt] NT-DM-015 — cùng bộ cột với tệp Xuất mới: Mã ngành · Tên ngành · Mã nhãn · Tên nhãn · Mã nhóm · Tên nhóm;
    //   tệp kiểu cũ (Nhóm cha · Tên ngành · Mã hoá) vẫn nhận (đóng góp)
    { key: 'industrySku', header: 'Mã ngành', aliases: ['ma hoa nganh'], example: '17', note: 'Mã hoá của ngành (2 chữ số). Dùng khi dòng là ngành (Tên nhãn, Tên nhóm trống).' },
    { key: 'name', header: 'Tên ngành', required: true, aliases: ['ma nhom hang', 'ten', 'nhom hang'], example: 'Sữa bột', note: 'Tên ngành (cấp 1) — mọi dòng đều ghi. Tệp kiểu cũ (có cột Nhóm cha): tên của nhóm ở dòng. Cùng nhóm cha + cùng tên với nhóm đang có → cập nhật nhóm đó.' },
    { key: 'brandSku', header: 'Mã nhãn', aliases: ['ma hoa nhan'], example: '167', note: 'Mã hoá của nhãn (3 ký tự). Dùng khi dòng là nhãn (Tên nhóm trống).' },
    { key: 'brandName', header: 'Tên nhãn', aliases: ['nhan', 'nhan hang'], example: 'Vinamilk', note: 'Có Tên nhãn → dòng là nhãn (hoặc nhóm nếu có Tên nhóm) dưới ngành ở cột Tên ngành.' },
    { key: 'groupSku', header: 'Mã nhóm', aliases: ['ma hoa nhom'], example: '6', note: 'Mã hoá của nhóm (1 ký tự).' },
    { key: 'groupName', header: 'Tên nhóm', aliases: ['nhom'], example: 'Sữa bột trẻ em', note: 'Có Tên nhóm → dòng là nhóm cấp 3 dưới nhãn ở cột Tên nhãn. Nhóm sâu hơn: ghi đường dẫn "Cấp 3 / Cấp 4".' },
    { key: 'parentCode', header: 'Nhóm cha', aliases: ['ma nhom cha', 'thuoc nhom', 'nhom tren', 'thuoc', 'duong dan nhom cha'], example: 'BỈM/ TÃ / Aiwibi', note: 'Đường dẫn nhóm cha (cấp 1 / cấp 2 …) hoặc đúng tên ngành của nhóm cha. Trống = nhóm cấp 1. Nhóm cha có ở dòng trên trong tệp cũng được.' },
    // [2026-11-18 05:10 PM kiennt] NT-DM-010 — đổi tên ô: Tên ngành (name), Mã hoá (skuCode), Mô tả (fullName, không bắt buộc, không tự ghép) (đóng góp)
    { key: 'skuCode', header: 'Mã hoá', aliases: ['ma hoa', 'ma ngan', 'ma ghep', 'ma ngan (ma ghep)', 'ma sku'], example: '3', note: 'Ghép vào mã hàng: cấp 1 = 2 chữ số không bắt đầu bằng 0; cấp 2 = 3 ký tự; cấp 3 = 1 ký tự (chữ hoặc số). Nhóm đã có mặt hàng: không đổi được.' },
    { key: 'fullName', header: 'Mô tả', aliases: ['mo ta', 'ten nhom hang', 'ten day du', 'mhlten'], note: 'Không bắt buộc. Trống: nhóm mới để trống, nhóm đã có giữ nguyên.' },
    { key: 'isActive', header: 'Đang dùng', aliases: ['theo doi', 'trang thai'], note: 'Có / Không. Trống = giữ nguyên (mới: Có).' },
  ],
  run: async (rowsIn, { dryRun }) => {
    // Tệp 6 cột (NT-DM-015): nhóm ở dòng = cấp sâu nhất có tên; nhóm cha = tên các cấp trên; mã hoá = mã của cấp đó.
    const rows = rowsIn.map((r) => {
      const t = (v: string | undefined) => (v ?? '').trim();
      const nh = t(r.brandName); const nm = t(r.groupName);
      if (!nh && !nm) return t(r.parentCode) ? r : { ...r, skuCode: t(r.skuCode) || t(r.industrySku) };
      if (!nm) return { ...r, parentCode: t(r.name), name: nh, skuCode: t(r.brandSku) || t(r.skuCode) };
      const doan = nm.split(' / ').map((x) => x.trim()).filter(Boolean);
      return { ...r, parentCode: [t(r.name), nh, ...doan.slice(0, -1)].filter(Boolean).join(' / '), name: doan[doan.length - 1] ?? nm, skuCode: t(r.groupSku) || t(r.skuCode) };
    });
    const ds = await api.get<NhomRow[]>('/api/v1/item-classes/group');
    const have = new Map(ds.map((c) => [c.code, c]));
    const low = (x: string) => x.replace(/\s+/g, ' ').trim().toLowerCase();
    // Cây sau khi nhập: nhóm đang có + dòng tệp. Khoá nhóm = mã nội bộ (nhóm mới: mã tạm "moi:<dòng>").
    const tree = new Map<string, { name: string; parent: string | null; sku: string; full: string }>(ds.map((c) => [c.code, { name: c.name, parent: c.parentCode, sku: c.skuCode ?? '', full: c.fullName ?? '' }]));
    const pathOf = (code: string | null): string => { const out: string[] = []; for (let c = code, n = 0; c && n < 50; c = tree.get(c)?.parent ?? null, n++) out.unshift(tree.get(c)?.name ?? ''); return out.join(' / '); };
    const kidsOf = (parent: string | null) => [...tree.entries()].filter(([, v]) => (v.parent ?? null) === parent);
    const findParent = (v: string): string | { err: string } => {
      const k = low(v);
      const byPath = [...tree.keys()].filter((c) => low(pathOf(c)) === k);
      if (byPath.length === 1) return byPath[0]!;
      const byName = [...tree.entries()].filter(([, x]) => low(x.name) === k).map(([c]) => c);
      if (byName.length === 1) return byName[0]!;
      if (have.has(v)) return v;
      return { err: byName.length > 1 ? `Có ${byName.length} nhóm tên "${v}" — ghi đường dẫn đầy đủ, vd "BỈM/ TÃ / Aiwibi"` : `Nhóm cha "${v}" chưa có` };
    };
    const subProducts = (code: string) => { let n = 0; const st = [code]; const seen = new Set<string>(); while (st.length) { const c = st.pop()!; if (seen.has(c)) continue; seen.add(c); n += have.get(c)?.products ?? 0; for (const [k] of kidsOf(c)) st.push(k); } return n; };
    const nums = ds.map((c) => Number(c.code)).filter((n) => Number.isInteger(n));
    let nextCode = (nums.length ? Math.max(...nums) : 0) + 1;

    const pre = rows.map((r) => {
      const row = Number(r._row);
      const errors: string[] = [];
      const name = (r.name ?? '').trim();
      if (!name) errors.push('Thiếu tên ngành');
      let parent: string | null = null;
      const pv = (r.parentCode ?? '').trim();
      if (pv) { const p = findParent(pv); if (typeof p === 'string') parent = p; else errors.push(p.err); }
      // Nhóm đang có cùng cha + cùng mã nhóm hàng → cập nhật.
      const same = errors.length ? undefined : kidsOf(parent).find(([, v]) => low(v.name) === low(name));
      const code = same ? same[0] : `moi:${row}`;
      // [2026-11-18 03:10 PM kiennt] NT-DM-009 — mã nhóm hàng không trùng nhóm cùng cha, không trùng tên nhóm cha; khác cha thì được trùng.
      if (!same && name && parent && low(tree.get(parent)?.name ?? '') === low(name)) errors.push(`Tên ngành "${name}" trùng tên nhóm cha — đặt tên khác`);
      const before = have.get(code);
      const sku = (r.skuCode ?? '').trim().toUpperCase();
      if (sku && !/^[0-9A-Z]+$/.test(sku)) errors.push('Mã hoá chỉ gồm chữ và số');
      if (before && sku && sku !== (before.skuCode ?? '') && subProducts(code) > 0) errors.push(`Nhóm đã có mặt hàng — không đổi mã hoá (${before.skuCode || 'trống'} → ${sku})`);
      const isActive = yn(r.isActive);
      if (isActive === null) errors.push('Cột Đang dùng ghi Có / Không');
      const full = (r.fullName ?? '').trim() || before?.fullName || '';
      if (!errors.length) tree.set(code, { name, parent, sku: sku || before?.skuCode || '', full });
      return { row, code, before, errors, name, parent, sku, full, isActive, values: { ...r, name, parentCode: parent ? pathOf(parent) : '', fullName: full } as Record<string, string> };
    });
    // Kiểm trên cây sau nhập: độ dài mã ngắn theo cấp, cấp 1 là 2 chữ số, trùng mã ngắn cùng cha.
    const levelOf = (code: string) => { let n = 0; for (let c: string | null = code; c && n < 50; c = tree.get(c)?.parent ?? null) n++; return n; };
    for (const p of pre) {
      if (p.errors.length) continue;
      const lv = levelOf(p.code);
      const sku = tree.get(p.code)!.sku;
      const len = MA_NGAN[lv];
      if (len && !sku) p.errors.push(`Nhóm cấp ${lv} phải có mã hoá (${len} ký tự)`);
      else if (len && lv === 1 && !/^[1-9][0-9]$/.test(sku)) p.errors.push(`Nhóm cấp 1: mã hoá là 2 chữ số, không bắt đầu bằng 0 (đang "${sku}")`);
      else if (len && sku.length !== len) p.errors.push(`Nhóm cấp ${lv}: mã hoá phải đúng ${len} ký tự (đang "${sku}")`);
      const sib = sku ? kidsOf(p.parent).find(([c, v]) => c !== p.code && v.sku === sku) : undefined;
      if (sib) p.errors.push(`Mã hoá ${sku} đã dùng cho nhóm "${sib[1].name}" cùng cấp`);
    }
    // Nhóm cha ở dòng lỗi (nhóm mới) → nhóm con cũng không ghi được.
    for (let doi = true; doi;) {
      doi = false;
      const hong = new Set(pre.filter((p) => p.errors.length && !p.before).map((p) => p.code));
      for (const p of pre) if (!p.errors.length && p.parent && hong.has(p.parent)) { p.errors.push('Nhóm cha ở dòng lỗi — sửa dòng đó trước'); doi = true; }
    }
    const out: NhapDong[] = [];
    const realCode = new Map<string, string>(ds.map((c) => [c.code, c.code]));
    const order = [...pre].sort((a, b) => levelOf(a.code) - levelOf(b.code)); // cha trước con
    for (const p of order) {
      const beforeView = p.before ? { name: p.before.name, parentCode: p.before.parentCode ? pathOf(p.before.parentCode) : '', skuCode: p.before.skuCode ?? '', fullName: p.before.fullName ?? '', isActive: p.before.isActive ? 'Có' : 'Không' } : undefined;
      const key = p.values.parentCode ? `${p.values.parentCode} / ${p.name}` : p.name;
      if (p.errors.length || dryRun) { out.push({ row: p.row, key, action: p.errors.length ? 'error' : p.before ? 'update' : 'create', errors: p.errors, values: p.values, before: beforeView }); continue; }
      const parentReal = p.parent ? realCode.get(p.parent) : undefined;
      if (p.parent && !parentReal) { out.push({ row: p.row, key, action: 'error', errors: ['Nhóm cha chưa ghi được (dòng của nó lỗi)'], values: p.values }); continue; }
      const code = p.before ? p.code : String(nextCode++);
      try {
        await api.put(`/api/v1/item-classes/group/${encodeURIComponent(code)}${p.before ? '' : '?new=1'}`, {
          name: p.name, fullName: p.full, parentCode: parentReal || undefined, isActive: p.isActive ?? p.before?.isActive ?? true, ...(p.sku ? { skuCode: p.sku } : {}),
        });
        realCode.set(p.code, code);
        out.push({ row: p.row, key, action: p.before ? 'update' : 'create', errors: [], values: p.values, before: beforeView });
      } catch (e) { out.push({ row: p.row, key, action: 'error', errors: [e instanceof Error ? e.message : String(e)], values: p.values }); }
    }
    out.sort((a, b) => a.row - b.row);
    const n = (a: NhapDong['action']) => out.filter((x) => x.action === a).length;
    return { created: n('create'), updated: n('update'), failed: n('error'), rows: out };
  },
};


/* ------------------------------------------------------------------ Hệ thống tài khoản (cùng bộ cột với tệp Xuất ở ACC1: sửa xong nhập lại được) */
interface TkRow { code: string; name: string; description?: string; parentCode: string | null; normalSide: string; isActive: boolean }
const TINH_CHAT_DOC: Record<string, string> = { 'du no': 'debit', 'no': 'debit', 'du co': 'credit', 'co': 'credit', 'luong tinh': 'both', 'debit': 'debit', 'credit': 'credit', 'both': 'both' };
// [2026-12-29 02:24 PM Nguyễn Văn Thủy] NHAP-DAU-KY — nhập kèm các cờ theo dõi chi tiết của tài khoản (Có / Không) (đóng góp)
const CO_TK: { key: string; header: string; aliases: string[] }[] = [
  { key: 'trackDepartment', header: 'Bộ phận', aliases: ['theo doi bo phan'] },
  { key: 'trackContract', header: 'Hợp đồng', aliases: ['theo doi hop dong'] },
  { key: 'trackPartner', header: 'Đối tượng', aliases: ['theo doi doi tuong'] },
  { key: 'trackProduct', header: 'Sản phẩm', aliases: ['theo doi san pham'] },
  { key: 'trackCostItem', header: 'Khoản mục', aliases: ['theo doi khoan muc'] },
  { key: 'isForeignCurrency', header: 'Ngoại tệ', aliases: ['tai khoan fc', 'tk ngoai te'] },
  { key: 'isVat', header: 'Thuế GTGT', aliases: ['acc vat', 'tk thue gtgt'] },
  { key: 'isDebt', header: 'Công nợ', aliases: ['no'] },
  { key: 'isLoan', header: 'Vay', aliases: ['tk vay'] },
  { key: 'alwaysIncrease', header: 'Luôn tăng', aliases: [] },
  { key: 'isLedger', header: 'Sổ cái', aliases: ['so cai'] },
  { key: 'isCost', header: 'Chi phí', aliases: ['tk chi phi'] },
];
const docCo = (v: string | undefined): boolean | undefined | null => { const t = khongDauNho(v ?? ''); return !t ? undefined : /^(co|x|1|true|v)$/.test(t) ? true : /^(khong|0|false)$/.test(t) ? false : null; };
const khongDauNho = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
const TAI_KHOAN: NhapLoai = {
  id: 'tai-khoan', nhom: 'Danh mục', title: 'Hệ thống tài khoản', desc: 'Số tài khoản, tên, tài khoản tổng hợp, tính chất (Dư Nợ / Dư Có / Lưỡng tính), diễn giải, trạng thái, các cờ theo dõi (bộ phận, đối tượng, khoản mục…)', keyField: 'code',
  listPath: '/danh-muc/tai-khoan', invalidate: ['accounts'],
  fields: [
    { key: 'code', header: 'Số tài khoản', required: true, aliases: ['so tk', 'tai khoan', 'ma tai khoan', 'so hieu tai khoan'], example: '13111', note: 'Đã có → cập nhật; chưa có → thêm mới. 3–20 chữ / số.' },
    { key: 'name', header: 'Tên tài khoản', required: 'moi', aliases: ['ten', 'ten tk'], example: 'Phải thu khách hàng bán lẻ' },
    { key: 'parentCode', header: 'Tài khoản tổng hợp', aliases: ['tk tong hop', 'tai khoan me', 'tk me', 'tk cap tren'], example: '131', note: 'Chỉ dùng khi thêm mới. Trống: lấy theo số tài khoản (13111 → 1311 hoặc 131 nếu có). Số tài khoản con bắt đầu bằng số tài khoản tổng hợp.' },
    { key: 'normalSide', header: 'Tính chất', aliases: ['tinh chat tai khoan', 'so du'], example: 'Lưỡng tính', note: 'Dư Nợ / Dư Có / Lưỡng tính. Trống: mới = theo tài khoản tổng hợp; đã có = giữ nguyên.' },
    // [2026-11-17 10:20 AM kiennt] NT-DM-001 — bỏ cột Tên tiếng Anh (D023-9): tệp cũ còn cột này thì bỏ qua (đóng góp)
    { key: 'description', header: 'Diễn giải', aliases: ['ghi chu', 'mo ta'] },
    { key: 'isActive', header: 'Trạng thái', aliases: ['theo doi', 'dang su dung'], note: 'Đang sử dụng / Ngừng sử dụng (hoặc Có / Không). Trống = giữ nguyên (mới: đang sử dụng).' },
    ...CO_TK.map((c, i) => ({ key: c.key, header: c.header, aliases: c.aliases, note: i ? 'Có / Không' : 'Theo dõi chi tiết: Có / Không (các cột cờ dưới cũng vậy). Trống: mới = theo tài khoản tổng hợp; đã có = giữ nguyên.' })),
  ],
  run: async (rows, { dryRun, mode }) => {
    const ds = await api.get<TkRow[]>('/api/v1/accounts', { includeInactive: true });
    const have = new Map(ds.map((a) => [a.code, a]));
    const fileCodes = new Set(rows.map((r) => (r.code ?? '').trim()).filter(Boolean));
    const seen = new Map<string, number>();
    // Tài khoản tổng hợp: ghi trong tệp, hoặc tài khoản dài nhất (có sẵn / trong tệp) là phần đầu của số tài khoản.
    const tongHop = (code: string, ghi: string) => {
      if (ghi) return ghi;
      for (let n = code.length - 1; n >= 3; n--) { const p = code.slice(0, n); if (have.has(p) || fileCodes.has(p)) return p; }
      return '';
    };
    const pre = rows.map((r) => {
      const row = Number(r._row);
      const code = (r.code ?? '').trim();
      const before = have.get(code);
      const errors: string[] = [];
      if (!code) errors.push('Thiếu số tài khoản'); else if (!/^[0-9A-Za-z]{3,20}$/.test(code)) errors.push('Số tài khoản 3–20 chữ / số, không có khoảng trắng');
      if (code && seen.has(code)) errors.push(`Trùng số tài khoản với dòng ${seen.get(code)} trong tệp`); else if (code) seen.set(code, row);
      if (mode === 'create' && before) errors.push(`Tài khoản ${code} đã có — chọn "Cập nhật" nếu muốn sửa`);
      if (mode === 'update' && !before) errors.push(`Tài khoản ${code} chưa có`);
      const name = (r.name ?? '').trim();
      if (!before && !name) errors.push('Tài khoản mới phải có tên');
      const parent = before ? before.parentCode ?? '' : tongHop(code, (r.parentCode ?? '').trim());
      if (!before && parent && !code.startsWith(parent)) errors.push(`Số tài khoản phải bắt đầu bằng số tài khoản tổng hợp ${parent}`);
      if (!before && parent && !have.has(parent) && !fileCodes.has(parent)) errors.push(`Tài khoản tổng hợp ${parent} chưa có`);
      const tc = (r.normalSide ?? '').trim();
      const side = tc ? TINH_CHAT_DOC[khongDauNho(tc)] : undefined;
      if (tc && !side) errors.push(`Tính chất "${tc}" ghi Dư Nợ / Dư Có / Lưỡng tính`);
      const tt = khongDauNho(r.isActive ?? '');
      const isActive = !tt ? undefined : /^(dang su dung|co|x|1|true)$/.test(tt) ? true : /^(ngung su dung|khong|0|false)$/.test(tt) ? false : null;
      if (isActive === null) errors.push('Trạng thái ghi Đang sử dụng / Ngừng sử dụng');
      const co: Record<string, boolean> = {};
      for (const c of CO_TK) { const v = docCo(r[c.key]); if (v === null) errors.push(`Cột ${c.header} ghi Có / Không`); else if (v !== undefined) co[c.key] = v; }
      return { row, code, before, errors, name, parent, side, isActive, co, values: { ...r, code, parentCode: parent } as Record<string, string | undefined> };
    });
    const out: NhapDong[] = [];
    // Thêm mới: tài khoản tổng hợp trước tài khoản con (số ngắn trước).
    const order = [...pre].sort((a, b) => a.code.length - b.code.length || a.code.localeCompare(b.code));
    const ghiDuoc = new Set(ds.map((a) => a.code));
    for (const p of order) {
      const beforeView = p.before ? { name: p.before.name, description: p.before.description ?? '', normalSide: ({ debit: 'Dư Nợ', credit: 'Dư Có', both: 'Lưỡng tính' } as Record<string, string>)[p.before.normalSide] ?? '', isActive: p.before.isActive ? 'Đang sử dụng' : 'Ngừng sử dụng' } : undefined;
      if (p.errors.length || dryRun) { out.push({ row: p.row, key: p.code, action: p.errors.length ? 'error' : p.before ? 'update' : 'create', errors: p.errors, values: p.values, before: beforeView }); continue; }
      if (!p.before && p.parent && !ghiDuoc.has(p.parent)) { out.push({ row: p.row, key: p.code, action: 'error', errors: [`Tài khoản tổng hợp ${p.parent} chưa ghi được (dòng của nó lỗi)`], values: p.values }); continue; }
      const opt = { ...p.co, ...(p.side ? { normalSide: p.side } : {}), ...((p.values.description ?? '').trim() ? { description: p.values.description!.trim() } : {}) };
      try {
        if (p.before) await api.patch(`/api/v1/accounts/${encodeURIComponent(p.code)}`, { ...(p.name ? { name: p.name } : {}), ...opt, ...(p.isActive !== undefined ? { isActive: p.isActive } : {}) });
        else {
          const cha = p.parent ? have.get(p.parent) : undefined;
          // Tài khoản con theo dõi chi tiết như tài khoản tổng hợp (đối tượng, khoản mục…).
          const theoCha = Object.fromEntries(Object.entries((cha ?? {}) as Record<string, unknown>).filter(([k, x]) => (k.startsWith('track') || k === 'isDebt') && x === true));
          await api.post('/api/v1/accounts', { code: p.code, name: p.name, parentCode: p.parent || undefined, normalSide: p.side ?? cha?.normalSide ?? 'debit', ...theoCha, ...opt });
          if (p.isActive === false) await api.patch(`/api/v1/accounts/${encodeURIComponent(p.code)}`, { isActive: false });
        }
        ghiDuoc.add(p.code);
        out.push({ row: p.row, key: p.code, action: p.before ? 'update' : 'create', errors: [], values: p.values, before: beforeView });
      } catch (e) { out.push({ row: p.row, key: p.code, action: 'error', errors: [e instanceof Error ? e.message : String(e)], values: p.values }); }
    }
    out.sort((a, b) => a.row - b.row);
    const n = (a: NhapDong['action']) => out.filter((x) => x.action === a).length;
    return { created: n('create'), updated: n('update'), failed: n('error'), rows: out };
  },
};

// [2026-11-18 09:40 AM kiennt] NT-DM-004 — nhập Excel danh mục đơn vị tính (DM15): khoá theo tên, không đổi tên qua Excel (đóng góp)
/* ------------------------------------------------------------------ Đơn vị tính (DM15) */
interface DvtRow { id: string; name: string; note: string; isActive: boolean; allowDecimal?: boolean }
const TEN_DVT_RE = /^[\p{L}\p{N} _.\-/()+×]+$/u;
const gonTen = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const DON_VI_TINH: NhapLoai = {
  id: 'don-vi-tinh', nhom: 'Danh mục', title: 'Đơn vị tính', desc: 'Tên đơn vị tính (Hộp, Lốc_4, Thùng…), đang dùng, ghi chú — tỉ lệ quy đổi khai ở từng mặt hàng', keyField: 'name',
  listPath: '/danh-muc/don-vi-tinh', invalidate: ['unit-names'],
  // [2026-11-27 09:30 AM Nguyễn Văn Thủy] #66 tab Test: ĐVT mặc định CHỈ THÊM MỚI — tên đã có thì báo lỗi, không ghi đè; muốn sửa thì chọn Cập nhật (đóng góp)
  cheDoMacDinh: 'create',
  fields: [
    { key: 'name', header: 'Đơn vị tính', required: true, aliases: ['dvt', 'don vi', 'ten dvt', 'ten don vi tinh'], example: 'Lốc_4', note: 'Đã có (không phân biệt hoa thường) → cập nhật Đang dùng, Ghi chú; chưa có → thêm mới. Không đổi tên qua Excel. Tối đa 32 ký tự: chữ, số, khoảng trắng và _ - . / ( ) + ×' },
    { key: 'isActive', header: 'Đang dùng', aliases: ['trang thai', 'dang su dung', 'hoat dong'], example: 'Có', note: 'Có / Không (hoặc x, 1, 0, Đang dùng, Ngừng dùng). Như tệp Xuất: cột có ô nào được điền thì ô trống = Không. Cả cột trống: mới = Có; đã có = giữ nguyên.' },
    { key: 'note', header: 'Ghi chú', aliases: ['ghi chu', 'mo ta', 'dien giai'], example: 'lốc 4 hộp 110ml', note: 'Trống: mới = trống; đã có = giữ nguyên.' },
    // [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: cột Cho bán số lẻ (Có / Không, trống = Không) (đóng góp)
    { key: 'allowDecimal', header: 'Cho bán số lẻ', aliases: ['ban so le', 'so le', 'cho ban le'], example: 'Không', note: 'Có / Không (hoặc x, 1, 0). Trống = Không. Cả cột trống: mới = Không; đã có = giữ nguyên. Có tác dụng khi BH17 ⑦ bật Bán số lượng lẻ.' },
  ],
  run: async (rows, { dryRun, mode }) => {
    const [ds, rac] = await Promise.all([
      api.get<DvtRow[]>('/api/v1/unit-names'),
      api.getQuiet<{ key: string; label: string }[]>('/api/v1/catalog-trash', { catalog: 'unit-names' }).then((r) => r.data ?? []).catch(() => []),
    ]);
    const have = new Map(ds.map((u) => [u.name.toLowerCase(), u]));
    const trongRac = new Set(rac.map((x) => x.label.toLowerCase()));
    const seen = new Map<string, number>();
    const out: NhapDong[] = [];
    // Tệp Xuất ghi "x" = đang dùng, ô trống = ngừng dùng: cột Đang dùng có ô nào được điền thì ô trống là Không.
    const coCotDung = rows.some((r) => (r.isActive ?? '').trim());
    const coCotLe = rows.some((r) => (r.allowDecimal ?? '').trim());
    for (const r of rows) {
      const row = Number(r._row);
      const name = gonTen(r.name);
      const k = name.toLowerCase();
      const before = have.get(k);
      const errors: string[] = [];
      if (!name) errors.push('Thiếu tên đơn vị tính');
      else if (name.length > 32) errors.push('Tên đơn vị tính tối đa 32 ký tự');
      else if (!TEN_DVT_RE.test(name)) errors.push('Tên đơn vị tính chỉ gồm chữ, số, khoảng trắng và _ - . / ( ) + ×');
      if (name && seen.has(k)) errors.push(`Trùng đơn vị tính với dòng ${seen.get(k)} trong tệp`); else if (name) seen.set(k, row);
      if (mode === 'create' && before) errors.push(`Đơn vị tính "${before.name}" đã có — chọn "Cập nhật" nếu muốn sửa`);
      if (mode === 'update' && !before) errors.push(`Đơn vị tính "${name}" chưa có`);
      if (name && !before && trongRac.has(k)) errors.push(`Đơn vị tính "${name}" đang nằm trong Thùng rác — khôi phục ở Thùng rác của DM15 hoặc xoá vĩnh viễn rồi nhập lại`);
      const tt = khongDauNho(r.isActive ?? '');
      const isActive = !tt ? (coCotDung ? false : undefined) : /^(co|x|1|true|yes|dang dung|dang su dung)$/.test(tt) ? true : /^(khong|0|false|no|ngung dung|ngung su dung)$/.test(tt) ? false : null;
      if (isActive === null) errors.push(`Đang dùng "${r.isActive}" ghi Có / Không`);
      const le = khongDauNho(r.allowDecimal ?? '');
      const allowDecimal = !le ? (coCotLe || !before ? false : undefined) : /^(co|x|1|true|yes)$/.test(le) ? true : /^(khong|0|false|no)$/.test(le) ? false : null;
      if (allowDecimal === null) errors.push(`Cho bán số lẻ "${r.allowDecimal}" ghi Có / Không`);
      const note = (r.note ?? '').trim();
      if (note.length > 300) errors.push('Ghi chú tối đa 300 ký tự');
      const beforeView = before ? { name: before.name, isActive: before.isActive ? 'Có' : 'Không', note: before.note, allowDecimal: before.allowDecimal ? 'Có' : 'Không' } : undefined;
      const values = { ...r, name: before?.name ?? name } as Record<string, string | undefined>;
      if (errors.length || dryRun) { out.push({ row, key: name, action: errors.length ? 'error' : before ? 'update' : 'create', errors, values, before: beforeView }); continue; }
      try {
        if (before) {
          const body = { ...(isActive !== undefined ? { isActive } : {}), ...(note ? { note } : {}), ...(allowDecimal !== undefined && allowDecimal !== null ? { allowDecimal } : {}) };
          if (Object.keys(body).length) await api.patch(`/api/v1/unit-names/${before.id}`, body);
        } else {
          const moi = await api.post<DvtRow>('/api/v1/unit-names', { name, note, isActive: isActive ?? true, allowDecimal: allowDecimal === true });
          have.set(k, moi);
        }
        out.push({ row, key: name, action: before ? 'update' : 'create', errors: [], values, before: beforeView });
      } catch (e) { out.push({ row, key: name, action: 'error', errors: [e instanceof Error ? e.message : String(e)], values }); }
    }
    const n = (a: NhapDong['action']) => out.filter((x) => x.action === a).length;
    return { created: n('create'), updated: n('update'), failed: n('error'), rows: out };
  },
};

/* ------------------------------------------------------------------ Số dư tài khoản đầu kỳ (cả công nợ theo đối tượng) */
/** Số tiền trong ô Excel: "1.000.000", "1,000,000", "1000000,5", "1 000 000" đều đọc được; trống = 0; sai = NaN. */
export function soTien(v: string | undefined): number {
  let s = (v ?? '').replace(/\s/g, '');
  if (!s) return 0;
  // [2026-12-30 06:43 PM Nguyễn Văn Thủy] SO-DU — 0.389 / 0,389 là số lẻ, không phải dấu nghìn (nhóm nghìn không bắt đầu bằng 0) (đóng góp)
  if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
/** Ngày trong ô: yyyy-mm-dd hoặc dd/mm/yyyy (d/m/yy) → yyyy-mm-dd; sai = ''. */
export function ngay(v: string | undefined): string {
  const s = (v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (!m) return '';
  const y = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
  const d = `${y}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return Number.isNaN(Date.parse(d)) ? '' : d;
}
const cuoiThangTruoc = () => { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), 0); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
const laiLo = (a: string) => /^[5-8]/.test(a) || a.startsWith('911');
// [2026-12-30 06:25 PM Nguyễn Văn Thủy] SO-DU — chuyển đổi giữa năm: ngày chốt không phải cuối năm thì TK 5–8 còn số luỹ kế (chưa kết chuyển), nhập đúng như sổ (đóng góp)
const cuoiNam = (d: string) => d.endsWith('-12-31');
// [2026-12-30 06:25 PM Nguyễn Văn Thủy] SO-DU — mã chi nhánh trong tệp đổi đuôi (Premium / Plus / _OFF): khớp đúng mã, không có thì theo 5 số đầu nếu chỉ một chi nhánh (đóng góp)
const timChiNhanh = (codes: string[], c: string) => { if (!c || codes.includes(c)) return c; const g = /^\d{5}/.exec(c)?.[0]; const ds = g ? codes.filter((x) => x.slice(0, 5) === g) : []; return ds.length === 1 ? ds[0]! : c; };
// Làm tròn tới xu: số dư lẻ dưới 1 xu (0,0004…) không thành dòng sổ.
const xu = (n: number) => (Number.isNaN(n) ? n : fromCents(toCents(n)));
/** Số tiền giữ nguyên số lẻ như tệp (số dư chuyển đổi 0,0002…): đọc như soTien nhưng không làm tròn xu. */
const soGoc = (v: string | undefined) => { const s = (v ?? '').replace(/\s/g, ''); if (!s) return 0; const n = soTien(s); if (Number.isNaN(n)) return n; const raw = Number(s.replace(',', '.')); return Number.isFinite(raw) && Math.round(raw * 100) / 100 === n ? raw : n; };
const tien = (n: number) => num(n, 2);

const SO_DU: NhapLoai = {
  id: 'so-du-tai-khoan', nhom: 'Số dư ban đầu', title: 'Số dư tài khoản đầu kỳ',
  desc: 'Dư Nợ / Dư Có từng tài khoản, công nợ theo đối tượng (131, 331…), theo chi nhánh — mỗi chi nhánh một phiếu số dư', keyField: 'accountCode',
  listPath: '/nghiep-vu/so-du-tai-khoan', invalidate: ['documents', 'document'], modes: false,
  ghiChuNhap: 'Mỗi chi nhánh thành một phiếu số dư (ngày chốt = ngày cuối trước khi dùng phần mềm). Chi nhánh đã có phiếu số dư thì tệp ghi lại phiếu đó (thay toàn bộ dòng của chi nhánh theo tệp). Nhập riêng từng chi nhánh mà Nợ ≠ Có thì phần lệch tự vào TK trung gian 999 (nhập đủ mọi chi nhánh thì về 0). Tiền mặt / tiền gửi (111, 112) chỉ có Dư Nợ. Chốt giữa năm thì TK 5–8 nhập số luỹ kế đến ngày chốt. Mã chi nhánh khác đuôi (Premium, Plus, _OFF) khớp theo 5 số đầu. Dòng dưới 1 xu giữ trên phiếu như tệp (không ghi sổ); ô trống để trống.',
  fields: [
    { key: 'branchCode', header: 'Chi nhánh', required: true, aliases: ['ma chi nhanh', 'don vi'], example: '00000', note: 'Mã chi nhánh trong sơ đồ tổ chức. Mỗi chi nhánh thành một phiếu số dư.' },
    { key: 'docDate', header: 'Ngày chốt số dư', required: true, aliases: ['ngay', 'ngay so du', 'ngay chung tu', 'ngay hach toan'], defaultValue: cuoiThangTruoc(), note: 'dd/mm/yyyy — thường là ngày cuối kỳ trước khi bắt đầu dùng phần mềm.' },
    { key: 'accountCode', header: 'Tài khoản', required: true, aliases: ['so hieu tai khoan', 'tk', 'ma tai khoan', 'tai khoan chi tiet'], example: '1111', note: 'Tài khoản chi tiết (ghi sổ được). Chốt cuối năm thì doanh thu, chi phí (loại 5–8) và 911 không có số dư (lãi lỗ vào 4212 / 4211); chốt giữa năm thì nhập số luỹ kế.' },
    { key: 'partnerCode', header: 'Mã đối tượng', aliases: ['doi tuong', 'ma khach hang', 'ma nha cung cap', 'ma kh', 'ma ncc', 'ma doi tuong'], note: 'Bắt buộc với tài khoản theo dõi đối tượng (131, 331, 141…).' },
    { key: 'debit', header: 'Dư Nợ', aliases: ['du no', 'so du no', 'no'], example: '10.000.000', note: 'Mỗi dòng ghi Dư Nợ hoặc Dư Có.' },
    { key: 'credit', header: 'Dư Có', aliases: ['du co', 'so du co', 'co'] },
    // [2027-01-02 09:30 AM Nguyễn Văn Thủy] SO-DU — khoản mục, bộ phận của dòng số dư (mã ở danh mục Khoản mục / Bộ phận) (đóng góp)
    { key: 'costItem', header: 'Mã khoản mục', aliases: ['khoan muc', 'ma khoan muc', 'khoan muc chi phi'], note: 'Mã ở danh mục Khoản mục (chi phí luỹ kế theo khoản mục).' },
    { key: 'department', header: 'Mã bộ phận', aliases: ['bo phan', 'ma bo phan'], note: 'Mã ở danh mục Bộ phận.' },
    // [2027-01-02 10:00 AM Nguyễn Văn Thủy] SO-DU — nhận y tệp số dư chuyển đổi: đủ cột nhân viên, hợp đồng, số dư ngoại tệ; dòng dưới 1 xu, mã đối tượng trống giữ nguyên như tệp (đóng góp)
    { key: 'employee', header: 'Mã nhân viên', aliases: ['nhan vien', 'ma nhan vien', 'ma nv'], note: 'Mã ở danh mục Nhân viên.' },
    { key: 'contract', header: 'Mã hợp đồng', aliases: ['hop dong', 'ma hop dong'], note: 'Mã ở danh mục Hợp đồng.' },
    { key: 'debitFc', header: 'Nợ FC', aliases: ['no fc', 'du no ngoai te', 'no ngoai te'], note: 'Số dư Nợ ngoại tệ (nếu có).' },
    { key: 'creditFc', header: 'FC Có', aliases: ['co fc', 'fc co', 'du co ngoai te', 'co ngoai te'], note: 'Số dư Có ngoại tệ (nếu có).' },
  ],
  run: async (rows, { dryRun }) => {
    const [accounts, branches, docs] = await Promise.all([
      api.get<{ code: string; name: string; isPosting?: boolean; trackPartner?: boolean; isDebt?: boolean }[]>('/api/v1/accounts', { postingOnly: true }),
      api.get<{ code: string; isActive: boolean }[]>('/api/v1/branches'),
      api.get<{ id: string; docNo: string; branchCode: string; status: string }[]>('/api/v1/documents', { docType: 'opening', pageSize: 1000 }),
    ]);
    const acc = new Map(accounts.map((a) => [a.code, a]));
    // [2026-12-30 01:43 AM Nguyễn Văn Thủy] SO-DU — chi nhánh ngừng sử dụng báo ngay ở bước kiểm (khớp máy chủ chặn khi ghi) (đóng góp)
    const brs = new Map(branches.map((b) => [b.code, b.isActive]));
    // [2027-01-02 09:30 AM Nguyễn Văn Thủy] SO-DU — chi nhánh đã có phiếu số dư: nhập tệp là GHI LẠI phiếu đó theo tệp (thay toàn bộ dòng), không báo lỗi (đóng góp)
    const daCo = new Map(docs.filter((d) => d.status !== 'cancelled').map((d) => [d.branchCode, d]));
    const codes = [...new Set(rows.map((r) => (r.partnerCode ?? '').trim()).filter(Boolean))];
    const ex = codes.length ? await api.post<{ missing: string[] }>('/api/v1/partners/exists', { codes }) : { missing: [] };
    const thieuDT = new Set(ex.missing);

    const maCN = branches.map((b) => b.code);
    const out: (NhapDong & { g: string; debit: number; credit: number })[] = rows.filter((r) => Boolean((r.accountCode ?? '').trim()) || Boolean((r.debit ?? '').trim()) || Boolean((r.credit ?? '').trim())).map((r) => {
      const row = Number(r._row);
      const errors: string[] = [];
      const branchCode = timChiNhanh(maCN, (r.branchCode ?? '').trim());
      const date = ngay(r.docDate);
      const a = (r.accountCode ?? '').trim();
      const p = (r.partnerCode ?? '').trim();
      const debit = soGoc(r.debit);
      const credit = soGoc(r.credit);
      if (!branchCode) errors.push('Thiếu chi nhánh'); else if (!brs.has(branchCode)) errors.push(`Chi nhánh "${branchCode}" chưa có`);
      // [2026-12-30 06:27 PM Nguyễn Văn Thủy] SO-DU — chi nhánh đã đóng vẫn nhận số dư tại ngày chốt (máy chủ cho phiếu số dư) (đóng góp)
      if (!date) errors.push(`Ngày chốt số dư "${r.docDate ?? ''}" không đọc được (dd/mm/yyyy)`);
      const info = acc.get(a);
      if (!a) errors.push('Thiếu tài khoản');
      else if (!info) errors.push(`Tài khoản ${a} chưa có hoặc là tài khoản tổng hợp (cần tài khoản chi tiết)`);
      else if (laiLo(a) && cuoiNam(date)) errors.push(`Tài khoản ${a} là doanh thu / chi phí / xác định kết quả, không có số dư đầu kỳ (ghi lãi lỗ luỹ kế vào 4212 hoặc 4211)`);
      if (p && thieuDT.has(p)) errors.push(`Đối tượng ${p} chưa có — nhập danh mục khách hàng / NCC trước`);
      if (Number.isNaN(debit) || Number.isNaN(credit)) errors.push('Số tiền không đọc được');
      else if (debit < 0 || credit < 0) errors.push('Số tiền âm: ghi sang cột bên kia');
      else if (debit > 0 && credit > 0) errors.push('Mỗi dòng ghi Dư Nợ hoặc Dư Có (không cả hai)');
      // [2026-11-26 07:50 PM Nguyễn Văn Thủy] SO-DU — tiền chỉ có số dư Nợ (khớp kiểm ở máy chủ) (đóng góp)
      // [2026-12-30 06:25 PM Nguyễn Văn Thủy] SO-DU — 113 tiền đang chuyển giữa các chi nhánh có thể Dư Có ở từng chi nhánh (đóng góp)
      else if (/^11[12]/.test(a) && credit > 0) errors.push(`Tài khoản ${a} là tiền: chỉ có Dư Nợ (số tiền đang có), không ghi Dư Có`);
      return { row, key: `${branchCode} · ${a}${p ? ` · ${p}` : ''}`, action: errors.length ? 'error' : 'create', errors, g: `${branchCode}|${date}`, debit: debit || 0, credit: credit || 0,
        values: { branchCode, docDate: r.docDate, accountCode: a, partnerCode: p, costItem: (r.costItem ?? '').trim(), department: (r.department ?? '').trim(), employee: (r.employee ?? '').trim(), contract: (r.contract ?? '').trim(), debitFc: String(soGoc(r.debitFc) || ''), creditFc: String(soGoc(r.creditFc) || ''), debit: debit ? String(debit) : '', credit: credit ? String(credit) : '' } };
    });

    // Kiểm theo phiếu (chi nhánh + ngày): đã có phiếu số dư, cân Nợ – Có.
    const nhom = new Map<string, typeof out>();
    for (const r of out) nhom.set(r.g, [...(nhom.get(r.g) ?? []), r]);
    for (const [g, list] of nhom) {
      const [branchCode] = g.split('|');
      const loiNhom: string[] = [];
      if (branchCode && daCo.has(branchCode)) for (const r of list) if (r.action === 'create') r.action = 'update';
      const ngays = new Set(out.filter((r) => r.g.startsWith(`${branchCode}|`)).map((r) => r.g));
      if (ngays.size > 1) loiNhom.push(`Chi nhánh ${branchCode} có nhiều ngày chốt số dư trong tệp — mỗi chi nhánh một ngày`);
      if (loiNhom.length) for (const r of list) { r.errors.push(...loiNhom.filter((e) => !r.errors.includes(e))); r.action = 'error'; }
    }

    if (!dryRun) {
      for (const [g, list] of nhom) {
        if (list.some((r) => r.action === 'error')) continue; // phiếu của chi nhánh có dòng lỗi: không ghi nửa vời
        const [branchCode, docDate] = g.split('|') as [string, string];
        try {
          const cu = daCo.get(branchCode);
          const body = {
            branchCode, docDate, description: 'Số dư đầu kỳ (nhập Excel)',
            lines: list.map((r) => ({ accountCode: r.values.accountCode, partnerCode: r.values.partnerCode || undefined, costItem: r.values.costItem || undefined, department: r.values.department || undefined, employee: r.values.employee || undefined, contract: r.values.contract || undefined, debitFc: Number(r.values.debitFc) || undefined, creditFc: Number(r.values.creditFc) || undefined, debit: r.debit, credit: r.credit })),
          };
          if (cu) await api.put(`/api/v1/opening-balances/${cu.id}`, body); else await api.post('/api/v1/opening-balances', body);
        } catch (e) { for (const r of list) { r.action = 'error'; r.errors.push(e instanceof Error ? e.message : String(e)); } }
      }
    }
    // Phiếu có dòng lỗi thì cả phiếu không ghi: báo rõ ở các dòng còn lại.
    for (const list of nhom.values()) {
      if (!list.some((r) => r.action === 'error')) continue;
      for (const r of list) if (r.action !== 'error') { r.action = 'error'; r.errors.push('Phiếu số dư của chi nhánh này còn dòng lỗi — sửa hết rồi nhập cả phiếu'); }
    }
    const n = (x: NhapDong['action']) => out.filter((r) => r.action === x).length;
    return { created: n('create'), updated: n('update'), failed: n('error'), rows: out.map(({ g: _g, debit: _d, credit: _c, ...r }) => r) };
  },
};


/* ------------------------------------------------------------------ Tồn kho đầu kỳ / Tồn max (theo kho × mã hàng) */
const homNay = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
const soLuong = (n: number) => num(n, 4);
const khoKey = (kho: string | undefined, sku: string | undefined) => `${(kho ?? '').trim().toUpperCase()}|${(sku ?? '').trim()}`;
const KHO_TRUONG: NhapTruong = { key: 'kho', header: 'Kho', required: true, aliases: ['ma kho', 'kho hang', 'ma chi nhanh', 'chi nhanh', 'cua hang'], example: '00000', note: 'Mã kho trong danh mục kho (DM12); ghi mã chi nhánh thì vào kho mặc định của chi nhánh.' };
const SKU_TRUONG: NhapTruong = { key: 'sku', header: 'Mã hàng', required: true, aliases: ['ma', 'ma vthh', 'ma hang hoa', 'ma san pham', 'sku'], example: 'SP0001', note: 'Mã phải có trong danh mục mặt hàng.' };
const TEN_TRUONG: NhapTruong = { key: 'name', header: 'Tên hàng', aliases: ['ten', 'ten vthh', 'ten hang hoa'], note: 'Chỉ để đối chiếu, không ghi.' };

const TON_KHO: NhapLoai = {
  id: 'ton-kho', nhom: 'Số dư ban đầu', title: 'Tồn kho đầu kỳ (số lượng)',
  desc: 'Số lượng tồn từng mã hàng theo kho — so với tồn trên sổ, mỗi kho một phiếu điều chỉnh (+/−) ghi sổ ngay. Mã không có trong tệp giữ nguyên; nhập lại cả tệp không sinh thêm chênh lệch.', keyField: 'sku',
  listPath: '/bao-cao/nhap-xuat-ton', invalidate: ['documents', 'inventory'], modes: false,
  ghiChuNhap: 'Ghi số lượng tồn THỰC TẾ của từng mã ở từng kho tại ngày cân tồn. Phần mềm so với tồn trên sổ, mỗi kho lập một phiếu điều chỉnh phần chênh (+/−). Mã không có trong tệp giữ nguyên; nhập lại cả tệp không sinh thêm chênh lệch. Giá trị tồn đầu kỳ (tiền) = số lượng × giá vốn bình quân đầu kỳ, nhập ở bảng tính giá vốn.',
  fields: [
    { key: 'docDate', header: 'Ngày cân tồn', required: true, aliases: ['ngay', 'ngay chung tu', 'ngay ton', 'ngay kiem ke'], defaultValue: homNay(), note: 'dd/mm/yyyy — ngày ghi phiếu điều chỉnh. Cả tệp một ngày.' },
    KHO_TRUONG, SKU_TRUONG, TEN_TRUONG,
    { key: 'qty', header: 'Số lượng tồn', required: true, aliases: ['so luong', 'sl', 'ton', 'ton cuoi', 'sl ton', 'so luong ton', 'ton cuoi ky', 'so luong ton cuoi'], example: '120', note: 'Theo ĐVT nhỏ nhất của mặt hàng. Dòng trùng kho × mã được cộng dồn. Kết quả hiện: tồn trên sổ → tồn theo tệp.' },
  ],
  run: async (rows, { dryRun }) => {
    const dates = new Set(rows.map((r) => ngay(r.docDate)));
    const docDate = [...dates][0] ?? '';
    const loiChung = !docDate ? `Ngày cân tồn "${rows[0]?.docDate ?? ''}" không đọc được (dd/mm/yyyy)` : dates.size > 1 ? 'Tệp có nhiều ngày cân tồn — cả tệp một ngày' : '';
    const loiDong = new Map<number, string[]>();
    const gui: { row: number; kho: string; sku: string; name: string; qty: number }[] = [];
    for (const r of rows) {
      const row = Number(r._row); const e: string[] = [];
      const q = soTien(r.qty);
      if (!(r.kho ?? '').trim()) e.push('Thiếu kho');
      if (!(r.sku ?? '').trim()) e.push('Thiếu mã hàng');
      if (Number.isNaN(q)) e.push(`Số lượng "${r.qty ?? ''}" không đọc được`); else if (q < 0) e.push('Số lượng tồn âm');
      if (loiChung) e.push(loiChung);
      if (e.length) loiDong.set(row, e); else gui.push({ row, kho: (r.kho ?? '').trim(), sku: (r.sku ?? '').trim(), name: (r.name ?? '').trim(), qty: q });
    }
    type Recon = { kho: string; sku: string; name: string; fileQty: number | null; bookQty: number; status: 'up' | 'down' | 'same' | 'error'; error?: string; warehouseCode: string };
    const body = { rows: gui, zeroMissing: false, docDate: docDate || '2000-01-01' };
    const pv = gui.length ? await api.post<{ rows: Recon[] }>('/api/v1/stock/init/reconcile/preview', body) : { rows: [] as Recon[] };
    const theo = new Map(pv.rows.map((x) => [khoKey(x.kho, x.sku), x]));
    const loiKho = new Map<string, string>();
    const phieu: { docNo: string; warehouseCode: string }[] = [];
    // Dòng lỗi bỏ qua (máy chủ chỉ ghi dòng có chênh lệch); nhập lại cả tệp không sinh thêm chênh lệch.
    // [2026-12-31 10:45 AM Nguyễn Văn Thủy] TON-DAU — ghi từng kho một lượt: cả tệp tồn (hàng chục nghìn dòng) một lệnh quá giờ chờ 504; kho lỗi chỉ đánh lỗi dòng của kho đó (đóng góp)
    if (!dryRun) {
      const coChenh = new Set(pv.rows.filter((x) => x.status === 'up' || x.status === 'down').map((x) => x.kho.trim().toUpperCase()));
      for (const k of [...new Set(gui.map((g) => g.kho.toUpperCase()))].filter((k) => coChenh.has(k))) {
        try { phieu.push(...(await api.post<{ created: { docNo: string; warehouseCode: string }[] }>('/api/v1/stock/init/reconcile/import', { ...body, rows: gui.filter((g) => g.kho.toUpperCase() === k) })).created); } catch (e) { loiKho.set(k, e instanceof Error ? e.message : String(e)); }
      }
    }
    const out: NhapDong[] = rows.map((r) => {
      const row = Number(r._row);
      const x = theo.get(khoKey(r.kho, r.sku));
      const errors = loiDong.get(row) ?? (x?.status === 'error' ? [x.error ?? 'Lỗi'] : !x ? ['Không kiểm được dòng này'] : []);
      const ghiLoi = loiKho.get((r.kho ?? '').trim().toUpperCase());
      if (!errors.length && ghiLoi) errors.push(ghiLoi);
      const doc = x && !errors.length && x.status !== 'same' ? phieu.find((p) => p.warehouseCode === x.warehouseCode)?.docNo : undefined;
      return { row, key: (r.sku ?? '').trim(), action: errors.length ? 'error' : 'update', errors,
        values: { ...r, name: x?.name || r.name, qty: x?.fileQty != null ? soLuong(x.fileQty) : r.qty, ...(doc ? { kho: `${r.kho} (${doc})` } : {}) },
        before: x && x.status !== 'error' ? { qty: soLuong(x.bookQty) } : undefined };
    });
    const n = (a: NhapDong['action']) => out.filter((r) => r.action === a).length;
    return { created: 0, updated: n('update'), failed: n('error'), rows: out };
  },
};

const TON_MAX: NhapLoai = {
  id: 'ton-max', nhom: 'Mua hàng', title: 'Tồn max theo kho',
  desc: 'Mức tồn tối đa từng mã hàng ở từng kho — dùng tính chuyển hàng về shop và đề xuất đặt mua', keyField: 'sku',
  listPath: '/mua-hang/ton-max', invalidate: ['ton-max'], modes: false,
  fields: [KHO_TRUONG, SKU_TRUONG, TEN_TRUONG,
    { key: 'max', header: 'Tồn max', required: true, aliases: ['ton toi da', 'max', 'muc ton toi da', 'sl max'], example: '50', note: 'Theo ĐVT nhỏ nhất. Ghi 0 = không giữ hàng ở kho này.' }],
  run: async (rows, { dryRun }) => {
    const loiDong = new Map<number, string[]>();
    const gui: { row: number; kho: string; sku: string; name: string; max: number }[] = [];
    for (const r of rows) {
      const row = Number(r._row); const e: string[] = [];
      const m = soTien(r.max);
      if (!(r.kho ?? '').trim()) e.push('Thiếu kho');
      if (!(r.sku ?? '').trim()) e.push('Thiếu mã hàng');
      if (Number.isNaN(m)) e.push(`Tồn max "${r.max ?? ''}" không đọc được`); else if (m < 0) e.push('Tồn max âm');
      if (e.length) loiDong.set(row, e); else gui.push({ row, kho: (r.kho ?? '').trim(), sku: (r.sku ?? '').trim(), name: (r.name ?? '').trim(), max: m });
    }
    type Pv = { kho: string; sku: string; name: string; max: number; oldMax: number | null; status: 'new' | 'update' | 'same' | 'error'; error?: string };
    const pv = gui.length ? await api.post<{ rows: Pv[] }>('/api/v1/stock/init/max/preview', { rows: gui }) : { rows: [] as Pv[] };
    let ghiLoi = '';
    if (!dryRun && gui.length) { try { await api.post('/api/v1/stock/init/max/import', { rows: gui }); } catch (e) { ghiLoi = e instanceof Error ? e.message : String(e); } }
    const theo = new Map(pv.rows.map((x) => [khoKey(x.kho, x.sku), x]));
    const out: NhapDong[] = rows.map((r) => {
      const row = Number(r._row);
      const x = theo.get(khoKey(r.kho, r.sku));
      const errors = loiDong.get(row) ?? (x?.status === 'error' ? [x.error ?? 'Lỗi'] : !x ? ['Không kiểm được dòng này'] : ghiLoi ? [ghiLoi] : []);
      return { row, key: (r.sku ?? '').trim(), action: errors.length ? 'error' : x?.status === 'new' ? 'create' : 'update', errors,
        values: { ...r, name: x?.name || r.name, max: x ? soLuong(x.max) : r.max }, before: x?.oldMax != null ? { max: soLuong(x.oldMax) } : undefined };
    });
    const n = (a: NhapDong['action']) => out.filter((r) => r.action === a).length;
    return { created: n('create'), updated: n('update'), failed: n('error'), rows: out };
  },
};

/* ------------------------------------------------------------------ Phiếu thu / chi / báo có / báo nợ / phiếu kế toán */
type LoaiPhieu = 'receipt' | 'payment' | 'bank_receipt' | 'bank_payment' | 'manual';
const PHIEU: Record<LoaiPhieu, { id: string; title: string; path: string; nguoi: string; no?: string; co?: string; dg: string }> = {
  receipt: { id: 'phieu-thu', title: 'Phiếu thu', path: '/quy/thu-chi', nguoi: 'Người nộp', no: '1111', dg: 'Thu tiền' },
  payment: { id: 'phieu-chi', title: 'Phiếu chi', path: '/quy/thu-chi', nguoi: 'Người nhận', co: '1111', dg: 'Chi tiền' },
  bank_receipt: { id: 'bao-co', title: 'Thu tiền gửi', path: '/quy/thu-chi-tien-gui', nguoi: 'Người nộp', dg: 'Thu tiền gửi' },
  bank_payment: { id: 'bao-no', title: 'Uỷ nhiệm chi', path: '/quy/thu-chi-tien-gui', nguoi: 'Người nhận', dg: 'Chi tiền gửi' },
  manual: { id: 'phieu-ke-toan', title: 'Phiếu điều chỉnh kế toán', path: '/nghiep-vu/phieu-ke-toan', nguoi: 'Người liên quan', dg: 'Hạch toán' },
};
const phieuTien = (docType: LoaiPhieu): NhapLoai => {
  const m = PHIEU[docType];
  return {
    id: m.id, nhom: 'Chứng từ', title: m.title, keyField: 'docNo', listPath: m.path, invalidate: ['documents', 'document'], modes: false,
    desc: 'Mỗi số chứng từ một phiếu (nhiều dòng TK Nợ / TK Có / số tiền); vào ở Nháp (chữ cam), tích chọn ở danh sách rồi bấm Ghi sổ',
    ghiChuNhap: 'Mỗi phiếu vào ở Nháp (chữ cam) — xem lại ở danh sách, tích chọn rồi bấm Ghi sổ. Số chứng từ trống: phần mềm tự cấp số.',
    fields: [
      { key: 'docNo', header: 'Số chứng từ', aliases: ['so phieu', 'so ct', 'so chung tu (*)'], note: 'Các dòng cùng số = một phiếu nhiều dòng. Để trống: mỗi dòng một phiếu, phần mềm tự cấp số.' },
      { key: 'docDate', header: 'Ngày chứng từ', required: true, aliases: ['ngay', 'ngay hach toan', 'ngay ct'], example: '20/10/2026', note: 'dd/mm/yyyy.' },
      { key: 'branchCode', header: 'Chi nhánh', required: true, aliases: ['ma chi nhanh', 'don vi'], example: '00000' },
      { key: 'description', header: 'Diễn giải', aliases: ['ly do thu', 'ly do chi', 'noi dung', 'dien giai chung'], defaultValue: m.dg, note: 'Diễn giải chung của phiếu.' },
      { key: 'partnerCode', header: 'Mã đối tượng', aliases: ['doi tuong', 'ma khach hang', 'ma nha cung cap', 'ma kh', 'ma ncc'], note: 'Bắt buộc khi dòng dùng tài khoản theo dõi đối tượng (131, 331, 141…).' },
      { key: 'counterparty', header: m.nguoi, aliases: ['nguoi nop', 'nguoi nhan', 'nguoi nop tien', 'nguoi nhan tien', 'ho ten'] },
      { key: 'reasonCode', header: 'Lý do', aliases: ['ma ly do'] },
      { key: 'employeeCode', header: 'Nhân viên', aliases: ['ma nhan vien', 'nv'] },
      { key: 'lineDescription', header: 'Diễn giải dòng', aliases: ['dien giai chi tiet', 'noi dung dong'] },
      { key: 'debitAccount', header: 'TK Nợ', required: true, aliases: ['tai khoan no', 'tk no'], defaultValue: m.no, example: m.no ?? '1121' },
      { key: 'creditAccount', header: 'TK Có', required: true, aliases: ['tai khoan co', 'tk co'], defaultValue: m.co, example: m.co ?? '1311' },
      { key: 'amount', header: 'Số tiền', required: true, aliases: ['so tien', 'thanh tien', 'so tien quy doi'], example: '1.000.000' },
      { key: 'costItem', header: 'Khoản mục', aliases: ['khoan muc chi phi', 'ma khoan muc'] },
      { key: 'department', header: 'Bộ phận', aliases: ['ma bo phan', 'phong ban'] },
    ],
    run: async (rows, { dryRun }) => {
      // Gom dòng theo số chứng từ; số trống = mỗi dòng một phiếu.
      const nhom = new Map<string, Record<string, string>[]>();
      for (const r of rows) { const k = (r.docNo ?? '').trim() || `#${r._row}`; nhom.set(k, [...(nhom.get(k) ?? []), r]); }
      const loiTruoc = new Map<number, string[]>();
      const vouchers: { rows: number[]; voucher: unknown }[] = [];
      for (const [k, list] of nhom) {
        const h = list[0]!;
        const loi: string[] = [];
        const date = ngay(h.docDate);
        if (!date) loi.push(`Ngày chứng từ "${h.docDate ?? ''}" không đọc được (dd/mm/yyyy)`);
        if (list.some((r) => ngay(r.docDate) !== date || (r.branchCode ?? '').trim() !== (h.branchCode ?? '').trim())) loi.push(`Các dòng của phiếu ${k} khác ngày hoặc khác chi nhánh`);
        const lines = list.map((r) => {
          const so = soTien(r.amount);
          if (Number.isNaN(so) || so <= 0) loi.push(`Dòng ${r._row}: số tiền "${r.amount ?? ''}" phải là số lớn hơn 0`);
          return { debitAccount: (r.debitAccount ?? '').trim(), creditAccount: (r.creditAccount ?? '').trim(), amount: so, description: (r.lineDescription ?? '').trim() || (r.description ?? '').trim(),
            ...(r.costItem?.trim() ? { costItem: r.costItem.trim() } : {}), ...(r.department?.trim() ? { department: r.department.trim() } : {}) };
        });
        const nums = list.map((r) => Number(r._row));
        if (loi.length) { for (const n of nums) loiTruoc.set(n, loi); continue; }
        vouchers.push({ rows: nums, voucher: {
          docType, branchCode: (h.branchCode ?? '').trim(), docDate: date, ...(k.startsWith('#') ? {} : { docNo: k }),
          description: (h.description ?? '').trim() || m.dg, counterparty: (h.counterparty ?? '').trim(),
          ...(h.partnerCode?.trim() ? { partnerCode: h.partnerCode.trim() } : {}), ...(h.reasonCode?.trim() ? { reasonCode: h.reasonCode.trim() } : {}),
          ...(h.employeeCode?.trim() ? { employeeCode: h.employeeCode.trim() } : {}), lines,
        } });
      }
      const kq = vouchers.length ? await api.post<{ vouchers: { rows: number[]; ok: boolean; docNo?: string; error?: string }[] }>('/api/v1/vouchers/import', { dryRun, vouchers }) : { vouchers: [] };
      const theoDong = new Map<number, { ok: boolean; docNo?: string; error?: string }>();
      for (const v of kq.vouchers) for (const n of v.rows) theoDong.set(n, v);
      const out: NhapDong[] = rows.map((r) => {
        const row = Number(r._row);
        const v = theoDong.get(row);
        const errors = loiTruoc.get(row) ?? (v && !v.ok ? [v.error ?? 'Lỗi'] : []);
        const so = soTien(r.amount);
        return { row, key: v?.docNo || (r.docNo ?? ''), action: errors.length ? 'error' : 'create', errors,
          values: { ...r, docNo: v?.docNo || r.docNo || (errors.length ? '' : '(tự cấp)'), amount: Number.isNaN(so) ? r.amount : tien(so) } };
      });
      const n = (x: NhapDong['action']) => out.filter((r) => r.action === x).length;
      return { created: n('create'), updated: 0, failed: n('error'), rows: out };
    },
  };
};

/* ------------------------------------------------------------------ Hợp đồng mua (nhiều hợp đồng một lần) */
// [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — nhập hàng loạt hợp đồng mua: máy chủ kiểm từng dòng bằng đúng quy tắc ghi hợp đồng; dòng mới là Nháp (đóng góp)
const HOP_DONG_MUA: NhapLoai = {
  id: 'hop-dong-mua', nhom: 'Danh mục', title: 'Hợp đồng mua', desc: 'Số hợp đồng, nhà cung cấp, hiệu lực, giá trị, kế hoạch tháng / quý, hạn thanh toán, gia hạn',
  ghiChuNhap: 'Số hợp đồng đã có → cập nhật (ô trống giữ nguyên); chưa có → thêm mới ở trạng thái Nháp, rồi Gửi duyệt như hợp đồng lập tay. Hàng hoá, giá, chính sách khai sau ở từng hợp đồng.',
  keyField: 'code', listPath: '/mua-hang/hop-dong', invalidate: ['mua-hang'],
  fields: [
    { key: 'code', header: 'Số hợp đồng', required: true, aliases: ['so hd', 'so hop dong', 'ma hop dong', 'ma hd'], example: 'HD-2027-001', note: 'Không có dấu cách (dùng - hoặc /).' },
    { key: 'partnerCode', header: 'Nhà cung cấp', required: 'moi', aliases: ['ncc', 'ma ncc', 'ma nha cung cap', 'doi tac', 'ma doi tac', 'mst'], example: 'NCC001', note: 'Mã, mã số thuế hoặc tên NCC đúng như danh mục.' },
    { key: 'name', header: 'Tên hợp đồng', aliases: ['ten', 'ten hd', 'trich yeu'], note: 'Trống: tự đặt "Hợp đồng + tên NCC".' },
    { key: 'type', header: 'Loại hợp đồng', aliases: ['loai', 'loai hd'], defaultValue: 'goods_supplier', note: 'Mã hoặc tên trong Danh mục › Loại hợp đồng; trống = mua hàng hoá.' },
    { key: 'signedDate', header: 'Ngày ký', required: 'moi', aliases: ['ngay ky hd'], example: '01/01/2027', note: 'dd/mm/yyyy.' },
    { key: 'startDate', header: 'Hiệu lực từ', required: 'moi', aliases: ['tu ngay', 'ngay hieu luc', 'hieu luc tu ngay'], example: '01/01/2027' },
    { key: 'endDate', header: 'Hiệu lực đến', aliases: ['den ngay', 'ngay het han', 'hieu luc den ngay'], example: '31/12/2027' },
    { key: 'value', header: 'Giá trị (chưa thuế)', aliases: ['gia tri', 'gia tri hd', 'gia tri hop dong'], example: '1200000000', note: 'Số tiền chưa thuế GTGT.' },
    { key: 'valueMode', header: 'Kiểu giá trị', aliases: ['kieu gia tri'], note: 'Dự kiến (cảnh báo khi vượt) hoặc Hạn mức cứng (chặn khi vượt). Trống = Dự kiến.' },
    { key: 'planMode', header: 'Kế hoạch giá trị', aliases: ['ke hoach', 'phan bo', 'chia ke hoach'], example: 'Tháng', note: 'Tháng hoặc Quý — giá trị chia đều theo kỳ trong hiệu lực (MH35 › Tiến độ). Trống = Tháng.' },
    { key: 'paymentTermDays', header: 'Hạn thanh toán (ngày)', aliases: ['han thanh toan', 'han tt', 'so ngay no'], example: '30' },
    { key: 'autoRenew', header: 'Tự gia hạn', aliases: ['gia han'], note: 'Có / Không.' },
    { key: 'renewNoticeDays', header: 'Báo trước gia hạn (ngày)', aliases: ['bao truoc', 'bao truoc gia han'], example: '30', note: 'Nhắc trước khi hết hạn bao nhiêu ngày; trống = 30.' },
    { key: 'owner', header: 'Người phụ trách', aliases: ['phu trach', 'nguoi theo doi'] },
    { key: 'signingUnit', header: 'Đơn vị ký', aliases: ['don vi', 'chi nhanh ky'], note: 'Mã chi nhánh / HO ký hợp đồng; trống = công ty.' },
    { key: 'status', header: 'Trạng thái', aliases: ['tinh trang'], note: 'Nháp (mặc định) hoặc Đang hiệu lực (chỉ người có quyền duyệt hợp đồng).' },
    { key: 'note', header: 'Mô tả', aliases: ['ghi chu', 'dien giai', 'mo ta hop dong'] },
  ],
  run: async (rows, { dryRun, mode }) => {
    const o = await api.post<{ created: number; updated: number; failed: number; rows: (Omit<NhapDong, 'key'> & { code: string })[] }>('/api/v1/purchase/contracts/import', { dryRun, mode, rows: rowsOut(rows) });
    return { ...o, rows: o.rows.map((r) => ({ ...r, key: r.code })) };
  },
};

export const NHAP_LOAI: NhapLoai[] = [HOP_DONG_MUA, doiTuong('customer'), doiTuong('supplier'), doiTuong('employee'), doiTuong('internal'), MAT_HANG, NHOM_HANG, DON_VI_TINH, CHI_NHANH, KHO, TAI_KHOAN, ...NHAP_DANH_MUC, SO_DU, TON_KHO, TON_MAX, BAN_FILE_KE_TOAN, CHUYEN_KHO_FILE_KE_TOAN, ...(['receipt', 'payment', 'bank_receipt', 'bank_payment', 'manual'] as const).map(phieuTien)];
/** Loại nhập của một loại phiếu tiền / phiếu kế toán (nút Nhập Excel ở danh sách phiếu). */
export const nhapPhieu = (docType: string) => NHAP_LOAI.find((l) => l.id === PHIEU[docType as LoaiPhieu]?.id);
export const nhapLoai = (id: string) => NHAP_LOAI.find((l) => l.id === id);
