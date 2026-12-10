/**
 * Form Phiếu kế toán (ACC16), xếp như form phiếu kế toán quen thuộc của kế toán.
 *
 *   Thanh nút : Ghi, Ghi và tạo mới, In, Xuất, Xóa, Đóng.
 *   Đầu phiếu : Số chứng từ, Ngày chứng từ, Diễn giải | Lý do, Nhân viên | Tiền tệ + tỷ giá, Tên NV, Chi nhánh.
 *   Lưới trên : các dòng phiếu — Tài khoản, PS Có, PS Nợ (mỗi dòng chỉ nhập một bên), Đối tượng, thuế, hoá đơn,
 *               Tk đối ứng (tóm tắt), Nhân viên, Diễn giải, Bộ phận, Hợp đồng, Khoản mục.
 *   Lưới dưới : tài khoản đối ứng của dòng đang chọn — bên ngược lại, cộng lại phải bằng số tiền của dòng CỘNG tiền
 *               thuế của dòng (phiếu phải cân: Nợ 24218 15tr + thuế V08 1,2tr ⇒ Có 33111 16,2tr), lệch thì không cho ghi.
 *               "Thêm chi tiết phiếu" ở lưới dưới điền sẵn số tiền còn thiếu và thông tin của dòng.
 *
 * Ghi sổ: mỗi tài khoản đối ứng thành một cặp Nợ / Có với tài khoản của dòng (dòng ghi Nợ → đối ứng ghi Có và ngược lại).
 * Các cặp nhớ `group` + `mainSide` để mở lại phiếu hiện đúng như lúc nhập.
 */
