/**
 * Nhập Excel nhân sự — các loại cho trình nhập 4 bước của ui-kit (BIZCITY-EXTENSION §3h): hồ sơ nhân viên, người phụ thuộc, hợp đồng lao động,
 * ngày công của một bảng công, số C12-TS, trợ cấp BHXH trả thay (C70a-HD). Mỗi loại khai cột của tệp mẫu (tiêu đề, tên khác hay gặp, ví dụ, cách điền) và `run` gọi action nhập của module;
 * máy chủ kiểm lại từng dòng bằng đúng hàm lưu của form (api/nhap-excel.ts).
 *
 * Hồ sơ là gốc của DM04: khi ghi thật, mã mới chưa có ở Danh mục nhân viên được thêm vào DM04 trước (phiên người dùng, quyền catalog:write),
 * dòng đổi họ tên thì DM04 đổi theo — như lưu từ form (dm04.ts).
 */
// [2026-12-16 10:52 PM khanhtd] PHASE-044 — nhập Excel: khai 4 loại nhập (cột mẫu, ví dụ, cách điền) và gọi action nhập của module (đóng góp)
import type { ImportField, ImportKind, ImportResult, UiKitApi } from '@ketoan/ui-kit';
import { dm04Body, type Dm04Row } from './dm04';
import { BENEFIT_KIND, COST_GROUP, DAY_CODE, EMP_STATUS, GIAI_THICH_VUNG, HALF_CODES, KIND, LEVEL, M, QUICK_ITEMS, type Run, type Timesheet } from './lib';

type Dong = Record<string, string>;
/** Dòng của trình nhập (`_row` = số dòng Excel) → dòng gửi máy chủ (`row`). */
export const dongGui = (rows: Dong[]) => rows.map(({ _row, ...r }) => ({ ...r, row: Number(_row) }));
const nhan = (m: Record<string, string>) => Object.values(m).join(' / ');
const ngayVn = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const so = (n: number) => (n ? String(n).replace('.', ',') : '');

