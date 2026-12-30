/**
 * Form hồ sơ nhân viên NSU02 (PHASE-044 B1): thêm / sửa hồ sơ, người phụ thuộc; ngừng dùng thay cho xoá.
 * Thêm mới: mã chưa có ở Danh mục nhân viên DM04 thì màn thêm vào DM04 trước (PUT /api/v1/dimensions/employee/:code bằng phiên người dùng,
 * cần quyền catalog:write) rồi lưu hồ sơ — module không tự ghi được danh mục của Core.
 * Hồ sơ là gốc của DM04: lưu / ngừng dùng / dùng lại hồ sơ thì màn đẩy họ tên và trạng thái dùng sang DM04 (syncDm04), giữ nguyên
 * ghi chú, mã cấp cha, thông tin thêm của dòng DM04 (PUT ghi đè cả dòng nên phải gửi lại các ô đó). Không có quyền danh mục → hồ sơ vẫn lưu,
 * thông báo ghi rõ DM04 chưa cập nhật.
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): form hồ sơ nhân viên (đóng góp)
// [2026-12-09 11:50 AM khanhtd] PHASE-044 — B2 (S044-4): ô đoàn viên, cá nhân cư trú cho bảng lương (đóng góp)
// [2026-12-11 05:15 PM khanhtd] PHASE-044 — B4: nhóm chi phí, bộ phận, nhóm lương bảo mật, mã đối tượng của nhân viên (đóng góp)
// [2026-12-16 09:15 PM khanhtd] PHASE-044 — đồng bộ DM04: hồ sơ là gốc, lưu / ngừng dùng đẩy tên + trạng thái sang Danh mục nhân viên (đóng góp)
// [2026-12-17 08:40 AM khanhtd] PHASE-044 — dấu ? Vùng lương tối thiểu: giải thích vùng, cách chọn, nơi lấy mức (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
// [2026-12-21 09:04 AM khanhtd] PHASE-044 — SC-UI-4: bảng người phụ thuộc dùng BangDong của ui-kit (BIZCITY-EXTENSION §3i) thay bảng HTML tự viết (đóng góp)
import { BangDong, ErrorBox, Field, Modal, errorText, useApi, useCan, useKhoaQuyen, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { dm04Body, type Dm04Row } from '../dm04';
// [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, nơi làm việc, email đăng nhập; lưu thì cấp tài khoản + gán vai qua lệnh của lõi (đóng góp)
import { checkScope } from '../../api/domain/chuc-vu';
import { capTaiKhoan, khoaTaiKhoan, loadUnits } from '../tai-khoan';
import { NhanVienQuyen, quyenBanDau } from './NhanVienQuyen';
import { TaiKhoanPos, useWpStatus, type WpAskResult } from './TaiKhoanPos'; // [2026-12-24 02:25 PM khanhtd] PHASE-044 — B12 §9.4b: tài khoản POS (WordPress) từ hồ sơ (đóng góp)
import { COST_GROUP, DEP_REG, EMP_KIND, EMP_STATUS, GIAI_THICH_VUNG, M, P, REGION, fieldErrors, focusFirst, type CostGroup, type DanhMuc, type Dependent, type DependentRegStatus, type EmpKind, type EmpStatus, type Employee, type Finding, type WageZone, type Position } from '../lib';

/** Giải thích dấu ? cạnh nhãn từng ô (mỗi ý một dòng). Chỉ ghi điều máy chủ / tài liệu NSU02 thật sự làm. */
const dong = (...s: string[]) => s.join('\n');
/** Dấu ? của ô "Nơi làm việc (danh mục vùng)" (NT-NS-002). */
const GT_VUNG_DM = [
  'Nơi làm việc theo danh mục vùng lương doanh nghiệp tự khai ở Cài đặt nhân sự – lương (NSU09), ví dụ "Nội thành Hà Nội".',
  'Chọn mục thì vùng lương tối thiểu của hồ sơ lấy theo mục, không chọn tay được; kế toán sửa vùng của mục thì hồ sơ đổi theo.',
  'Chọn "— Chọn vùng trực tiếp —" để tự chọn vùng I–IV như trước.',
].join('\n');