import { NutMenu } from '@/components/NutMenu';
import { cauBaoThieu, kiemChiTietDong, type TaiKhoanChiTiet } from '@ketoan/contracts';
import { useMemo, useState, type ClipboardEvent } from 'react';
import { bangDan, khongDau, soDan } from '@/lib/danExcel';
import { ngay } from '@/lib/nhapExcel';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, Plus, Trash2, X } from 'lucide-react';
import type { VoucherInput, VoucherLine, VoucherTemplateInput } from '@ketoan/contracts';
import { api } from '@/lib/api';
import { ChonThue } from '@/lib/thueGtgt';
import { money, today } from '@/lib/format';
import { BranchPicker, useBranches } from '@/components/filters';
import { AccountPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { VOUCHER_META, type ExistingVoucher } from './VoucherForm';
import { VOUCHER_SCREEN, VOUCHER_TEMPLATES, signRolesOf, type PrintSheet } from './VoucherPrint';
import { PrintButton } from '@/components/print';
import { SignaturePanel, useSignatures } from './Signatures';
import { parseAmount, showAmount } from './CashVoucherForm';
import { C, L, VoucherModal, readOnlyReason, useVoucherSave } from '@/components/voucher/VoucherModal';
import { useDimension } from '@/components/voucher/lookups';
import { LOAI_KE_TOAN } from './loaiPhieu';
import { NgayInput } from '@/components/NgayInput';

interface Account { code: string; name: string; trackPartner: boolean; isDebt?: boolean; normalSide: string; trackCostItem: boolean; trackDepartment: boolean; trackContract: boolean }
interface Dimension { code: string; name: string; isActive: boolean }
interface Reason { code: string; name: string; kind: string; isActive: boolean }

/** Thông tin chung của một dòng (dòng chính hoặc tài khoản đối ứng). */
interface Base {
  key: number; account: string; partner: string; description: string; employee: string; department: string; contract: string; costItem: string;
}
interface Counter extends Base { amount: string }
interface Row extends Base {
  debit: string; credit: string;
  taxCode: string; invoicePartnerTaxCode: string; taxAmount: string; invoiceDate: string; invoiceNo: string; invoiceSerial: string; invoiceForm: string; invoicePartnerName: string;
  case: string; project: string; capitalSource: string; cashflowCode: string;
  counters: Counter[];
}

let seq = 0;
const base = (p: Partial<Base> = {}): Base => ({ key: ++seq, account: '', partner: '', description: '', employee: '', department: '', contract: '', costItem: '', ...p });
const blankRow = (p: Partial<Row> = {}): Row => ({
  ...base(), debit: '', credit: '', taxCode: '', invoicePartnerTaxCode: '', taxAmount: '', invoiceDate: '', invoiceNo: '', invoiceSerial: '', invoiceForm: '', invoicePartnerName: '',
  case: '', project: '', capitalSource: '', cashflowCode: '', counters: [], ...p,
});
/* [2026-11-11 Nguyễn Văn Thủy] DÁN TỪ EXCEL (Ctrl + V) vào lưới chi tiết phiếu (đóng góp) */
type DanTruong = keyof Omit<Row, 'key' | 'counters'>;
/** Cột của lưới trên theo vị trí ô (cột nút và cột Tk đối ứng chỉ đọc không nhận dán). */
const DAN_COT: Record<number, DanTruong> = {
  1: 'account', 3: 'credit', 4: 'debit', 5: 'partner', 6: 'taxCode', 7: 'invoicePartnerTaxCode', 8: 'taxAmount', 9: 'invoiceDate',
  11: 'invoiceNo', 12: 'invoiceSerial', 13: 'invoiceForm', 14: 'invoicePartnerName', 15: 'employee', 16: 'description', 17: 'department', 18: 'contract', 19: 'costItem',
};
const DAN_THU_TU = Object.keys(DAN_COT).map(Number);
/** Tên cột chép kèm từ Excel → trường; 'no' / 'co' / 'tien' / 'doiUng' là cột kiểu "TK Nợ, TK Có, Số tiền". */
const DAN_TEN: [RegExp, DanTruong | 'no' | 'co' | 'tien' | 'doiUng'][] = [
  [/^(tk no|tai khoan no|no)$/, 'no'], [/^(tk co|tai khoan co|co)$/, 'co'], [/^(so tien|thanh tien|tien)$/, 'tien'], [/^(tk doi ung|tai khoan doi ung)$/, 'doiUng'],
  [/^(tai khoan|tk|so hieu tk)$/, 'account'], [/^(ps no|phat sinh no)$/, 'debit'], [/^(ps co|phat sinh co)$/, 'credit'], [/^(doi tuong|ma doi tuong|ma kh|ma ncc)$/, 'partner'],
  [/^(dien giai|noi dung)$/, 'description'], [/^(loai thue|thue suat)$/, 'taxCode'], [/^(tien thue)$/, 'taxAmount'], [/^(ma so thue|mst)$/, 'invoicePartnerTaxCode'],
  [/^(ngay hoa don|ngay hd)$/, 'invoiceDate'], [/^(so hoa don|so hd)$/, 'invoiceNo'], [/^(so seri|ky hieu)$/, 'invoiceSerial'], [/^(mau hoa don|mau so)$/, 'invoiceForm'],
  [/^(nhan vien|ma nhan vien)$/, 'employee'], [/^(bo phan)$/, 'department'], [/^(hop dong)$/, 'contract'], [/^(khoan muc)$/, 'costItem'],
];
const laTk = (v: string) => /^\d{3,}/.test(v.trim());
const soHieu = (v: string) => v.trim().split(/\s|-|–/)[0] ?? '';
/** Giá trị một ô theo trường: tiền → định dạng tiền, ngày dd/mm/yyyy → yyyy-mm-dd, tài khoản "1111 - Tiền mặt" → 1111. */
function giaTriO(f: DanTruong, v: string): string {
  if (f === 'debit' || f === 'credit' || f === 'taxAmount') { const n = soDan(v); return Number.isFinite(n) && n > 0 ? money(n) : ''; }
  if (f === 'invoiceDate') return ngay(v);
  if (f === 'account') return soHieu(v);
  return v;
}
const amountOf = (r: Row) => parseAmount(r.debit) || parseAmount(r.credit);
/** Số tiền tài khoản đối ứng phải cộng đủ: tiền của dòng + tiền thuế của dòng (cặp thuế ghi sổ cùng đối ứng đầu tiên). */
const needOf = (r: Row) => amountOf(r) + parseAmount(r.taxAmount);
const sideOf = (r: Row): 'debit' | 'credit' => (parseAmount(r.debit) ? 'debit' : 'credit');
/** [2026-11-13 Nguyễn Văn Thủy] dòng chưa nhập tiền coi là bên Nợ (điền tài khoản theo loại) (đóng góp) */
const mainSide = (r: Row): 'debit' | 'credit' => (parseAmount(r.credit) && !parseAmount(r.debit) ? 'credit' : 'debit');

/** Dựng lại các dòng chính + đối ứng từ các cặp đã lưu (phiếu cũ không có group: mỗi cặp một dòng chính ghi Nợ). */
function rowsFromLines(lines: VoucherLine[], headPartner = ''): Row[] {
  const groups = new Map<string, VoucherLine[]>();
  lines.forEach((l, i) => { const k = l.group !== undefined ? `g${l.group}` : `i${i}`; groups.set(k, [...(groups.get(k) ?? []), l]); });
  return [...groups.values()].map((ls) => {
    const f = ls[0]!;
    const side = f.mainSide ?? 'debit';
    const total = ls.reduce((s, l) => s + l.amount, 0);
    return blankRow({
      account: side === 'debit' ? f.debitAccount : f.creditAccount,
      debit: side === 'debit' ? money(total) : '', credit: side === 'credit' ? money(total) : '',
      partner: (side === 'debit' ? f.partnerCode : f.creditPartnerCode) || headPartner,
      description: f.description ?? '', employee: f.employee ?? '', department: f.department ?? '', contract: f.contract ?? '', costItem: f.costItem ?? '',
      case: f.case ?? '', project: f.project ?? '', capitalSource: f.capitalSource ?? '', cashflowCode: f.cashflowCode ?? '',
      taxCode: f.taxCode ?? '', taxAmount: f.taxAmount ? money(f.taxAmount) : '', invoiceDate: f.invoiceDate ?? '', invoiceNo: f.invoiceNo ?? '', invoiceSerial: f.invoiceSerial ?? '',
      invoiceForm: f.invoiceForm ?? '', invoicePartnerName: f.invoicePartnerName ?? '', invoicePartnerTaxCode: f.invoicePartnerTaxCode ?? '',
      counters: ls.map((l, j) => ({
        ...base({ account: side === 'debit' ? l.creditAccount : l.debitAccount, partner: (side === 'debit' ? l.creditPartnerCode : l.partnerCode) || headPartner, description: l.description ?? '', employee: l.employee ?? '', department: l.department ?? '', contract: l.contract ?? '', costItem: l.costItem ?? '' }),
        // Đối ứng đầu tiên mang cả tiền thuế của dòng (lúc ghi trừ ra thành cặp thuế riêng).
        amount: money(l.amount + (j === 0 ? l.taxAmount ?? 0 : 0)),
      })),
    });
  });
}

export function ManualVoucherForm({ existing, initial, onClose, onSaved }: {
  existing?: ExistingVoucher;
  initial?: VoucherTemplateInput;
  onClose: () => void;
  onSaved: (docNo: string, docDate: string, addNew: boolean) => void;
}) {
  const qc = useQueryClient();
  const meta = VOUCHER_META.manual;
  const p = existing?.payload ?? initial;
  const pv = p as Partial<VoucherInput> | undefined;
  const cancelled = existing?.status === 'cancelled';
  const dis = cancelled || existing?.canModify === false;

  const { data: branches } = useBranches();
  const { data: accounts = [] } = useQuery({ queryKey: ['accounts', 'posting'], queryFn: () => api.get<Account[]>('/api/v1/accounts', { postingOnly: true }), staleTime: 60_000 });
  const { data: reasons = [] } = useQuery({ queryKey: ['reasons'], queryFn: () => api.get<Reason[]>('/api/v1/posting/reasons'), staleTime: 60_000 });
  const employees = useDimension('employee') as Dimension[];
  const costItems = useDimension('cost_item') as Dimension[];
  const departments = useDimension('department') as Dimension[];
  const contracts = useDimension('contract') as Dimension[];
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.code, a])), [accounts]);
  // [2026-11-15 Nguyễn Văn Thủy] Loại phiếu kế toán (mẫu cố định trong code): chọn loại → điền TK còn trống, ô TK chỉ chọn trong lọc (đóng góp)
  const loaiList = LOAI_KE_TOAN;
  const [loaiCode, setLoaiCode] = useState('');
  const loai = loaiList.find((t) => t.code === loaiCode);
  const defaultOf = (side: 'debit' | 'credit') => (side === 'debit' ? loai?.debit : loai?.credit) ?? '';
  const filterOf = (side: 'debit' | 'credit') => (side === 'debit' ? loai?.debitFilter : loai?.creditFilter);

  const [h, setH] = useState({
    docNo: existing?.docNo ?? '',
    branchCode: p?.branchCode || branches?.find((b) => b.isActive)?.code || '',
    docDate: (existing?.payload.docDate ?? today()) as string,
    reasonCode: pv?.reasonCode ?? '',
    employeeCode: pv?.employeeCode ?? '',
    description: p?.description ?? '',
  });
  const set = (patch: Partial<typeof h>) => setH((x) => ({ ...x, ...patch }));
  const branchCode = h.branchCode || branches?.find((b) => b.isActive)?.code || '';
  const [rows, setRows] = useState<Row[]>(() => rowsFromLines(p?.lines ?? [], p?.partnerCode ?? ''));
  const [activeKey, setActiveKey] = useState<number | null>(rows[0]?.key ?? null);
  const [activeCounter, setActiveCounter] = useState<number | null>(null);
  const signatures = useSignatures(existing && !cancelled ? existing.id : undefined).data;
  const active = rows.find((r) => r.key === activeKey) ?? null;
  const employeeName = employees.find((e) => e.code === h.employeeCode)?.name ?? '';

  const setRow = (key: number, patch: Partial<Row>) => setRows((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const setCounter = (rowKey: number, key: number, patch: Partial<Counter>) =>
    setRows((xs) => xs.map((x) => (x.key === rowKey ? { ...x, counters: x.counters.map((c) => (c.key === key ? { ...c, ...patch } : c)) } : x)));

  /**
   * Dán từ Excel vào lưới trên.
   *  - Cột kiểu sổ cũ "TK Nợ, TK Có, Số tiền, Diễn giải" (có dòng tiêu đề, hoặc không tiêu đề mà dán ở cột Tài khoản và hai cột đầu là số hiệu TK):
   *    mỗi dòng Excel = một dòng chính ghi Nợ + tài khoản đối ứng ghi Có, thêm vào sau các dòng đang có.
   *  - Tiêu đề trùng tên cột của lưới (Tài khoản, PS Nợ, Diễn giải…): ghép theo tên, thêm dòng.
   *  - Còn lại: như Excel — từ ô đang đứng ghi sang phải, xuống dưới, thiếu dòng tự thêm.
   */
  const onDan = (e: ClipboardEvent<HTMLTableSectionElement>) => {
    if (dis) return;
    const bang = bangDan(e.clipboardData.getData('text/plain'));
    const tr = (e.target as HTMLElement).closest('tr[data-dong]');
    const td = (e.target as HTMLElement).closest('td');
    if (!bang || !tr || !td) return;
    e.preventDefault();
    const dau = bang[0]!.map((c) => DAN_TEN.find(([re]) => re.test(khongDau(c)))?.[1]);
    const coTieuDe = dau.filter(Boolean).length >= 2;
    const cot = coTieuDe ? dau : undefined;
    const data = coTieuDe ? bang.slice(1) : bang;
    const kieuSo = cot ? cot.includes('no') && cot.includes('co') : DAN_COT[td.cellIndex] === 'account' && data.every((r) => laTk(r[0] ?? '') && laTk(r[1] ?? '') && Number.isFinite(soDan(r[2] ?? '')));
    const moi = (cells: string[]): Row => {
      const get = (k: string) => { const i = cot ? cot.indexOf(k as never) : kieuSo ? ['no', 'co', 'tien', 'description'].indexOf(k) : -1; return i >= 0 ? cells[i] ?? '' : ''; };
      const r = blankRow({ description: h.description, employee: h.employeeCode });
      for (const [f, i] of (cot ?? []).map((k, i) => [k, i] as const)) if (f && f !== 'no' && f !== 'co' && f !== 'tien' && f !== 'doiUng') (r as unknown as Record<string, string>)[f] = giaTriO(f, cells[i] ?? '');
      const tien = soDan(get('tien'));
      if (kieuSo) {
        const no = soHieu(get('no')), co = soHieu(get('co'));
        Object.assign(r, { account: no, debit: Number.isFinite(tien) && tien > 0 ? money(tien) : '', credit: '' });
        if (!cot) r.description = get('description') || r.description;
        if (co) r.counters = [{ ...base({ account: co, description: r.description, partner: r.partner, employee: r.employee }), amount: r.debit }];
      } else if (get('doiUng')) r.counters = [{ ...base({ account: soHieu(get('doiUng')), description: r.description, partner: r.partner, employee: r.employee }), amount: r.debit || r.credit }];
      return r;
    };
    if (kieuSo || cot) {
      const them = data.map(moi);
      setRows((xs) => [...xs.filter((x) => x.account || amountOf(x) || x.counters.length), ...them]);
      if (them[0]) setActiveKey(them[0].key);
      return;
    }
    const r0 = rows.findIndex((x) => String(x.key) === tr.getAttribute('data-dong'));
    const c0 = Math.max(0, DAN_THU_TU.findIndex((c) => c >= td.cellIndex));
    setRows((xs) => {
      const out = [...xs];
      data.forEach((cells, k) => {
        const i = r0 + k;
        while (out.length <= i) out.push(blankRow({ description: h.description, employee: h.employeeCode }));
        const patch: Record<string, string> = {};
        cells.forEach((v, j) => { const f = DAN_COT[DAN_THU_TU[c0 + j] ?? -1]; if (f) patch[f] = giaTriO(f, v); });
        // PS Nợ và PS Có cùng một dòng: giữ bên vừa dán có tiền.
        if (patch.debit && !patch.credit) patch.credit = ''; else if (patch.credit && !patch.debit) patch.debit = '';
        out[i] = { ...out[i]!, ...patch };
      });
      return out;
    });
  };
  /** Thêm chi tiết phiếu (lưới trên): dòng trống mang diễn giải, nhân viên của đầu phiếu. */
  const addRow = () => { const r = blankRow({ description: h.description, employee: h.employeeCode, account: defaultOf('debit') }); setRows((xs) => [...xs, r]); setActiveKey(r.key); };
  const removeRow = (key: number | null) => key !== null && setRows((xs) => xs.filter((x) => x.key !== key));
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — chép xuống: giá trị cột của dòng đang chọn chép cho mọi dòng bên dưới (nhiều dòng cùng NCC, định khoản, thuế suất) (đóng góp)
  const CHEP: { key: string; label: string; f: (keyof Row)[] }[] = [
    { key: 'tk', label: 'Tài khoản', f: ['account'] },
    { key: 'dt', label: 'Đối tượng', f: ['partner'] },
    { key: 'thue', label: 'Loại thuế', f: ['taxCode'] },
    { key: 'hd', label: 'Thông tin hoá đơn (số, seri, mẫu, ngày, MST, tên)', f: ['invoiceNo', 'invoiceSerial', 'invoiceForm', 'invoiceDate', 'invoicePartnerTaxCode', 'invoicePartnerName'] },
    { key: 'dg', label: 'Diễn giải', f: ['description'] },
    { key: 'ct', label: 'Nhân viên, bộ phận, hợp đồng, khoản mục', f: ['employee', 'department', 'contract', 'costItem'] },
  ];
  const chepXuong = (fs: (keyof Row)[]) => setRows((xs) => {
    const i = xs.findIndex((x) => x.key === activeKey);
    if (i < 0) return xs;
    const goc = xs[i]!;
    return xs.map((x, j) => (j > i ? { ...x, ...Object.fromEntries(fs.map((k) => [k, goc[k]])) } : x));
  });
  /** Thêm tài khoản đối ứng cho dòng đang chọn: số tiền còn thiếu, thông tin lấy theo dòng. */
  const addCounter = () => {
    if (!active) return setProblem('Chọn một dòng ở lưới trên trước');
    const left = needOf(active) - active.counters.reduce((s, c) => s + parseAmount(c.amount), 0);
    const c: Counter = { ...base({ account: defaultOf(mainSide(active) === 'debit' ? 'credit' : 'debit'), partner: active.partner, description: active.description, employee: active.employee, department: active.department, contract: active.contract, costItem: active.costItem }), amount: left > 0 ? money(left) : '' };
    setRow(active.key, { counters: [...active.counters, c] });
    setActiveCounter(c.key);
  };
  const removeCounter = (key: number | null) => { if (active && key !== null) setRow(active.key, { counters: active.counters.filter((c) => c.key !== key) }); };

  const needs = (code: string) => accountMap.get(code);
  const check = (): string | null => {
    if (!branchCode) return 'Bạn chưa chọn chi nhánh';
    if (!rows.length) return 'Phiếu chưa có chi tiết';
    for (const [i, r] of rows.entries()) {
      const row = `Dòng ${i + 1}: `;
      if (!r.account) return `${row}tài khoản không được phép để trống.`;
      const acc = needs(r.account);
      if (!acc) return `${row}tài khoản không có trong danh mục`;
      if (parseAmount(r.debit) && parseAmount(r.credit)) return `${row}bạn chỉ được phép nhập số tiền nợ hoặc có`;
      if (!amountOf(r)) return `${row}chưa nhập số tiền`;
      if (parseAmount(r.taxAmount) && !r.taxCode) return `${row}bạn chưa chọn loại thuế.`;
      if ((acc.trackPartner || acc.isDebt || acc.normalSide === 'both') && !r.partner) return `${row}tài khoản bắt buộc phải chọn đối tượng`;
      // [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — chiều bắt buộc theo mức ràng buộc của tài khoản (quy tắc dùng chung, như máy chủ); màn này nhập bộ phận / khoản mục / hợp đồng (đóng góp)
      const dsDim: Record<string, unknown[]> = { department: departments, costItem: costItems, contract: contracts };
      const thieu = kiemChiTietDong([acc as unknown as TaiKhoanChiTiet], (k) => Boolean((r as unknown as Record<string, string>)[k]), (k) => (dsDim[k]?.length ?? 0) > 0);
      if (thieu.length) return `${row}${cauBaoThieu(thieu[0]!)[0]}`;
      if (!r.counters.length) return `${row}chưa có tài khoản đối ứng`;
      for (const c of r.counters) {
        if (!c.account) return `${row}tài khoản đối ứng không được phép để trống.`;
        const ca = needs(c.account);
        if (!ca) return `${row}tài khoản đối ứng ${c.account} không có trong danh mục`;
        if (!parseAmount(c.amount)) return `${row}tài khoản đối ứng ${c.account} chưa nhập số tiền`;
        if ((ca.trackPartner || ca.isDebt || ca.normalSide === 'both') && !c.partner) return `${row}tài khoản đối ứng ${c.account} bắt buộc phải chọn đối tượng`;
      }
      const sum = r.counters.reduce((s, c) => s + parseAmount(c.amount), 0);
      const tax = parseAmount(r.taxAmount);
      if (Math.round(sum) !== Math.round(needOf(r))) {
        return tax
          ? `${row}phiếu chưa cân — tổng tài khoản đối ứng (${money(sum, { blankZero: false })}) phải bằng số tiền của dòng + tiền thuế (${money(amountOf(r), { blankZero: false })} + ${money(tax, { blankZero: false })} = ${money(needOf(r), { blankZero: false })})`
          : `${row}phiếu chưa cân — tổng tài khoản đối ứng (${money(sum, { blankZero: false })}) phải bằng số tiền của dòng (${money(amountOf(r), { blankZero: false })})`;
      }
      if (tax && parseAmount(r.counters[0]!.amount) < tax) return `${row}tài khoản đối ứng đầu tiên (${r.counters[0]!.account}) phải chứa được tiền thuế ${money(tax, { blankZero: false })}`;
    }
    return null;
  };

  const body = (): VoucherInput => {
    const reason = reasons.find((r) => r.code === h.reasonCode);
    const lines: VoucherLine[] = [];
    rows.forEach((r, g) => {
      const side = sideOf(r);
      r.counters.forEach((c, j) => {
        lines.push({
          debitAccount: side === 'debit' ? r.account : c.account,
          creditAccount: side === 'debit' ? c.account : r.account,
          // Đối ứng đầu tiên gồm cả tiền thuế → cặp chính ghi phần chưa thuế; máy chủ ghi cặp thuế (Nợ TK thuế / Có đối ứng).
          amount: parseAmount(c.amount) - (j === 0 ? parseAmount(r.taxAmount) : 0),
          description: c.description || r.description,
          partnerCode: (side === 'debit' ? r.partner : c.partner) || undefined,
          creditPartnerCode: (side === 'debit' ? c.partner : r.partner) || undefined,
          employee: r.employee || undefined, department: r.department || undefined, contract: r.contract || undefined, costItem: r.costItem || undefined,
          case: r.case || undefined, project: r.project || undefined, capitalSource: r.capitalSource || undefined, cashflowCode: r.cashflowCode || undefined,
          // Thuế, hoá đơn của dòng đi theo cặp đầu tiên.
          taxCode: j === 0 ? r.taxCode || undefined : undefined,
          taxAmount: j === 0 ? parseAmount(r.taxAmount) : 0,
          invoiceNo: j === 0 ? r.invoiceNo || undefined : undefined, invoiceSerial: j === 0 ? r.invoiceSerial || undefined : undefined,
          invoiceForm: j === 0 ? r.invoiceForm || undefined : undefined, invoiceDate: j === 0 ? r.invoiceDate || undefined : undefined,
          invoicePartnerName: j === 0 ? r.invoicePartnerName || undefined : undefined, invoicePartnerTaxCode: j === 0 ? r.invoicePartnerTaxCode || undefined : undefined,
          group: g, mainSide: side,
        });
      });
    });
    return {
      docType: 'manual', branchCode, docDate: h.docDate,
      docNo: existing ? undefined : h.docNo.trim() || undefined,
      description: h.description.trim() || reason?.name || meta.title,
      counterparty: existing?.payload.counterparty ?? '',
      partnerCode: existing?.payload.partnerCode,
      reference: existing?.payload.reference ?? '',
      reasonCode: h.reasonCode || undefined,
      employeeCode: h.employeeCode || undefined,
      purpose: existing?.payload.purpose,
      dueDate: existing?.payload.dueDate,
      settle: existing?.payload.settle,
      lines,
    };
  };

  // [2026-11-02 03:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-21: cảnh báo kiểm chuẩn của ngày phiếu
  const { doSave, doDelete, saving, error, setProblem, advisories } = useVoucherSave({
    existing, check, docDate: h.docDate, docType: 'manual', onSaved, onClose,
    invalidate: [['documents']],
    submit: () => (existing ? api.put<{ docNo: string }>(`/api/v1/vouchers/${existing.id}`, body()) : api.post<{ docNo: string }>('/api/v1/vouchers', body())),
  });
  const exportRows = () => {
    const head = ['Tài khoản', 'PS Có', 'PS Nợ', 'Đối tượng', 'Loại thuế', 'Mã số thuế', 'Tiền Thuế', 'Ngày Hóa Đơn', 'Tk đối ứng', 'Số Hóa Đơn', 'Số seri', 'Mẫu hoá đơn', 'Đối tượng thuế VAT', 'Nhân viên', 'Diễn giải', 'Bộ phận', 'Hợp đồng', 'Khoản mục'];
    const data = rows.map((r) => [r.account, parseAmount(r.credit), parseAmount(r.debit), r.partner, r.taxCode, r.invoicePartnerTaxCode, parseAmount(r.taxAmount), r.invoiceDate, r.counters.map((c) => c.account).join(', '),
      r.invoiceNo, r.invoiceSerial, r.invoiceForm, r.invoicePartnerName, r.employee, r.description, r.department, r.contract, r.costItem]);
    const csv = [head, ...data].map((x) => x.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${meta.title} ${existing?.docNo ?? ''}.csv`.replace(/\s+\./, '.');
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const totalDebit = rows.reduce((s, r) => s + parseAmount(r.debit), 0);
  const totalCredit = rows.reduce((s, r) => s + parseAmount(r.credit), 0);
  const money2 = (r: Row, f: 'debit' | 'credit' | 'taxAmount') => (
    <input className="input num" inputMode="numeric" value={r[f]} disabled={dis} onChange={(e) => setRow(r.key, { [f]: e.target.value })} onBlur={() => setRow(r.key, { [f]: showAmount(r[f]) })} />
  );
  const text = (r: Row, f: 'description' | 'invoiceNo' | 'invoiceSerial' | 'invoiceForm' | 'invoicePartnerName' | 'invoicePartnerTaxCode', cls = 'input') => (
    <input className={cls} value={r[f]} disabled={dis} onChange={(e) => setRow(r.key, { [f]: e.target.value })} />
  );
  const dim = (value: string, list: Dimension[], onChange: (v: string) => void) => <ListPicker items={list.filter((d) => d.isActive || d.code === value)} value={value} disabled={dis} hideName onChange={onChange} />;
  const counterSide = active ? (sideOf(active) === 'debit' ? 'credit' : 'debit') : 'credit';

  return (
    <>
    <VoucherModal
      title="Phiếu kế toán khác" existing={existing} readOnly={dis} saving={saving}
      onSave={() => doSave(false)} onSaveNew={() => doSave(true)} printSlot={<PrintButton bare screen={VOUCHER_SCREEN['manual']} templates={VOUCHER_TEMPLATES['manual']} disabled={!existing} getDocs={(): PrintSheet[] => (existing ? [{ type: 'manual', docNo: existing.docNo, voucher: existing.payload, signatures, branchName: branches?.find((b) => b.code === existing.payload.branchCode)?.name ?? existing.payload.branchCode }] : [])} />} onExport={exportRows} onDelete={doDelete} onClose={onClose}
      error={error} readOnlyText={readOnlyReason(existing, { external: false })} advisories={advisories}
    >
          <div className="vf-head-grid vf-head-grid-3">
            <L c={1} r={1} req>Số chứng từ</L>
            <C c={1} r={1}><input className="input mono" value={h.docNo} disabled={dis || Boolean(existing)} placeholder="Tự cấp khi ghi" onChange={(e) => set({ docNo: e.target.value })} /></C>
            <L c={1} r={2} req>Ngày chứng từ</L>
            <C c={1} r={2}><NgayInput className="input" style={{ fontWeight: 700 }} value={h.docDate} disabled={dis} onChange={(e) => set({ docDate: e.target.value })} /></C>
            <L c={1} r={3}>Diễn giải</L>
            <div className="vf-cell" style={{ gridColumn: '2 / 5', gridRow: 3 }}><input className="input" value={h.description} disabled={dis} onChange={(e) => set({ description: e.target.value })} /></div>

                        <L c={2} r={1}>Loại</L>
            <C c={2} r={1}>
              <select className="select input" value={loaiCode} disabled={dis} title="Chọn loại để điền sẵn tài khoản và giới hạn tài khoản được chọn"
                onChange={(e) => {
                  const code = e.target.value; setLoaiCode(code);
                  const t = loaiList.find((x) => x.code === code);
                  const d = t?.debit ?? ''; const cr = t?.credit ?? '';
                  if (!t) return;
                  setRows((xs) => xs.map((r) => {
                    const main = mainSide(r) === 'debit' ? d : cr; const other = mainSide(r) === 'debit' ? cr : d;
                    return { ...r, account: r.account || main, counters: r.counters.map((c) => ({ ...c, account: c.account || other })) };
                  }));
                }}>
                <option value="">(Tự khai)</option>
                {loaiList.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
              </select>
            </C>
            <L c={2} r={2}>Nhân viên</L>
            <C c={2} r={2}><ListPicker items={employees.filter((e) => e.isActive || e.code === h.employeeCode)} value={h.employeeCode} disabled={dis} hideName onChange={(v) => set({ employeeCode: v })} /></C>

            <L c={3} r={1}>Tiền tệ</L>
            <C c={3} r={1} pair>
              <select className="select input" value="VND" disabled><option value="VND">VND</option></select>
              <input className="input num" value="1,0000" disabled />
            </C>
            <L c={3} r={2}>Tên NV</L>
            <C c={3} r={2}><input className="input" value={employeeName} disabled /></C>
            <L c={3} r={3}>Chi nhánh lập chứng từ</L>
            <C c={3} r={3}><BranchPicker activeOnly value={branchCode} disabled={dis || Boolean(existing)} onChange={(c) => set({ branchCode: c })} /></C>
          </div>

          <div className="vf-toolbar vf-sub">
            <button disabled={dis} onClick={addRow}><Plus size={15} className="text-ok" /> Thêm chi tiết phiếu</button>
            <button disabled={dis || activeKey === null} onClick={() => removeRow(activeKey)}><X size={15} className="text-bad" /> Xóa chi tiết phiếu</button>
            <NutMenu className="" disabled={dis || activeKey === null || rows.findIndex((x) => x.key === activeKey) >= rows.length - 1} align="left"
              title="Chép giá trị của dòng đang chọn xuống mọi dòng bên dưới" label={<><ArrowDownToLine size={15} /> Chép xuống dòng dưới</>}
              items={[...CHEP.map((c) => ({ key: c.key, label: c.label, onClick: () => chepXuong(c.f) })), { key: 'all', label: 'Tất cả cột trên (trừ số tiền)', tach: true, onClick: () => chepXuong(CHEP.flatMap((c) => c.f)) }]} />
          </div>
          <div className="vf-grid-wrap" style={{ maxHeight: '30vh', minHeight: 120 }}>
            <table className="vf-grid">
              <thead>
                <tr>
                  <th className="vf-act" /><th style={{ minWidth: 90 }}>Tài khoản</th><th className="vf-act" />
                  <th style={{ minWidth: 110 }}>PS Có</th><th style={{ minWidth: 110 }}>PS Nợ</th><th style={{ minWidth: 110 }}>Đối tượng</th>
                  <th style={{ minWidth: 80 }}>Loại thuế</th><th style={{ minWidth: 100 }}>Mã số thuế</th><th style={{ minWidth: 100 }}>Tiền Thuế</th><th style={{ minWidth: 120 }}>Ngày Hóa Đơn</th>
                  <th style={{ minWidth: 110 }}>Tk đối ứng</th><th style={{ minWidth: 100 }}>Số Hóa Đơn</th><th style={{ minWidth: 90 }}>Số seri</th><th style={{ minWidth: 90 }}>Mẫu hoá đơn</th>
                  <th style={{ minWidth: 150 }}>Đối tượng thuế VAT</th><th style={{ minWidth: 100 }}>Nhân viên</th><th style={{ minWidth: 260 }}>Diễn giải</th><th style={{ minWidth: 100 }}>Bộ phận</th>
                  <th style={{ minWidth: 100 }}>Hợp đồng</th><th style={{ minWidth: 100 }}>Khoản mục</th>
                </tr>
              </thead>
              <tbody onPaste={onDan}>
                {rows.map((r) => (
                  <tr key={r.key} data-dong={r.key} className={activeKey === r.key ? 'active' : undefined} onFocus={() => setActiveKey(r.key)} onClick={() => setActiveKey(r.key)}>
                    <td className="vf-act"><button disabled={dis} title="Xóa" onClick={() => removeRow(r.key)}><Trash2 size={14} className="text-bad" /></button></td>
                    <td><AccountPicker postingOnly prefixes={filterOf(mainSide(r))} hideName className="input mono" value={r.account} disabled={dis} onChange={(v) => setRow(r.key, { account: v })} /></td>
                    <td className="vf-act"><button disabled={dis} title="Thêm" onClick={addRow}><Plus size={14} className="text-ok" /></button></td>
                    <td>{money2(r, 'credit')}</td>
                    <td>{money2(r, 'debit')}</td>
                    <td><PartnerPicker activeOnly={!existing} addKind="customer" hideName value={r.partner} disabled={dis} onChange={(v) => setRow(r.key, { partner: v })} /></td>
                    <td>
                      <ChonThue value={r.taxCode} trong ngay={h.docDate} disabled={dis} onChange={(c) => setRow(r.key, { taxCode: c })} />
                    </td>
                    <td>{text(r, 'invoicePartnerTaxCode', 'input mono')}</td>
                    <td>{money2(r, 'taxAmount')}</td>
                    <td><NgayInput className="input" value={r.invoiceDate} disabled={dis} onChange={(e) => setRow(r.key, { invoiceDate: e.target.value })} /></td>
                    <td className="mono ro">{r.counters.map((c) => c.account).filter(Boolean).join(', ')}</td>
                    <td>{text(r, 'invoiceNo', 'input mono')}</td>
                    <td>{text(r, 'invoiceSerial', 'input mono')}</td>
                    <td>{text(r, 'invoiceForm', 'input mono')}</td>
                    <td>{text(r, 'invoicePartnerName')}</td>
                    <td>{dim(r.employee, employees, (v) => setRow(r.key, { employee: v }))}</td>
                    <td>{text(r, 'description')}</td>
                    <td>{dim(r.department, departments, (v) => setRow(r.key, { department: v }))}</td>
                    <td>{dim(r.contract, contracts, (v) => setRow(r.key, { contract: v }))}</td>
                    <td>{dim(r.costItem, costItems, (v) => setRow(r.key, { costItem: v }))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="vf-act" /><td className="num">{rows.length}</td><td className="vf-act" />
                  <td className="num">{money(totalCredit, { blankZero: false })}</td><td className="num">{money(totalDebit, { blankZero: false })}</td>
                  <td colSpan={2} /><td /><td className="num">{rows.some((r) => parseAmount(r.taxAmount)) ? money(rows.reduce((s, r) => s + parseAmount(r.taxAmount), 0)) : ''}</td>
                  <td colSpan={11} />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="vf-toolbar vf-sub">
            <button disabled={dis || !active} onClick={addCounter}><Plus size={15} className="text-ok" /> Thêm chi tiết phiếu</button>
            <button disabled={dis || activeCounter === null} onClick={() => removeCounter(activeCounter)}><X size={15} className="text-bad" /> Xóa chi tiết phiếu</button>
            <span className="muted" style={{ marginLeft: 'auto', fontSize: 12 }}>
              {active ? <>Tài khoản đối ứng của dòng <b className="mono">{active.account || '…'}</b> {amountOf(active) ? <>({sideOf(active) === 'debit' ? 'PS Nợ' : 'PS Có'} {money(amountOf(active))}{parseAmount(active.taxAmount) ? <> + thuế {money(parseAmount(active.taxAmount))} = {money(needOf(active))}</> : null})</> : null}</> : 'Chọn một dòng ở lưới trên'}
            </span>
          </div>
          <div className="vf-grid-wrap" style={{ maxHeight: '26vh', minHeight: 100 }}>
            <table className="vf-grid">
              <thead>
                <tr>
                  <th className="vf-act" /><th style={{ minWidth: 90 }}>Tài khoản</th><th className="vf-act" />
                  <th style={{ minWidth: 110 }}>{counterSide === 'credit' ? 'PS Có' : 'PS Nợ'}</th><th style={{ minWidth: 110 }}>Đối tượng</th>
                  <th style={{ minWidth: 100 }}>Nhân viên</th><th style={{ minWidth: 260 }}>Diễn giải</th><th style={{ minWidth: 100 }}>Bộ phận</th>
                  <th style={{ minWidth: 100 }}>Hợp đồng</th><th style={{ minWidth: 100 }}>Khoản mục</th>
                </tr>
              </thead>
              <tbody>
                {active?.counters.map((c) => (
                  <tr key={c.key} className={activeCounter === c.key ? 'active' : undefined} onFocus={() => setActiveCounter(c.key)} onClick={() => setActiveCounter(c.key)}>
                    <td className="vf-act"><button disabled={dis} title="Xóa" onClick={() => removeCounter(c.key)}><Trash2 size={14} className="text-bad" /></button></td>
                    <td><AccountPicker postingOnly prefixes={filterOf(active && mainSide(active) === 'debit' ? 'credit' : 'debit')} hideName className="input mono" value={c.account} disabled={dis} onChange={(v) => setCounter(active.key, c.key, { account: v })} /></td>
                    <td className="vf-act"><button disabled={dis} title="Thêm" onClick={addCounter}><Plus size={14} className="text-ok" /></button></td>
                    <td><input className="input num" inputMode="numeric" value={c.amount} disabled={dis} onChange={(e) => setCounter(active.key, c.key, { amount: e.target.value })} onBlur={() => setCounter(active.key, c.key, { amount: showAmount(c.amount) })} /></td>
                    <td><PartnerPicker activeOnly={!existing} addKind="customer" hideName value={c.partner} disabled={dis} onChange={(v) => setCounter(active.key, c.key, { partner: v })} /></td>
                    <td>{dim(c.employee, employees, (v) => setCounter(active.key, c.key, { employee: v }))}</td>
                    <td><input className="input" value={c.description} disabled={dis} onChange={(e) => setCounter(active.key, c.key, { description: e.target.value })} /></td>
                    <td>{dim(c.department, departments, (v) => setCounter(active.key, c.key, { department: v }))}</td>
                    <td>{dim(c.contract, contracts, (v) => setCounter(active.key, c.key, { contract: v }))}</td>
                    <td>{dim(c.costItem, costItems, (v) => setCounter(active.key, c.key, { costItem: v }))}</td>
                  </tr>
                ))}
              </tbody>
              {active && (
                <tfoot>
                  <tr>
                    <td className="vf-act" /><td className="num">{active.counters.length}</td><td className="vf-act" />
                    <td className="num">{money(active.counters.reduce((s, c) => s + parseAmount(c.amount), 0), { blankZero: false })}</td>
                    <td colSpan={6} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {existing && !cancelled && <div style={{ marginTop: 8 }}><SignaturePanel id={existing.id} roles={signRolesOf('manual')} /></div>}
    </VoucherModal>
    </>
  );
}
