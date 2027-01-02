/**
 * Số dư tài khoản đầu kỳ (ACC15): nhập một lần khi bắt đầu dùng phần mềm (hoặc khi đưa thêm chi nhánh vào).
 * Mỗi chi nhánh một phiếu "Số dư đầu kỳ"; sửa được, huỷ được như phiếu kế toán. Nhập tay, dán từ Excel, hoặc nhập tệp Excel.
 *
 * [2026-11-26 08:00 PM Nguyễn Văn Thủy] SO-DU — (quy trình 3 bước nay ở nút Hướng dẫn); thẻ theo nhóm (tiền mặt, tiền gửi,
 * công nợ KH / NCC, nhân viên, khác); bảng số dư theo tài khoản × đối tượng (thấy ngay đã nhập gì); ô Kiểm tra (cân Nợ – Có, cùng ngày
 * chốt, TK cân đối còn dư); dòng sai / đáng ngờ báo tại chỗ. Báo cáo luôn hiện phiếu số dư ở dòng "Số dư đầu kỳ" kể cả khi khoảng
 * ngày chứa ngày chốt (report.repository) (đóng góp)
 */
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { nhapLoai } from '@/lib/nhapExcel';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import type { OpeningInput } from '@ketoan/contracts';
import { api, errorText } from '@/lib/api';
import { date, money } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { useScreenActions } from '@/lib/screenActions';
import { PageHeader } from '@/components/PageHeader';
import { useBranches, BranchPicker } from '@/components/filters';
import { DataGrid, type Column } from '@/components/DataGrid';
import { Empty, ErrorBox, Field, Loading, Modal, StatusBadge, useViewAgain } from '@/components/ui';
import { DocumentDetail } from '../../../features/documents/DocumentDetail';
import { AccountPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { NgayInput } from '@/components/NgayInput';
// [2026-12-15 11:18 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) cho ACC15 — ThanhDanhSach thay nút ở dòng tiêu đề: Thêm ▾ (Nhập số dư đầu kỳ) · Làm mới
//   · Nhập Excel · Xuất · In · Cột · Hướng dẫn; nút nhóm + nút Theo tài khoản / Theo phiếu thành một hàng thẻ (TheDanhSach, thẻ cuối "Theo phiếu");
//   bảng thô Theo phiếu → DataGrid, nút Bút toán trên dòng thành việc trên dòng đã tích (useChonDong); hộp nhập số dư giữ nguyên (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { TheDanhSach, ThanhDanhSach, useChonDong, useNutBang, BangDong } from '@/components/khung';

interface Row { id: string; docKey: string; docNo: string; docDate: string; total: number; status: string; branchCode: string; description: string; version: number }
interface Existing { id: string; docKey: string; docNo: string; status: string; version: number; payload: OpeningInput }
interface Account { code: string; name: string; trackPartner: boolean; isDebt?: boolean; normalSide: string }
// [2027-01-02 09:30 AM Nguyễn Văn Thủy] SO-DU — dòng số dư có Mã khoản mục, Mã bộ phận (bảng theo tài khoản, hộp nhập, dán Excel, nhập tệp) (đóng góp)
interface LineDraft { account: string; partner: string; costItem: string; department: string; debit: string; credit: string; giu?: { employee?: string; contract?: string; debitFc?: number; creditFc?: number } }
interface Dim { code: string; name: string; isActive?: boolean }

const blank = (account = ''): LineDraft => ({ account, partner: '', costItem: '', department: '', debit: '', credit: '' });
/** Số dư chuyển đổi có dòng dưới 1 đồng (0,0002…): hiện đúng số lẻ như tệp, không làm tròn thành trống. */
const soLe = (v: number) => (v && Math.abs(v) < 1 ? v.toLocaleString('vi-VN', { maximumFractionDigits: 6 }) : money(v));
// dấu chấm = nghìn, dấu phẩy = số lẻ (như số hiện trên màn): 0,0002 giữ đúng số lẻ của số dư chuyển đổi
const parseAmount = (s: string): number => { let x = String(s).replace(/\s/g, ''); x = (x.match(/,/g) ?? []).length > 1 ? x.replace(/,/g, '') : x.replace(/\./g, '').replace(',', '.'); return Number(x) || 0; };
const show = (s: string): string => (parseAmount(s) ? soLe(parseAmount(s)) : '');
/** Doanh thu, chi phí (loại 5–8) và 911: không có số dư (kết chuyển hết về 911 cuối kỳ). */
const laiLo = (a: string) => /^[5-8]/.test(a) || a.startsWith('911');
const isoNgay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const cuoiThangTruoc = () => { const n = new Date(); return isoNgay(new Date(n.getFullYear(), n.getMonth(), 0)); };
const ngaySau = (iso: string) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + 1); return isoNgay(d); };
const laCuoiThang = (iso: string) => Boolean(iso) && ngaySau(iso).endsWith('-01');