const GT = {
  code: dong(
    'Mã nhận diện nhân viên trên mọi màn nhân sự – lương và trên sổ (chiều nhân viên).',
    'Chỉ chữ, số, dấu chấm, gạch; không dấu cách; tối đa 32 ký tự. Không trùng hồ sơ khác.',
    'Mã phải có ở Danh mục nhân viên (DM04): người có quyền danh mục lưu thì máy tự thêm vào DM04; không có quyền thì nhờ người có quyền thêm trước.',
    'Lập rồi không đổi được.',
  ),
  fullName: dong(
    'Họ tên đầy đủ, có dấu.',
    'Lưu xong, tên tự cập nhật sang Danh mục nhân viên (DM04): ô chọn nhân viên ở phiếu thu / chi, chứng từ, báo cáo thấy tên mới.',
    'Tên in trên bảng lương, phiếu lương, lệnh chi.',
  ),
  branchCode: dong(
    'Chi nhánh / cửa hàng nhân viên đang làm việc.',
    'Quyết định nhân viên vào bảng công, bảng lương, sổ phép của chi nhánh nào; người dùng chỉ lưu được hồ sơ của chi nhánh mình được giao.',
    'Đổi chi nhánh thì bảng công, bảng lương lập hoặc tính lại sau đó lấy theo chi nhánh mới.',
  ),
  hireDate: dong(
    'Ngày bắt đầu làm việc tại đơn vị.',
    'Máy dùng để: tính thâm niên phép năm (đủ 5 năm cộng 1 ngày); phép năm đầu chỉ cộng từ tháng vào làm; tính thời gian làm việc cho trợ cấp thôi việc (NSU12).',
    'Bảng công, bảng lương không tính ngày trước ngày vào làm.',
  ),
  status: dong(
    'Ghi nhận tình trạng làm việc trên hồ sơ để theo dõi.',
    'Máy không dùng ô này để tính lương: người vào bảng lương xét theo hợp đồng đã duyệt trong kỳ (NSU03); thử việc hay chính thức xét theo loại hợp đồng.',
    'Nhân viên nghỉ: lập hồ sơ nghỉ việc (NSU12); đóng hồ sơ thì hồ sơ này tự chuyển ngừng dùng.',
  ),
  idNumber: dong(
    'Số căn cước công dân, đủ 12 chữ số; sai dạng thì không lưu được, để trống thì màn nhắc.',
    'Không trùng với hồ sơ nhân viên khác.',
    'Cần khi tính lương, khai bảo hiểm.',
  ),
  personalTaxCode: dong(
    'Mã số thuế cá nhân, 10 hoặc 12 chữ số; sai dạng thì không lưu được, để trống thì màn nhắc.',
    'Không trùng với hồ sơ nhân viên khác.',
    'Cần khi khấu trừ, quyết toán thuế TNCN (NSU11).',
  ),
  socialInsuranceNo: dong(
    'Số sổ / mã số BHXH của nhân viên. Không bắt buộc, máy không kiểm dạng.',
    'In ở danh sách báo tăng, giảm, điều chỉnh D02-LT khi nộp BH theo đơn vị BHXH (NSU17).',
  ),
  // [2026-12-21 10:30 AM khanhtd] PHASE-044 — G04 / G18: ngày sinh, chức danh (đóng góp)
  birthDate: dong(
    'Ngày sinh của nhân viên. Không bắt buộc.',
    'In ở cột (2) mẫu D02-LT khi báo tăng, giảm, điều chỉnh BHXH (NSU17); trống thì ô trên mẫu để trống, điền tay.',
  ),
  jobTitle: dong(
    'Chức vụ, chức danh nghề, nghề nghiệp, nơi làm việc — ghi như trên hợp đồng.',
    'Không bắt buộc. In ở cột (3) mẫu D02-LT (NSU17). Không ảnh hưởng tính lương.',
  ),
  bankAccount: dong(
    'Lệnh chi lương chuyển khoản (NSU16) lấy số tài khoản và ngân hàng ở hồ sơ này.',
    'Thêm hồ sơ: số nhập vào dùng ngay. Hồ sơ đã có: sửa số thành yêu cầu đổi ở NSU14, hồ sơ giữ số cũ tới khi người có quyền duyệt (người gửi không tự duyệt).',
    'Duyệt xong, chi chuyển khoản vào số mới bị chặn số ngày cài ở NSU09 (trống = 3 ngày).',
  ),
  bankName: dong(
    'Ngân hàng của số tài khoản nhận lương; in kèm số tài khoản trên lệnh chi (NSU16).',
    'Hồ sơ đã có: đổi ngân hàng cũng thành yêu cầu đổi ở NSU14 như số tài khoản.',
  ),
  note: 'Ghi chú nội bộ của hồ sơ, chỉ xem ở đây; không in lên bảng lương, không sang ghi chú ở DM04.',
  kind: dong(
    'Nhân viên có HĐLĐ (mặc định): lập hợp đồng ở NSU03, vào bảng công, bảng lương, bảo hiểm, phép năm, đợt thưởng.',
    'Cộng tác viên / thuê ngoài: không lập HĐLĐ, không bảo hiểm, không phép năm; trả tiền qua bảng chi cộng tác viên (NSU19), khấu trừ thuế 10% từ ngưỡng vãng lai của thư viện tham số (5.000.000 đ/lần từ 01/07/2026) (20% nếu không cư trú).',
    'Hồ sơ đã có hợp đồng (chưa huỷ) không đổi sang cộng tác viên được.',
  ),
  unionMember: dong(
    'Tích khi nhân viên là đoàn viên công đoàn.',
    'Bảng lương trừ đoàn phí theo % và trần nhập ở chính sách khi lập bảng lương (NSU04).',
    'Đoàn phí ghi sổ theo lý do trừ đoàn phí khai ở NSU09, nộp cùng KPCĐ (NSU05).',
  ),
  taxResident: dong(
    'Tích (mặc định) = cá nhân cư trú: thuế TNCN theo biểu lũy tiến 5 bậc, có giảm trừ bản thân, người phụ thuộc, BH bắt buộc (HĐLĐ từ 3 tháng).',
    'Bỏ tích với người không cư trú: thuế 20% trên thu nhập chịu thuế cả tháng, không giảm trừ gia cảnh, không trừ BH; không uỷ quyền quyết toán được.',
    'Ô này quyết định cách tính thuế ở bảng lương, đợt thưởng và tờ khai 05/KK (NSU11).',
  ),
  costGroup: dong(
    'Chọn theo công việc: trực tiếp sản xuất, quản lý phân xưởng, bán hàng, quản lý doanh nghiệp.',
    'Khi ghi sổ bảng lương, chi phí lương của người này vào tài khoản chi phí theo nhóm — khoá chi phí lương theo nhóm ở Quy tắc hạch toán (ACC41).',
    'Chưa rõ nhóm thì hỏi kế toán trưởng.',
  ),
  orgUnitCode: dong(
    'Mã bộ phận / phòng ban, ghi kèm dòng của nhân viên trên chứng từ bảng lương để xem chi phí theo bộ phận.',
    'Không bắt buộc; để trống thì dòng sổ không có bộ phận.',
  ),
  partnerCode: dong(
    'Mã của chính nhân viên ở danh mục đối tượng (công nợ).',
    'Cần khi bảng lương có thu hồi bồi thường hoặc khoản trừ khác: dòng Có của khoản đó (vd tài khoản 1388) ghi theo đối tượng này.',
    'Không có các khoản đó thì để trống. Hồ sơ chưa kiểm mã khi lưu — nhập đúng mã đang dùng ở danh mục.',
  ),
  annualLeaveBase: dong(
    'Điều 113 BLLĐ: 12 ngày bình thường; 14 nặng nhọc, độc hại, chưa thành niên, khuyết tật; 16 đặc biệt nặng nhọc.',
    'Thâm niên (đủ 5 năm +1 ngày) máy tự cộng từ ngày vào làm.',
    'Sổ phép năm (NSU08): mỗi tháng chốt công đủ điều kiện cộng 1/12 số này.',
  ),
  confidential: dong(
    'Tích thì bảng lương, phiếu in che số của người này với ai không có quyền xem lương bảo mật (chỉ thấy tên).',
    'Mặc định chỉ chủ đơn vị có quyền; cấp thêm ở màn phân quyền.',
    'Không đổi cách tính lương, chỉ đổi người được xem số.',
  ),
};

