/**
 * NSU18 Báo cáo nhân sự – lương (PHASE-044 G15; bản mô tả nghiệp vụ 4.6 mục 6, 6.6 mục 4). Chỉ xem, không ghi.
 * - Bảng trích bảo hiểm: bảng lương tháng đã ghi sổ — lương đóng, phần người lao động, phần doanh nghiệp, đoàn phí theo nhân viên.
 * - Người phụ thuộc: đang giảm trừ, sắp hết hạn, chưa có MST, MST trùng giữa hai nhân viên (quyền xem thuế TNCN).
 * - G22 / NT-NS-009: trạng thái đăng ký NPT với cơ quan thuế, lọc cần đăng ký; thẻ Chưa có MST (nhân viên đang làm chưa có MST cá nhân).
 * - G24 / NT-NS-010: thẻ Chi phí nhân sự — chi phí nhân sự / doanh thu thuần theo chi nhánh × tháng (doanh thu đọc từ sổ).
 * - G22 / NT-NS-009: thẻ Mẫu 20-ĐKT-TH — người phụ thuộc Chưa đăng ký theo cột tờ khai 20-ĐKT-TH (TT 90/2026), mục 3.1 / 3.2, xuất Excel.
 * - G15 / NT-NS-016: thẻ Quỹ lương (chi nhánh × bộ phận × nhóm chi phí, cố định / biến động) và Biến động lương (theo người, so tháng trước).
 */
// [2026-12-22 09:55 AM khanhtd] PHASE-044 — G22 / NT-NS-009: thẻ Mẫu 20-ĐKT-TH (đóng góp)
// [2026-12-18 10:50 PM khanhtd] PHASE-044 — G15 / NT-NS-016: thẻ Quỹ lương, Biến động lương (đóng góp)
// [2026-12-18 09:59 AM khanhtd] PHASE-044 — G24 / NT-NS-010: thẻ Chi phí nhân sự / doanh thu (đóng góp)
// [2026-12-18 09:41 AM khanhtd] PHASE-044 — G22 / NT-NS-009: cột Đăng ký thuế, lọc cần đăng ký, thẻ Chưa có MST (đóng góp)
// [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: màn báo cáo — bảng trích bảo hiểm, danh sách người phụ thuộc (đóng góp)
import { useState, type ReactNode } from 'react';
import { DataGrid, ErrorBox, PageHeader, TheDanhSach, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useNutBang, useQuery, useT, type GridColumn } from '@ketoan/ui-kit';
import { COST_GROUP, DEP_REG, M, P, money, type CostGroup, type DanhMuc, type DependentRegStatus } from '../lib';

type Tab = 'trich-bh' | 'npt' | 'chua-mst' | 'mau-20' | 'chi-phi' | 'quy-luong' | 'bien-dong';
type FundRow = { branchCode: string; orgUnit: string | null; costGroup: CostGroup; employees: number; fixed: number; variable: number; gross: number; employerIns: number; cost: number };
type FundReport = { period: string; rows: FundRow[]; totals: Omit<FundRow, 'branchCode' | 'orgUnit' | 'costGroup'> };
type VarState = 'new' | 'gone' | 'flag' | 'ok';
type VarRow = {
  employeeId: string; employeeCode: string; employeeName: string; branchCodes: string[]; masked: boolean;
  current?: number; previous?: number; diff?: number; pct?: number | null; state?: VarState;
};
type VarReport = { period: string; previousPeriod: string; threshold: number; rows: VarRow[]; totals: { people: number; flag: number; new: number; gone: number; masked: number } };
const VAR_STATE: Record<VarState, string> = { flag: 'Vượt ngưỡng', ok: '', new: 'Mới có thu nhập', gone: 'Không còn thu nhập' };
type CostRow = {
  branchCode: string; employees: number; gross: number; employerIns: number; staffCost: number;
  revenue: number | null; deductions: number | null; netRevenue: number | null; ratio: number | null;
};
type CostReport = {
  period: string; revenueAccounts: string[]; deductionAccounts: string[]; invalidAccounts: string[]; rows: CostRow[];
  totals: { employees: number; gross: number; employerIns: number; staffCost: number; netRevenue: number | null; ratio: number | null };
};

