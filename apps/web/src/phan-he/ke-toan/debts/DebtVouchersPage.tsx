/**
 * Phiếu công nợ lập nhanh:
 *   mode = ar       Ghi tăng / ghi giảm công nợ phải thu        (CN02)
 *   mode = ap       Ghi tăng / ghi giảm công nợ phải trả        (CN03)
 *   mode = deposit  Đặt cọc, trả trước (khách đặt cọc; đặt cọc cho nhà cung cấp)   (CN04)
 *
 * Mỗi phiếu là một phiếu nhập tay có ghi mục đích (purpose), ghi sổ ngay, sinh một khoản công nợ có hạn thanh toán:
 *   ghi tăng phải thu   Nợ TK phải thu / Có TK đối ứng        ghi giảm phải thu   Nợ TK đối ứng / Có TK phải thu
 *   ghi tăng phải trả   Nợ TK đối ứng / Có TK phải trả        ghi giảm phải trả   Nợ TK phải trả / Có TK đối ứng
 *   khách đặt cọc       Nợ TK tiền / Có TK phải thu (phiếu thu / báo có)
 *   đặt cọc cho NCC     Nợ TK phải trả hoặc ký quỹ / Có TK tiền (phiếu chi / báo nợ)
 * Danh sách đọc từ khoản công nợ nên thấy ngay mỗi phiếu đã đối trừ bao nhiêu, còn lại bao nhiêu.
 * Sửa / huỷ: bấm dòng để mở phiếu (hộp phiếu thường, có nút In).
 * In nhiều phiếu: tích các dòng, bấm In — mẫu phiếu theo loại phiếu (VOUCHER_TEMPLATES): CN02, CN03 phiếu kế toán;
 * CN04 phiếu thu / chi / báo có / báo nợ theo loại từng phiếu, hoặc phiếu kế toán.
 */