/** Nhóm tài khoản trên màn (thẻ). goiY = tài khoản điền sẵn ở dòng đầu khi bấm "Nhập số dư" từ thẻ đó. */
const NHOM: { k: string; label: string; p?: string[]; goiY?: string }[] = [
  { k: '', label: 'Tất cả' },
  { k: 'tien-mat', label: 'Tiền mặt', p: ['111'], goiY: '1111' },
  { k: 'tien-gui', label: 'Tiền gửi ngân hàng', p: ['112', '113'], goiY: '1121' },
  { k: 'khach-hang', label: 'Công nợ khách hàng', p: ['131'], goiY: '1311' },
  { k: 'nha-cung-cap', label: 'Công nợ nhà cung cấp', p: ['331'], goiY: '3311' },
  { k: 'nhan-vien', label: 'Tạm ứng, nhân viên', p: ['141', '334'], goiY: '141' },
];
const nhomCua = (acc: string) => NHOM.find((n) => n.p?.some((x) => acc.startsWith(x)))?.k ?? 'khac';

/** Lỗi (chặn ghi) / cảnh báo (vẫn ghi được) của một dòng số dư — cùng luật với máy chủ (voucher.service fromOpening) và trình nhập Excel. */
function kiemDong(l: LineDraft, acc: Account | undefined): { loi?: string; canhBao?: string } {
  if (!l.account) return {};
  if (!acc) return { loi: 'Chưa có trong danh mục tài khoản chi tiết (tài khoản tổng hợp không nhập số dư)' };
  if (laiLo(l.account)) return { loi: 'Doanh thu / chi phí / 911 không có số dư — lãi lỗ luỹ kế ghi vào 4211 / 4212' };
  const no = parseAmount(l.debit);
  const co = parseAmount(l.credit);
  if (/^11[123]/.test(l.account) && co) return { loi: 'Tiền chỉ có Dư Nợ (số tiền đang có), không nhập Dư Có' };
  if ((acc.trackPartner || acc.isDebt) && !l.partner.trim() && (no || co)) return { canhBao: 'Tài khoản theo dõi đối tượng: dòng chưa có Mã đối tượng' };
  if (/^15[2-6]/.test(l.account)) return { canhBao: 'Hàng tồn kho: số này phải khớp tổng giá trị tồn đầu kỳ theo mặt hàng' };
  if (/^(211|212|213|214|242)/.test(l.account)) return { canhBao: 'TSCĐ / CCDC / chờ phân bổ: khai thêm thẻ (nguyên giá, luỹ kế) để tính khấu hao, phân bổ — số ở đây phải khớp tổng các thẻ' };
  if (acc.normalSide === 'debit' && co) return { canhBao: 'Tài khoản này thường chỉ có Dư Nợ — kiểm tra lại bên ghi' };
  if (acc.normalSide === 'credit' && no) return { canhBao: 'Tài khoản này thường chỉ có Dư Có — kiểm tra lại bên ghi' };
  return {};
}


interface DongSoDu { key: string; docId: string; docNo: string; docDate: string; branchCode: string; account: string; partner: string; costItem: string; department: string; employee: string; contract: string; debit: number; credit: number; debitFc: number; creditFc: number; nhom: string }

