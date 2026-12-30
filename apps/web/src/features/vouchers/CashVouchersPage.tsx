/**
 * Danh sách Phiếu thu / Phiếu chi / Phiếu báo có / Phiếu báo nợ / Phiếu kế toán, xếp như danh sách phiếu thu chi quen thuộc của kế toán:
 *   bảng lọc trái : Từ ngày, Đến ngày, Chi nhánh (tích chọn), Tìm kiếm, In các phiếu đã chọn;
 *   thanh nút     : Thêm, Sửa, Copy, Xóa, Nạp, In, Xuất (Sửa / Copy / Xóa / In theo các phiếu đã tích ô Chọn);
 *   lưới          : Chọn, Số phiếu, Nhân viên, Ghi chú, Tiền tệ, Tỷ giá, Số tiền, Tài khoản, Ngày hạch toán, Đối tượng,
 *                   Ngân hàng, Lý do, Số HĐ, Người nhận, Địa chỉ, Điện thoại, Ngày tạo, Ngày sửa, User tạo, User sửa, Tên nhân viên.
 * Bấm một dòng để mở phiếu. Phiếu đã xóa (đã đảo bút toán) không hiện trong danh sách.
 * Thêm: "Lập từ mẫu…" điền sẵn từ bút toán mẫu; ký xác nhận hàng loạt các phiếu đã chọn.
 */
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { nhapPhieu } from '@/lib/nhapExcel';
import { KpiTien } from '@/components/KpiDanhMuc';
import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { BookCheck } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { ThanhDanhSach } from '@/components/khung/ThanhDanhSach';
// [2026-12-15 11:17 AM Võ Hoàng] PHASE-047 — S047-40: §3g — màn Thu, chi tiền / tiền gửi: chip Loại, chip Trạng thái (trai) → ngăn Bộ lọc; Nhập Excel (nutRieng) → nút Nhập Excel của thanh; thanh "Đã chọn N" tự dựng → prop `chon` (useChonDong); API, quyền, nghiệp vụ không đổi (đóng góp)
import { useBoLoc } from '@/components/khung/LocGon';
import { useChonDong } from '@/components/khung/ChonDong';
import { useT } from '@bizcity/web-shell/i18n';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { hoiXacNhan, thongBao } from '@/components/khung/HopXacNhan';
import { banSaoDieuChinhPhieu } from './DieuChinhPhieu';
import { money } from '@/lib/format';
import { useCaoBangKeo } from '@/components/BangXemNhanh';
import { ChiTietChungTu } from '@/components/voucher/ChiTietChungTu';
import { dongChungTu } from '@/lib/trangThai';
import { errorText } from '@/lib/api';
import type { VoucherInput, VoucherTemplateInput, VoucherType } from '@ketoan/contracts';
import { api, ALL_ROWS } from '@/lib/api';
import { useBranches } from '@/components/filters';
import type { Column } from '@/components/DataGrid';
import { VoucherListPage, dateTimeShort, useListFilter } from '@/components/voucher/VoucherListPage';
import type { ToolButton } from '@/components/voucher/VoucherModal';
import { useBankAccounts } from '../catalog/BankAccountsPage';
import { VOUCHER_META, type ExistingVoucher } from './VoucherForm';
import { CashVoucherForm, type GiuPhieuTien } from './CashVoucherForm';
import { useMoLaiHopThoai } from '@/layout/WindowDock';
import { useLocation, useSearchParams } from 'react-router-dom';
import { ManualVoucherForm } from './ManualVoucherForm';
import { useTemplates } from './TemplatesPage';
import { VOUCHER_SCREEN, VOUCHER_TEMPLATES, type PrintSheet, type SignatureInfo } from './VoucherPrint';
import { PrintButton } from '@/components/print';
import { useScreenActions } from '@/lib/screenActions';
import { useQuyenMan } from '@/lib/auth';
import { useNavigate } from 'react-router-dom';
import { DocumentDetail } from '@/features/documents/DocumentDetail';
import { LOAI as LOAI_KHAC, type CashMovement } from './TienTuChungTu';
import { TheoHoaDon, type ChieuTien } from './TheoHoaDon';
/** Loại phiếu tiền → màn khai ở src/screens (nút + mã quyền). */
const MAN_PHIEU_TIEN: Record<string, string> = { receipt: 'quy.phieu-thu', payment: 'quy.phieu-chi', bank_receipt: 'quy.bao-co', bank_payment: 'quy.bao-no',
  // [2026-11-13 08:00 PM kiennt] PHAN-QUYEN — bản thử: phiếu kế toán → màn ACC16 của phân hệ Kế toán (apps/api/src/phan-he/ke-toan/man-hinh-ke-toan.ts) (đóng góp)
  manual: 'ke-toan.phieu-ke-toan' };