// [2026-12-15 11:47 AM Võ Hoàng] PHASE-047 — S047-42: khuôn MH11 (§3g) — bỏ bảng lọc trái + thanh nút tự dựng; một ThanhDanhSach: Kỳ (áp ngay) ‖ Thêm (Lập phiếu) · Làm mới · Xuất · In · Bộ lọc (Loại phiếu, Đối tượng, Trạng thái) · Cột · Hướng dẫn;
//   Sửa / In phiếu đã chọn trên thanh "Đã chọn N" (useChonDong); kỳ mặc định tháng này (đóng góp)
import { workBranch } from '@/lib/workBranch';
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { VOUCHER_PURPOSES, type VoucherInput, type VoucherPurpose, type VoucherType, cauBaoThieu, kiemChiTietDong, type TaiKhoanChiTiet } from '@ketoan/contracts';
import { api, errorText, ALL_ROWS } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
import { ChonThue } from '@/lib/thueGtgt';
import { money, periodFrom, today } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { useBranches, BranchPicker } from '@/components/filters';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang, BangDong } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';
import { DataGrid, type Column } from '@/components/DataGrid';
import { AccountPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { useDimension } from '@/components/voucher/lookups';
import { VoucherForm, type ExistingVoucher } from '../../../features/vouchers/VoucherForm';
import { VOUCHER_TEMPLATES, type PrintSheet, type SignatureInfo } from '../../../features/vouchers/VoucherPrint';
import { PrintButton, type PrintTemplate } from '@/components/print';
import type { DebtItem } from './DebtItemsPage';
import { ReferencePicker, type ReferenceDoc } from './ReferenceDocsPage';
import { NgayInput } from '@/components/NgayInput';

type Mode = 'ar' | 'ap' | 'deposit';
interface PurposeDef { debtDefault: string; counterDefault: string; counterLabel: string; debtLabel: string; money: boolean; debtSide: 'debit' | 'credit'; tax?: 'input' | 'output' }
const DEF: Record<Exclude<VoucherPurpose, 'offset'>, PurposeDef> = {
  ar_increase: { debtDefault: '1311', counterDefault: '', counterLabel: 'TK ghi Có (doanh thu, thu nhập, phải trả khác…)', debtLabel: 'TK phải thu (ghi Nợ)', money: false, debtSide: 'debit', tax: 'output' },
  ar_decrease: { debtDefault: '1311', counterDefault: '', counterLabel: 'TK ghi Nợ (giảm trừ, chi phí, xoá nợ…)', debtLabel: 'TK phải thu (ghi Có)', money: false, debtSide: 'credit' },
  ap_increase: { debtDefault: '33111', counterDefault: '', counterLabel: 'TK ghi Nợ (chi phí, tài sản, trả trước…)', debtLabel: 'TK phải trả (ghi Có)', money: false, debtSide: 'credit', tax: 'input' },
  ap_decrease: { debtDefault: '33111', counterDefault: '', counterLabel: 'TK ghi Có (thu nhập, giảm chi phí…)', debtLabel: 'TK phải trả (ghi Nợ)', money: false, debtSide: 'debit' },
  deposit_received: { debtDefault: '1311', counterDefault: '1111', counterLabel: 'Thu vào tài khoản tiền (ghi Nợ)', debtLabel: 'TK ghi Có (phải thu khách hàng)', money: true, debtSide: 'credit' },
  deposit_paid: { debtDefault: '33111', counterDefault: '1111', counterLabel: 'Chi từ tài khoản tiền (ghi Có)', debtLabel: 'TK ghi Nợ (phải trả NCC, hoặc ký quỹ 244)', money: true, debtSide: 'debit' },
};
const MODES: Record<Mode, { title: string; code: string; subtitle: string; purposes: Exclude<VoucherPurpose, 'offset'>[] }> = {
  ar: { title: 'Ghi tăng, ghi giảm công nợ phải thu', code: 'CN02', subtitle: 'Khoản phải thu không qua phiếu bán: phí, phạt, chiết khấu, xoá nợ, điều chỉnh công nợ khách hàng', purposes: ['ar_increase', 'ar_decrease'] },
  ap: { title: 'Ghi tăng, ghi giảm công nợ phải trả', code: 'CN03', subtitle: 'Khoản phải trả không qua phiếu nhập: hoá đơn dịch vụ, tiền thuê, chiết khấu được hưởng, điều chỉnh công nợ nhà cung cấp', purposes: ['ap_increase', 'ap_decrease'] },
  deposit: { title: 'Đặt cọc, trả trước', code: 'CN04', subtitle: 'Khách đặt cọc, trả trước; đặt cọc, trả trước cho nhà cung cấp. Theo dõi số cọc còn lại và trừ vào hoá đơn', purposes: ['deposit_received', 'deposit_paid'] },
};
interface TaxCode { code: string; name: string; rate: number; direction: string; isActive: boolean }
const parseAmount = (s: string): number => Number(s.replace(/[.,\s]/g, '')) || 0;
/**
 * Mẫu in của danh sách: CN02, CN03 chỉ có phiếu kế toán; CN04 lẫn phiếu thu / chi / báo có / báo nợ nên mẫu đầu in
 * mỗi phiếu theo mẫu mặc định của loại phiếu đó (đều khổ A5 ngang), mẫu sau in tất cả dạng phiếu kế toán.
 */
const PK = VOUCHER_TEMPLATES.manual[0]!;
export const LIST_TEMPLATES: Record<Mode, PrintTemplate<PrintSheet>[]> = {
  ar: VOUCHER_TEMPLATES.manual,
  ap: VOUCHER_TEMPLATES.manual,
  deposit: [
    { id: 'by-type', name: 'Phiếu thu / chi / báo có / báo nợ (theo loại phiếu)', paper: 'A5L', source: 'rdlcPhieuThu, rdlcPhieuChi, rdlcPhieuBaoCo, rdlcPhieuBaoNo.rdlc', render: (s, c) => VOUCHER_TEMPLATES[s.type][0]!.render(s, c) },
    { ...PK, render: (s, c) => PK.render({ ...s, type: 'manual' }, c) },
  ],
};
/** Loại chứng từ nguồn dùng được cho từng loại phiếu. */
const SOURCE_KINDS: Record<Exclude<VoucherPurpose, 'offset'>, string[]> = {
  ar_increase: ['goods_issue', 'sales_order', 'other'],
  ar_decrease: ['sales_return', 'other'],
  ap_increase: ['goods_receipt', 'purchase_order', 'purchase_quotation', 'other'],
  ap_decrease: ['purchase_return', 'other'],
  deposit_received: ['sales_order', 'sales_quotation', 'other'],
  deposit_paid: ['purchase_order', 'purchase_quotation', 'other'],
};

export function DebtVouchersPage({ mode }: { mode: Mode }) {
  const m = MODES[mode];
  const qc = useQueryClient();
  const { t } = useT();
  const [f, setF] = useState({ from: periodFrom(), to: today(), partnerCode: '', purpose: '', status: 'all', page: 1 });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ type: VoucherType; existing: ExistingVoucher } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { data: branches } = useBranches();
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch, page: patch.page ?? 1 }));
  const params = { from: f.from, to: f.to, status: f.status, partnerCode: f.partnerCode || undefined, purpose: f.purpose || m.purposes.join(','), page: f.page, pageSize: ALL_ROWS };
  const q = useQuery({ queryKey: ['debt-items', 'vouchers', mode, params], queryFn: () => api.getPage<DebtItem[]>('/api/v1/debt-items', params), placeholderData: keepPreviousData });
  const open = async (r: DebtItem) => {
    setLoadError(null);
    try {
      const d = await qc.fetchQuery({ queryKey: ['document', r.documentId], queryFn: () => api.get<ExistingVoucher & { docType: VoucherType }>(`/api/v1/documents/${r.documentId}`), staleTime: 0 });
      setEditing({ type: d.docType, existing: d });
    } catch (e) { setLoadError(errorText(e)); }
  };
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['debt-items'] }); };
  const rows = q.data?.data ?? [];
  const ch = useChonDong(rows, (r) => r.id);
  const picked = ch.daChon;
  const nb = useNutBang();
  const bl = useBoLoc({ purpose: f.purpose, partnerCode: f.partnerCode, status: f.status }, (v) => set(v), { purpose: '', partnerCode: '', status: 'all' });
  /** Nạp đủ phiếu của các dòng đã tích (một phiếu một lần dù sinh nhiều khoản công nợ) để in. */
  const printPicked = async (): Promise<PrintSheet[]> => {
    const ids = [...new Set(picked.map((r) => r.documentId))];
    const docs = await Promise.all(ids.map((id) => qc.fetchQuery({ queryKey: ['document', id], queryFn: () => api.get<ExistingVoucher & { docType: VoucherType; signatures?: SignatureInfo[] }>(`/api/v1/documents/${id}`), staleTime: 0 })));
    return docs.map((d) => ({ type: d.docType, docNo: d.docNo, voucher: d.payload, signatures: d.signatures, branchName: branches?.find((b) => b.code === d.payload.branchCode)?.name ?? d.payload.branchCode }));
  };
  return (
    <>
      <PageHeader title={m.title} code={m.code} subtitle={m.subtitle} helpKey="phieu-cong-no"
/>
      <div className="card" style={{ padding: 0 }}>
        <ThanhDanhSach huongDan="phieu-cong-no"
          ky={{ from: f.from, to: f.to, onChange: (from, to) => { ch.boChon(); set({ from, to }); } }}
          them={{ chinh: { key: 'lap', label: m.title, onClick: () => { setNotice(null); setAdding(true); } }, luaChon: [] }} /* quyền nút: khai ở màn (thanh công cụ tự gác) */
          lamMoi={() => void q.refetch()}
          bang={nb}
          boLoc={bl.boLoc(<>
            <div className="field">
              <label>Loại phiếu</label>
              <select className="select input" value={bl.nhap.purpose} onChange={(e) => bl.dat('purpose', e.target.value)}>
                <option value="">Tất cả</option>{m.purposes.map((p) => <option key={p} value={p}>{VOUCHER_PURPOSES[p]}</option>)}
              </select>
            </div>
            <div className="field"><label>Đối tượng</label><PartnerPicker value={bl.nhap.partnerCode} onChange={(partnerCode) => bl.dat('partnerCode', partnerCode)} placeholder="Tất cả" /></div>
            <div className="field">
              <label>Trạng thái</label>
              <select className="select input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value)}><option value="all">Tất cả</option><option value="open">Còn lại &gt; 0</option><option value="settled">Đã đối trừ hết</option></select>
            </div>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            {ch.so === 1 && <button type="button" className="btn btn-sm" onClick={() => void open(picked[0]!)}>{t('modal.edit')}</button>}
            <PrintButton small screen={m.code} templates={LIST_TEMPLATES[mode]} label={`In ${picked.length} phiếu đã chọn`} getDocs={printPicked} />
          </> }} />
        {notice && <div className="alert alert-ok" style={{ margin: 8 }}>{notice}</div>}
        <ErrorBox error={q.error ? errorText(q.error) : loadError} />
        {q.isLoading ? <Loading /> : (
          <DataGrid gon storageKey={`debt-voucher-${mode}`} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => void open(r)}
            exportRef={nb.xuat} columnsRef={nb.cot} exportName={`${m.code}-${f.from}-${f.to}`}
            emptyText="Chưa có phiếu nào trong khoảng này"
            columns={[
              ch.cot,
              { key: 'docDate', header: 'Ngày chứng từ', type: 'date' },
              { key: 'docNo', header: 'Số chứng từ', type: 'code' },
              { key: 'purpose', header: 'Loại', value: (r) => VOUCHER_PURPOSES[r.purpose as VoucherPurpose] ?? '' },
              { key: 'partnerCode', header: 'Mã đối tượng', type: 'code' },
              { key: 'partnerName', header: 'Tên đối tượng' },
              { key: 'accountCode', header: 'TK công nợ', type: 'code' },
              { key: 'description', header: 'Diễn giải' },
              { key: 'dueDate', header: 'Hạn TT', type: 'date' },
              { key: 'amount', header: 'Số tiền', type: 'money', sum: true },
              { key: 'settled', header: 'Đã đối trừ', type: 'money', sum: true },
              { key: 'remaining', header: 'Còn lại', type: 'money', sum: true },
              { key: 'branchCode', header: 'Chi nhánh', type: 'code', hidden: true },
            ] satisfies Column<DebtItem>[]} />
        )}
      </div>
      {adding && <DebtVoucherForm mode={mode} onClose={() => setAdding(false)} onSaved={(docNo, docDate) => { setAdding(false); setNotice(`Đã ghi sổ phiếu ${docNo}.`); setF((x) => ({ ...x, from: docDate < x.from ? docDate : x.from, to: docDate > x.to ? docDate : x.to, page: 1 })); refresh(); }} />}
      {editing && <VoucherForm type={editing.type} existing={editing.existing} onClose={() => { setEditing(null); refresh(); }} onSaved={(docNo) => { setEditing(null); setNotice(`Đã ghi lại phiếu ${docNo}.`); refresh(); }} />}
    </>
  );
}