export function OpeningBalancesPage() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const tt = useScreenActions('ke-toan.so-du-dau-ky'); // [2026-11-13 08:00 PM kiennt] NT-HT-003 — nút theo thao tác màn ACC15 (đóng góp)
  const [params, setParams] = useSearchParams();
  const nhom = params.get('nhom') ?? '';
  const chonNhom = (k: string) => { const n = new URLSearchParams(params); if (k) n.set('nhom', k); else n.delete('nhom'); setParams(n, { replace: true }); };
  const [xem, setXem] = useState<'tai-khoan' | 'phieu'>('tai-khoan');
  // Khung quy trình mặc định ĐÓNG, cần mới bấm mở; nhớ lựa chọn theo máy.
  const [form, setForm] = useState<{ existing?: Existing; goiY?: string } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['documents', 'opening'], queryFn: () => api.getPage<Row[]>('/api/v1/documents', { docType: 'opening', pageSize: 200 }), placeholderData: keepPreviousData });
  const rows = q.data?.data ?? [];
  const hieuLuc = useMemo(() => rows.filter((r) => r.status !== 'cancelled'), [rows]);
  const { data: branches } = useBranches();
  const tenCn = useMemo(() => new Map((branches ?? []).map((b) => [b.code, b.name])), [branches]);
  const { data: accounts = [] } = useQuery({ queryKey: ['accounts', 'posting'], queryFn: () => api.get<Account[]>('/api/v1/accounts', { postingOnly: true }), staleTime: 60_000 });
  const tenTk = useMemo(() => new Map(accounts.map((a) => [a.code, a.name])), [accounts]);
  // Chi tiết các phiếu đang hiệu lực (mỗi chi nhánh thường một phiếu) → bảng số dư theo tài khoản × đối tượng.
  const chiTiet = useQuery({
    queryKey: ['document', 'opening-chi-tiet', hieuLuc.map((r) => `${r.id}:${r.version}`).join(',')], enabled: hieuLuc.length > 0, staleTime: 30_000,
    queryFn: () => Promise.all(hieuLuc.map((r) => api.get<Existing>(`/api/v1/documents/${r.id}`))),
  });
  const dong: DongSoDu[] = useMemo(() => (chiTiet.data ?? []).flatMap((d) => d.payload.lines.map((l, i) => ({
    key: `${d.id}-${i}`, docId: d.id, docNo: d.docNo, docDate: d.payload.docDate, branchCode: d.payload.branchCode,
    account: l.accountCode, partner: l.partnerCode ?? '', costItem: l.costItem ?? '', department: l.department ?? '', employee: l.employee ?? '', contract: l.contract ?? '', debit: l.debit, credit: l.credit, debitFc: l.debitFc ?? 0, creditFc: l.creditFc ?? 0, nhom: nhomCua(l.accountCode),
  }))), [chiTiet.data]);
  // [2027-01-02 11:00 AM Nguyễn Văn Thủy] SO-DU — tên đối tượng tra MỘT lần cho cả bảng (trước tra từng dòng: 7.704 dòng số dư chuyển đổi bắn hàng nghìn lệnh tìm, cả web chậm) (đóng góp)
  const maDt = useMemo(() => [...new Set(dong.map((r) => r.partner).filter(Boolean))].sort(), [dong]);
  const tenDt = useQuery({ queryKey: ['partners', 'ten-so-du', maDt.length, maDt[0], maDt[maDt.length - 1]], enabled: maDt.length > 0, staleTime: 5 * 60_000,
    queryFn: async () => new Map(Object.entries((await api.post<{ names: Record<string, string> }>('/api/v1/partners/exists', { codes: maDt })).names ?? {})) }).data;
  // [2026-11-27 10:40 AM Nguyễn Văn Thủy] SO-DU — phần lệch Nợ / Có của phiếu tự vào TK trung gian 999; phiếu CŨ đã ghi phần lệch vào TK thật
  // (vd 1111 → tiền mặt bị dư Có) thì báo đỏ, mở phiếu bấm Sửa → Ghi lại là chuyển sang 999 (đóng góp)
  const ngayChot = [...new Set(hieuLuc.map((r) => r.docDate))].sort();
  const ngayChung = ngayChot.length === 1 ? ngayChot[0]! : '';
  const hienThi = dong.filter((r) => !nhom || r.nhom === nhom);
  const demNhom = (k: string) => dong.filter((r) => !k || r.nhom === k).length;
  const nhomDang = NHOM.find((n) => n.k === nhom);

  const open = async (id: string) => {
    setLoadError(null);
    try {
      setForm({ existing: await qc.fetchQuery({ queryKey: ['document', id], queryFn: () => api.get<Existing>(`/api/v1/documents/${id}`), staleTime: 0 }) });
    } catch (e) {
      setLoadError(errorText(e));
    }
  };

  // [2027-01-02 10:00 AM Nguyễn Văn Thủy] SO-DU — đủ mọi cột của tệp số dư chuyển đổi (chi nhánh, khoản mục, tài khoản, nhân viên, Nợ, hợp đồng, bộ phận, đối tượng, Có, ngoại tệ); cột nào không cần thì ẩn ở nút Cột (đóng góp)
  const cot: Column<DongSoDu>[] = [
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 110, title: 'Chi nhánh của phiếu số dư', render: (r) => <span title={tenCn.get(r.branchCode) ?? ''}>{r.branchCode}</span> },
    { key: 'costItem', header: 'Mã khoản mục', type: 'code', width: 110, title: 'Khoản mục của dòng số dư (danh mục Khoản mục)' },
    { key: 'account', header: 'Tài khoản', type: 'code', width: 90, title: 'Tài khoản chi tiết' },
    { key: 'tenTk', header: 'Tên tài khoản', width: 200, value: (r) => tenTk.get(r.account) ?? '' },
    { key: 'employee', header: 'Mã nhân viên', type: 'code', width: 110, title: 'Nhân viên của dòng số dư (danh mục Nhân viên)' },
    { key: 'debit', header: 'Dư Nợ', type: 'money', width: 140, sum: true, title: 'Số dư bên Nợ tại ngày chốt', render: (r) => soLe(r.debit) },
    { key: 'contract', header: 'Mã hợp đồng', type: 'code', width: 110, title: 'Hợp đồng của dòng số dư (danh mục Hợp đồng)' },
    { key: 'department', header: 'Mã bộ phận', type: 'code', width: 110, title: 'Bộ phận của dòng số dư (danh mục Bộ phận)' },
    { key: 'partner', header: 'Mã đối tượng', type: 'code', width: 120, title: 'Khách hàng / nhà cung cấp / nhân viên / đơn vị nội bộ của dòng' },
    { key: 'tenDt', header: 'Tên đối tượng', width: 200, value: (r) => (r.partner ? tenDt?.get(r.partner) ?? '' : '') },
    { key: 'credit', header: 'Dư Có', type: 'money', width: 140, sum: true, title: 'Số dư bên Có tại ngày chốt', render: (r) => soLe(r.credit) },
    { key: 'creditFc', header: 'FC Có', type: 'money', width: 100, sum: true, title: 'Số dư Có ngoại tệ' },
    { key: 'debitFc', header: 'Nợ FC', type: 'money', width: 100, sum: true, title: 'Số dư Nợ ngoại tệ' },
    { key: 'docDate', header: 'Ngày chốt', type: 'date', width: 100, title: 'Ngày chốt số dư của phiếu' },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120, title: 'Bấm để mở phiếu số dư', render: (r) => <a href="#" onClick={(e) => { e.preventDefault(); void open(r.docId); }}>{r.docNo}</a> },
  ];

  const coQuyen = can('documents:write') && tt.create;
  const demBtn = (k: string) => (dong.length > 0 ? <span className="so-du-dem">{demNhom(k)}</span> : null);
  const { t } = useT();
  const nb = useNutBang();
  const [nhapExcel, setNhapExcel] = useState(false);
  const ch = useChonDong(rows, (r) => r.id);
  const mot = ch.so === 1 ? ch.daChon[0] : undefined;
  const cotPhieu: Column<Row>[] = [
    ch.cot,
    { key: 'docDate', header: 'Ngày chốt số dư', type: 'date' },
    { key: 'docNo', header: 'Số chứng từ', type: 'code' },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', render: (r) => <span title={tenCn.get(r.branchCode) ?? ''}>{r.branchCode}</span> },
    { key: 'description', header: 'Diễn giải' },
    { key: 'total', header: 'Tổng số dư', type: 'money', showZero: true },
    { key: 'status', header: 'Trạng thái', render: (r) => <StatusBadge status={r.status} /> },
  ];
  const the = xem === 'phieu' ? 'phieu' : nhom;

  return (
    <>
      <PageHeader
        title="Số dư tài khoản"
        code="ACC15"
        subtitle="Số dư đầu kỳ của từng tài khoản, từng đối tượng khi bắt đầu dùng phần mềm"
        helpKey="so-du-tai-khoan"
      />
      {notice && <div className="alert alert-ok" style={{ marginBottom: 10 }}>{notice}</div>}

      {/* [2026-11-29 Nguyễn Văn Thủy] SO-DU — bỏ khung Quy trình (nội dung ở nút Hướng dẫn) và ô Kiểm tra cho màn gọn, ít chữ (đóng góp) */}
      <div className="card">
        <TheDanhSach ds={[...NHOM.map((n) => [n.k, <span key={n.k} title={n.p ? `Tài khoản ${n.p.join(', ')}` : 'Mọi tài khoản'}>{n.label}{demBtn(n.k)}</span>] as const),
          ['khac', <span key="khac" title="Các tài khoản còn lại (kho, tài sản, thuế, vốn…)">Tài khoản khác{demBtn('khac')}</span>] as const,
          ['phieu', <span key="phieu" title="Theo tài khoản: đã nhập số dư những tài khoản, đối tượng nào · Theo phiếu: mỗi chi nhánh một phiếu">Theo phiếu</span>] as const]}
          chon={the} onChon={(k) => { ch.boChon(); if (k === 'phieu') setXem('phieu'); else { setXem('tai-khoan'); chonNhom(k); } }} />
        <ThanhDanhSach huongDan="so-du-tai-khoan" bang={nb} lamMoi={() => { void q.refetch(); void chiTiet.refetch(); }}
          them={coQuyen ? { chinh: { key: 'nhap-so-du', label: 'Nhập số dư đầu kỳ', onClick: () => { setNotice(null); setForm({ goiY: nhomDang?.goiY }); } }, luaChon: [] } : undefined}
          nhapExcel={coQuyen ? () => setNhapExcel(true) : undefined}
          chon={xem === 'phieu' ? { so: ch.so, boChon: ch.boChon, thaoTac: <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? 'Xem bút toán ghi sổ của phiếu' : t('ketoan:hint.select_row')} onClick={() => mot && setDetailId(mot.id)}>Bút toán</button> } : undefined} />
        <ErrorBox error={q.error ? errorText(q.error) : chiTiet.error ? errorText(chiTiet.error) : loadError} />
        {/* [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#37 — lời nhắc trỏ đúng nút đang có (+ Thêm, Nhập từ Excel); quy trình 3 bước ở nút Hướng dẫn (đóng góp) */}
        {q.isLoading ? <Loading /> : rows.length === 0 ? <Empty text="Chưa nhập số dư đầu kỳ. Bấm “+ Thêm” để nhập tay, hoặc “Nhập từ Excel” trên thanh công cụ. Các bước làm xem ở nút Hướng dẫn." /> : xem === 'tai-khoan' ? (
          chiTiet.isLoading ? <Loading /> : (
            <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc15-so-du-v1" exportName="so-du-dau-ky" exportTitle="SỐ DƯ TÀI KHOẢN ĐẦU KỲ" rows={hienThi} rowKey={(r) => r.key} columns={cot}
              onRowDoubleClick={(r) => void open(r.docId)} footerLabel="Cộng"
              emptyText={nhom ? `Chưa có số dư ${(nhomDang?.label ?? 'tài khoản khác').toLowerCase()} — bấm “Nhập số dư đầu kỳ”` : 'Chưa có số dư'} />
          )
        ) : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc15-phieu-v1" rows={rows} rowKey={(r) => r.id} columns={cotPhieu} footerLabel={false}
            onRowClick={(r) => void open(r.id)} rowClassName={(r) => (r.status === 'cancelled' ? 'muted' : '')} />
        )}
      </div>
      {form && <OpeningForm existing={form.existing} goiY={form.goiY} ngayChung={ngayChung} onClose={() => setForm(null)} onSaved={(docNo) => { setForm(null); setNotice(`Đã ghi sổ số dư đầu kỳ ${docNo}. Xem lại ở bảng bên dưới; sổ, báo cáo hiện số này ở dòng Số dư đầu kỳ.`); }} />}
      {detailId && <DocumentDetail id={detailId} onClose={() => setDetailId(null)} />}
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('so-du-tai-khoan')!} onClose={() => setNhapExcel(false)} />}
    </>
  );
}