interface Row {
  id: string; docKey: string; docNo: string; docDate: string; total: number; branchCode: string; partnerCode: string | null; partnerName: string | null;
  description: string; counterparty: string; reasonCode: string; employeeCode: string; employeeName: string; phone: string; address: string; invoiceRef: string;
  moneyAccount: string; createdAt: string | null; updatedAt: string | null; createdByName: string; updatedByName: string;
  /** posted = đã ghi sổ; pending = nháp chờ duyệt (nhập Excel, trợ lý đề xuất). */
  status: string;
  /** Loại phiếu của dòng (màn gộp thu, chi). */
  docType: CashType;
  /** [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — dòng từ chứng từ khác (bán, mua, trả hàng…) có tiền: mang số gốc, mở chứng từ gốc (đóng góp) */
  nguon?: 'khac';
  loaiCt?: string;
  /** [2026-12-16 Nguyễn Văn Thủy] PDCKT — bút toán do nghiệp vụ tự sinh (mua hàng, tài sản…) mang chứng từ gốc: không hiện ở Phiếu điều chỉnh kế toán (đóng góp) */
  sourceType?: string | null;
  /** [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — điều chỉnh cho phiếu nào; bị điều chỉnh bởi phiếu nào (đóng góp) */
  adjustOfNo?: string; adjustedBy?: { docNo: string; posted: boolean };
}
type CashType = VoucherType;
const SUBTITLE: Record<CashType, string> = {
  manual: 'Điều chỉnh số dư tài khoản, trích trước, phân bổ, kết chuyển thủ công',
  receipt: 'Thu tiền mặt vào quỹ, ngoài tiền bán hàng đã ghi tự động',
  payment: 'Chi tiền mặt từ quỹ: trả nhà cung cấp, chi phí, nộp tiền vào ngân hàng…',
  bank_receipt: 'Tiền về tài khoản ngân hàng: khách chuyển khoản trả nợ, lãi tiền gửi, nộp tiền mặt…',
  bank_payment: 'Tiền ra khỏi tài khoản ngân hàng: chuyển khoản trả nhà cung cấp, phí ngân hàng, nộp thuế…',
};
const dateTime = dateTimeShort;

/**
 * pair: màn gộp như mẫu chuẩn — "Thu, chi tiền" (receipt + payment) / "Thu, chi tiền gửi" (bank_receipt + bank_payment):
 *   ô lọc Loại phiếu, nút Thu tiền ▾ / Chi tiền ▾ (phiếu thường · theo hoá đơn), cột Loại chứng từ, ô Tổng thu / Tổng chi.
 */