type Row = Dependent & { key: number };
let seq = 0;
const blankDep = (): Row => ({ key: ++seq, fullName: '', relation: '', idNumber: '', taxCode: '', fromMonth: '', toMonth: '', regStatus: 'none', regSubmittedOn: '', birthDate: '' });

export function NhanVienForm({ employee, preset, dm, onClose, onSaved, notice }: {
  employee: Employee | null; preset?: { code: string; fullName: string }; dm: DanhMuc | undefined; onClose: () => void; onSaved: (e: Employee, msg: string) => void;
  /** Kết quả lần lưu / thao tác vừa xong (trang danh sách giữ), hiện trên đầu cửa sổ. */ notice?: string | null;
}) {
  const api = useApi();
  const { t } = useT();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const isNew = !employee;
  const editable = isNew ? can(P.nvLap) : can(P.nvSua) && employee.isActive;
  const [v, setV] = useState({
    code: employee?.code ?? preset?.code ?? '', fullName: employee?.fullName ?? preset?.fullName ?? '', branchCode: employee?.branchCode ?? dm?.branches[0]?.code ?? '',
    hireDate: employee?.hireDate ?? dm?.today ?? '', wageRegion: employee?.wageRegion ?? 1, wageZoneCode: employee?.wageZoneCode ?? '', status: (employee?.status ?? 'probation') as EmpStatus,
    idNumber: employee?.idNumber ?? '', personalTaxCode: employee?.personalTaxCode ?? '', socialInsuranceNo: employee?.socialInsuranceNo ?? '',
    bankAccount: employee?.bankAccount ?? '', bankName: employee?.bankName ?? '', note: employee?.note ?? '',
    unionMember: employee?.unionMember ?? false, taxResident: employee?.taxResident ?? true, kind: (employee?.kind ?? 'staff') as EmpKind,
    costGroup: (employee?.costGroup ?? 'admin') as CostGroup, orgUnitCode: employee?.orgUnitCode ?? '', confidential: employee?.confidential ?? false,
    partnerCode: employee?.partnerCode ?? '', annualLeaveBase: (employee?.annualLeaveBase ?? 12) as 12 | 14 | 16,
    birthDate: employee?.birthDate ?? '', jobTitle: employee?.jobTitle ?? '',
  });
  const [deps, setDeps] = useState<Row[]>((employee?.dependents ?? []).map((d) => ({ ...d, key: ++seq })));
  const [quyen, setQuyen] = useState(() => quyenBanDau(employee));
  const [confirmPw, setConfirmPw] = useState('');
  const [tamPw, setTamPw] = useState<{ pw: string; email: string; done: () => void } | null>(null);
  const canGrant = can('users:write');
  const wp = useWpStatus(employee?.id ?? null);
  const cd = useQuery({ queryKey: ['nhan-su', 'cai-dat'], retry: false, queryFn: () => api.get<Record<string, { value: unknown }>>(`${M}/cai-dat`) });
  const wpMode = (wp.data?.source ?? cd.data?.accountSource?.value) === 'wordpress';
  const positions = useQuery({ queryKey: ['nhan-su', 'chuc-vu'], retry: false, queryFn: () => api.get<{ items: Position[] }>(`${M}/chuc-vu`) });
  const units = useQuery({ queryKey: ['nhan-su', 'don-vi-co-cau'], retry: false, queryFn: () => loadUnits(api) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<Finding[]>([]);
  // Danh mục nhân viên DM04: biết trước mã đã có chưa (báo trước khi bấm Lưu), và dòng hiện có để đồng bộ không mất ô khác.
  // [2026-12-17 12:28 PM khanhtd] PHASE-044 — G14 / NT-NS-002: chọn nơi làm việc ở danh mục vùng lương → vùng I–IV theo mục (đóng góp)
  const zones = useQuery({ queryKey: ['nhan-su', 'vung-luong'], retry: false, queryFn: () => api.get<{ items: WageZone[] }>(`${M}/vung-luong`) });
  const zoneList = (zones.data?.items ?? []).filter((z) => z.isActive || z.code === v.wageZoneCode);
  const pickedZone = zoneList.find((z) => z.code === v.wageZoneCode) ?? null;
  const dm04 = useQuery({ queryKey: ['nhan-su', 'dm04'], retry: false, queryFn: () => api.get<Dm04Row[]>('/api/v1/dimensions/employee') });
  const inDm04 = dm04.data?.find((d) => d.code === v.code.trim());

  /** Đẩy tên + trạng thái dùng của hồ sơ sang DM04. Trả câu nối vào thông báo ('' khi đã khớp). Không ném lỗi: hồ sơ đã lưu rồi. */
  async function syncDm04(code: string, name: string, isActive: boolean): Promise<string> {
    const cur = dm04.data?.find((d) => d.code === code);
    const body = dm04Body(cur, name, isActive);
    if (!body) return '';
    if (!can('catalog:write')) return ' · Danh mục nhân viên (DM04) chưa cập nhật theo hồ sơ — cần người có quyền danh mục';
    try {
      await api.put(`/api/v1/dimensions/employee/${encodeURIComponent(code)}`, body);
      await qc.invalidateQueries({ queryKey: ['dimensions', 'employee'] });
      return ' · đã cập nhật Danh mục nhân viên (DM04)';
    } catch (e) { return ` · chưa cập nhật được DM04: ${errorText(e)}`; }
  }

  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));
  const setDep = (key: number, p: Partial<Row>) => setDeps((ds) => ds.map((d) => (d.key === key ? { ...d, ...p } : d)));
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');

  async function save() {
    setBusy(true); setError(null); setErrs({}); setWarnings([]);
    try {
      const code = v.code.trim();
      // [2026-12-18 09:41 AM khanhtd] PHASE-044 — G22 / NT-NS-009: báo trước khi bấm — đã nộp / đã đăng ký thiếu ngày nộp, đã đăng ký thiếu MST và CCCD (đóng góp)
      const regFindings = deps.flatMap((d, i) => {
        const st = d.regStatus ?? 'none';
        const out: Finding[] = [];
        if (st !== 'none' && !d.regSubmittedOn) out.push({ field: `dependents[${i}].regSubmittedOn`, code: 'NS_NPT_REG_DATE', title: `Người phụ thuộc dòng ${i + 1}: nhập ngày nộp hồ sơ`, level: 'block' });
        if (st === 'registered' && !d.taxCode?.trim() && !d.idNumber?.trim()) out.push({ field: `dependents[${i}].taxCode`, code: 'NS_NPT_REG_ID', title: `Người phụ thuộc dòng ${i + 1}: đã đăng ký thì nhập MST hoặc CCCD / giấy khai sinh`, level: 'block' });
        return out;
      });
      // [2026-12-18 12:23 PM khanhtd] PHASE-044 — G21 / NT-NS-011: báo trước khi bấm — hồ sơ đã có hợp đồng không đổi sang cộng tác viên (đóng góp)
      if (v.kind === 'contractor' && employee && employee.kind !== 'contractor' && (employee.contracts ?? []).some((c) => c.status !== 'cancelled')) {
        regFindings.push({ field: 'kind', code: 'NS_CTV_HAS_CONTRACT', title: 'Hồ sơ đã có hợp đồng lao động — không đổi sang cộng tác viên; lập hồ sơ cộng tác viên riêng nếu cần', level: 'block' });
      }
      // Chức vụ / nơi làm việc: kiểm trước khi lưu hồ sơ (đúng cấp, đúng số đơn vị) để không lưu hồ sơ rồi mới báo sai.
      const pos = (positions.data?.items ?? []).find((p) => p.id === quyen.positionId) ?? null;
      if (pos || quyen.scopeCodes.length) {
        regFindings.push(...checkScope(pos && { ...pos }, quyen.scopeCodes, (units.data ?? []).map((u) => ({ code: u.code, levelLabel: u.levelLabel, isActive: u.isActive })), employee?.scopeCodes ?? []));
      }
      if (quyen.loginEmail && !/^[^@\s]{1,64}@[^@\s]+\.[^@\s]+$/.test(quyen.loginEmail)) regFindings.push({ field: 'loginEmail', code: 'NS_TK_EMAIL_BAD', title: 'Email đăng nhập không đúng dạng', level: 'block' });
      if (regFindings.length) throw Object.assign(new Error('Người phụ thuộc chưa đủ thông tin đăng ký thuế — xem các ô được đánh dấu'), { details: { findings: regFindings } });
      if (isNew && !inDm04) {
        if (!can('catalog:write')) throw Object.assign(new Error(`Mã ${code} chưa có ở Danh mục nhân viên (DM04) — nhờ người có quyền danh mục thêm mã trước`),
          { details: { findings: [{ field: 'code', code: 'NS_NV_DM04_MISSING', title: 'Mã chưa có ở Danh mục nhân viên (DM04)', level: 'block' }] } });
        await api.put(`/api/v1/dimensions/employee/${encodeURIComponent(code)}`, { name: v.fullName.trim() });
        await qc.invalidateQueries({ queryKey: ['dimensions', 'employee'] });
      }
      if (!isNew && !dm04.data) await dm04.refetch();
      const r = await api.post<{ employee: Employee; warnings: Finding[] }>(`${M}/nhan-vien`, {
        ...(employee ? { id: employee.id, version: employee.version } : {}), ...v, code,
        orgUnitCode: v.orgUnitCode.trim() || null, partnerCode: v.partnerCode.trim() || null,
        dependents: deps.map(({ key: _k, ...d }) => ({ ...d, toMonth: d.toMonth || null, regStatus: d.regStatus ?? 'none', regSubmittedOn: d.regSubmittedOn || null, birthDate: d.birthDate || null })),
      });
      const sync = isNew && !inDm04 ? '' : await syncDm04(code, r.employee.fullName, r.employee.isActive);
      const tk = await luuQuyen(r.employee);
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      setWarnings(r.warnings);
      const done = () => onSaved(tk.emp, (isNew ? `Đã thêm hồ sơ ${r.employee.code}` : `Đã lưu hồ sơ ${r.employee.code}`) + sync + tk.msg);
      if (tk.pw) setTamPw({ pw: tk.pw, email: tk.emp.loginEmail ?? '', done }); else done();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  /**
   * Sau khi hồ sơ đã lưu: ghi chức vụ / nơi làm việc / email (khi đổi), rồi — người có quyền phân quyền — tạo tài khoản, gán vai qua lệnh của lõi.
   * Không ném lỗi: hồ sơ đã lưu rồi; phần chưa xong nối vào thông báo, hồ sơ ở trạng thái Chờ cấp để làm tiếp.
   */
  async function luuQuyen(saved: Employee): Promise<{ emp: Employee; msg: string; pw: string | null }> {
    let emp = saved;
    const want = { positionId: quyen.positionId || null, scopeCodes: quyen.positionId ? quyen.scopeCodes : [], loginEmail: quyen.loginEmail.trim().toLowerCase() || null };
    const same = want.positionId === (emp.positionId ?? null) && want.loginEmail === (emp.loginEmail ?? null)
      && [...want.scopeCodes].sort().join(',') === [...(emp.scopeCodes ?? [])].sort().join(',');
    try {
      if (!same) emp = (await api.post<{ employee: Employee }>(`${M}/nhan-vien/${emp.id}/quyen`, { id: emp.id, version: emp.version, ...want })).employee;
    } catch (e) { return { emp, msg: ` · chưa lưu chức vụ / tài khoản: ${errorText(e)}`, pw: null }; }
    // Đơn vị tạo tài khoản ở WordPress (POS): không tạo tài khoản mật khẩu riêng của open-ketoan (Q044-14, chốt 24/12) — gửi yêu cầu cho cầu nối.
    if (wpMode) {
      const need = !!emp.loginEmail && !!emp.positionId && (emp.scopeCodes ?? []).length > 0 && (!same || ['none', 'failed', undefined].includes(emp.wpAccountState));
      if (!need) return { emp, msg: '', pw: null };
      if (!canGrant) return { emp, msg: ` · ${t('nhan-su:tkwp.wait_grant')}`, pw: null };
      try {
        const r = await api.post<WpAskResult>(`${M}/nhan-vien/${emp.id}/tai-khoan-wp`, { id: emp.id, version: emp.version, kind: 'tao' });
        return { emp: r.employee, msg: ` · ${t('nhan-su:tkwp.sent_sync', { code: emp.code })}`, pw: r.temporaryPassword };
      } catch (e) { return { emp, msg: ` · ${t('nhan-su:tkwp.send_fail', { error: errorText(e) })}`, pw: null }; }
    }
    if (emp.accountState !== 'pending') return { emp, msg: '', pw: null };
    if (!canGrant) return { emp, msg: ' · tài khoản chờ người có quyền phân quyền cấp', pw: null };
    try {
      const pos = (positions.data?.items ?? []).find((p) => p.id === emp.positionId) ?? null;
      const k = await capTaiKhoan(api, emp, pos, units.data ?? [], confirmPw, `Chức vụ ${emp.positionName ?? '—'} theo hồ sơ ${emp.code} (NSU02)`);
      return { emp: k.employee, msg: `${k.created ? ` · đã tạo tài khoản ${k.employee.loginEmail}` : ''}${k.assigned ? ` · đã gán vai tại ${k.assigned} nơi` : ''}${k.revoked ? ` · thu hồi ${k.revoked} lần gán cũ` : ''}`, pw: k.temporaryPassword };
    } catch (e) { return { emp, msg: ` · chưa cấp xong tài khoản (làm tiếp bằng cách lưu lại): ${errorText(e)}`, pw: null }; }
  }
  // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc / ngừng dùng → người có quyền phân quyền thu hồi mọi vai, khoá người dùng (đóng góp)
  async function lockAccount() {
    if (!employee) return;
    if (!window.confirm(t('nhan-su:nvq.lock_confirm', { code: employee.code }))) return;
    setBusy(true); setError(null);
    try {
      // [2026-12-24 05:30 PM khanhtd] PHASE-044 — B12 §9.4b: chế độ WordPress — khoá luôn tài khoản POS qua cầu nối; hồ sơ không có người dùng open-ketoan thì chờ cầu nối báo xong (đóng góp)
      let cur = employee;
      if (wpMode && cur.wpSub && cur.wpAccountState !== 'locked') {
        cur = (await api.post<WpAskResult>(`${M}/nhan-vien/${cur.id}/tai-khoan-wp`, { id: cur.id, version: cur.version, kind: 'khoa' })).employee;
        if (!cur.userId) { await qc.invalidateQueries({ queryKey: ['nhan-su'] }); onSaved(cur, t('nhan-su:tkwp.lock_sent_leave', { code: cur.code })); return; }
      }
      const k = await khoaTaiKhoan(api, cur, confirmPw, `Nghỉ việc / ngừng dùng hồ sơ ${cur.code} (NSU02)`);
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onSaved(k.employee, t(k.locked ? 'nhan-su:nvq.lock_ok' : 'nhan-su:nvq.lock_ok_revoked', { n: k.revoked, code: employee.code }));
    } catch (e) { setError(t('nhan-su:nvq.lock_fail', { error: errorText(e) })); } finally { setBusy(false); }
  }
  async function toggleActive() {
    if (!employee) return;
    const next = !employee.isActive;
    if (!window.confirm(next ? `Dùng lại hồ sơ ${employee.code}?` : `Ngừng dùng hồ sơ ${employee.code}? Hồ sơ không bị xoá, vẫn xem được.`)) return;
    setBusy(true); setError(null);
    try {
      const e = await api.post<Employee>(`${M}/nhan-vien/${employee.id}/ngung`, { version: employee.version, active: next });
      const sync = await syncDm04(e.code, e.fullName, e.isActive);
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onSaved(e, (next ? `Đã dùng lại ${e.code}` : `Đã ngừng dùng ${e.code}`) + sync);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  const input = (k: 'fullName' | 'idNumber' | 'personalTaxCode' | 'socialInsuranceNo' | 'bankAccount' | 'bankName' | 'note' | 'orgUnitCode' | 'partnerCode' | 'jobTitle', title: string) => (
    <input className={`input${bad(k)}`} name={k} value={v[k] ?? ''} disabled={!editable} onChange={(e) => set(k, e.target.value)} title={title} />
  );
  /** Ô bảng người phụ thuộc: câu lỗi xuống dòng trong ô, không làm giãn cột. */
  const oDep = { maxWidth: 200, whiteSpace: 'normal' } as const;
  return (
    <Modal wide title={isNew ? 'Thêm hồ sơ nhân viên' : `Hồ sơ ${employee.code} — ${employee.fullName}${employee.isActive ? '' : ' (ngừng dùng)'}`} onClose={onClose} footer={<>
      {editable && <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu hồ sơ và danh sách người phụ thuộc">Lưu</button>}
      {!isNew && <button type="button" className="btn" disabled={(busy) || !!khoa(P.nvSua)} onClick={toggleActive}
        title={khoa(P.nvSua) ?? "Hồ sơ không xoá được (đã dùng ở hợp đồng, bảng lương) — ngừng dùng thay cho xoá"}>{employee.isActive ? 'Ngừng dùng' : 'Dùng lại'}</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        {notice && !error && <div className="alert alert-ok" role="status">{notice}</div>}
        {warnings.length > 0 && <div className="alert alert-warn" role="status">{warnings.map((w) => <div key={w.code + w.field}>{w.title}</div>)}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="code"><Field label="Mã nhân viên (bắt buộc)" hint={`${isNew ? (inDm04 ? `Đã có ở DM04: ${inDm04.name}${inDm04.isActive ? '' : ' (ngừng dùng)'}` : v.code.trim() ? 'Chưa có ở DM04 — sẽ thêm khi lưu' : 'Trùng mã ở Danh mục nhân viên DM04') : 'Không đổi được sau khi lập · tên và trạng thái dùng tự cập nhật sang DM04 khi lưu'}\n${GT.code}`}>
            <input className={`input${bad('code')}`} name="code" value={v.code} disabled={!isNew || !editable} onChange={(e) => set('code', e.target.value)} title="Mã nhân viên — dùng làm chiều nhân viên trên sổ" />
          </Field>{msg('code')}</div>
          <div data-field="fullName"><Field label="Họ và tên (bắt buộc)" hint={GT.fullName}>{input('fullName', 'Họ và tên')}</Field>{msg('fullName')}</div>
          <div data-field="branchCode"><Field label="Chi nhánh làm việc (bắt buộc)" hint={GT.branchCode}>
            <select className={`input${bad('branchCode')}`} name="branchCode" value={v.branchCode} disabled={!editable} onChange={(e) => set('branchCode', e.target.value)} title="Chi nhánh làm việc">
              <option value="">— Chọn chi nhánh —</option>
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field>{msg('branchCode')}</div>
          <div data-field="hireDate"><Field label="Ngày vào làm (bắt buộc)" hint={GT.hireDate}>
            <input className={`input${bad('hireDate')}`} type="date" name="hireDate" value={v.hireDate} disabled={!editable} onChange={(e) => set('hireDate', e.target.value)} title="Ngày vào làm" />
          </Field>{msg('hireDate')}</div>
          {zoneList.length > 0 && <div data-field="wageZoneCode"><Field label="Nơi làm việc (danh mục vùng)" hint={GT_VUNG_DM}>
            <select className={`input${bad('wageZoneCode')}`} name="wageZoneCode" value={v.wageZoneCode} disabled={!editable} title="Chọn ở danh mục vùng lương (NSU09); trống = chọn vùng trực tiếp"
              onChange={(e) => { const z = zoneList.find((x) => x.code === e.target.value); setV((s) => ({ ...s, wageZoneCode: e.target.value, ...(z ? { wageRegion: z.legalRegion } : {}) })); }}>
              <option value="">— Chọn vùng trực tiếp —</option>
              {zoneList.map((z) => <option key={z.id} value={z.code}>{z.code} · {z.name} (vùng {REGION[z.legalRegion - 1]}){z.isActive ? '' : ' — ngừng dùng'}</option>)}
            </select>
          </Field>{msg('wageZoneCode')}</div>}
          <div data-field="wageRegion"><Field label="Vùng lương tối thiểu" hint={GIAI_THICH_VUNG}>
            <select className={`input${bad('wageRegion')}`} name="wageRegion" value={pickedZone ? pickedZone.legalRegion : v.wageRegion} disabled={!editable || !!pickedZone} onChange={(e) => set('wageRegion', Number(e.target.value))} title={pickedZone ? 'Theo mục danh mục vùng đã chọn' : GIAI_THICH_VUNG}>
              {REGION.map((r, i) => <option key={r} value={i + 1}>Vùng {r}</option>)}
            </select>
          </Field>{msg('wageRegion')}</div>
          <div><Field label="Tình trạng" hint={GT.status}>
            <select className="input" name="status" value={v.status} disabled={!editable} onChange={(e) => set('status', e.target.value as EmpStatus)} title="Tình trạng làm việc">
              {(Object.keys(EMP_STATUS) as EmpStatus[]).map((s) => <option key={s} value={s}>{EMP_STATUS[s]}</option>)}
            </select>
          </Field></div>
          <div data-field="idNumber"><Field label="Số CCCD" hint={GT.idNumber}>{input('idNumber', 'Số căn cước công dân')}</Field>{msg('idNumber')}</div>
          <div data-field="personalTaxCode"><Field label="MST cá nhân" hint={GT.personalTaxCode}>{input('personalTaxCode', 'Mã số thuế cá nhân')}</Field>{msg('personalTaxCode')}</div>
          <div><Field label="Số sổ BHXH" hint={GT.socialInsuranceNo}>{input('socialInsuranceNo', 'Số sổ bảo hiểm xã hội')}</Field></div>
          <div data-field="birthDate"><Field label="Ngày sinh" hint={GT.birthDate}>
            <input className={`input${bad('birthDate')}`} type="date" name="birthDate" value={v.birthDate} max={dm?.today} disabled={!editable} onChange={(e) => set('birthDate', e.target.value)} title="Ngày sinh" />
          </Field>{msg('birthDate')}</div>
          <div data-field="jobTitle"><Field label="Chức danh" hint={GT.jobTitle}>{input('jobTitle', 'Chức vụ, chức danh nghề, nơi làm việc')}</Field>{msg('jobTitle')}</div>
          {/* [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: hồ sơ đã có — đổi số tài khoản thành yêu cầu chờ người khác duyệt (đóng góp) */}
          <div data-field="bankAccount"><Field label="Số tài khoản nhận lương" hint={isNew ? GT.bankAccount : `Sửa số = gửi yêu cầu, người khác duyệt mới đổi${employee?.bankChangedOn ? ` · đổi gần nhất ${employee.bankChangedOn}` : ''}\n${GT.bankAccount}`}>{input('bankAccount', 'Số tài khoản ngân hàng')}</Field>{msg('bankAccount')}</div>
          <div><Field label="Ngân hàng" hint={GT.bankName}>{input('bankName', 'Tên ngân hàng')}</Field></div>
          <div><Field label="Ghi chú" hint={GT.note}>{input('note', 'Ghi chú')}</Field></div>
          {/* [2026-12-18 12:11 PM khanhtd] PHASE-044 — G21 / NT-NS-011: loại hồ sơ (đóng góp) */}
          <div data-field="kind"><Field label="Loại hồ sơ" hint={GT.kind}>
            <select className={`input${errs.kind ? ' o-loi' : ''}`} value={v.kind} disabled={!editable} onChange={(e) => set('kind', e.target.value as EmpKind)} title="Loại hồ sơ">
              {(Object.keys(EMP_KIND) as EmpKind[]).map((k) => <option key={k} value={k}>{EMP_KIND[k]}</option>)}
            </select>
          </Field>{msg('kind')}</div>
          <div><Field label="Công đoàn" hint={GT.unionMember}>
            <label><input type="checkbox" checked={v.unionMember} disabled={!editable} onChange={(e) => set('unionMember', e.target.checked)} /> Là đoàn viên công đoàn</label>
          </Field></div>
          <div><Field label="Cư trú (thuế TNCN)" hint={GT.taxResident}>
            <label><input type="checkbox" checked={v.taxResident} disabled={!editable} onChange={(e) => set('taxResident', e.target.checked)} /> Cá nhân cư trú</label>
          </Field></div>
          <div data-field="costGroup"><Field label="Nhóm chi phí lương" hint={GT.costGroup}>
            <select className="input" value={v.costGroup} disabled={!editable} onChange={(e) => set('costGroup', e.target.value as CostGroup)} title="Nhóm chi phí lương">
              {(Object.keys(COST_GROUP) as CostGroup[]).map((g) => <option key={g} value={g}>{COST_GROUP[g]}</option>)}
            </select>
          </Field>{msg('costGroup')}</div>
          <div data-field="orgUnitCode"><Field label="Bộ phận" hint={GT.orgUnitCode}>{input('orgUnitCode', 'Mã bộ phận')}</Field>{msg('orgUnitCode')}</div>
          <div data-field="partnerCode"><Field label="Mã đối tượng (công nợ)" hint={GT.partnerCode}>{input('partnerCode', 'Mã đối tượng của nhân viên')}</Field>{msg('partnerCode')}</div>
          <div data-field="annualLeaveBase"><Field label="Phép năm cơ bản" hint={GT.annualLeaveBase}>
            <select className="input" value={v.annualLeaveBase} disabled={!editable} onChange={(e) => set('annualLeaveBase', Number(e.target.value) as 12 | 14 | 16)} title="Số ngày phép năm cơ bản">
              <option value={12}>12 ngày</option><option value={14}>14 ngày</option><option value={16}>16 ngày</option>
            </select>
          </Field>{msg('annualLeaveBase')}</div>
          <div><Field label="Nhóm lương bảo mật" hint={GT.confidential}>
            <label><input type="checkbox" checked={v.confidential} disabled={!editable} onChange={(e) => set('confidential', e.target.checked)} /> Bảo mật lương</label>
          </Field></div>
        </div>
        <NhanVienQuyen value={quyen} onChange={setQuyen} employee={employee} positions={positions.data?.items ?? []} units={units.data}
          editable={editable} canGrant={canGrant} confirmPassword={confirmPw} onConfirmPassword={setConfirmPw} errs={errs} onLock={lockAccount} busy={busy} wpMode={wpMode} />
        {employee && <TaiKhoanPos employee={employee} busy={busy} onBusy={setBusy} onError={setError}
          onDone={(r, m) => { const done = () => onSaved(r.employee, m); if (r.temporaryPassword) setTamPw({ pw: r.temporaryPassword, email: r.employee.loginEmail ?? '', done }); else done(); }} />}
        <div data-field="dependents" style={{ minWidth: 0 }}>
          <b title="Người phụ thuộc được giảm trừ gia cảnh khi tính thuế TNCN">Người phụ thuộc</b>
          <div style={{ overflowX: 'auto' }}><div style={{ width: 'max-content', minWidth: '100%' }}><BangDong<(typeof deps)[number]> rows={deps} rowKey={(d) => String(d.key)} rongToiThieu={1200} cot={[
            { key: 'stt', ten: '#', rong: 36, o: (_d, i) => <span className="muted">{i + 1}</span> },
            { key: 'fullName', ten: 'Họ tên', o: (d, i) => <div data-field={`dependents[${i}].fullName`} style={oDep}><input className={`input${bad(`dependents[${i}].fullName`)}`} value={d.fullName} disabled={!editable} onChange={(e) => setDep(d.key, { fullName: e.target.value })} title="Họ tên người phụ thuộc" />{msg(`dependents[${i}].fullName`)}</div> },
            { key: 'relation', ten: 'Quan hệ', o: (d, i) => <div data-field={`dependents[${i}].relation`} style={oDep}><input className={`input${bad(`dependents[${i}].relation`)}`} value={d.relation} disabled={!editable} onChange={(e) => setDep(d.key, { relation: e.target.value })} placeholder="Con, vợ / chồng…" title="Quan hệ" />{msg(`dependents[${i}].relation`)}</div> },
            { key: 'birthDate', ten: 'Ngày sinh', title: 'In ở phụ lục 05-3/BK-QTT-TNCN; không bắt buộc', o: (d, i) => <div data-field={`dependents[${i}].birthDate`} style={oDep}><input className={`input${bad(`dependents[${i}].birthDate`)}`} type="date" value={d.birthDate ?? ''} max={dm?.today} disabled={!editable} onChange={(e) => setDep(d.key, { birthDate: e.target.value })} title="Ngày sinh người phụ thuộc" />{msg(`dependents[${i}].birthDate`)}</div> },
            { key: 'idNumber', ten: 'CCCD / giấy khai sinh', o: (d) => <input className="input" value={d.idNumber ?? ''} disabled={!editable} onChange={(e) => setDep(d.key, { idNumber: e.target.value })} title="Số CCCD / giấy khai sinh" /> },
            { key: 'taxCode', ten: 'MST', o: (d, i) => <div data-field={`dependents[${i}].taxCode`} style={oDep}><input className={`input${bad(`dependents[${i}].taxCode`)}`} value={d.taxCode ?? ''} disabled={!editable} onChange={(e) => setDep(d.key, { taxCode: e.target.value })} title="MST người phụ thuộc" />{msg(`dependents[${i}].taxCode`)}</div> },
            { key: 'fromMonth', ten: 'Từ tháng', title: 'Tháng bắt đầu giảm trừ', o: (d, i) => <div data-field={`dependents[${i}].fromMonth`} style={oDep}><input className={`input${bad(`dependents[${i}].fromMonth`)}`} type="month" value={d.fromMonth} disabled={!editable} onChange={(e) => setDep(d.key, { fromMonth: e.target.value })} title="Tháng bắt đầu giảm trừ" />{msg(`dependents[${i}].fromMonth`)}</div> },
            { key: 'toMonth', ten: 'Đến tháng', title: 'Trống = còn hiệu lực', o: (d, i) => <div data-field={`dependents[${i}].toMonth`} style={oDep}><input className={`input${bad(`dependents[${i}].toMonth`)}`} type="month" value={d.toMonth ?? ''} disabled={!editable} onChange={(e) => setDep(d.key, { toMonth: e.target.value })} title="Tháng kết thúc (trống = còn hiệu lực)" />{msg(`dependents[${i}].toMonth`)}</div> },
            { key: 'regStatus', ten: 'Đăng ký thuế', title: 'Kế toán đăng ký người phụ thuộc với cơ quan thuế thay nhân viên. Chỉ để theo dõi — không đổi số giảm trừ', o: (d, i) => <div data-field={`dependents[${i}].regStatus`} style={oDep}><select className="input" value={d.regStatus ?? 'none'} disabled={!editable} onChange={(e) => setDep(d.key, { regStatus: e.target.value as DependentRegStatus })} title="Trạng thái đăng ký với cơ quan thuế">
                    {(Object.keys(DEP_REG) as DependentRegStatus[]).map((k) => <option key={k} value={k}>{DEP_REG[k]}</option>)}
                  </select></div> },
            { key: 'regSubmittedOn', ten: 'Ngày nộp', title: 'Ngày nộp hồ sơ đăng ký (bắt buộc khi Đã nộp / Đã đăng ký)', o: (d, i) => <div data-field={`dependents[${i}].regSubmittedOn`} style={oDep}><input className={`input${bad(`dependents[${i}].regSubmittedOn`)}`} type="date" value={d.regSubmittedOn ?? ''} max={dm?.today} disabled={!editable || (d.regStatus ?? 'none') === 'none'}
                  onChange={(e) => setDep(d.key, { regSubmittedOn: e.target.value })} title="Ngày nộp hồ sơ đăng ký" />{msg(`dependents[${i}].regSubmittedOn`)}</div> },
            { key: 'xoa', ten: '', title: 'Bỏ dòng', an: !editable, o: (d) => <button type="button" className="btn btn-xs" title="Bỏ dòng" onClick={() => setDeps((ds) => ds.filter((x) => x.key !== d.key))}>×</button> },
          ]} /></div></div>
          {editable && <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setDeps((ds) => [...ds, blankDep()])} title="Thêm người phụ thuộc">+ Thêm người phụ thuộc</button>}
        </div>
      </div>
      {tamPw && (
        <Modal title={t('nhan-su:tkwp.pw_title')} onClose={() => { const d = tamPw.done; setTamPw(null); d(); }}
          footer={<button type="button" className="btn btn-primary" onClick={() => { const d = tamPw.done; setTamPw(null); d(); }}>Đã chép, đóng</button>}>
          <div className="alert full">Mật khẩu tạm của {tamPw.email} chỉ hiện <b>một lần</b>. Gửi cho nhân viên qua kênh riêng; nhân viên phải đổi mật khẩu khi đăng nhập lần đầu.</div>
          <Field label="Mật khẩu tạm" full>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" readOnly value={tamPw.pw} onFocus={(e) => e.target.select()} />
              <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(tamPw.pw)}>Chép</button>
            </div>
          </Field>
        </Modal>
      )}
    </Modal>
  );
}