function OpeningForm({ existing, goiY, ngayChung, onClose, onSaved }: { existing?: Existing; goiY?: string; ngayChung: string; onClose: () => void; onSaved: (docNo: string) => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const p = existing?.payload;
  const tt = useScreenActions('ke-toan.so-du-dau-ky'); // [2026-11-13 08:00 PM kiennt] NT-HT-003 — sửa / huỷ theo thao tác màn ACC15 (đóng góp)
  const readOnly = existing?.status === 'cancelled' || (existing ? !tt.update : !tt.create);
  const { data: branches } = useBranches();
  const { data: accounts = [] } = useQuery({ queryKey: ['accounts', 'posting'], queryFn: () => api.get<Account[]>('/api/v1/accounts', { postingOnly: true }), staleTime: 60_000 });
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.code, a])), [accounts]);
  const costItems = useQuery({ queryKey: ['dimensions', 'cost_item'], queryFn: () => api.get<Dim[]>('/api/v1/dimensions/cost_item'), staleTime: 60_000 }).data ?? [];
  const departments = useQuery({ queryKey: ['dimensions', 'department'], queryFn: () => api.get<Dim[]>('/api/v1/dimensions/department'), staleTime: 60_000 }).data ?? [];
  const dsKm = useMemo(() => costItems.filter((d) => d.isActive !== false).map((d) => ({ code: d.code, name: d.name })), [costItems]);
  const dsBp = useMemo(() => departments.filter((d) => d.isActive !== false).map((d) => ({ code: d.code, name: d.name })), [departments]);

  const [h, setH] = useState({
    branchCode: p?.branchCode ?? '',
    // Phiếu mới: cùng ngày chốt với các phiếu đã có; chưa có thì cuối tháng trước.
    docDate: p?.docDate ?? (ngayChung || cuoiThangTruoc()),
    description: p?.description ?? 'Số dư đầu kỳ',
  });
  const [lines, setLines] = useState<LineDraft[]>(
    p?.lines.length ? p.lines.map((l) => ({ giu: { employee: l.employee, contract: l.contract, debitFc: l.debitFc, creditFc: l.creditFc }, account: l.accountCode, partner: l.partnerCode ?? '', costItem: l.costItem ?? '', department: l.department ?? '', debit: l.debit ? soLe(l.debit) : '', credit: l.credit ? soLe(l.credit) : '' })) : [blank(goiY), blank(), blank()],
  );
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const set = (patch: Partial<typeof h>) => setH((x) => ({ ...x, ...patch }));
  const setLine = (i: number, patch: Partial<LineDraft>) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const branchCode = h.branchCode || branches?.find((b) => b.isActive)?.code || '';

  const filled = lines.filter((l) => l.account && (parseAmount(l.debit) || parseAmount(l.credit)));
  const totalDebit = filled.reduce((s, l) => s + parseAmount(l.debit), 0);
  const totalCredit = filled.reduce((s, l) => s + parseAmount(l.credit), 0);
  const diff = totalDebit - totalCredit;
  const kiem = lines.map((l) => kiemDong(l, accountMap.get(l.account)));
  const soLoi = kiem.filter((k) => k.loi).length;

  /** Đọc bảng dán từ Excel: mỗi dòng 4 cột cách nhau bằng tab (Tài khoản, Mã đối tượng, Dư Nợ, Dư Có). */
  const applyPaste = () => {
    const parsed = pasteText
      .split(/\r?\n/)
      .map((row) => row.split('\t').map((c) => c.trim()))
      .filter((c) => /^\d{3,}/.test(c[0] ?? ''))
      .map((c) => ({ account: c[0]!, partner: c[1] ?? '', debit: show(c[2] ?? ''), credit: show(c[3] ?? ''), costItem: c[4] ?? '', department: c[5] ?? '' }));
    if (parsed.length) setLines(parsed);
    setPasting(false);
    setPasteText('');
  };

  const body = (): OpeningInput => ({
    branchCode,
    docDate: h.docDate,
    description: h.description,
    lines: filled.map((l) => ({ debitFc: l.giu?.debitFc, creditFc: l.giu?.creditFc, employee: l.giu?.employee, contract: l.giu?.contract, accountCode: l.account.trim(), partnerCode: l.partner.trim() || undefined, costItem: l.costItem.trim() || undefined, department: l.department.trim() || undefined, debit: parseAmount(l.debit), credit: parseAmount(l.credit) })),
  });
  const viewAgain = useViewAgain();
  const save = useMutation({
    mutationFn: () => (existing ? api.put<{ docNo: string }>(`/api/v1/opening-balances/${existing.id}`, body()) : api.post<{ docNo: string }>('/api/v1/opening-balances', body())),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['documents'] }); void qc.invalidateQueries({ queryKey: ['document'] }); if (existing) viewAgain[1](); else onSaved(r.docNo); },
  });
  const cancel = useMutation({
    mutationFn: (reason: string) => api.post('/api/v1/documents/cancel', { docKey: existing!.docKey, reason }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['documents'] }); void qc.invalidateQueries({ queryKey: ['document'] }); onClose(); },
  });
  // Vì sao chưa ghi được — hiện ngay cạnh nút Ghi sổ (không để người dùng đoán).
  const lyDo = readOnly ? '' : !branchCode ? 'Chưa chọn chi nhánh' : !h.docDate ? 'Chưa chọn ngày chốt số dư' : filled.length === 0 ? 'Chưa có dòng số dư nào (tài khoản + số tiền)'
    : soLoi ? `${soLoi} dòng đang báo đỏ — sửa trước khi ghi` : '';
  const canSave = !readOnly && !lyDo;
  const ngayKhac = !readOnly && ngayChung && h.docDate && h.docDate !== ngayChung;

  return (
    <Modal viewAgain={viewAgain} viewFirst={Boolean(existing)}
      wide
      helpKey="so-du-tai-khoan"
      title={existing ? `Số dư đầu kỳ ${existing.docNo}${existing.status === 'cancelled' ? ' (đã huỷ)' : ''}` : 'Nhập số dư đầu kỳ'}
      onClose={onClose}
      footer={
        <>
          {existing && existing.status !== 'cancelled' && tt.cancel && <button data-view-ok className="btn btn-danger" style={{ marginRight: 'auto' }} disabled={cancel.isPending} title="Huỷ phiếu: bỏ toàn bộ số dư của phiếu khỏi sổ (bút toán đảo)" onClick={() => { const r = window.prompt('Lý do huỷ số dư đầu kỳ này:'); if (r) cancel.mutate(r); }}>Huỷ phiếu</button>}
          {lyDo && <span className="muted so-du-ly-do" title={lyDo}>{lyDo}</span>}
          <button className="btn" onClick={onClose}>Đóng</button>
          {!readOnly && <button className="btn btn-primary" disabled={!canSave || save.isPending} title={lyDo || 'Ghi số dư vào sổ'} onClick={() => save.mutate()}>{existing ? 'Ghi lại' : 'Ghi sổ'}</button>}
        </>
      }
    >
      <Field label="Chi nhánh lập chứng từ" hint="Mỗi chi nhánh một phiếu số dư">
        <BranchPicker activeOnly value={branchCode} disabled={readOnly} title={readOnly ? t("bang:khoa.view_only") : undefined} onChange={(c) => set({ branchCode: c })} />
      </Field>
      <Field label="Ngày chốt số dư" hint="Ngày cuối cùng TRƯỚC khi bắt đầu dùng phần mềm (thường là cuối tháng). Dùng từ 01/11 → chốt 31/10. Sổ, báo cáo luôn hiện số này ở dòng Số dư đầu kỳ."
        error={ngayKhac ? `Các phiếu số dư khác đang chốt ngày ${date(ngayChung)} — nên cùng một ngày` : !readOnly && h.docDate && !laCuoiThang(h.docDate) ? 'Ngày chốt thường là ngày cuối tháng' : null}>
        <NgayInput className="input" value={h.docDate} disabled={readOnly} title={readOnly ? t('bang:opening.view_only') : undefined} onChange={(e) => set({ docDate: e.target.value })} />
      </Field>

      <div className="full">
        {!readOnly && (
          <div className="row" style={{ marginBottom: 8 }}>
            <button className="btn btn-sm" title="Chép vùng dữ liệu trong Excel rồi dán" onClick={() => setPasting((x) => !x)}><ClipboardPaste size={14} /> Dán từ Excel</button>
            <span className="muted" style={{ fontSize: 12 }}>Cột theo thứ tự: Tài khoản | Mã đối tượng | Dư Nợ | Dư Có | Mã khoản mục | Mã bộ phận (hai cột cuối có thể bỏ) · tiền mặt / tiền gửi chỉ Dư Nợ · công nợ mỗi đối tượng một dòng</span>
          </div>
        )}
        {pasting && (
          <div style={{ marginBottom: 10 }}>
            <textarea className="input mono" style={{ width: '100%', height: 120 }} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder="Chép vùng dữ liệu trong Excel rồi dán vào đây (Ctrl+V)" autoFocus />
            <div className="row" style={{ marginTop: 6 }}><button className="btn btn-sm btn-primary" onClick={applyPaste}>Dùng dữ liệu này (thay các dòng đang nhập)</button><button className="btn btn-sm" onClick={() => setPasting(false)}>Thôi</button></div>
          </div>
        )}
        <div style={{ maxHeight: '42vh', overflow: 'auto' }}>
          <BangDong
            rows={lines}
            rowKey={(_l, i) => String(i)}
            rowClass={(_l, i) => (kiem[i]!.loi ? 'so-du-dong-loi' : undefined)}
            khoa={readOnly ? t('bang:opening.view_only') : undefined}
            cot={[
              { key: 'tk', ten: 'Tài khoản', title: 'Tài khoản chi tiết', rong: 170, cong: !readOnly && <button className="btn btn-sm" onClick={() => setLines((xs) => [...xs, blank()])}><Plus size={14} /> Thêm dòng</button>, o: (l, i) => <AccountPicker postingOnly hideName className="input mono" value={l.account} onChange={(account) => setLine(i, { account })} placeholder="Bấm để chọn" /> },
              { key: 'dt', ten: 'Mã đối tượng', title: 'Bắt buộc với tài khoản công nợ (131, 331, 141, 334…)', rong: 200, cong: null, o: (l, i) => { const acc = accountMap.get(l.account); return <PartnerPicker value={l.partner} onChange={(partner) => setLine(i, { partner })} placeholder={acc && (acc.trackPartner || acc.isDebt) ? 'Bắt buộc' : ''} />; } },
              { key: 'km', ten: 'Mã khoản mục', title: 'Khoản mục của dòng (danh mục Khoản mục)', rong: 150, cong: null, o: (l, i) => <ListPicker items={dsKm} value={l.costItem} onChange={(costItem) => setLine(i, { costItem })} hideName /> },
              { key: 'bp', ten: 'Mã bộ phận', title: 'Bộ phận của dòng (danh mục Bộ phận)', rong: 150, cong: null, o: (l, i) => <ListPicker items={dsBp} value={l.department} onChange={(department) => setLine(i, { department })} hideName /> },
              { key: 'no', ten: 'Dư Nợ', title: 'Số dư bên Nợ tại ngày chốt', so: true, rong: 170, cong: <span title="Tổng Dư Nợ">{money(totalDebit, { blankZero: false })}</span>, o: (l, i) => <input className="input num" inputMode="numeric" aria-label={t('bang:opening.debit')} value={l.debit} onChange={(e) => setLine(i, { debit: e.target.value, credit: e.target.value ? '' : l.credit })} onBlur={() => setLine(i, { debit: show(l.debit) })} /> },
              { key: 'co', ten: 'Dư Có', title: 'Số dư bên Có tại ngày chốt', so: true, rong: 170, cong: <span title="Tổng Dư Có">{money(totalCredit, { blankZero: false })}</span>, o: (l, i) => <input className="input num" inputMode="numeric" aria-label={t('bang:opening.credit')} value={l.credit} onChange={(e) => setLine(i, { credit: e.target.value, debit: e.target.value ? '' : l.debit })} onBlur={() => setLine(i, { credit: show(l.credit) })} /> },
              { key: 'ten', ten: 'Tên tài khoản · kiểm tra', rong: 320, oClass: () => 'acc-name', cong: <span style={{ fontWeight: 400 }} className={diff === 0 ? 'muted' : 'neg'}>{diff === 0 ? 'Đã cân' : `Lệch ${money(Math.abs(diff))} (${diff > 0 ? 'Nợ lớn hơn' : 'Có lớn hơn'}) → tự ghi vào TK trung gian 999; nhập đủ mọi chi nhánh thì về 0`}</span>, o: (l, i) => { const acc = accountMap.get(l.account); const k = kiem[i]!; return <>
                {l.account && acc ? acc.name : ''}
                {k.loi && <div className="so-du-loi"><AlertTriangle size={13} /> {k.loi}</div>}
                {k.canhBao && <div className="so-du-canh-bao"><AlertTriangle size={13} /> {k.canhBao}</div>}
              </>; } },
              { key: 'cn', ten: '', rong: 36, o: (_l, i) => !readOnly && lines.length > 1 && <button className="btn btn-sm btn-ghost" title="Xoá dòng" onClick={() => setLines((xs) => xs.filter((_, j) => j !== i))}><Trash2 size={15} /></button> },
            ]}
          />
        </div>
      </div>
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
      {cancel.error && <div className="alert alert-bad full">{errorText(cancel.error)}</div>}
    </Modal>
  );
}