// [2026-12-14 11:30 PM Nguyễn Văn Thủy] CHUNG-TU — tatCa: thẻ Tất cả của màn Chứng từ quỹ — gộp thu / chi tiền mặt và tiền gửi, cột Loại chứng từ ghi rõ tiền mặt hay ngân hàng (đóng góp)
const LOAI_QUY: Partial<Record<CashType, string>> = { receipt: 'Thu tiền mặt', payment: 'Chi tiền mặt', bank_receipt: 'Thu tiền gửi', bank_payment: 'Uỷ nhiệm chi' };
export function CashVouchersPage({ type, pair, tatCa }: { type: CashType; pair?: CashType; tatCa?: boolean }) {
  const meta = VOUCHER_META[type];
  const types: CashType[] = tatCa ? ['receipt', 'payment', 'bank_receipt', 'bank_payment'] : pair ? [type, pair] : [type];
  const [loai, setLoai] = useState<CashType | ''>('');
  const qc = useQueryClient();
  // [2026-11-13 07:30 PM kiennt] PHAN-QUYEN — bản thử: nút theo thao tác của màn phiếu tiền đã đăng ký (Quỹ); máy chủ gác đúng từng lệnh (đóng góp)
  const tt = useScreenActions(MAN_PHIEU_TIEN[type] ?? '');
  const ttPair = useScreenActions(MAN_PHIEU_TIEN[pair ?? type] ?? '');
  const canWrite = Boolean(tt.create || tt.update || tt.cancel || ttPair.create || ttPair.update || ttPair.cancel);
  // [2026-12-29 09:49 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút trên dòng / thanh luôn hiện; khoá kèm lý do theo đúng thao tác (ghi sổ = approve, điều chỉnh = create, huỷ = cancel) của màn loại phiếu dòng đó (đóng góp)
  const qmA = useQuyenMan(MAN_PHIEU_TIEN[type] ?? ''); const qmB = useQuyenMan(MAN_PHIEU_TIEN[pair ?? type] ?? '');
  const khoa = (docType: string, nut: string) => (docType !== type && docType === pair ? qmB : qmA).lyDo(nut);
  const khoaGhi = qmA.lyDo('approve');
  // Danh sách mở ở tháng hiện tại để thấy ngay phiếu vừa lập.
  const filter = useListFilter();
  const { f } = filter;
  type FormMo = { existing?: ExistingVoucher; initial?: VoucherTemplateInput; seq: number; type?: CashType; theoHoaDon?: boolean; hinhThuc?: 'unc' | 'sec_ck' | 'sec_tm' };
  const [form, setForm] = useState<(FormMo & { khoiPhuc?: GiuPhieuTien }) | null>(null);
  // [2026-11-26 06:10 PM Nguyễn Văn Thủy] DOCK — tải lại trang / mất điện: mở lại phiếu thu chi đang dở đúng nội dung (đóng góp)
  const loc = useLocation();
  useMoLaiHopThoai('phieu-tien', loc.pathname, (list) => {
    const g = list[list.length - 1]?.draft as GiuPhieuTien | null;
    const m = g?.meta as FormMo | undefined;
    if (g && m && typeof m.seq === 'number') setForm({ ...m, khoiPhuc: g });
  });
  const [notice, setNotice] = useState<string | null>(null);
  const navigate = useNavigate();
  const [theoHd, setTheoHd] = useState<ChieuTien | null>(null);
  const [xemKhac, setXemKhac] = useState<string | null>(null);
  const templates = useTemplates(type, qmA.can('ke-toan:entry-template-read')).data ?? [];
  const { data: branches } = useBranches();
  const banks = useBankAccounts().data ?? [];

  const q = useQuery({
    queryKey: ['documents', 'voucher', types.join('+'), f],
    // Đã ghi sổ + nháp chờ duyệt (chữ cam, tích rồi bấm Ghi sổ).
    queryFn: async () => {
      const get = (t: CashType, status: string) => api.getPage<Row[]>('/api/v1/documents', { from: f.from, to: f.to, branchCodes: f.branchCodes || undefined, docType: t, status, voucherInfo: true, pageSize: ALL_ROWS }).then((r) => r.data.filter((x) => t !== 'manual' || !x.sourceType).map((x) => ({ ...x, docType: t })));
      // DIEUCHINH — có cả phiếu đã huỷ / đã được điều chỉnh (tra lại; không cộng vào tổng tiền)
      const all = await Promise.all(types.flatMap((t) => [get(t, 'pending'), get(t, 'posted'), get(t, 'cancelled')]));
      // [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — một bảng chứa hết như mẫu (tài liệu 57 mục 2): chứng từ bán, mua, trả hàng… có dòng tiền 111 / 112
      // nằm chung với phiếu tự lập, mang số của chính chứng từ đó (không lập phiếu thứ hai) — thay khối "Thu, chi từ chứng từ khác" (đóng góp)
      if (pair && !tatCa) {
        const kind = type === 'receipt' ? 'cash' : 'bank';
        const mv = await api.get<CashMovement[]>('/api/v1/cash-movements', { kind, from: f.from, to: f.to, ...(f.branchCodes ? { branchCodes: f.branchCodes } : {}) });
        all.push(mv.filter((m) => m.thu || m.chi).map((m): Row => ({
          id: m.id, docKey: '', docNo: m.docNo, docDate: m.postingDate || m.docDate, total: m.thu || m.chi, branchCode: m.branchCode, partnerCode: m.partnerCode, partnerName: m.partnerName,
          description: m.description ?? '', counterparty: '', reasonCode: '', employeeCode: '', employeeName: '', phone: '', address: '', invoiceRef: '', moneyAccount: m.accounts,
          createdAt: null, updatedAt: null, createdByName: '', updatedByName: '', status: m.status === 'error' ? 'error' : 'posted',
          docType: m.thu ? type : pair, nguon: 'khac', loaiCt: `${LOAI_KHAC[m.docType] ?? m.docType} – ${kind === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}`,
        })));
      }
      return all.flat().sort((a, b) => b.docDate.localeCompare(a.docDate) || b.docNo.localeCompare(a.docNo));
    },
    placeholderData: keepPreviousData,
  });
  const load = (id: string) => qc.fetchQuery({ queryKey: ['document', id], queryFn: () => api.get<ExistingVoucher & { signatures?: SignatureInfo[] }>(`/api/v1/documents/${id}`), staleTime: 0 });
  const sorted = (picked: Row[]) => [...picked].sort((a, b) => a.docDate.localeCompare(b.docDate) || a.docNo.localeCompare(b.docNo));
  /** In các phiếu đã chọn: nội dung mới nhất của từng phiếu, mỗi phiếu một trang, theo ngày, số phiếu. */
  const printPicked = async (picked: Row[]): Promise<PrintSheet[]> => {
    if (!picked.length) throw new Error('Chưa tích ô Chọn ở phiếu nào.');
    const docs = await Promise.all(sorted(picked).map((r) => load(r.id)));
    return docs.map((d, i) => ({ type: sorted(picked)[i]!.docType ?? type, docNo: d.docNo, voucher: d.payload, signatures: d.signatures, banks, branchName: branches?.find((b) => b.code === d.payload.branchCode)?.name ?? d.payload.branchCode }));
  };
  // [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — khung danh sách như Mua: chọn nhiều, làm hàng loạt, xem nhanh (đóng góp)
  const { t } = useT();
  const [ttLoc, setTtLoc] = useState('');
  const bl = useBoLoc({ loai, ttLoc }, (v) => { setLoai(v.loai); setTtLoc(v.ttLoc); }, { loai: '' as CashType | '', ttLoc: '' });
  const [nhapEx, setNhapEx] = useState(false);
  const hopTt = (r: Row) => !ttLoc || (ttLoc === 'pending' ? r.status === 'pending' : ttLoc === 'cancelled' ? r.status === 'cancelled' : r.status !== 'pending' && r.status !== 'cancelled');
  /** DIEUCHINH — nhãn trạng thái: Nháp · Đã ghi sổ · Đang điều chỉnh · Đã được điều chỉnh · Đã huỷ · Lỗi. */
  const ttDong = (r: Row): [string, string, string?] => r.status === 'pending' ? ['Nháp', 'ct-tt-nhap', r.adjustOfNo ? `Phiếu điều chỉnh cho ${r.adjustOfNo}` : undefined]
    : r.status === 'error' ? ['Lỗi', 'badge-err'] : r.status === 'cancelled' ? (r.adjustedBy?.posted ? ['Đã được điều chỉnh', 'badge-warn', `Đã đảo bút toán — điều chỉnh bởi ${r.adjustedBy.docNo}`] : ['Đã huỷ', 'badge-gray'])
    : r.adjustedBy ? ['Đang điều chỉnh', 'badge-warn', `Phiếu điều chỉnh ${r.adjustedBy.docNo} còn nháp`] : ['Đã ghi sổ', 'badge-ok', r.adjustOfNo ? `Phiếu điều chỉnh cho ${r.adjustOfNo}` : undefined];
  const ds = (q.data ?? []).filter((r) => (!loai || r.docType === loai) && hopTt(r));
  const ch = useChonDong(ds.filter((r) => r.nguon !== 'khac'), (r) => r.id);
  const [dang, setDang] = useState<Row | null>(null);
  const [dangLam, setDangLam] = useState(false);
  const nb = useNutBang();
  const xemNhanh = useCaoBangKeo(`vl-tien-${types.join('-')}`);
  const moPhieu = async (r: Row) => { if (r.nguon === 'khac') { setXemKhac(r.id); return; } setForm({ existing: await load(r.id), seq: 0, type: r.docType }); };
  const nhanBan = async (r: Row) => {
    const d = await load(r.id);
    const { docNo: _n, docDate: _d, settle: _s, ...rest } = d.payload as VoucherInput;
    const lines = rest.lines.map(({ settleItemId: _a, settleDocNo: _b, settleDocDate: _c, settleTotal: _e, settleRemaining: _f, paymentDiscount: _g, ...l }) => l);
    setForm({ initial: { ...rest, lines, name: '', isActive: true } as VoucherTemplateInput, seq: Date.now(), type: r.docType });
  };
  const lamHangLoat = async (viec: string, list: Row[], fn: (r: Row) => Promise<unknown>) => {
    if (!list.length) { await thongBao({ tieuDe: 'Thông báo', noiDung: `Không có phiếu nào để ${viec}.` }); return; }
    setDangLam(true);
    const loi: string[] = [];
    let ok = 0;
    for (const r of list) { try { await fn(r); ok++; } catch (e) { loi.push(`${r.docNo}: ${errorText(e)}`); } }
    setDangLam(false);
    ch.boChon();
    void qc.invalidateQueries({ queryKey: ['documents'] });
    setNotice(`Đã ${viec} ${ok} phiếu.${loi.length ? ` ${loi.length} phiếu chưa được — ${loi.slice(0, 5).join('; ')}${loi.length > 5 ? '…' : ''}` : ''}`);
  };
  // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — không Bỏ ghi sổ / Xoá: Lập điều chỉnh (phiếu mới) hoặc Huỷ (đảo bút toán, khoá) (đóng góp)
  const lapDc = async (r: Row) => { const e = await load(r.id); setForm({ initial: banSaoDieuChinhPhieu(e) as unknown as VoucherTemplateInput, seq: Date.now(), type: r.docType }); };
  const huyPhieu = async (r: Row) => {
    if (!(await hoiXacNhan({ tieuDe: `Huỷ chứng từ ${r.docNo}`, dongY: 'Huỷ chứng từ', huy: 'Thôi', nguyHiem: true,
      noiDung: r.status === 'pending' ? <>Phiếu nháp chuyển <b>Đã huỷ</b> và khoá; vẫn giữ trong danh sách để tra lại.</>
        : <>Phần mềm <b>đảo toàn bộ bút toán</b> của phiếu <b>{r.docNo}</b> (ghi số âm), phiếu chuyển <b>Đã huỷ</b> và khoá. Muốn sửa số liệu thì bấm <b>Lập điều chỉnh</b> thay vì huỷ.</> }))) return;
    await lamHangLoat('huỷ', [r], (d) => api.post(`/api/v1/vouchers/${d.id}/cancel`, { reason: `Huỷ chứng từ ${d.docNo}` }));
  };
  // Mở form từ sơ đồ quy trình / liên kết: ?them=thu|chi|thu-hd|chi-hd&ht=sec_ck|sec_tm
  const [sp, setSp] = useSearchParams();
  useEffect(() => {
    const t = sp.get('them');
    if (!t || !pair) return;
    const ht = sp.get('ht') as FormMo['hinhThuc'] | null;
    if (t === 'thu') moi(type)(); else if (t === 'chi') moi(pair, false, ht ?? undefined)(); else if (t === 'thu-hd') setTheoHd('thu'); else if (t === 'chi-hd') setTheoHd('chi');
    const n = new URLSearchParams(sp); n.delete('them'); n.delete('ht'); setSp(n, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);
  // [2026-11-11 Nguyễn Văn Thủy] ghi sổ hàng loạt phiếu chờ duyệt (đóng góp)
  const ghiSo = async (list: Row[]) => {
    const loi: string[] = [];
    let ok = 0;
    for (const r of list) {
      try { await api.post(`/api/v1/vouchers/${r.id}/approve`, {}); ok++; } catch (e) { loi.push(`${r.docNo}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    void qc.invalidateQueries({ queryKey: ['documents'] });
    setNotice(`Đã ghi sổ ${ok} phiếu.${loi.length ? ` ${loi.length} phiếu chưa ghi được — ${loi.slice(0, 5).join('; ')}${loi.length > 5 ? '…' : ''}` : ''}`);
  };
  const bankOf = (acc: string) => banks.find((b) => b.accountCode === acc && b.isActive)?.code ?? '';
  const columns: Column<Row>[] = type === 'manual' ? [
                                { key: 'docNo', header: 'Số chứng từ', type: 'code' },
                { key: 'description', header: 'Diễn giải' },
                { key: 'total', header: 'Tổng tiền', type: 'money', sum: true, showZero: true, value: (r) => (r.status === 'cancelled' ? 0 : r.total), render: (r) => (r.status === 'cancelled' ? <s className="muted">{money(r.total)}</s> : money(r.total)) },
                { key: 'branchCode', header: 'Chi nhánh', type: 'code' },
                { key: 'reasonCode', header: 'Lý do', type: 'code' },
                { key: 'employeeCode', header: 'Mã NV', type: 'code' },
                { key: 'employeeName', header: 'Tên NV' },
                { key: 'currency', header: 'Tiền tệ', value: () => 'VND' },
                { key: 'rate', header: 'Tỷ giá', type: 'number', value: () => 1 },
                { key: 'createdAt', header: 'Ngày tạo', value: (r) => dateTime(r.createdAt) },
                { key: 'createdByName', header: 'User tạo' },
                { key: 'docDate', header: 'Ngày chứng từ', type: 'date' },
                { key: 'updatedAt', header: 'Ngày sửa', value: (r) => dateTime(r.updatedAt), hidden: true },
                { key: 'updatedByName', header: 'User sửa', hidden: true },
              ] : [
                // [2026-11-11 Nguyễn Văn Thủy] cột chính theo mẫu chuẩn đứng trước; cột thêm ẩn sẵn, bật ở nút Cột (đóng góp)
                ...(pair || tatCa ? [{ key: 'docType', header: 'Loại chứng từ', width: 130, value: (r: Row) => r.loaiCt ?? LOAI_QUY[r.docType] ?? VOUCHER_META[r.docType]?.title ?? '' } as Column<Row>] : []),
                { key: 'docDate', header: 'Ngày hạch toán', type: 'date', width: 104 },
                { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 130 },
                { key: 'description', header: 'Diễn giải', width: 300 },
                { key: 'total', header: 'Số tiền', type: 'money', sum: true, showZero: true, width: 130, value: (r) => (r.status === 'cancelled' ? 0 : r.total), render: (r) => (r.status === 'cancelled' ? <s className="muted">{money(r.total)}</s> : money(r.total)) },
                { key: 'partnerCode', header: 'Đối tượng', type: 'code', width: 120 },
                { key: 'partnerName', header: 'Tên đối tượng', width: 200 },
                { key: 'counterparty', header: pair ? 'Người nộp / nhận' : type === 'receipt' || type === 'bank_receipt' ? 'Người nộp' : 'Người nhận', width: 160 },
                { key: 'employeeName', header: 'Nhân viên', width: 160, value: (r) => r.employeeName || r.employeeCode },
                { key: 'bank', header: 'Tài khoản ngân hàng', type: 'code', hidden: type === 'receipt' || type === 'payment', value: (r) => bankOf(r.moneyAccount) },
                { key: 'status', header: 'Trạng thái', width: 130, value: (r) => ttDong(r)[0], render: (r) => { const [t, c, tl] = ttDong(r); return <span className={`badge ${c}`} title={tl}>{t}</span>; }, title: 'Nháp = phiếu chưa ghi sổ (chưa có bút toán): mở phiếu bấm Ghi sổ, hoặc tích nhiều phiếu rồi bấm Ghi sổ' },
                { key: 'branchCode', header: 'Chi nhánh', type: 'code', hidden: (branches?.length ?? 0) < 2 },
                { key: 'moneyAccount', header: 'Tài khoản tiền', type: 'code', hidden: true },
                { key: 'reasonCode', header: 'Lý do hạch toán', type: 'code', hidden: true },
                { key: 'invoiceRef', header: 'Số HĐ', type: 'code', hidden: true },
                { key: 'address', header: 'Địa chỉ', hidden: true },
                { key: 'phone', header: 'Điện thoại', hidden: true },
                { key: 'currency', header: 'Tiền tệ', value: () => 'VND', hidden: true },
                { key: 'rate', header: 'Tỷ giá', type: 'number', value: () => 1, hidden: true },
                { key: 'createdAt', header: 'Ngày tạo', value: (r) => dateTime(r.createdAt), hidden: true },
                { key: 'createdByName', header: 'Người tạo', hidden: true },
                { key: 'updatedAt', header: 'Ngày sửa', value: (r) => dateTime(r.updatedAt), hidden: true },
                { key: 'updatedByName', header: 'Người sửa', hidden: true },
              ];

  // Màn gộp: lọc Loại phiếu; mở / lập phiếu theo đúng loại của dòng.
  const shown = (q.data ?? []).filter((r) => !loai || r.docType === loai);
  const sum = (t: CashType) => shown.filter((r) => r.docType === t).reduce((s, r) => s + (Number(r.total) || 0), 0);
  const isBank = type === 'bank_receipt' || type === 'bank_payment';
  const title = tatCa ? 'Chứng từ quỹ' : pair ? (isBank ? 'Thu, chi tiền gửi' : 'Thu, chi tiền') : meta.title;
  const moi = (t: CashType, theoHoaDon = false, hinhThuc?: FormMo['hinhThuc']) => () => setForm({ seq: Date.now(), type: t, theoHoaDon, hinhThuc });
  const addButtons: ToolButton[] = tatCa ? [
    { key: 'thu', label: 'Thu tiền', icon: <Plus size={15} />, onClick: moi('receipt'),
      menu: [{ key: 'thu-tm', label: 'Thu tiền mặt', onClick: moi('receipt') }, { key: 'thu-tg', label: 'Thu tiền gửi', onClick: moi('bank_receipt') }, { key: 'thu-hd', label: 'Thu tiền theo hoá đơn', onClick: moi('receipt', true) }] },
    { key: 'chi', label: 'Chi tiền', icon: <Plus size={15} />, onClick: moi('payment'),
      menu: [{ key: 'chi-tm', label: 'Chi tiền mặt', onClick: moi('payment') }, { key: 'chi-unc', label: 'Uỷ nhiệm chi', onClick: moi('bank_payment') }, { key: 'chi-hd', label: 'Trả tiền theo hoá đơn', onClick: moi('payment', true) }] },
  ] : pair ? [
    // [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — nút như mẫu: theo hoá đơn đi qua màn xem trước (chọn khách hàng / nhà cung cấp, phương thức) (đóng góp)
    { key: 'thu', label: 'Thu tiền', icon: <Plus size={15} />, onClick: moi(type),
      menu: [{ key: 'thu-phieu', label: isBank ? 'Thu tiền' : 'Phiếu thu', onClick: moi(type) }, { key: 'thu-hd', label: 'Thu tiền theo hoá đơn', onClick: () => setTheoHd('thu') },
        ...(isBank ? [{ key: 'thu-ctnb', label: 'Chuyển tiền nội bộ', onClick: () => navigate('/quy/phieu-chuyen-tien') }] : [])] },
    { key: 'chi', label: 'Chi tiền', icon: <Plus size={15} />, onClick: moi(pair),
      menu: [{ key: 'chi-phieu', label: isBank ? 'Chi tiền (uỷ nhiệm chi)' : 'Phiếu chi', onClick: moi(pair) }, { key: 'chi-hd', label: 'Trả tiền theo hoá đơn', onClick: () => setTheoHd('chi') },
        { key: 'chi-dn', label: 'Đề nghị chi', onClick: () => navigate('/cong-no/yeu-cau-thanh-toan') },
        ...(isBank ? [{ key: 'chi-ctnb', label: 'Chuyển tiền nội bộ', onClick: () => navigate('/quy/phieu-chuyen-tien') }] : [])] },
  ] : tt.create ? [{ key: 'add', label: 'Thêm', icon: <Plus size={15} className="text-ok" />, onClick: () => setForm({ seq: Date.now() }) }] : [];

  const hopMo = (<>
      {theoHd && <TheoHoaDon chieu={theoHd} phuongThuc={isBank ? 'tien-gui' : 'tien-mat'} onClose={() => setTheoHd(null)}
        onTiep={(kq) => { setTheoHd(null); setForm({ initial: kq.initial, seq: Date.now(), type: kq.type }); }} />}
      {xemKhac && <DocumentDetail id={xemKhac} onClose={() => setXemKhac(null)} />}
      {form && (() => {
        const onSaved = (docNo: string, docDate: string, addNew: boolean, status?: string) => {
          setNotice(`${status === 'pending' ? 'Đã lưu nháp' : 'Đã ghi sổ'} ${VOUCHER_META[form.type ?? type].title.toLowerCase()} ${docNo}.`);
          setForm(addNew ? { seq: Date.now(), type: form.type } : null);
          filter.widen(docDate);
        };
        // [2026-12-15 01:00 AM Nguyễn Văn Thủy] CHUNG-TU — khoá theo bản + trạng thái: Ghi / Ghi sổ / Bỏ ghi sổ xong form dựng lại ở chế độ xem (đóng góp)
        const key = form.existing ? `${form.existing.id}:${form.existing.version}:${form.existing.status}` : `new-${form.seq}`;
        return type === 'manual'
          ? <ManualVoucherForm key={key} existing={form.existing} initial={form.initial} onClose={() => setForm(null)} onSaved={onSaved}
            onReload={async (id) => { const d = await load(id); setForm({ existing: d, seq: 0, type: form.type }); }}
            onLapDieuChinh={(init) => setForm({ initial: init as unknown as VoucherTemplateInput, seq: Date.now(), type: form.type })} />
          : <CashVoucherForm key={key} type={(form.type ?? type) as Exclude<CashType, 'manual'>} theoHoaDon={form.theoHoaDon} hinhThuc={form.hinhThuc} existing={form.existing} initial={form.initial} onClose={() => setForm(null)} onSaved={onSaved}
            onReload={async (id) => { const d = await load(id); setForm({ existing: d, seq: 0, type: form.type }); filter.widen(d.payload.docDate); }}
            onLapDieuChinh={(init) => setForm({ initial: init as unknown as VoucherTemplateInput, seq: Date.now(), type: form.type })}
            khoiPhuc={form.khoiPhuc} giuKey={`tien:${form.existing?.id ?? `new-${form.seq}`}`} giuMeta={{ existing: form.existing, initial: form.initial, seq: form.seq, type: form.type, theoHoaDon: form.theoHoaDon, hinhThuc: form.hinhThuc } satisfies FormMo} />;
      })()}
  </>);

  // [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — màn "Thu, chi tiền" / "Thu, chi tiền gửi" theo khung danh sách của Mua: nút gọn góc phải (Thêm ▾, làm mới, nhập, xuất, in, cột,
  //   hướng dẫn), cột Chức năng ghim phải (Sửa / Xem ▾ Nhân bản · Ghi sổ · Bỏ ghi sổ · Xoá · In phiếu), tích chọn làm hàng loạt, xem nhanh dòng hạch toán ở dưới.
  //   Bỏ ký trên phần mềm: phiếu in ra giấy, người liên quan ký tay (đóng góp)
  if (pair && !tatCa) {
    const tu = (q.data ?? []).filter(hopTt);
    const daChon = ch.daChon;
    const tong = (t: CashType) => ds.filter((r) => r.docType === t).reduce((x, r) => x + (Number(r.total) || 0), 0);
    const cot: Column<Row>[] = [
      { ...ch.cot, render: (r) => (r.nguon === 'khac' ? null : ch.cot.render?.(r)) },
      ...columns.filter((c) => c.key !== 'status'),
      { key: 'status', header: 'Trạng thái', width: 130, value: (r) => ttDong(r)[0],
        render: (r) => { const [t, c, tl] = ttDong(r); return <span className={`badge ${c}`} title={tl}>{t}</span>; } },
      { key: 'action', header: 'Chức năng', width: 80, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '',
        render: (r) => (r.nguon === 'khac'
          ? <ChucNangDong chinh="Xem" onChinh={() => setXemKhac(r.id)} />
          : <ChucNangDong chinh={r.status === 'pending' ? 'Sửa' : 'Xem'} onChinh={() => void moPhieu(r)}
            phu={<>
              {r.status === 'pending' && <button type="button" className="ct-dong-muc" onClick={() => void moPhieu(r)}>Xem</button>}
              <button type="button" className="ct-dong-muc" onClick={() => void nhanBan(r)}>Nhân bản</button>
              {r.status === 'pending' && <button type="button" className="ct-dong-muc" disabled={!!khoa(r.docType, 'approve')} title={khoa(r.docType, 'approve')} onClick={() => void lamHangLoat('ghi sổ', [r], (d) => api.post(`/api/v1/vouchers/${d.id}/approve`, {}))}>Ghi sổ</button>}
              {r.status === 'posted' && !r.adjustedBy && <button type="button" className="ct-dong-muc" disabled={!!khoa(r.docType, 'create')} title={khoa(r.docType, 'create') ?? "Mở phiếu điều chỉnh (số mới) sao từ phiếu này"} onClick={() => void lapDc(r)}>Lập điều chỉnh</button>}
              {r.status !== 'cancelled' && !(r.adjustedBy && !r.adjustedBy.posted) && <button type="button" className="ct-dong-muc" style={{ color: '#d92d20' }} disabled={!!khoa(r.docType, 'cancel')} title={khoa(r.docType, 'cancel')} onClick={() => void huyPhieu(r)}>Huỷ</button>}
              <PrintButton bare label="In phiếu" screen={VOUCHER_SCREEN[r.docType]} templates={VOUCHER_TEMPLATES[r.docType]} title={`In phiếu ${r.docNo}`} getDocs={() => printPicked([r])} />
            </>} />) },
    ];
    const qThu = qmA.quyen('create'), qChi = qmB.quyen('create');
    const them = { chinh: { key: 'thu', label: isBank ? 'Thu tiền gửi' : 'Phiếu thu', onClick: moi(type), quyen: qThu }, luaChon: [
      { key: 'thu', label: isBank ? 'Thu tiền gửi' : 'Phiếu thu', onClick: moi(type), quyen: qThu },
      { key: 'thu-hd', label: 'Thu tiền khách hàng theo hoá đơn', onClick: () => setTheoHd('thu'), quyen: qThu },
      { key: 'chi', label: isBank ? 'Uỷ nhiệm chi' : 'Phiếu chi', onClick: moi(pair), quyen: qChi },
      { key: 'chi-hd', label: 'Trả tiền nhà cung cấp theo hoá đơn', onClick: () => setTheoHd('chi'), quyen: qChi },
      { key: 'chi-dn', label: 'Đề nghị chi', onClick: () => navigate('/cong-no/yeu-cau-thanh-toan') },
      ...(isBank ? [{ key: 'ctnb', label: 'Chuyển tiền nội bộ', onClick: () => navigate('/quy/phieu-chuyen-tien') }] : []),
    ] };
    return (
      <>
        <PageHeader title={title} code={meta.code} helpKey={meta.helpKey} />
        <KpiTien title={meta.title} total={ds.reduce((x, r) => x + (Number(r.total) || 0), 0)} count={ds.length} from={f.from} to={f.to} thuChi={{ thu: tong(type), chi: tong(pair) }} tk={isBank ? '112' : '111'} />
        <div className="card">
          <ThanhDanhSach huongDan={meta.helpKey} lamMoi={() => void q.refetch()} bang={nb}
            chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => filter.setF((o) => ({ ...o, branchCodes })) }}
            ky={{ from: f.from, to: f.to, onChange: (from, to) => filter.setF((o) => ({ ...o, from, to })) }}
            them={them}
            nhapExcel={nhapPhieu(type) ? () => setNhapEx(true) : undefined}
            boLoc={bl.boLoc(<>
              <div className="field"><label>{t('ketoan:field.type')}</label>
                <select className="select input" value={bl.nhap.loai} onChange={(e) => bl.dat('loai', e.target.value as CashType | '')}>
                  {[{ key: '', ten: t('ketoan:choice.all'), so: tu.length }, { key: type, ten: isBank ? 'Thu tiền gửi' : 'Thu tiền', so: tu.filter((r) => r.docType === type).length }, { key: pair, ten: isBank ? 'Chi tiền gửi' : 'Chi tiền', so: tu.filter((r) => r.docType === pair).length }]
                    .map((m) => <option key={m.key} value={m.key}>{m.ten} ({m.so})</option>)}
                </select></div>
              <div className="field"><label>{t('ketoan:status')}</label>
                <select className="select input" value={bl.nhap.ttLoc} onChange={(e) => bl.dat('ttLoc', e.target.value)}>
                  {[{ key: '', ten: t('ketoan:choice.all'), so: (q.data ?? []).length }, { key: 'pending', ten: 'Nháp', so: (q.data ?? []).filter((r) => r.status === 'pending').length }, { key: 'posted', ten: 'Đã ghi sổ', so: (q.data ?? []).filter((r) => r.status !== 'pending' && r.status !== 'cancelled').length }, { key: 'cancelled', ten: 'Đã huỷ / đã được điều chỉnh', so: (q.data ?? []).filter((r) => r.status === 'cancelled').length }]
                    .map((m) => <option key={m.key} value={m.key}>{m.ten} ({m.so})</option>)}
                </select></div>
            </>)}
            chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
              <button type="button" className="btn btn-sm" disabled={(dangLam) || !!khoaGhi} title={khoaGhi ?? "Ghi sổ các phiếu nháp đã chọn"} onClick={() => void lamHangLoat('ghi sổ', daChon.filter((r) => r.status === 'pending'), (d) => api.post(`/api/v1/vouchers/${d.id}/approve`, {}))}>Ghi sổ</button>
              <span className="muted" title="Theo quy định: chứng từ đã ghi sổ không bỏ ghi sổ, không xoá — mở từng phiếu để Lập điều chỉnh hoặc Huỷ">Lập điều chỉnh / Huỷ hàng loạt: đang phát triển theo nghiệp vụ</span>
              <PrintButton bare label="In" screen={VOUCHER_SCREEN[type]} templates={VOUCHER_TEMPLATES[type]} getDocs={() => printPicked(daChon)} />
            </> }} />
          {notice && <div className="alert alert-ok" style={{ margin: 8 }}>{notice}</div>}
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : (<>
            <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey={`voucher-list-${types.join('-')}-v3`} exportName={`${isBank ? 'thu-chi-tien-gui' : 'thu-chi-tien'}-${f.from}-${f.to}`}
              rows={ds} rowKey={(r) => r.id} onRowClick={(r) => setDang(r)} onRowDoubleClick={(r) => void moPhieu(r)} rowClassName={(r) => dongChungTu(r.status === 'pending' ? 'draft' : r.status)} maxHeight={xemNhanh.maxHeight}
              emptyText="Chưa có phiếu thu, chi trong khoảng này" columns={cot} />
            {ds.length > 0 && xemNhanh.vach}
            {ds.length > 0 && <ChiTietChungTu id={dang && ds.some((r) => r.id === dang.id) ? dang.id : null} />}
          </>)}
        </div>
        {hopMo}
        {nhapEx && nhapPhieu(type) && <NhapExcelWizard loai={nhapPhieu(type)!} onClose={() => setNhapEx(false)} />}
      </>
    );
  }

  return (
    <VoucherListPage
      chiTiet
      kpi={<KpiTien title={meta.title} total={shown.reduce((s, r) => s + (Number(r.total) || 0), 0)} count={shown.length} from={f.from} to={f.to} thuChi={tatCa ? { thu: sum('receipt') + sum('bank_receipt'), chi: sum('payment') + sum('bank_payment') } : pair ? { thu: sum(type), chi: sum(pair) } : undefined}
        tk={tatCa ? null : type === 'receipt' || type === 'payment' ? '111' : type === 'bank_receipt' || type === 'bank_payment' ? '112' : null} />}
      title={title} code={meta.code} subtitle={tatCa ? 'Mọi phiếu thu, chi tiền mặt và tiền gửi trong kỳ: lọc theo loại, bấm đúp mở phiếu' : pair ? 'Phiếu thu và phiếu chi trong kỳ: lọc theo loại phiếu, bấm một dòng xem dòng hạch toán, bấm đúp mở phiếu' : SUBTITLE[type]} helpKey={meta.helpKey}
      filter={filter} query={{ ...q, data: q.data ? shown : undefined, queryKey: ['documents', 'voucher', types.join('+')] }} columns={columns} storageKey={`voucher-list-${types.join('-')}-v2`} canWrite={canWrite}
      notice={notice} setNotice={setNotice}
      addButtons={addButtons}
      onOpen={async (r) => { if (r.nguon === 'khac') { setXemKhac(r.id); return; } setForm({ existing: await load(r.id), seq: 0, type: r.docType }); }}
      onCopy={async (r) => {
        if (r.nguon === 'khac') { setNotice(`${r.docNo} là chứng từ của phân hệ khác — nhân bản ở phân hệ đó.`); return; }
        // Copy: lập phiếu mới điền sẵn nội dung phiếu đã chọn (ngày hôm nay, số mới; bỏ phần thanh toán chứng từ).
        const d = await load(r.id);
        const { docNo: _n, docDate: _d, settle: _s, ...rest } = d.payload as VoucherInput;
        const lines = rest.lines.map(({ settleItemId: _a, settleDocNo: _b, settleDocDate: _c, settleTotal: _e, settleRemaining: _f, ...l }) => l);
        setForm({ initial: { ...rest, lines, name: '', isActive: true } as VoucherTemplateInput, seq: Date.now(), type: r.docType });
      }}
      // [2026-12-15 11:40 AM Võ Hoàng] PHASE-047 — S047-41: khuôn MH11 (§3g) cho Chứng từ quỹ / phiếu đơn lẻ — Loại phiếu vào Bộ lọc; Nhập Excel lên thanh; Lập từ mẫu vào Thêm ▾; Ghi sổ, In các phiếu đã chọn trên thanh "Đã chọn N" (đóng góp)
      boLoc={tatCa ? bl.boLoc(
        <select className="select input" value={bl.nhap.loai} title="Loại phiếu" onChange={(e) => bl.dat('loai', e.target.value as CashType | '')}>
          <option value="">Loại phiếu: Tất cả</option>
          {types.map((t) => <option key={t} value={t}>{LOAI_QUY[t]}</option>)}
        </select>) : undefined}
      nhapExcel={nhapPhieu(type) ? () => setNhapEx(true) : undefined}
      // [2026-12-29 10:27 PM Nguyễn Văn Thủy] Đ2 — Lập từ mẫu luôn hiện, khung khoá theo quyền Thêm (đóng góp)
      themLuaChon={templates.map((t) => ({ key: `mau-${t.code}`, label: `${t.code} — ${t.name}`, onClick: () => setForm({ initial: t.voucher, seq: Date.now() }) }))}
      thaoTacDong={(picked, run) => (
        <>
          {picked.some((r) => r.status === 'pending') && <button type="button" className="btn btn-sm" disabled={!!khoaGhi} title={khoaGhi ?? "Ghi sổ các phiếu chờ duyệt đã tích (phiếu nhập Excel…); phiếu lỗi báo riêng, phiếu khác vẫn ghi"} onClick={() => run(() => ghiSo(picked.filter((r) => r.status === 'pending')))}><BookCheck size={15} /> Ghi sổ {picked.filter((r) => r.status === 'pending').length}</button>}
          <PrintButton screen={VOUCHER_SCREEN[type]} templates={VOUCHER_TEMPLATES[type]} label="In các phiếu đã chọn" getDocs={() => printPicked(picked)} />
        </>
      )}
    >
      {hopMo}
      {nhapEx && nhapPhieu(type) && <NhapExcelWizard loai={nhapPhieu(type)!} onClose={() => setNhapEx(false)} />}
    </VoucherListPage>
  );
}