/** Màn chủ của từng chế độ + nút màn ứng với loại phiếu sinh ra (VFER-G4). */
const MAN_CHE_DO: Record<Mode, string> = { ar: 'ke-toan.cn-cong-no-phai-thu', ap: 'ke-toan.cn-cong-no-phai-tra', deposit: 'ke-toan.cn-cong-no-dat-coc' };
const NUT_LOAI: Partial<Record<VoucherType, string>> = { manual: 'create', receipt: 'depositReceipt', payment: 'depositPayment', bank_receipt: 'depositBankReceipt', bank_payment: 'depositBankPayment' };
function DebtVoucherForm({ mode, onClose, onSaved }: { mode: Mode; onClose: () => void; onSaved: (docNo: string, docDate: string) => void }) {
  const qm = useQuyenMan(MAN_CHE_DO[mode]);
  const { t } = useT();
  const m = MODES[mode];
  const { data: branches } = useBranches();
  const { data: taxCodes = [] } = useQuery({ queryKey: ['tax-codes'], queryFn: () => api.get<TaxCode[]>('/api/v1/tax-codes'), staleTime: 60_000 });
  const [purpose, setPurpose] = useState(m.purposes[0]!);
  const def = DEF[purpose];
  // [2026-11-26 02:10 PM Nguyễn Văn Thủy] HT — AP/AR-002, 003 (yeucauketoanlantruoc): phiếu công nợ nhiều dòng — mỗi dòng TK đối ứng, số tiền, diễn giải, thuế riêng; TK công nợ, đối tượng, hạn TT, hoá đơn chung cả phiếu (đóng góp)
  const [v, setV] = useState({ docDate: today(), branchCode: workBranch.get(), partnerCode: '', debt: def.debtDefault, dueDate: '', description: '', reference: '', counterparty: '', invoiceNo: '', invoiceSerial: '', invoiceDate: '' });
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  type Dong = { k: number; counter: string; amount: string; description: string; taxCode: string; taxAmount: string; costItem: string; department: string; contract: string };
  const dongMoi = (p: Partial<Dong> = {}): Dong => ({ k: Math.random(), counter: def.counterDefault, amount: '', description: '', taxCode: '', taxAmount: '', costItem: '', department: '', contract: '', ...p });
  // TK bật theo dõi khoản mục / bộ phận / hợp đồng (TK công nợ hoặc TK đối ứng) thì máy chủ bắt buộc chiều đó: cột tự hiện, báo trước khi ghi.
  type TkCo = { code: string; trackCostItem: boolean; trackDepartment: boolean; trackContract: boolean; [k: string]: unknown };
  const { data: tks = [] } = useQuery({ queryKey: ['accounts', 'posting'], queryFn: () => api.get<TkCo[]>('/api/v1/accounts', { postingOnly: true }), staleTime: 60_000 });
  const tkOf = (c: string) => tks.find((a) => a.code === c.trim());
  const costItems = useDimension('cost_item');
  const departments = useDimension('department');
  const contracts = useDimension('contract');
  const can = (d: { counter: string }, k: 'trackCostItem' | 'trackDepartment' | 'trackContract') => Boolean(tkOf(d.counter)?.[k] || tkOf(v.debt)?.[k]);
  // [2026-12-23 10:30 PM Nguyễn Văn Thủy] LOI-HDSD-#56 — chữ gợi ý khớp lúc ghi: chỉ "Bắt buộc" khi danh mục chiều đã có mục (máy chủ chỉ chặn khi đó);
  // danh mục trống thì không ghi "Bắt buộc" (đóng góp)
  const goiYBatBuoc = (d: { counter: string }, k: 'trackCostItem' | 'trackDepartment' | 'trackContract', soMuc: number) => (can(d, k) && soMuc > 0 ? 'Bắt buộc' : '');
  // [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — chiều bắt buộc theo mức ràng buộc của tài khoản (quy tắc dùng chung @ketoan/contracts, như máy chủ) (đóng góp)
  const dsDim: Record<string, unknown[]> = { costItem: costItems, department: departments, contract: contracts };
  const loiChiTiet = (ds: Dong[]) => {
    for (const d of ds) {
      const thieu = kiemChiTietDong([tkOf(d.counter), tkOf(v.debt)] as unknown as TaiKhoanChiTiet[], (k) => Boolean((d as unknown as Record<string, string>)[k]), (k) => (dsDim[k]?.length ?? 0) > 0);
      if (thieu.length) return `Dòng ${ds.indexOf(d) + 1}: ${cauBaoThieu(thieu[0]!)[0]}`;
    }
    return '';
  };
  const [dongs, setDongs] = useState<Dong[]>(() => [dongMoi()]);
  const setDong = (k: number, p: Partial<Dong>) => setDongs((ds) => ds.map((d) => (d.k === k ? { ...d, ...p } : d)));
  const [source, setSource] = useState<ReferenceDoc | null>(null);
  const [picking, setPicking] = useState(false);
  /** Điền phiếu theo chứng từ nguồn: đối tượng, số tiền, hạn thanh toán, nội dung. */
  const useSource = (d: ReferenceDoc) => {
    setSource(d); setPicking(false);
    set({ partnerCode: d.partnerCode || v.partnerCode, dueDate: d.dueDate ?? v.dueDate, reference: `${d.kindLabel} ${d.docNo}`, description: v.description || d.description, branchCode: branches?.some((b) => b.code === d.branchCode) ? d.branchCode : v.branchCode });
    // Chứng từ nguồn chỉ có tổng tiền: điền vào dòng đầu (dòng đầu đã có số thì thêm dòng mới).
    if (d.total) setDongs((ds) => (parseAmount(ds[0]!.amount) ? [...ds, dongMoi({ amount: money(d.total), description: `${d.kindLabel} ${d.docNo}` })] : [{ ...ds[0]!, amount: money(d.total), description: ds[0]!.description || `${d.kindLabel} ${d.docNo}` }, ...ds.slice(1)]));
  };
  const branchCode = v.branchCode || branches?.find((b) => b.isActive)?.code || '';
  const amount = dongs.reduce((t, d) => t + parseAmount(d.amount), 0);
  const taxAmount = dongs.reduce((t, d) => t + parseAmount(d.taxAmount), 0);
  const coThue = dongs.some((d) => d.taxCode);
  const changePurpose = (p: typeof purpose) => { setPurpose(p); set({ debt: DEF[p].debtDefault }); setDongs((ds) => ds.map((d) => ({ ...d, counter: DEF[p].counterDefault || d.counter, taxCode: '', taxAmount: '' }))); };
  const pickTax = (d: Dong, code: string) => { const rate = taxCodes.find((t) => t.code === code)?.rate ?? 0; setDong(d.k, { taxCode: code, taxAmount: code ? money(Math.round((parseAmount(d.amount) * rate) / 100)) : '' }); };
  // Phiếu đặt cọc đi qua tiền: tài khoản 111 → phiếu thu / chi; 112 → báo có / báo nợ.
  const bank = (dongs[0]?.counter ?? '').trim().startsWith('112');
  const docType: VoucherType = !def.money ? 'manual' : purpose === 'deposit_received' ? (bank ? 'bank_receipt' : 'receipt') : bank ? 'bank_payment' : 'payment';
  // [2026-12-29 06:17 PM Nguyễn Văn Thủy] VFER-G4 — Ghi sổ khoá sẵn kèm lý do theo đúng mã máy chủ chặn loại phiếu sẽ sinh ra (đóng góp)
  const khoaQuyen = qm.lyDo(NUT_LOAI[docType] ?? 'create');
  const save = useMutation({
    mutationFn: () => {
      const cap = (counter: string) => (def.debtSide === 'debit' ? [v.debt.trim(), counter.trim()] : [counter.trim(), v.debt.trim()]);
      const description = v.description.trim() || VOUCHER_PURPOSES[purpose];
      const body: VoucherInput = {
        docType, branchCode, docDate: v.docDate, description, counterparty: v.counterparty, partnerCode: v.partnerCode, reference: v.reference, purpose, dueDate: v.dueDate || undefined, sourceDocKey: source?.docKey,
        lines: dongs.filter((d) => parseAmount(d.amount) > 0).map((d) => { const [debitAccount, creditAccount] = cap(d.counter); return { debitAccount: debitAccount!, creditAccount: creditAccount!, amount: parseAmount(d.amount), costItem: d.costItem || undefined, department: d.department || undefined, contract: d.contract || undefined, description: d.description.trim() || description, taxCode: d.taxCode || undefined, taxAmount: parseAmount(d.taxAmount), invoiceNo: d.taxCode ? v.invoiceNo.trim() || undefined : undefined, invoiceSerial: d.taxCode ? v.invoiceSerial.trim() || undefined : undefined, invoiceDate: d.taxCode ? v.invoiceDate || undefined : undefined }; }),
      };
      return api.post<{ docNo: string }>('/api/v1/vouchers', body);
    },
    onSuccess: (r) => onSaved(r.docNo, v.docDate),
  });
  const dongDu = dongs.filter((d) => parseAmount(d.amount) > 0);
  const thieu = !branchCode ? 'Chưa chọn chi nhánh' : !v.partnerCode ? 'Chưa chọn đối tượng' : !v.debt.trim() ? 'Chưa chọn TK công nợ' : !dongDu.length ? 'Chưa nhập số tiền ở dòng nào'
    : dongDu.some((d) => !d.counter.trim()) ? 'Có dòng chưa chọn TK đối ứng'
    : tks.length && dongDu.some((d) => !tkOf(d.counter)) ? `TK ${dongDu.find((d) => !tkOf(d.counter))!.counter} không phải tài khoản chi tiết — chọn tài khoản cấp cuối (vd 64271 thay 6427)`
    : loiChiTiet(dongDu);
  const hienKm = dongs.some((d) => can(d, 'trackCostItem') || d.costItem);
  const hienBp = dongs.some((d) => can(d, 'trackDepartment') || d.department);
  const hienHd = dongs.some((d) => can(d, 'trackContract') || d.contract);
  const canSave = !thieu;
  return (
    <Modal wide title={`Lập phiếu — ${m.title.toLowerCase()}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={!canSave || !!khoaQuyen || save.isPending} title={khoaQuyen ?? (thieu || undefined)} onClick={() => save.mutate()}>Ghi sổ</button></>}>
      <Field label="Loại phiếu">
        <select className="select input" value={purpose} onChange={(e) => changePurpose(e.target.value as typeof purpose)}>{m.purposes.map((p) => <option key={p} value={p}>{VOUCHER_PURPOSES[p]}</option>)}</select>
      </Field>
      <Field label="Ngày phiếu"><NgayInput className="input" value={v.docDate} onChange={(e) => set({ docDate: e.target.value })} /></Field>
      <Field label="Chi nhánh lập chứng từ">
        <BranchPicker activeOnly value={branchCode} onChange={(c) => set({ branchCode: c })} />
      </Field>
      <Field label="Đối tượng (bắt buộc)"><PartnerPicker activeOnly value={v.partnerCode} onChange={(partnerCode) => set({ partnerCode })} placeholder="Gõ mã, tên hoặc mã số thuế" /></Field>
      <Field label={def.debtLabel}><AccountPicker postingOnly className="input mono" value={v.debt} onChange={(debt) => set({ debt })} /></Field>
      <Field label="Hạn thanh toán" hint="Trống = ngày phiếu + hạn thanh toán của đối tượng"><NgayInput className="input" value={v.dueDate} onChange={(e) => set({ dueDate: e.target.value })} /></Field>
      <Field label="Chứng từ nguồn" hint={source ? 'Phiếu ghi xong thì chứng từ nguồn chuyển sang "đã lập phiếu"' : 'Số đơn đặt hàng, báo giá, phiếu nhập / xuất, hợp đồng…'}>
        <div className="row" style={{ gap: 6 }}>
          <input className="input" style={{ flex: 1 }} value={v.reference} onChange={(e) => { set({ reference: e.target.value }); setSource(null); }} />
          <button type="button" className="btn" onClick={() => setPicking(true)}>Chọn…</button>
        </div>
      </Field>
      {def.money && <Field label={purpose === 'deposit_received' ? 'Người nộp tiền' : 'Người nhận tiền'}><input className="input" value={v.counterparty} onChange={(e) => set({ counterparty: e.target.value })} /></Field>}
      <Field label="Diễn giải" full><input className="input" value={v.description} onChange={(e) => set({ description: e.target.value })} placeholder={VOUCHER_PURPOSES[purpose]} /></Field>
      <div className="full">
        <label className="field-title">Chi tiết <span className="muted" style={{ fontWeight: 400 }}>— mỗi dòng một khoản; nhiều khoản cùng đối tượng gộp một phiếu</span></label>
        <BangDong
          style={{ marginTop: 4 }}
          rows={dongs}
          rowKey={(d) => String(d.k)}
          nhanCong=""
          dongThem={<tr><td colSpan={99}><button type="button" className="btn btn-sm" onClick={() => setDongs((ds) => [...ds, dongMoi({ counter: ds[ds.length - 1]?.counter ?? def.counterDefault })])}>+ Thêm dòng</button></td></tr>}
          cot={[
            { key: 'stt', ten: '#', rong: 36, oClass: () => 'muted', o: (_d, i) => i + 1 },
            { key: 'tk', ten: def.money ? 'TK tiền' : 'TK đối ứng', title: def.counterLabel, rong: 180, o: (d) => <AccountPicker postingOnly className="input mono" value={d.counter} onChange={(counter) => setDong(d.k, { counter })} placeholder="Bấm để chọn" /> },
            { key: 'dg', ten: 'Diễn giải', rong: 320, o: (d) => <input className="input" aria-label={t('ketoan:voucher.description')} value={d.description} placeholder={v.description || VOUCHER_PURPOSES[purpose]} onChange={(e) => setDong(d.k, { description: e.target.value })} /> },
            { key: 'km', ten: 'Khoản mục', title: 'Tài khoản bắt buộc khoản mục', rong: 150, an: !hienKm, o: (d) => <ListPicker items={costItems.filter((x) => x.isActive || x.code === d.costItem)} value={d.costItem} onChange={(costItem) => setDong(d.k, { costItem })} placeholder={goiYBatBuoc(d, 'trackCostItem', costItems.length)} /> },
            { key: 'bp', ten: 'Bộ phận', title: 'Tài khoản bắt buộc bộ phận', rong: 120, an: !hienBp, o: (d) => <ListPicker items={departments.filter((x) => x.isActive || x.code === d.department)} value={d.department} onChange={(department) => setDong(d.k, { department })} placeholder={goiYBatBuoc(d, 'trackDepartment', departments.length)} /> },
            { key: 'hd', ten: 'Hợp đồng', title: 'Tài khoản bắt buộc hợp đồng', rong: 120, an: !hienHd, o: (d) => <ListPicker items={contracts.filter((x) => x.isActive || x.code === d.contract)} value={d.contract} onChange={(contract) => setDong(d.k, { contract })} placeholder={goiYBatBuoc(d, 'trackContract', contracts.length)} /> },
            { key: 'tien', ten: def.tax ? 'Số tiền chưa thuế' : 'Số tiền', so: true, rong: 150, cong: <b>{money(amount)}</b>, o: (d) => <input className="input num" inputMode="numeric" aria-label={t('ketoan:amount')} value={d.amount} onChange={(e) => setDong(d.k, { amount: e.target.value })} onBlur={() => setDong(d.k, { amount: parseAmount(d.amount) ? money(parseAmount(d.amount)) : '' })} /> },
            { key: 'thue', ten: 'Thuế GTGT', rong: 150, an: !def.tax, o: (d) => <ChonThue value={d.taxCode} trong ngay={v.docDate} onChange={(c) => pickTax(d, c)} /> },
            { key: 'tienthue', ten: 'Tiền thuế', so: true, rong: 130, an: !def.tax, cong: <b>{taxAmount ? money(taxAmount) : ''}</b>, o: (d) => (d.taxCode ? <input className="input num" inputMode="numeric" aria-label={t('ketoan:tax.amount')} value={d.taxAmount} onChange={(e) => setDong(d.k, { taxAmount: e.target.value })} onBlur={() => setDong(d.k, { taxAmount: parseAmount(d.taxAmount) ? money(parseAmount(d.taxAmount)) : '' })} /> : <span className="muted">—</span>) },
            { key: 'cn', ten: '', rong: 36, o: (d) => dongs.length > 1 && <button type="button" className="btn btn-sm btn-ghost" title="Bỏ dòng" onClick={() => setDongs((ds) => ds.filter((x) => x.k !== d.k))}>×</button> },
          ]}
        />
      </div>
      {def.tax && coThue && (
        <>
          <Field label="Ký hiệu hoá đơn"><input className="input mono" value={v.invoiceSerial} onChange={(e) => set({ invoiceSerial: e.target.value })} /></Field>
          <Field label="Số hoá đơn"><input className="input mono" value={v.invoiceNo} onChange={(e) => set({ invoiceNo: e.target.value })} /></Field>
          <Field label="Ngày hoá đơn"><NgayInput className="input" value={v.invoiceDate} onChange={(e) => set({ invoiceDate: e.target.value })} /></Field>
        </>
      )}
      {(taxAmount > 0 || dongDu.length > 1) && <div className="full muted">Tổng công nợ ghi nhận: <b>{money(amount + taxAmount)}</b>{taxAmount > 0 ? ` (chưa thuế ${money(amount)} + thuế ${money(taxAmount)})` : ''} · {dongDu.length} dòng</div>}
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
      {picking && <ReferencePicker kinds={SOURCE_KINDS[purpose]} partnerCode={v.partnerCode} onPick={useSource} onClose={() => setPicking(false)} />}
    </Modal>
  );
}