type InsLine = {
  runId: string; branchCode: string; employeeId: string; employeeCode: string; employeeName: string; socialInsuranceNo: string | null; masked: boolean;
  insSalary?: number; contributes?: boolean;
  employee?: { bhxh: number; bhyt: number; bhtn: number; total: number };
  employer?: { bhxh: number; bhyt: number; bhtn: number; kpcd: number; total: number };
  unionFee?: number;
};
type InsReport = {
  period: string; lines: InsLine[];
  totals: {
    people: number; contributing: number; insSalary: number; unionFee: number; all: number;
    employee: { bhxh: number; bhyt: number; bhtn: number; total: number };
    employer: { bhxh: number; bhyt: number; bhtn: number; kpcd: number; total: number };
  };
};
type DepState = 'active' | 'expiring' | 'ended' | 'upcoming';
type DepRow = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; branchCode: string; employeeActive: boolean;
  name: string; relation: string; taxCode: string | null; fromMonth: string; toMonth: string | null;
  state: DepState; missingTaxCode: boolean; duplicateTaxCode: boolean;
  regStatus: DependentRegStatus; regSubmittedOn: string | null; needsRegistration: boolean; hasIdNumber: boolean;
};
type Reg20Row = {
  id: string; part: '3.1' | '3.2'; employeeCode: string; employeeName: string; branchCode: string; employeeTaxCode: string | null;
  name: string; relation: string; birthDate: string | null; taxCode: string | null; idNumber: string | null; fromMonth: string; toMonth: string | null; missing: string[];
};
const thangNam = (m: string | null) => (m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : '');
const ngayVn = (d: string | null) => (d ? d.split('-').reverse().join('/') : '');
type NoTaxRow = { id: string; code: string; name: string; branchCode: string; hireDate: string; hasIdNumber: boolean };
type DepReport = {
  month: string; within: number; rows: DepRow[];
  totals: { all: number; active: number; expiring: number; ended: number; upcoming: number; missingTaxCode: number; duplicateTaxCode: number; notRegistered: number; submitted: number };
  employeesNoTaxCode: NoTaxRow[];
};

const DEP_STATE: Record<DepState, string> = { active: 'Đang giảm trừ', expiring: 'Sắp hết hạn', ended: 'Đã hết', upcoming: 'Chưa tới tháng' };