const COT_NV: ImportField[] = [
  { key: 'code', header: 'Mã nhân viên', required: true, aliases: ['ma nv', 'ma', 'ma nhan vien', 'msnv'], example: 'NV001',
    note: 'Mã ở Danh mục nhân viên (DM04), không đổi sau khi lập. Đã có hồ sơ → cập nhật các ô có giá trị (ô trống giữ nguyên); chưa có → thêm hồ sơ, mã chưa có ở DM04 thì tự thêm vào DM04 (cần quyền danh mục).' },
  { key: 'fullName', header: 'Họ tên', required: 'moi', aliases: ['ho va ten', 'ten', 'ten nhan vien', 'ho ten nhan vien'], example: 'Nguyễn Văn A' },
  { key: 'branchCode', header: 'Chi nhánh', required: 'moi', aliases: ['ma chi nhanh', 'cn', 'noi lam viec'], example: 'CN01', note: 'Mã chi nhánh làm việc (trong phạm vi chi nhánh của bạn).' },
  { key: 'hireDate', header: 'Ngày vào làm', required: 'moi', aliases: ['ngay vao', 'ngay bat dau lam'], example: '01/03/2026', note: 'dd/mm/yyyy.' },
  { key: 'wageRegion', header: 'Vùng lương', aliases: ['vung', 'vung luong toi thieu'], example: 'I', note: `I, II, III, IV (hoặc 1–4). Hồ sơ mới để trống = vùng I. Có mã vùng ở cột sau thì vùng theo mục đó.\n${GIAI_THICH_VUNG}` },
  // [2026-12-17 12:00 PM khanhtd] PHASE-044 — G14 / NT-NS-002: cột mã vùng theo danh mục vùng lương (NSU09) (đóng góp)
  { key: 'wageZoneCode', header: 'Mã vùng lương', aliases: ['ma vung', 'vung lam viec', 'noi lam viec theo vung'], note: 'Mã ở danh mục vùng lương (Cài đặt NSU09), vd HN-NT. Có mã thì vùng lương I–IV lấy theo mục; trống = giữ như cũ.' },
  { key: 'status', header: 'Tình trạng', aliases: ['trang thai', 'tinh trang lam viec'], example: 'Thử việc', note: `${nhan(EMP_STATUS)}. Hồ sơ mới để trống = Thử việc.` },
  { key: 'idNumber', header: 'Số CCCD', aliases: ['cccd', 'can cuoc', 'so can cuoc', 'cmnd'], example: '001200000001', note: '12 chữ số; không trùng hồ sơ khác.' },
  { key: 'personalTaxCode', header: 'MST cá nhân', aliases: ['mst', 'ma so thue', 'ma so thue ca nhan'], note: '10 hoặc 12 chữ số; không trùng hồ sơ khác.' },
  { key: 'socialInsuranceNo', header: 'Số sổ BHXH', aliases: ['so bhxh', 'ma so bhxh', 'so so bao hiem'] },
  { key: 'bankAccount', header: 'Số tài khoản', aliases: ['stk', 'tai khoan ngan hang', 'so tai khoan nhan luong'], note: 'Hồ sơ đã có: số mới thành yêu cầu đổi chờ người khác duyệt (NSU14), hồ sơ giữ số cũ tới khi duyệt.' },
  { key: 'bankName', header: 'Ngân hàng', aliases: ['ten ngan hang'] },
  // [2026-12-21 10:30 AM khanhtd] PHASE-044 — G04 / G18: cột ngày sinh, chức danh cho D02-LT (đóng góp)
  { key: 'birthDate', header: 'Ngày sinh', aliases: ['ngay thang nam sinh', 'sinh ngay'], example: '15/08/1995', note: 'dd/mm/yyyy. In ở mẫu D02-LT.' },
  { key: 'jobTitle', header: 'Chức danh', aliases: ['chuc vu', 'chuc danh nghe', 'nghe nghiep', 'vi tri'], example: 'Nhân viên bán hàng', note: 'Chức vụ, chức danh nghề, nơi làm việc. In ở mẫu D02-LT.' },
  { key: 'costGroup', header: 'Nhóm chi phí', aliases: ['nhom', 'bo phan chi phi'], example: 'Bán hàng', note: `${nhan(COST_GROUP)}. Hồ sơ mới để trống = Quản lý doanh nghiệp.` },
  { key: 'orgUnitCode', header: 'Bộ phận', aliases: ['ma bo phan', 'phong ban'] },
  { key: 'partnerCode', header: 'Mã đối tượng', aliases: ['ma doi tuong', 'doi tuong cong no'], note: 'Mã đối tượng công nợ của nhân viên (tạm ứng, chi lương).' },
  { key: 'unionMember', header: 'Đoàn viên', aliases: ['doan vien cong doan'], example: 'Không', note: 'Có / Không (x = Có). Đoàn viên bị trừ đoàn phí.' },
  { key: 'taxResident', header: 'Cư trú', aliases: ['ca nhan cu tru'], example: 'Có', note: 'Có / Không. Không cư trú tính thuế TNCN 20%.' },
  { key: 'confidential', header: 'Lương bảo mật', aliases: ['bao mat'], note: 'Có / Không. Có thì chỉ người có quyền lương bảo mật xem được lương.' },
  { key: 'annualLeaveBase', header: 'Phép năm cơ bản', aliases: ['phep nam', 'so ngay phep'], example: '12', note: '12, 14 hoặc 16 ngày (Điều 113 BLLĐ).' },
  { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
];

/** Hồ sơ nhân viên (NSU02). Ghi thật: thêm mã mới vào DM04 trước, đồng bộ họ tên sang DM04 sau. */
export function nhapHoSo(api: UiKitApi, can: (p: string) => boolean, listPath: string): ImportKind {
  const dmQuyen = can('catalog:write');
  return {
    id: 'nhan-su-ho-so', title: 'Hồ sơ nhân viên', keyField: 'code', fields: COT_NV, listPath, invalidate: ['nhan-su', 'dimensions'],
    desc: 'Mã, họ tên, chi nhánh, ngày vào làm, vùng lương, CCCD, MST, BHXH, tài khoản, nhóm chi phí, đoàn viên, cư trú, phép năm. Người phụ thuộc nhập ở loại riêng.',
    ghiChuNhap: dmQuyen ? undefined : 'Bạn chưa có quyền Danh mục: mã chưa có ở Danh mục nhân viên (DM04) sẽ báo lỗi — nhờ người có quyền thêm vào DM04 trước.',
    async run(rows, { dryRun, mode }) {
      const body = { dryRun, mode, rows: dongGui(rows) };
      if (dryRun) return api.post<ImportResult>(`${M}/nhap/nhan-vien`, body);
      const dm04 = await api.get<Dm04Row[]>('/api/v1/dimensions/employee').catch(() => [] as Dm04Row[]);
      const cur = new Map(dm04.map((d) => [d.code, d]));
      if (dmQuyen) {
        const thu = await api.post<ImportResult>(`${M}/nhap/nhan-vien`, { ...body, dryRun: true });
        for (const r of thu.rows.filter((x) => x.action === 'create' && !cur.has(x.key))) {
          await api.put(`/api/v1/dimensions/employee/${encodeURIComponent(r.key)}`, dm04Body(undefined, (r.values.fullName ?? '').trim(), true));
        }
      }
      const out = await api.post<ImportResult>(`${M}/nhap/nhan-vien`, body);
      if (dmQuyen) {
        for (const r of out.rows.filter((x) => x.action === 'update' && x.values.fullName?.trim())) {
          const d = cur.get(r.key);
          const b = dm04Body(d, r.values.fullName!.trim(), d?.isActive ?? true);
          if (b) await api.put(`/api/v1/dimensions/employee/${encodeURIComponent(r.key)}`, b);
        }
      }
      return out;
    },
  };
}

/** Người phụ thuộc (giảm trừ gia cảnh) của nhân viên đã có hồ sơ. */
export function nhapNguoiPhuThuoc(api: UiKitApi, listPath: string): ImportKind {
  return {
    id: 'nhan-su-nguoi-phu-thuoc', title: 'Người phụ thuộc', keyField: 'fullName', listPath, invalidate: ['nhan-su'], modes: false,
    desc: 'Người phụ thuộc giảm trừ gia cảnh: mã nhân viên, họ tên, quan hệ, CCCD, MST, từ tháng – đến tháng.',
    ghiChuNhap: 'Mỗi dòng một người phụ thuộc của một nhân viên đã có hồ sơ. Trùng CCCD (hoặc MST; không có giấy tờ thì trùng họ tên) với người đã khai → thay thông tin; chưa có → thêm.',
    fields: [
      { key: 'employeeCode', header: 'Mã nhân viên', required: true, aliases: ['ma nv', 'ma nhan vien'], example: 'NV001' },
      { key: 'fullName', header: 'Họ tên người phụ thuộc', required: true, aliases: ['ho ten', 'ten nguoi phu thuoc', 'nguoi phu thuoc'], example: 'Nguyễn Thị B' },
      { key: 'relation', header: 'Quan hệ', required: true, aliases: ['moi quan he', 'quan he voi nhan vien'], example: 'Con' },
      { key: 'idNumber', header: 'Số CCCD', aliases: ['cccd', 'can cuoc', 'so dinh danh'], note: 'Trẻ chưa có CCCD: để trống, ghi MST nếu có.' },
      { key: 'taxCode', header: 'MST người phụ thuộc', aliases: ['mst', 'ma so thue'] },
      { key: 'birthDate', header: 'Ngày sinh', aliases: ['ngay thang nam sinh', 'sinh ngay'], example: '20/05/2018', note: 'dd/mm/yyyy. In ở phụ lục 05-3/BK-QTT; trống = giữ ngày sinh đã khai.' },
      { key: 'fromMonth', header: 'Từ tháng', required: true, aliases: ['thang bat dau', 'giam tru tu thang'], example: '01/2026', note: 'mm/yyyy — tháng bắt đầu tính giảm trừ.' },
      { key: 'toMonth', header: 'Đến tháng', aliases: ['thang ket thuc', 'giam tru den thang'], note: 'mm/yyyy; trống = chưa kết thúc.' },
    ],
    run: (rows, { dryRun }) => api.post<ImportResult>(`${M}/nhap/nguoi-phu-thuoc`, { dryRun, rows: dongGui(rows) }),
  };
}

/** Hợp đồng lao động (NSU03): lập Nháp, duyệt từng hợp đồng như lập tay. */
export function nhapHopDong(api: UiKitApi, listPath: string): ImportKind {
  return {
    id: 'nhan-su-hop-dong', title: 'Hợp đồng lao động', keyField: 'contractNo', listPath, invalidate: ['nhan-su'], modes: false,
    desc: 'Số hợp đồng, mã nhân viên, loại, mức công việc thử việc, từ ngày – đến ngày, kiểu lương (gross / net), lương cơ bản, phụ cấp tính BHXH, lương đóng BH, đóng bảo hiểm.',
    ghiChuNhap: 'Mỗi dòng lập một hợp đồng ở trạng thái Nháp (số hợp đồng không được trùng). Kiểm như lập tay: lương tối thiểu vùng, thời hạn thử việc, hợp đồng xác định thời hạn, chồng thời gian. Duyệt từng hợp đồng ở màn này.',
    fields: [
      { key: 'contractNo', header: 'Số hợp đồng', required: true, aliases: ['so hd', 'so hop dong', 'ma hop dong'], example: 'HĐLĐ-001' },
      { key: 'employeeCode', header: 'Mã nhân viên', required: true, aliases: ['ma nv', 'ma nhan vien'], example: 'NV001' },
      { key: 'kind', header: 'Loại hợp đồng', required: true, aliases: ['loai', 'loai hd'], example: 'Xác định thời hạn', note: nhan(KIND) },
      { key: 'probationLevel', header: 'Mức công việc thử việc', aliases: ['muc cong viec', 'trinh do'], note: `Chỉ hợp đồng thử việc: ${nhan(LEVEL)}.` },
      { key: 'startDate', header: 'Từ ngày', required: true, aliases: ['ngay bat dau', 'ngay hieu luc'], example: '01/03/2026', note: 'dd/mm/yyyy.' },
      { key: 'endDate', header: 'Đến ngày', aliases: ['ngay ket thuc', 'ngay het han'], example: '28/02/2027', note: 'dd/mm/yyyy; không xác định thời hạn để trống.' },
      { key: 'baseSalary', header: 'Lương cơ bản', required: true, aliases: ['luong', 'muc luong', 'luong co ban thang', 'luong net'], example: '8.000.000', note: 'Hợp đồng Net: ghi lương net thoả thuận / tháng.' },
      { key: 'insAllowance', header: 'Phụ cấp tính BHXH', aliases: ['phu cap', 'phu cap bhxh'], example: '0', note: 'Hợp đồng Net để trống (gộp vào lương net).' },
      { key: 'salaryType', header: 'Kiểu lương', aliases: ['loai luong', 'gross net'], example: 'Gross', note: 'Gross / Net; trống = Gross.' },
      { key: 'insSalary', header: 'Lương đóng BH', aliases: ['muc dong bh', 'luong dong bhxh', 'muc dong bhxh'], note: 'Chỉ hợp đồng Net có đóng bảo hiểm: bắt buộc. Hợp đồng Gross để trống.' },
      { key: 'insured', header: 'Đóng bảo hiểm', aliases: ['bao hiem', 'dong bhxh'], example: 'Có', note: 'Có / Không; trống = Có.' },
      { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
    ],
    run: (rows, { dryRun }) => api.post<ImportResult>(`${M}/nhap/hop-dong`, { dryRun, rows: dongGui(rows) }),
  };
}

const COT_CONG: ImportField[] = [
  { key: 'employeeCode', header: 'Mã nhân viên', required: true, aliases: ['ma nv', 'ma nhan vien'] },
  { key: 'employeeName', header: 'Họ tên', aliases: ['ho ten', 'ten nhan vien'], note: 'Chỉ để đọc cho dễ — không ghi.' },
  { key: 'date', header: 'Ngày', required: true, aliases: ['ngay cong', 'ngay lam viec'], note: 'dd/mm/yyyy, trong kỳ của bảng công và trong thời gian hợp đồng của nhân viên.' },
  { key: 'code', header: 'Ký hiệu công', required: true, aliases: ['ky hieu', 'ma cong', 'cong'], note: Object.entries(DAY_CODE).map(([k, v]) => `${k} = ${v}`).join('; ') },
  { key: 'halfCode', header: 'Nửa ngày còn lại', aliases: ['nua ngay', 'nua cong con lai'], note: `Khi ký hiệu là X/2: ${HALF_CODES.join(', ')}.` },
  { key: 'shiftCode', header: 'Ca', aliases: ['ma ca', 'ca lam viec'], note: 'Mã ca đang dùng (bảng Ca làm việc).' },
  { key: 'otHours', header: 'Giờ làm thêm', aliases: ['lam them', 'gio tang ca', 'tang ca'], note: 'Số giờ, 0–24.' },
  { key: 'otNightHours', header: 'Giờ làm thêm ban đêm', aliases: ['lam them dem', 'tang ca dem'], note: 'Số giờ, 0–24.' },
  { key: 'nightHours', header: 'Giờ làm đêm', aliases: ['gio dem'], note: 'Trống = theo ca + giờ làm thêm ban đêm.' },
  // [2026-12-30 09:19 AM khanhtd] PHASE-044 — mã G làm theo giờ: cột giờ làm (đóng góp)
  { key: 'workHours', header: 'Giờ làm (G)', aliases: ['gio lam', 'gio lam theo gio'], note: 'Chỉ khi ký hiệu là G (làm theo giờ): số giờ làm thật, lớn hơn 0 tới 24.' },
  { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
];

/** Ngày công của một bảng công đang mở (NSU06). Tệp mẫu điền sẵn mọi nhân viên × ngày của bảng để sửa luôn. */
export function nhapNgayCong(api: UiKitApi, ts: Timesheet, listPath: string): ImportKind {
  return {
    id: `nhan-su-ngay-cong-${ts.id}`, title: 'Ngày công', keyField: 'employeeCode', listPath, invalidate: ['nhan-su'], modes: false, fields: COT_CONG,
    desc: 'Mã công từng ngày của từng nhân viên, nửa ngày, ca, giờ làm thêm, giờ đêm.',
    dich: `Bảng công kỳ ${ts.period.slice(5, 7)}/${ts.period.slice(0, 4)} · chi nhánh ${ts.branchCode}`,
    ghiChuNhap: 'Chỉ ghi đè ngày đã có trong bảng công (không thêm nhân viên, không thêm ngày). Tệp mẫu có sẵn mọi nhân viên và ngày của bảng: sửa ô cần đổi, xoá dòng không đổi cũng được.',
    async mau() {
      const d = await api.get<Timesheet>(`${M}/bang-cong/${ts.id}`);
      return (d.employees ?? []).flatMap((e) => e.days.map((x) => [
        e.employeeCode, e.employeeName, ngayVn(x.date), x.code, x.halfCode ?? '', x.shiftCode ?? '', so(x.otHours), so(x.otNightHours), '', x.code === 'G' ? so(x.workHours ?? 0) : '', x.note ?? '',
      ]));
    },
    run: (rows, { dryRun }) => api.post<ImportResult>(`${M}/bang-cong/${ts.id}/nhap`, { dryRun, rows: dongGui(rows.map(({ employeeName: _n, ...r }) => r)) }),
  };
}

// [2026-12-22 09:45 AM khanhtd] PHASE-044 — G11 / G12: tệp mẫu của phần mềm để nhập số C12-TS và danh sách trợ cấp C70a-HD (đóng góp)
const thangVn = (p: string) => `${p.slice(5, 7)}/${p.slice(0, 4)}`;

/** Số C12-TS (NSU17 thẻ Phải nộp). Tệp mẫu điền sẵn mọi đơn vị BHXH đang dùng × kỳ đang xem; kế toán chép số từ thông báo C12-TS. */
export function nhapC12(api: UiKitApi, units: { code: string; name: string; isActive?: boolean }[], period: string, listPath: string): ImportKind {
  return {
    id: 'nhan-su-c12', title: 'Số C12-TS', keyField: 'unitCode', listPath, invalidate: ['nhan-su'], modes: false,
    desc: 'Số phải đóng phát sinh trong kỳ trên thông báo C12-TS của cơ quan BHXH: từng đơn vị BHXH × kỳ, quỹ BHXH (gồm TNLĐ-BNN), BHYT, BHTN.',
    ghiChuNhap: 'Mỗi dòng một đơn vị BHXH × một kỳ. Kỳ đã có số thì ghi đè như sửa ở Đối chiếu C12 (lý do chấp nhận lệch cũ bị bỏ). Lệch với số trích trên bảng lương thì chặn nộp BH cho tới khi kế toán trưởng ghi lý do.',
    fields: [
      { key: 'unitCode', header: 'Mã đơn vị BHXH', required: true, aliases: ['ma don vi', 'don vi', 'ma dv'], example: 'TA0001A', note: 'Mã đơn vị đã khai ở NSU09.' },
      { key: 'period', header: 'Kỳ', required: true, aliases: ['thang', 'ky', 'thang nam'], example: thangVn(period), note: 'mm/yyyy — tháng của thông báo C12-TS.' },
      { key: 'bhxh', header: 'BHXH phải đóng', required: true, aliases: ['bhxh', 'so bhxh', 'bao hiem xa hoi'], example: '25.500.000', note: 'Phát sinh trong kỳ, phần doanh nghiệp + người lao động, gồm quỹ TNLĐ-BNN.' },
      { key: 'bhyt', header: 'BHYT phải đóng', required: true, aliases: ['bhyt', 'so bhyt', 'bao hiem y te'], example: '4.500.000' },
      { key: 'bhtn', header: 'BHTN phải đóng', required: true, aliases: ['bhtn', 'so bhtn', 'bao hiem that nghiep'], example: '2.000.000' },
      { key: 'closingDue', header: 'Còn phải nộp cuối kỳ', aliases: ['so phai nop cuoi ky', 'con phai nop'], note: 'Không bắt buộc, chỉ để đối chiếu.' },
      { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
    ],
    mau: async () => units.filter((u) => u.isActive !== false).map((u) => [u.code, thangVn(period), '', '', '', '', '']),
    run: (rows, { dryRun }) => api.post<ImportResult>(`${M}/nhap/c12`, { dryRun, rows: dongGui(rows) }),
  };
}

/** Trợ cấp BHXH trả thay lương (NSU17 thẻ Trả thay lương): mỗi dòng một người theo danh sách C70a-HD cơ quan BHXH đã duyệt. */
export function nhapTraThay(api: UiKitApi, period: string, listPath: string): ImportKind {
  return {
    id: 'nhan-su-tra-thay', title: 'Trợ cấp BHXH trả thay (C70a-HD)', keyField: 'employeeCode', listPath, invalidate: ['nhan-su'], modes: false,
    desc: 'Người được hưởng trên danh sách C70a-HD: mã nhân viên, loại, số và ngày quyết định, số ngày, số tiền, kỳ trả cùng bảng lương.',
    ghiChuNhap: 'Chỉ thêm dòng mới. Cùng người, cùng loại, cùng số quyết định đã nhập thì báo trùng — sửa ở màn. Bảng lương tháng của kỳ trả đã ghi sổ thì không thêm được.',
    fields: [
      { key: 'employeeCode', header: 'Mã nhân viên', required: true, aliases: ['ma nv', 'ma nhan vien'], example: 'NV001' },
      { key: 'employeeName', header: 'Họ tên', aliases: ['ho ten', 'ten nhan vien'], note: 'Chỉ để đọc cho dễ — không ghi.' },
      { key: 'kind', header: 'Loại trợ cấp', required: true, aliases: ['loai', 'che do', 'loai che do'], example: 'Ốm đau', note: nhan(BENEFIT_KIND) },
      { key: 'decisionNo', header: 'Số quyết định', required: true, aliases: ['so qd', 'so danh sach', 'so c70a'], example: '123/QĐ-BHXH', note: 'Số quyết định hoặc số danh sách C70a-HD cơ quan BHXH duyệt.' },
      { key: 'decisionDate', header: 'Ngày quyết định', required: true, aliases: ['ngay qd', 'ngay duyet'], example: '05/12/2026', note: 'dd/mm/yyyy.' },
      { key: 'days', header: 'Số ngày', aliases: ['so ngay nghi', 'so ngay huong'], example: '3' },
      { key: 'amount', header: 'Số tiền', required: true, aliases: ['so tien huong', 'tien tro cap'], example: '1.200.000' },
      { key: 'payPeriod', header: 'Kỳ trả', required: true, aliases: ['ky luong', 'thang tra'], example: thangVn(period), note: 'mm/yyyy — tháng trả cùng bảng lương.' },
      { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
    ],
    run: (rows, { dryRun }) => api.post<ImportResult>(`${M}/nhap/tra-thay`, { dryRun, rows: dongGui(rows.map(({ employeeName: _n, ...r }) => r)) }),
  };
}

// [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương: đầu vào kỳ của bảng nháp, tệp mẫu điền sẵn số đang có (đóng góp)
const tienVn = (n: number | undefined) => (n ? String(n) : '');

/**
 * Đầu vào kỳ của một bảng lương NHÁP (NSU04). Tệp mẫu điền sẵn mọi nhân viên của bảng với số đang có; sửa ô cần đổi, ô trống giữ số cũ.
 * Bảng lấy công từ bảng công đã chốt thì cột công / giờ để trống (sửa ở NSU06). Nhập xong máy chủ tính lại cả bảng như nút Tính lại.
 */
export function nhapBangLuong(api: UiKitApi, run: Run, listPath: string): ImportKind {
  const fromTs = !!run.timesheetId;
  const cong = fromTs ? ' Bảng này lấy công từ bảng công đã chốt — để trống, sửa ở Bảng công (NSU06).' : '';
  return {
    id: `nhan-su-bang-luong-${run.id}`, title: 'Đầu vào bảng lương', keyField: 'employeeCode', listPath, invalidate: ['nhan-su'], modes: false,
    desc: 'Công, làm thêm, giờ đêm, năng suất / hoa hồng, ăn ca, phụ cấp khác, tạm ứng thêm, thu hồi, trừ khác của từng nhân viên trong bảng.',
    dich: `Bảng lương kỳ ${thangVn(run.period)} · chi nhánh ${run.branchCode}`,
    ghiChuNhap: 'Chỉ sửa nhân viên đã có trong bảng (không thêm người). Ô trống giữ số đang có; ghi 0 để xoá khoản. Lương, phụ cấp đóng BH lấy từ hợp đồng; BH, thuế, thực lĩnh máy tự tính lại cả bảng.',
    fields: [
      { key: 'employeeCode', header: 'Mã nhân viên', required: true, aliases: ['ma nv', 'ma nhan vien', 'msnv'] },
      { key: 'employeeName', header: 'Họ tên', aliases: ['ho ten', 'ten nhan vien'], note: 'Chỉ để đọc cho dễ — không ghi.' },
      { key: 'paidDays', header: 'Công hưởng lương', aliases: ['cong', 'ngay cong', 'so cong'], note: `Số ngày, không quá công chuẩn + ngày lễ.${cong}` },
      { key: 'unpaidDays', header: 'Nghỉ không lương', aliases: ['nghi kl', 'nghi khong luong'], note: `Số ngày.${cong}` },
      { key: 'otWeekday', header: 'Làm thêm ngày thường', aliases: ['lt thuong', 'tang ca thuong'], note: `Số giờ.${cong}` },
      { key: 'otWeekend', header: 'Làm thêm ngày nghỉ tuần', aliases: ['lt nghi tuan', 'tang ca chu nhat'], note: `Số giờ.${cong}` },
      { key: 'otHoliday', header: 'Làm thêm ngày lễ', aliases: ['lt le', 'tang ca le'], note: `Số giờ.${cong}` },
      { key: 'nightHours', header: 'Giờ đêm', aliases: ['gio lam dem'], note: `Giờ làm ban đêm, kể cả giờ làm thêm ban đêm.${cong}` },
      { key: 'otNightHours', header: 'Làm thêm ban đêm', aliases: ['lt dem', 'tang ca dem'], note: `Phần giờ làm thêm rơi vào ban đêm.${cong}` },
      ...QUICK_ITEMS.map((q) => ({ key: q.code, header: q.label, aliases: [q.code.toLowerCase().replace(/_/g, ' ')], note: 'Số tiền (đồng). 0 = bỏ khoản.' })),
      { key: 'advance', header: 'Tạm ứng thêm', aliases: ['tam ung'], note: 'Tạm ứng ngoài phiếu tạm ứng lương đã chi (phiếu đã chi tự trừ, không ghi lại ở đây).' },
      { key: 'recovery', header: 'Thu hồi bồi thường', aliases: ['thu hoi'], note: 'Theo quyết định đã ký; không quá trần mỗi tháng.' },
      { key: 'otherDeductions', header: 'Trừ khác', aliases: ['khau tru khac', 'tru khac'], note: 'Khoản trừ có văn bản đồng ý của người lao động.' },
    ],
    async mau() {
      const d = await api.get<Run>(`${M}/bang-luong/${run.id}`);
      return (d.lines ?? []).filter((l) => l.inputs && !l.masked).map((l) => {
        const x = l.inputs!;
        const c = (n: number) => (fromTs ? '' : so(n));
        return [l.employeeCode, l.employeeName, c(x.paidDays), c(x.unpaidDays), c(x.otWeekday), c(x.otWeekend), c(x.otHoliday), c(x.nightHours), c(x.otNightHours),
          ...QUICK_ITEMS.map((q) => tienVn(x.items.find((i) => i.code === q.code)?.amount)), tienVn(x.advance), tienVn(x.recovery), tienVn(x.otherDeductions)];
      });
    },
    run: (rows, { dryRun }) => api.post<ImportResult>(`${M}/bang-luong/${run.id}/nhap`, { dryRun, rows: dongGui(rows.map(({ employeeName: _n, ...r }) => r)) }),
  };
}