export function BaoCaoPage() {
  const api = useApi();
  const can = useCan();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const today = dm.data?.today ?? new Date().toISOString().slice(0, 10);
  const canBh = can(P.blXem);
  const canNpt = can(P.tncnXem);
  const canReg = can(P.tncnLap);
  const { t: tt } = useT();
  const [part, setPart] = useState<'3.1' | '3.2'>('3.1');
  const [tab, setTab] = useState<Tab>(canBh ? 'trich-bh' : 'npt');
  const [period, setPeriod] = useState(() => today.slice(0, 7));
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [within, setWithin] = useState(3);
  const [stateFilter, setStateFilter] = useState<'' | DepState | 'no-tax' | 'dup-tax' | 'need-reg' | 'reg-none' | 'reg-submitted'>('');
  const [branches, setBranches] = useState('');
  const [costPeriod, setCostPeriod] = useState(() => today.slice(0, 7));
  const [fundPeriod, setFundPeriod] = useState(() => today.slice(0, 7));
  const [varPeriod, setVarPeriod] = useState(() => today.slice(0, 7));
  const [threshold, setThreshold] = useState(10);
  const [varFilter, setVarFilter] = useState<'' | VarState | 'changed'>('changed');

  const bh = useQuery({
    queryKey: ['nhan-su', 'bao-cao', 'trich-bh', period, branches], enabled: tab === 'trich-bh' && canBh,
    queryFn: () => api.get<InsReport>(`${M}/bao-cao/trich-bh`, { period, branchCodes: branches || undefined }),
  });
  const npt = useQuery({
    queryKey: ['nhan-su', 'bao-cao', 'npt', month, within, branches], enabled: (tab === 'npt' || tab === 'chua-mst') && canNpt,
    queryFn: () => api.get<DepReport>(`${M}/bao-cao/nguoi-phu-thuoc`, { month, within, branchCodes: branches || undefined }),
  });
  const reg = useQuery({
    queryKey: ['nhan-su', 'bao-cao', 'bang-ke-20', month, branches], enabled: tab === 'mau-20' && canReg,
    queryFn: () => api.get<{ month: string; rows: Reg20Row[] }>(`${M}/bao-cao/bang-ke-20`, { month, branchCodes: branches || undefined }),
  });
  const cost = useQuery({
    queryKey: ['nhan-su', 'bao-cao', 'chi-phi', costPeriod, branches], enabled: tab === 'chi-phi' && canBh,
    queryFn: () => api.get<CostReport>(`${M}/bao-cao/chi-phi-nhan-su`, { period: costPeriod, branchCodes: branches || undefined }),
  });
  const fund = useQuery({
    queryKey: ['nhan-su', 'bao-cao', 'quy-luong', fundPeriod, branches], enabled: tab === 'quy-luong' && canBh,
    queryFn: () => api.get<FundReport>(`${M}/bao-cao/quy-luong`, { period: fundPeriod, branchCodes: branches || undefined }),
  });
  const vr = useQuery({
    queryKey: ['nhan-su', 'bao-cao', 'bien-dong', varPeriod, threshold, branches], enabled: tab === 'bien-dong' && canBh,
    queryFn: () => api.get<VarReport>(`${M}/bao-cao/bien-dong-luong`, { period: varPeriod, threshold, branchCodes: branches || undefined }),
  });
  const err = bh.error ?? npt.error ?? reg.error ?? cost.error ?? fund.error ?? vr.error;
  const nbFund = useNutBang();
  const nbVar = useNutBang();
  const blFund = useBoLoc({ fundPeriod }, (v) => setFundPeriod(v.fundPeriod), { fundPeriod: today.slice(0, 7) });
  const blVar = useBoLoc({ varPeriod, threshold, varFilter }, (v) => { setVarPeriod(v.varPeriod); setThreshold(v.threshold); setVarFilter(v.varFilter); },
    { varPeriod: today.slice(0, 7), threshold: 10, varFilter: 'changed' as const });
  const nbBh = useNutBang();
  const nbNpt = useNutBang();
  const nbMst = useNutBang();
  const nbReg = useNutBang();
  const blReg = useBoLoc({ month, part }, (v) => { setMonth(v.month); setPart(v.part); }, { month: today.slice(0, 7), part: '3.1' as const });
  const nbCost = useNutBang();
  const blCost = useBoLoc({ costPeriod }, (v) => setCostPeriod(v.costPeriod), { costPeriod: today.slice(0, 7) });
  const blBh = useBoLoc({ period }, (v) => setPeriod(v.period), { period: today.slice(0, 7) });
  const blNpt = useBoLoc({ month, within, stateFilter }, (v) => { setMonth(v.month); setWithin(v.within); setStateFilter(v.stateFilter); },
    { month: today.slice(0, 7), within: 3, stateFilter: '' as const });

  const num = (f: (l: InsLine) => number | undefined) => (l: InsLine) => (l.masked ? null : f(l) ?? 0);
  const bhCols: GridColumn<InsLine>[] = [
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 80 },
    { key: 'employeeName', header: 'Họ tên', width: 180, value: (l) => (l.masked ? `${l.employeeName} (bảo mật)` : l.employeeName) },
    { key: 'socialInsuranceNo', header: 'Số sổ BHXH', type: 'code', width: 110, value: (l) => l.socialInsuranceNo ?? '' },
    { key: 'insSalary', header: <span title="Lương làm căn cứ đóng BHXH, BHYT (đã giới hạn trần)">Lương đóng BH</span>, title: 'Lương đóng BH', type: 'money', width: 120, sum: true, value: num((l) => l.insSalary) },
    { key: 'eBhxh', header: 'NLĐ BHXH', type: 'money', width: 100, sum: true, value: num((l) => l.employee?.bhxh) },
    { key: 'eBhyt', header: 'NLĐ BHYT', type: 'money', width: 100, sum: true, value: num((l) => l.employee?.bhyt) },
    { key: 'eBhtn', header: 'NLĐ BHTN', type: 'money', width: 100, sum: true, value: num((l) => l.employee?.bhtn) },
    { key: 'eTotal', header: 'NLĐ cộng', type: 'money', width: 110, sum: true, bold: true, value: num((l) => l.employee?.total) },
    { key: 'dBhxh', header: 'DN BHXH', type: 'money', width: 100, sum: true, value: num((l) => l.employer?.bhxh) },
    { key: 'dBhyt', header: 'DN BHYT', type: 'money', width: 100, sum: true, value: num((l) => l.employer?.bhyt) },
    { key: 'dBhtn', header: 'DN BHTN', type: 'money', width: 100, sum: true, value: num((l) => l.employer?.bhtn) },
    { key: 'dKpcd', header: 'DN KPCĐ', type: 'money', width: 100, sum: true, value: num((l) => l.employer?.kpcd) },
    { key: 'dTotal', header: 'DN cộng', type: 'money', width: 110, sum: true, bold: true, value: num((l) => l.employer?.total) },
    { key: 'unionFee', header: 'Đoàn phí', type: 'money', width: 100, sum: true, value: num((l) => l.unionFee) },
    { key: 'contributes', header: <span title="Tháng này người này có đóng BH không (nghỉ không lương từ số ngày cài đặt trở lên thì không đóng)">Đóng</span>, title: 'Đóng BH', width: 60,
      value: (l) => (l.masked ? '' : l.contributes ? '✓' : 'Không') },
  ];
  const nptCols: GridColumn<DepRow>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 80 },
    { key: 'employeeName', header: 'Nhân viên', width: 170, value: (r) => (r.employeeActive ? r.employeeName : `${r.employeeName} (ngừng dùng)`) },
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'name', header: 'Người phụ thuộc', width: 170 },
    { key: 'relation', header: 'Quan hệ', width: 90 },
    { key: 'taxCode', header: 'MST', type: 'code', width: 110, value: (r) => r.taxCode ?? '' },
    { key: 'fromMonth', header: 'Từ tháng', type: 'code', width: 80 },
    { key: 'toMonth', header: 'Đến tháng', type: 'code', width: 80, value: (r) => r.toMonth ?? '' },
    { key: 'state', header: 'Trạng thái', width: 110, value: (r) => DEP_STATE[r.state] },
    { key: 'regStatus', header: <span title="Đăng ký người phụ thuộc với cơ quan thuế (kế toán làm thay nhân viên). Sửa ở hồ sơ NSU02">Đăng ký thuế</span>, title: 'Đăng ký thuế', width: 110, value: (r) => DEP_REG[r.regStatus] },
    { key: 'regSubmittedOn', header: 'Ngày nộp', type: 'date', width: 95, value: (r) => r.regSubmittedOn ?? '' },
    { key: 'flags', header: 'Cần xử lý', width: 240, value: (r) => [
      r.missingTaxCode && (r.state === 'active' || r.state === 'expiring') ? 'Chưa có MST' : '',
      r.duplicateTaxCode ? 'MST trùng với nhân viên khác' : '',
      r.needsRegistration ? (r.regStatus === 'submitted' ? 'Đã nộp, chờ kết quả' : r.hasIdNumber || r.taxCode ? 'Cần đăng ký' : 'Cần đăng ký — thiếu CCCD / giấy khai sinh') : '',
    ].filter(Boolean).join(' · ') },
  ];
  const pct = (v: number | null) => (v === null ? '' : `${money(v)}%`);
  const costCols: GridColumn<CostRow>[] = [
    { key: 'branchCode', header: 'CN', type: 'code', width: 80 },
    { key: 'employees', header: 'Số người', type: 'number', width: 80, sum: true },
    { key: 'gross', header: 'Tổng thu nhập', type: 'money', width: 130, sum: true },
    { key: 'employerIns', header: 'DN đóng BH, KPCĐ', type: 'money', width: 130, sum: true },
    { key: 'staffCost', header: 'Chi phí nhân sự', type: 'money', width: 140, sum: true },
    { key: 'revenue', header: 'Doanh thu (Có)', type: 'money', width: 140, sum: true },
    { key: 'deductions', header: 'Giảm trừ (Nợ)', type: 'money', width: 120, sum: true },
    { key: 'netRevenue', header: 'Doanh thu thuần', type: 'money', width: 140, sum: true },
    { key: 'ratio', header: 'Chi phí / doanh thu', width: 120, value: (r) => pct(r.ratio) },
  ];
  const fundCols: GridColumn<FundRow>[] = [
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'orgUnit', header: 'Bộ phận', type: 'code', width: 130, value: (r) => r.orgUnit ?? 'Chưa gắn bộ phận' },
    { key: 'costGroup', header: 'Nhóm chi phí', width: 150, value: (r) => COST_GROUP[r.costGroup] ?? r.costGroup },
    { key: 'employees', header: 'Số người', type: 'number', width: 80, sum: true },
    { key: 'fixed', header: <span title="Lương cơ bản + phụ cấp tính đóng BHXH của bảng lương tháng">Lương cố định</span>, title: 'Lương cố định', type: 'money', width: 130, sum: true },
    { key: 'variable', header: <span title="Làm thêm, năng suất, khoản cộng, thưởng, truy lĩnh, quy đổi lương net, quyết toán nghỉ việc, chi cộng tác viên">Lương biến động</span>, title: 'Lương biến động', type: 'money', width: 130, sum: true },
    { key: 'gross', header: 'Tổng thu nhập', type: 'money', width: 130, sum: true, bold: true },
    { key: 'employerIns', header: 'DN đóng BH, KPCĐ', type: 'money', width: 130, sum: true },
    { key: 'cost', header: 'Tổng chi phí', type: 'money', width: 140, sum: true, bold: true },
  ];
  const vnum = (f: (r: VarRow) => number | undefined) => (r: VarRow) => (r.masked ? null : f(r) ?? 0);
  const varCols: GridColumn<VarRow>[] = [
    { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 80 },
    { key: 'employeeName', header: 'Họ tên', width: 180, value: (r) => (r.masked ? `${r.employeeName} (bảo mật)` : r.employeeName) },
    { key: 'branchCodes', header: 'CN', type: 'code', width: 90, value: (r) => r.branchCodes.join(', ') },
    { key: 'previous', header: 'Tháng trước', type: 'money', width: 130, sum: true, value: vnum((r) => r.previous) },
    { key: 'current', header: 'Tháng xem', type: 'money', width: 130, sum: true, value: vnum((r) => r.current) },
    { key: 'diff', header: 'Chênh', type: 'money', width: 120, sum: true, bold: true, value: vnum((r) => r.diff) },
    { key: 'pct', header: '% chênh', width: 90, value: (r) => (r.masked || r.pct == null ? '' : `${money(r.pct)}%`) },
    { key: 'state', header: 'Ghi chú', width: 150, value: (r) => (r.masked || !r.state ? '' : VAR_STATE[r.state]) },
  ];
  const varRows = (vr.data?.rows ?? []).filter((r) => !varFilter || (varFilter === 'changed' ? r.masked || r.state !== 'ok' : r.state === varFilter));
  const mstCols: GridColumn<NoTaxRow>[] = [
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'code', header: 'Mã NV', type: 'code', width: 90 },
    { key: 'name', header: 'Họ tên', width: 200 },
    { key: 'hireDate', header: 'Ngày vào làm', type: 'date', width: 105 },
    { key: 'hasIdNumber', header: <span title="Đăng ký MST thay nhân viên cần số CCCD">CCCD</span>, title: 'CCCD', width: 160, value: (r) => (r.hasIdNumber ? 'Có' : 'Chưa có — bổ sung ở NSU02') },
  ];
  const depRows = (npt.data?.rows ?? []).filter((r) => {
    if (!stateFilter) return true;
    if (stateFilter === 'no-tax') return r.missingTaxCode && (r.state === 'active' || r.state === 'expiring');
    if (stateFilter === 'dup-tax') return r.duplicateTaxCode;
    if (stateFilter === 'need-reg') return r.needsRegistration;
    if (stateFilter === 'reg-none') return r.needsRegistration && r.regStatus === 'none';
    if (stateFilter === 'reg-submitted') return r.needsRegistration && r.regStatus === 'submitted';
    return r.state === stateFilter;
  });
  const regAll = reg.data?.rows ?? [];
  const regRows = regAll.filter((r) => r.part === part).map((r, k) => ({ ...r, stt: k + 1 }));
  type RegCol = [string, ((r: Reg20Row & { stt: number }) => string | number) | null];
  const trong = null;
  const giua: RegCol[] = part === '3.1'
    ? [['c_birth', (r) => ngayVn(r.birthDate)], ['c_nation', trong], ['c_id', (r) => r.idNumber ?? '']]
    : [['c_birth', (r) => ngayVn(r.birthDate)], ['c_tax', (r) => r.taxCode ?? ''], ['c_nation', trong], ['c_id', (r) => r.idNumber ?? '']]; // [2026-12-24 05:30 PM khanhtd] PHASE-044 — F12 (kế toán chốt 24/12): mục 3.2 ghi đủ ngày sinh, số định danh (đóng góp)
  const regSpec: RegCol[] = [
    ['c_stt', (r) => r.stt], ['c_name', (r) => r.name], ...giua,
    ['c_passport', trong], ['c_passport_date', trong], ['c_passport_place', trong], ['c_address', trong], ['c_living', trong],
    ['c_relation', (r) => r.relation], ['c_payee', (r) => r.employeeName], ['c_payee_tax', (r) => r.employeeTaxCode ?? ''],
    ['c_incapacity', trong], ['c_disabled', trong], ['c_ratio', trong], ['c_income', trong],
    ['c_from', (r) => thangNam(r.fromMonth)], ['c_to', (r) => thangNam(r.toMonth)],
  ];
  const regCols: GridColumn<Reg20Row & { stt: number }>[] = [
    ...regSpec.map(([k, f], i): GridColumn<Reg20Row & { stt: number }> => ({
      key: k, header: `(${i + 1}) ${tt(`nhan-su:reg20.${k}`)}`, width: k === 'c_stt' ? 60 : 150, value: f ?? (() => ''),
    })),
    { key: 'employeeCode', header: tt('nhan-su:reg20.c_code'), type: 'code', width: 80 },
    { key: 'branchCode', header: tt('nhan-su:reg20.c_branch'), type: 'code', width: 70 },
    { key: 'missing', header: tt('nhan-su:reg20.c_missing'), width: 220, value: (r) => r.missing.join(' · ') },
  ];
  const t = bh.data?.totals;
  const nt = npt.data?.totals;
  const tabs: [Tab, ReactNode][] = [];
  if (canBh) tabs.push(['trich-bh', <span title="Lương đóng, phần người lao động, phần doanh nghiệp theo nhân viên">Bảng trích bảo hiểm</span>]);
  if (canNpt) tabs.push(['npt', <span title="Đang giảm trừ, sắp hết hạn, chưa có MST, cần đăng ký">Người phụ thuộc</span>]);
  if (canBh) tabs.push(['chi-phi', <span title="Chi phí nhân sự so với doanh thu thuần theo chi nhánh của tháng">Chi phí nhân sự</span>]);
  if (canBh) tabs.push(['quy-luong', <span title="Quỹ lương theo chi nhánh × bộ phận × nhóm chi phí: cố định, biến động, phần doanh nghiệp đóng">Quỹ lương</span>]);
  if (canBh) tabs.push(['bien-dong', <span title="Tổng thu nhập từng người so với tháng trước, đánh dấu khi chênh vượt ngưỡng">Biến động lương</span>]);
  if (canReg) tabs.push(['mau-20', <span title={tt('nhan-su:reg20.tab_title')}>{tt('nhan-su:reg20.tab')}</span>]);
  if (canNpt) tabs.push(['chua-mst', <span title="Nhân viên đang làm chưa có MST cá nhân — cần đăng ký MST thay nhân viên">Chưa có MST</span>]);
  return (
    <div>
      <PageHeader title="Báo cáo nhân sự – lương" code="NSU18"
        subtitle="Chỉ xem. Bảng trích bảo hiểm lấy bảng lương tháng đã ghi sổ (số đúng như lúc ghi sổ, không tính lại). Người phụ thuộc lấy từ hồ sơ nhân viên (NSU02)." />
      <ErrorBox error={err ? errorText(err) : null} />
      <div className="card">
        <TheDanhSach<Tab> chon={tab} onChon={setTab} ds={tabs} />
        {tab === 'trich-bh' && canBh && <>
          <ThanhDanhSach lamMoi={() => void bh.refetch()} bang={nbBh}
            chiNhanh={{ value: branches, onChange: setBranches }}
            boLoc={blBh.boLoc(
              <label>Kỳ <input className="input" type="month" value={blBh.nhap.period} onChange={(e) => blBh.dat('period', e.target.value)} title="Kỳ lương YYYY-MM" style={{ width: 140 }} /></label>,
            )} />
          <DataGrid<InsLine> gon exportRef={nbBh.xuat} columnsRef={nbBh.cot} rows={bh.data?.lines ?? []} columns={bhCols} rowKey={(l) => `${l.runId}-${l.employeeId}`}
            storageKey="nhan-su-bao-cao-trich-bh" exportName={`trich-bao-hiem-${period}`} emptyText="Không có bảng lương tháng đã ghi sổ trong kỳ." />
          {t && <div className="muted" style={{ padding: '6px 10px' }}>
            {t.people} người, {t.contributing} người đóng BH · Người lao động {money(t.employee.total)} đ · Doanh nghiệp {money(t.employer.total)} đ · Đoàn phí {money(t.unionFee)} đ
            {' '}· Tổng trích <b>{money(t.all)} đ</b>
            {(bh.data?.lines ?? []).some((l) => l.masked) && ' · Dòng nhóm lương bảo mật không hiện số, tổng vẫn gồm các dòng đó.'}
          </div>}
          <div className="muted" style={{ padding: '6px 10px' }}>Đối chiếu: cộng NLĐ + DN theo từng quỹ khớp số phát sinh Có các tài khoản bảo hiểm của kỳ từ bảng lương; số phải nộp theo đơn vị BHXH xem ở NSU17.</div>
        </>}
        {tab === 'npt' && canNpt && <>
          <ThanhDanhSach lamMoi={() => void npt.refetch()} bang={nbNpt}
            chiNhanh={{ value: branches, onChange: setBranches }}
            boLoc={blNpt.boLoc(<>
              <label>Tháng <input className="input" type="month" value={blNpt.nhap.month} onChange={(e) => blNpt.dat('month', e.target.value)} title="Tháng xem trạng thái giảm trừ" style={{ width: 140 }} /></label>
              <label>Sắp hết hạn trong <input className="input" type="number" min={0} max={24} value={blNpt.nhap.within} onChange={(e) => blNpt.dat('within', Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
                title="Người phụ thuộc có tháng kết thúc trong số tháng này (tính cả tháng đang xem) là Sắp hết hạn; 0 = không nhắc" style={{ width: 70 }} /> tháng</label>
              <label>Hiện <select className="input" value={blNpt.nhap.stateFilter} onChange={(e) => blNpt.dat('stateFilter', e.target.value as typeof stateFilter)} title="Lọc theo trạng thái" style={{ width: 170 }}>
                <option value="">Tất cả</option>
                <option value="active">Đang giảm trừ</option>
                <option value="expiring">Sắp hết hạn</option>
                <option value="ended">Đã hết</option>
                <option value="upcoming">Chưa tới tháng</option>
                <option value="no-tax">Chưa có MST</option>
                <option value="dup-tax">MST trùng</option>
                <option value="need-reg">Cần đăng ký thuế</option>
                <option value="reg-none">Chưa đăng ký</option>
                <option value="reg-submitted">Đã nộp, chờ kết quả</option>
              </select></label>
            </>)} />
          <DataGrid<DepRow> gon exportRef={nbNpt.xuat} columnsRef={nbNpt.cot} rows={depRows} columns={nptCols} rowKey={(r) => r.id}
            storageKey="nhan-su-bao-cao-npt" exportName={`nguoi-phu-thuoc-${month}`} emptyText="Không có người phụ thuộc." />
          {nt && <div className="muted" style={{ padding: '6px 10px' }}>
            {nt.active} đang giảm trừ · {nt.expiring} sắp hết hạn · {nt.ended} đã hết · {nt.upcoming} chưa tới tháng · {nt.missingTaxCode} chưa có MST · {nt.duplicateTaxCode} MST trùng
            {' '}· {nt.notRegistered} chưa đăng ký thuế · {nt.submitted} đã nộp chờ kết quả.
            {' '}Sửa người phụ thuộc ở hồ sơ nhân viên (NSU02) hoặc nhập Excel.
          </div>}
        </>}
        {tab === 'mau-20' && canReg && <>
          <ThanhDanhSach lamMoi={() => void reg.refetch()} bang={nbReg}
            chiNhanh={{ value: branches, onChange: setBranches }}
            boLoc={blReg.boLoc(<>
              <label>{tt('nhan-su:reg20.month')} <input className="input" type="month" value={blReg.nhap.month} onChange={(e) => blReg.dat('month', e.target.value)} title={tt('nhan-su:reg20.month_title')} style={{ width: 140 }} /></label>
              <label>{tt('nhan-su:reg20.part')} <select className="input" value={blReg.nhap.part} onChange={(e) => blReg.dat('part', e.target.value as '3.1' | '3.2')} style={{ width: 260 }}>
                <option value="3.1">{tt('nhan-su:reg20.part_31')}</option>
                <option value="3.2">{tt('nhan-su:reg20.part_32')}</option>
              </select></label>
            </>)} />
          <DataGrid<Reg20Row & { stt: number }> gon exportRef={nbReg.xuat} columnsRef={nbReg.cot} rows={regRows} columns={regCols} rowKey={(r) => r.id}
            storageKey={`nhan-su-bao-cao-mau-20-${part}`} exportName={`20-DKT-TH-muc-${part}-${month}`} emptyText={tt('nhan-su:reg20.empty')} />
          <div className="muted" style={{ padding: '6px 10px' }}>
            {tt('nhan-su:reg20.count', { n: regAll.filter((r) => r.part === '3.1').length, m: regAll.filter((r) => r.part === '3.2').length, k: regAll.filter((r) => r.missing.length).length })}
            {' '}{tt(part === '3.1' ? 'nhan-su:reg20.note_31' : 'nhan-su:reg20.note_32')} {tt('nhan-su:reg20.note_after')}
          </div>
        </>}
        {tab === 'chua-mst' && canNpt && <>
          <ThanhDanhSach lamMoi={() => void npt.refetch()} bang={nbMst} chiNhanh={{ value: branches, onChange: setBranches }} />
          <DataGrid<NoTaxRow> gon exportRef={nbMst.xuat} columnsRef={nbMst.cot} rows={npt.data?.employeesNoTaxCode ?? []} columns={mstCols} rowKey={(r) => r.id}
            storageKey="nhan-su-bao-cao-chua-mst" exportName="nhan-vien-chua-mst" emptyText="Mọi nhân viên đang làm đều đã có MST cá nhân." />
          <div className="muted" style={{ padding: '6px 10px' }}>
            Nhân viên đang làm chưa có MST cá nhân. Đăng ký thay nhân viên rồi nhập MST ở hồ sơ (NSU02) hoặc nhập Excel. Xuất file theo mẫu cổng thuế chưa có — dùng Xuất Excel.
          </div>
        </>}
        {tab === 'quy-luong' && canBh && <>
          <ThanhDanhSach lamMoi={() => void fund.refetch()} bang={nbFund}
            chiNhanh={{ value: branches, onChange: setBranches }}
            boLoc={blFund.boLoc(
              <label>Tháng <input className="input" type="month" value={blFund.nhap.fundPeriod} onChange={(e) => blFund.dat('fundPeriod', e.target.value)} title="Tháng báo cáo YYYY-MM" style={{ width: 140 }} /></label>,
            )} />
          <DataGrid<FundRow> gon exportRef={nbFund.xuat} columnsRef={nbFund.cot} rows={fund.data?.rows ?? []} columns={fundCols} rowKey={(r) => `${r.branchCode}|${r.orgUnit ?? ''}|${r.costGroup}`}
            storageKey="nhan-su-bao-cao-quy-luong" exportName={`quy-luong-${fundPeriod}`} emptyText="Tháng này chưa có bảng đã ghi sổ." />
          {fund.data && <div className="muted" style={{ padding: '6px 10px' }}>
            {fund.data.totals.employees} người · cố định {money(fund.data.totals.fixed)} đ · biến động {money(fund.data.totals.variable)} đ · tổng thu nhập {money(fund.data.totals.gross)} đ
            {' '}· tổng chi phí <b>{money(fund.data.totals.cost)} đ</b> (khớp chi phí nhân sự ở thẻ Chi phí nhân sự cùng tháng). Gồm cả nhóm lương bảo mật.
          </div>}
          <div className="muted" style={{ padding: '6px 10px' }}>
            Lấy mọi bảng đã ghi sổ / đã chi của tháng (bảng lương, đợt thưởng, quyết toán nghỉ việc, chi cộng tác viên), số đúng như lúc ghi sổ. Chi nhánh là chi nhánh của bảng; bộ phận và nhóm chi phí lấy từ hồ sơ nhân viên (NSU02).
          </div>
        </>}
        {tab === 'bien-dong' && canBh && <>
          <ThanhDanhSach lamMoi={() => void vr.refetch()} bang={nbVar}
            chiNhanh={{ value: branches, onChange: setBranches }}
            boLoc={blVar.boLoc(<>
              <label>Tháng <input className="input" type="month" value={blVar.nhap.varPeriod} onChange={(e) => blVar.dat('varPeriod', e.target.value)} title="Tháng xem, so với tháng liền trước" style={{ width: 140 }} /></label>
              <label>Ngưỡng <input className="input" type="number" min={1} max={100} value={blVar.nhap.threshold} onChange={(e) => blVar.dat('threshold', Math.max(1, Math.min(100, Number(e.target.value) || 10)))}
                title="Đánh dấu khi chênh so với tháng trước từ số % này trở lên (tăng hoặc giảm)" style={{ width: 70 }} /> %</label>
              <label>Hiện <select className="input" value={blVar.nhap.varFilter} onChange={(e) => blVar.dat('varFilter', e.target.value as typeof varFilter)} title="Lọc theo ghi chú" style={{ width: 170 }}>
                <option value="changed">Cần xem</option>
                <option value="">Tất cả</option>
                <option value="flag">Vượt ngưỡng</option>
                <option value="new">Mới có thu nhập</option>
                <option value="gone">Không còn thu nhập</option>
              </select></label>
            </>)} />
          <DataGrid<VarRow> gon exportRef={nbVar.xuat} columnsRef={nbVar.cot} rows={varRows} columns={varCols} rowKey={(r) => r.employeeId}
            storageKey="nhan-su-bao-cao-bien-dong" exportName={`bien-dong-luong-${varPeriod}`} emptyText="Không có người nào cần xem." />
          {vr.data && <div className="muted" style={{ padding: '6px 10px' }}>
            So {vr.data.period} với {vr.data.previousPeriod}: {vr.data.totals.people} người · {vr.data.totals.flag} vượt ngưỡng {vr.data.threshold}% · {vr.data.totals.new} mới có thu nhập · {vr.data.totals.gone} không còn thu nhập
            {vr.data.totals.masked > 0 && ` · ${vr.data.totals.masked} người nhóm lương bảo mật không hiện số`}.
            {' '}Tổng thu nhập cộng mọi bảng đã ghi sổ / đã chi của tháng trong các chi nhánh đang xem.
          </div>}
        </>}
        {tab === 'chi-phi' && canBh && <>
          <ThanhDanhSach lamMoi={() => void cost.refetch()} bang={nbCost}
            chiNhanh={{ value: branches, onChange: setBranches }}
            boLoc={blCost.boLoc(
              <label>Tháng <input className="input" type="month" value={blCost.nhap.costPeriod} onChange={(e) => blCost.dat('costPeriod', e.target.value)} title="Tháng báo cáo YYYY-MM" style={{ width: 140 }} /></label>,
            )} />
          <DataGrid<CostRow> gon exportRef={nbCost.xuat} columnsRef={nbCost.cot} rows={cost.data?.rows ?? []} columns={costCols} rowKey={(r) => r.branchCode}
            storageKey="nhan-su-bao-cao-chi-phi" exportName={`chi-phi-nhan-su-${costPeriod}`} emptyText="Tháng này chưa có bảng lương đã ghi sổ và chưa có doanh thu." />
          {cost.data && <div className="muted" style={{ padding: '6px 10px' }}>
            Cả kỳ: chi phí nhân sự <b>{money(cost.data.totals.staffCost)} đ</b>
            {cost.data.totals.netRevenue === null
              ? ' · Chưa khai tài khoản doanh thu ở Cài đặt nhân sự – lương (NSU09) nên chưa tính doanh thu và tỉ lệ.'
              : <> · doanh thu thuần {money(cost.data.totals.netRevenue)} đ · tỉ lệ <b>{pct(cost.data.totals.ratio) || '—'}</b> (tài khoản doanh thu {cost.data.revenueAccounts.join(', ')}{cost.data.deductionAccounts.length ? `, giảm trừ ${cost.data.deductionAccounts.join(', ')}` : ''})</>}
            {cost.data.invalidAccounts.length > 0 && ` · Bỏ qua mã tài khoản không hợp lệ ở cài đặt: ${cost.data.invalidAccounts.join(', ')}.`}
          </div>}
          <div className="muted" style={{ padding: '6px 10px' }}>
            Chi phí nhân sự = tổng thu nhập + phần doanh nghiệp đóng của bảng lương, đợt thưởng, quyết toán nghỉ việc đã ghi sổ trong tháng. Doanh thu thuần đọc từ sổ: phát sinh Có tài khoản doanh thu − phát sinh Nợ tài khoản giảm trừ; giảm trừ ghi thẳng vào bên Nợ tài khoản doanh thu thì không trừ được.
          </div>
        </>}
      </div>
    </div>
  );
}
