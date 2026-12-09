/**
 * Tài sản cố định, công cụ dụng cụ, chi phí chờ phân bổ:
 *   AssetsPage           danh sách thẻ + thêm / sửa / ghi giảm / nhập từ Excel (ACC28, ACC30 TSCĐ; ACC22 CCDC; ACC23 chi phí chờ phân bổ)
 *   AssetCategoriesPage  loại tài sản (ACC37)
 *   AssetEventsPage      đánh giá lại (ACC32), điều chuyển (ACC33), kiểm kê (ACC35)
 *   DepreciationPage     tính khấu hao, phân bổ trong tháng, sửa tay số trích (ACC31)
 *   AssetRegisterPage    sổ tài sản / bảng tính khấu hao, phân bổ (ACC29, ACC27, ACC42, ACC85)
 * In (assetPrint.tsx): thẻ TSCĐ S23-DN / thẻ CCDC / thẻ chi phí chờ phân bổ, biên bản thanh lý 02-TSCĐ — tích nhiều thẻ ở
 * danh sách, hoặc nút In trong hộp thẻ.
 */
import { shrinkImage } from '../../../features/system/TenantPage';
import { PlanDialog, PostingDialog } from './AssetPosting';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useDimension } from '@/components/voucher/lookups';
import { date, defaultFrom, defaultTo, money, periodFrom } from '@/lib/format';
import { useAuth } from '@/lib/auth';
// [2026-11-13 08:00 PM kiennt] NT-HT-003 — nút tài sản theo thao tác màn đã đăng ký (ACC28 thẻ tài sản, ACC32 biến động, ACC31 khấu hao, ACC37 loại tài sản) (đóng góp)
import { useThaoTac } from '@/lib/manHinh';
import { NutTao } from '@/components/NutTao';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange, useBranches, SearchFilter, searchRows, BranchPicker } from '@/components/filters';
import { Empty, ErrorBox, Field, Hoi, Loading, Modal, useViewAgain } from '@/components/ui';
import { GoiY } from '@/components/GoiY';
import { DataGrid, type Column } from '@/components/DataGrid';
import { CatalogToolbar } from '@/components/CatalogToolbar';
import { AccountPicker, ListPicker } from '@/components/pickers';
import { downloadTemplate, readAssetFile, type ParsedRow } from './assetImport';
import { PrintButton } from '@/components/print';
import { assetTemplates, loadAssetCards } from './assetPrint';
import { registerTemplates, type RegisterSheet } from './mauIn/soTaiSan';
import { NgayInput } from '@/components/NgayInput';

export type AssetKind = 'fixed_asset' | 'tool' | 'prepaid';
const KIND_LABEL: Record<AssetKind, string> = { fixed_asset: 'Tài sản cố định', tool: 'Công cụ dụng cụ', prepaid: 'Chi phí chờ phân bổ' };
/** Ngưỡng nguyên giá tài sản cố định (TT 45/2013): thẻ CCDC / chi phí trả trước từ mức này được cảnh báo. */
const NGUONG_TSCD = 30_000_000;
/** Khai thẻ từ dòng mua: quá số này thì cảnh báo xem lại mục đích; quá tối đa thì không lập (mỗi cái một thẻ). */
const THE_CANH_BAO = 200;
const THE_TOI_DA = 500;
const STATUS_LABEL: Record<string, string> = { in_use: 'Đang dùng', stopped: 'Tạm ngừng trích', disposed: 'Đã ghi giảm' };
/** Trạng thái hiển thị: thẻ đang dùng đã trích / phân bổ hết (còn lại 0) là "Đã kết thúc". */
const trangThaiThe = (r: { status: string; remaining: number }, kind: AssetKind) =>
  r.status === 'in_use' && r.remaining <= 0 ? (kind === 'fixed_asset' ? 'Đã khấu hao hết' : 'Đã kết thúc phân bổ') : r.status === 'in_use' ? (kind === 'fixed_asset' ? 'Đang khấu hao' : 'Đang phân bổ') : STATUS_LABEL[r.status] ?? r.status;
const AUDIT_RESULT: Record<string, string> = { ok: 'Còn, đang dùng tốt', damaged: 'Hỏng, cần sửa chữa', unused: 'Không dùng đến', missing: 'Thiếu, không tìm thấy' };
const thisMonth = () => new Date().toISOString().slice(0, 7);
const today = () => new Date().toISOString().slice(0, 10);
const parseMoney = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(/[^\d-]/g, '')));

interface Category { code: string; name: string; kind: AssetKind; kindLabel: string; assetAccount: string | null; depreciationAccount: string; expenseAccount: string; usefulLifeMonths: number | null; allocationMethod?: 'daily' | 'monthly'; parentCode: string | null; isActive: boolean }
interface Allocation { percent: number; branchCode: string | null; expenseAccount: string; costItemCode: string | null; departmentCode: string | null; contractCode: string | null }
interface Asset {
  code: string; name: string; kind: AssetKind; kindLabel: string; categoryCode: string | null; categoryName: string | null; branchCode: string; branchName: string;
  unit: string; quantity: number; acquiredDate: string | null; startDate: string; originalCost: number; currentCost: number; depreciableAmount: number | null; usefulLifeMonths: number; allocationMethod?: 'daily' | 'monthly';
  monthlyAmount: number | null; openingAccumulated: number; openingAsOf: string | null; openingRemainingMonths: number | null;
  assetAccount: string | null; depreciationAccount: string; expenseAccount: string; costItemCode: string | null; departmentCode: string | null; contractCode: string | null;
  toolGroupCode?: string | null; usagePurposeCode?: string | null;
  /** [2026-12-04 09:50 PM Nguyễn Văn Thủy] HD — ghi tăng từ chứng từ mua (0205): dòng sổ nguồn, số chứng từ, mã hàng (đóng góp) */
  source?: { eventId: string; lineNo: number } | null; sourceDocNo?: string | null; nguyenGiaSo?: number | null; sku?: string | null;
  holderEmployeeCode?: string | null; holderDepartmentCode?: string | null; holderLocation?: string | null;
  specs?: { name: string; value: string }[]; hasPhoto?: boolean;
  allocations: Allocation[]; status: string; disposedDate: string | null; note: string; accumulated: number; remaining: number; lastPeriod: string | null;
}
interface AssetEvent {
  id: string; kind: 'revaluation' | 'transfer' | 'audit' | 'increase' | 'decrease' | 'issue' | 'recall'; kindLabel: string; date: string; docNo: string; note: string; createdBy: string; assetCode: string; assetName: string; assetKind: string; branchCode: string;
  costDelta?: number; accumulatedDelta?: number; remainingMonths?: number | null; monthlyAmount?: number | null; fromBranchCode?: string; toBranchCode?: string; postings?: { branchCode: string; docNo: string }[]; result?: string; resultLabel?: string; actualQuantity?: number | null; bookQuantity?: number;
}
interface Dim { code: string; name: string; isActive: boolean }

const useCategories = () => useQuery({ queryKey: ['asset-categories'], queryFn: () => api.get<Category[]>('/api/v1/asset-categories'), staleTime: 60_000 });
const useDim = (kind: string) => useQuery({ queryKey: ['dimensions', kind], queryFn: () => api.get<Dim[]>(`/api/v1/dimensions/${kind}`), staleTime: 60_000 });
const useAssets = (kind?: AssetKind) => useQuery({ queryKey: ['assets', kind ?? 'all'], queryFn: () => api.get<Asset[]>('/api/v1/assets', { kind }) });

const META: Record<AssetKind, { title: string; code: string; subtitle: string; credit: string }> = {
  fixed_asset: { title: 'Tài sản cố định', code: 'ACC28', subtitle: 'Thẻ tài sản cố định: nguyên giá, thời gian khấu hao, khấu hao luỹ kế, phân bổ chi phí, ghi giảm', credit: 'TK hao mòn' },
  tool: { title: 'Công cụ dụng cụ', code: 'ACC22', subtitle: 'Công cụ dụng cụ đã xuất dùng, phân bổ dần vào chi phí theo số tháng', credit: 'TK chờ phân bổ' },
  prepaid: { title: 'Chi phí chờ phân bổ', code: 'ACC23', subtitle: 'Khoản đã trả trước (thuê nhà, bảo hiểm, phần mềm…) phân bổ dần theo số tháng', credit: 'TK chờ phân bổ' },
};

/* ------------------------------------------------------------------ Danh sách thẻ */
export function AssetsPage({ kind, decrease = false }: { kind: AssetKind; decrease?: boolean }) {
  // [2026-11-26 01:55 PM Nguyễn Văn Thủy] TSCD — FA-002/003/004 (yeucauketoanlantruoc): ghi giảm / thanh lý có màn riêng cho CCDC và chi phí chờ phân bổ; điều chuyển, kiểm kê CCDC mở ACC33 / ACC35 (đã chọn được mọi loại thẻ) (đóng góp)
  const meta = decrease
    ? { ...META[kind], title: kind === 'fixed_asset' ? 'Ghi giảm tài sản cố định' : kind === 'tool' ? 'Ghi giảm công cụ dụng cụ' : 'Ghi giảm chi phí chờ phân bổ', code: 'ACC30',
      subtitle: kind === 'fixed_asset' ? 'Thanh lý, nhượng bán, mất mát: chọn tài sản, ghi ngày ghi giảm; khấu hao trích tới hết ngày trước ngày đó' : 'Hỏng, mất, thanh lý, kết thúc sớm: chọn thẻ, ghi ngày ghi giảm; phân bổ tới hết ngày trước ngày đó, phần còn lại ghi một lần' }
    : META[kind];
  const { can } = useAuth();
  const tt = useThaoTac('tai-san.the-tai-san');
  const [editing, setEditing] = useState<Partial<Asset> & { isNew?: boolean } | null>(null);
  const [importing, setImporting] = useState(false);
  // ?tu-chung-tu=1 (từ MH22 sau khi lập chứng từ CCDC / TSCĐ / chờ phân bổ): mở ngay hộp chọn chứng từ mua.
  const [tuChungTu, setTuChungTu] = useState(() => new URLSearchParams(window.location.search).get('tu-chung-tu') === '1');
  const [showDisposed, setShowDisposed] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const q = useAssets(kind);
  // [2026-12-09 kiennt] NT-MH-053 — số dòng mua còn chờ ghi tăng (Nợ 2411 chưa lập đủ thẻ) → nút Chờ ghi tăng (n) mở báo cáo số dư (đóng góp)
  const [soDuCho, setSoDuCho] = useState(false);
  const choQ = useQuery({ queryKey: ['assets', 'pending-increase', today()], staleTime: 30_000, queryFn: () => api.get<SoDuCho>('/api/v1/assets/pending-increase', { to: today() }) });
  const soCho = choQ.data?.rows.length ?? 0;
  /** Mở thẻ mới điền sẵn từ dòng chứng từ. Dòng chờ ghi tăng (2411): nguyên giá = số còn lại, TK lấy theo nhóm (không lấy 2411), ngày ghi tăng = hôm nay. */
  const lapTuDong = (u: UngVien) => setEditing({ isNew: true, kind, status: 'in_use', quantity: 1, allocations: [], name: u.productName || u.description.replace(/\s+của\s+.*$/i, '').replace(/\s+—\s+[^—]*$/, '').slice(0, 200), branchCode: u.branchCode,
    ...(u.choGhiTang
      ? { acquiredDate: today() < u.docDate ? u.docDate : today(), startDate: today() < u.docDate ? u.docDate : today() }
      : { acquiredDate: u.docDate, startDate: u.docDate, ...(kind === 'fixed_asset' ? { assetAccount: u.account } : { depreciationAccount: u.account }) }),
    originalCost: u.amount, source: { eventId: u.eventId, lineNo: u.lineNo }, sourceDocNo: u.docNo, sku: u.sku });
  // [2026-12-05 11:40 AM Nguyễn Văn Thủy] HD — ?the=<mã thẻ> (từ ACC95 Hành trình mặt hàng, khối "Đang dùng"): mở thẳng thẻ đó (đóng góp)
  const [moThe, setMoThe] = useState(() => new URLSearchParams(window.location.search).get('the'));
  useEffect(() => { if (!moThe || !q.data) return; const r = q.data.find((x) => x.code === moThe); if (r) setEditing(r); setMoThe(null); }, [moThe, q.data]);
  // [2026-12-05 04:40 PM Nguyễn Văn Thủy] HD — T11 dữ liệu cũ: lọc thẻ chưa gắn mặt hàng; người dùng mở thẻ, chọn mặt hàng (không ghép tự động theo tên) (đóng góp)
  const [chuaGan, setChuaGan] = useState(false);
  const [lechSo, setLechSo] = useState(false);
  // Gom theo tên: mỗi tên một nhóm, bấm tên mở / thu các thẻ (mỗi cái một thẻ khi mua nhiều cái cùng tên).
  const [gomTen, setGomTen] = useState(false);
  const lech = (r: Asset) => r.status !== 'disposed' && r.nguyenGiaSo != null && Math.abs(r.nguyenGiaSo - r.originalCost) >= 1;
  const soLech = decrease ? 0 : (q.data ?? []).filter(lech).length;
  const soChuaGan = decrease ? 0 : (q.data ?? []).filter((r) => !r.sku && r.status !== 'disposed').length;
  const rows = (q.data ?? []).filter((r) => !decrease || (showDisposed ? r.status === 'disposed' : r.status !== 'disposed'))
    .filter((r) => !chuaGan || (!r.sku && r.status !== 'disposed')).filter((r) => !lechSo || lech(r));
  const picked = rows.filter((r) => selected.has(r.code));
  return (
    <>
      <PageHeader title={meta.title} code={meta.code} subtitle={meta.subtitle} helpKey="tai-san" />
      <div className="card">
        {decrease && (
          <div className="filters">
            <label className="checkbox"><input type="radio" checked={!showDisposed} onChange={() => setShowDisposed(false)} /> Tài sản đang dùng (chọn để ghi giảm)</label>
            <label className="checkbox"><input type="radio" checked={showDisposed} onChange={() => setShowDisposed(true)} /> Tài sản đã ghi giảm</label>
          </div>
        )}
        <div className="vf-toolbar">
          {/* [2026-12-09 07:10 AM Nguyễn Văn Thủy] TS — ghi tăng mặc định là THÊM THẺ ĐỘC LẬP (luồng tập trung: mua hàng đã bắt khai thẻ ngay trên chứng từ mua);
              lập thẻ từ chứng từ mua / xuất kho chỉ để xử lý chứng từ còn sót, đưa vào mũi tên (đóng góp) */}
          {!decrease && can('catalog:write') && tt.them && <>
            {kind === 'prepaid'
              // Chi phí chờ phân bổ (thuê nhà, bảo hiểm…) không khai thẻ trên chứng từ mua: lập từ chứng từ vẫn là chính.
              ? <NutTao onClick={() => setTuChungTu(true)} title="Chứng từ mua đã ghi sổ Nợ 242 chưa lập thẻ"
                menu={[{ key: 'trong', label: 'Thêm thẻ trống (chuyển sổ)', onClick: () => setEditing({ isNew: true, kind, status: 'in_use', quantity: 1, allocations: [] }) }]}>Ghi tăng</NutTao>
              : <NutTao onClick={() => setEditing({ isNew: true, kind, status: 'in_use', quantity: 1, allocations: [] })} title={kind === 'fixed_asset' ? 'Thêm thẻ tài sản cố định mới, không qua chứng từ mua' : 'Thêm thẻ công cụ dụng cụ mới, không qua chứng từ mua'}
                menu={[{ key: 'ct', label: 'Lập thẻ từ chứng từ mua / xuất kho còn sót', onClick: () => setTuChungTu(true) }]}>Ghi tăng</NutTao>}
            <button className="btn btn-sm" onClick={() => setImporting(true)}><Upload size={14} /> Nhập từ Excel</button>
          </>}
          {(soChuaGan > 0 || chuaGan) && <button className="btn btn-sm" onClick={() => setChuaGan(!chuaGan)}
            title={chuaGan ? 'Hiện mọi thẻ' : 'Thẻ chưa gắn mặt hàng: mở thẻ, chọn mặt hàng để truy vết người giữ ở Hành trình mặt hàng (ACC95)'}>{chuaGan ? `Đang lọc: chưa gắn mặt hàng (${soChuaGan}) ✕` : `Chưa gắn mặt hàng (${soChuaGan})`}</button>}
          {(soLech > 0 || lechSo) && <button className="btn btn-sm" onClick={() => setLechSo(!lechSo)}
            title={lechSo ? 'Hiện mọi thẻ' : 'Nguyên giá trên thẻ khác số trên sổ của chứng từ nguồn (giá vốn tháng tính lại, chứng từ sửa / huỷ): mở thẻ, bấm Lấy theo sổ'}>{lechSo ? `Đang lọc: lệch sổ (${soLech}) ✕` : `Lệch sổ (${soLech})`}</button>}
          {!decrease && (soCho > 0 || (choQ.data?.ledgerBalance ?? 0) !== 0) && <button className="btn btn-sm" onClick={() => setSoDuCho(true)}
            title="Chứng từ mua ghi Nợ 2411 (Chờ ghi tăng) còn chưa lập đủ thẻ — xem số dư, lập thẻ">Chờ ghi tăng ({soCho})</button>}
          <button className="btn btn-sm" style={gomTen ? { fontWeight: 600, borderColor: 'var(--base, #2563eb)', color: 'var(--base, #2563eb)' } : undefined} onClick={() => setGomTen(!gomTen)}
            title={gomTen ? 'Hiện từng thẻ' : 'Gom các thẻ cùng tên: bấm tên để mở / thu danh sách thẻ'}>{gomTen ? 'Đang gom theo tên ✕' : 'Gom theo tên'}</button>
          <PrintButton bare screen={meta.code} templates={assetTemplates(kind, decrease ? 'first' : false)} disabled={!picked.length} label={picked.length ? `In ${picked.length} thẻ đã chọn` : 'In (tích chọn thẻ)'} getDocs={() => loadAssetCards(picked)} />
        </div>
        <div className="card-body" style={{ paddingTop: 10, paddingBottom: 6 }}>
          {/* [2026-12-07 Nguyễn Văn Thủy] VD bước 7 — một dòng gợi ý, chi tiết hạch toán vào dấu ? (đóng góp) */}
          <GoiY style={{ margin: 0 }}>
            {decrease
              ? <>Mở thẻ → <b>Ghi giảm / thanh lý</b>. Thu tiền thanh lý lập phiếu thu.<Hoi text="TSCĐ: Nợ 2141, Nợ 811 / Có 211x. CCDC, chờ phân bổ: Nợ TK chi phí phần còn lại / Có 242x. Thu thanh lý: Nợ 111, 112 / Có 711, 3331." /></>
              : kind === 'fixed_asset'
              ? <>Tài sản mua về được khai thẻ ngay trên chứng từ mua. Bấm <b>Ghi tăng</b> để thêm thẻ không qua mua; thẻ dùng để trích khấu hao hằng tháng.<Hoi text="Ghi tăng: Nợ 211x, 1331 / Có 331, 112… Chứng từ mua còn sót chưa lập thẻ: mũi tên cạnh Ghi tăng. Đánh giá lại, điều chuyển, kiểm kê: mở thẻ, phần Lịch sử." /></>
              : kind === 'prepaid'
              ? <>Bấm <b>Ghi tăng</b>, chọn chứng từ mua đã ghi Nợ 242; thẻ dùng để phân bổ dần vào chi phí.<Hoi text="Nợ 242x / Có 111, 112, 331… Phân bổ tới 12 tháng dùng 2421x, trên 12 tháng dùng 2422x." /></>
              : <>CCDC mua về được khai thẻ ngay trên chứng từ mua. Bấm <b>Ghi tăng</b> để thêm thẻ không qua mua; thẻ dùng để phân bổ dần vào chi phí.<Hoi text="Nợ 242x / Có 153, 111, 331… Phân bổ tới 12 tháng dùng 2421x, trên 12 tháng dùng 2422x. Chứng từ mua / xuất kho còn sót chưa lập thẻ: mũi tên cạnh Ghi tăng." /></>}
          </GoiY>
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : rows.length === 0 ? <Empty text={decrease ? 'Không có tài sản nào' : 'Chưa có thẻ nào. Bấm Thêm, hoặc Nhập từ Excel để chuyển cả danh sách tài sản sang.'} /> : (
          <DataGrid
            key={gomTen ? 'gom' : 'the'}
            groupable
            defaultGroups={gomTen ? ['name'] : undefined}
            storageKey={`assets-${kind}${decrease ? '-giam' : ''}-v2`}
            rows={rows}
            rowKey={(r) => r.code}
            onRowClick={(r) => setEditing(r)}
            columns={[
              {
                key: 'pick', noFilter: true, noSort: true, width: 46, value: () => '',
                header: <label className="checkbox" title="Chọn tất cả"><input type="checkbox" checked={rows.length > 0 && rows.every((r) => selected.has(r.code))} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.code)) : new Set())} /> Chọn</label>,
                render: (r) => <input type="checkbox" checked={selected.has(r.code)} onClick={(e) => e.stopPropagation()} onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(r.code); else n.delete(r.code); return n; })} />,
              },
              { key: 'code', header: 'Mã', type: 'code' },
              { key: 'name', header: 'Tên' },
              { key: 'sourceDocNo', header: 'Chứng từ nguồn', type: 'code', width: 120, value: (r) => r.sourceDocNo ?? '' },
              { key: 'holder', header: 'Người giữ', width: 140, hidden: true, value: (r) => [r.holderEmployeeCode, r.holderDepartmentCode].filter(Boolean).join(' · ') + (r.holderLocation ? ` (${r.holderLocation})` : '') },
              { key: 'categoryName', header: 'Loại' },
              { key: 'branchCode', header: 'Chi nhánh', type: 'code' },
              { key: 'startDate', header: kind === 'fixed_asset' ? 'Ngày bắt đầu tính khấu hao' : 'Ngày bắt đầu phân bổ', type: 'date' },
              { key: 'usefulLifeMonths', header: kind === 'fixed_asset' ? 'Thời gian sử dụng (tháng)' : 'Số kỳ phân bổ', type: 'number' },
              { key: 'currentCost', header: 'Nguyên giá', type: 'money', sum: true },
              { key: 'accumulated', header: kind === 'fixed_asset' ? 'Hao mòn luỹ kế' : 'Giá trị đã phân bổ', type: 'money', sum: true },
              { key: 'remaining', header: 'Giá trị còn lại', type: 'money', sum: true },
              ...(decrease ? [{ key: 'disposedDate', header: 'Ngày ghi giảm', type: 'date' } as Column<Asset>] : []),
              { key: 'lastPeriod', header: 'Trích tới tháng', type: 'code', hidden: true },
              { key: 'expenseAccount', header: 'TK chi phí', type: 'code', hidden: true, value: (r) => (r.allocations.length ? r.allocations.map((l) => l.expenseAccount).join(', ') : r.expenseAccount) },
              { key: 'depreciationAccount', header: meta.credit, type: 'code', hidden: true },
              // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — vòng đời thẻ theo tài liệu kế toán: Đang dùng (đang phân bổ / khấu hao) → Đã kết thúc (trích hết, còn lại 0)
              //   / Đã ghi giảm. "Đã kết thúc" suy từ số còn lại, không lưu riêng (đóng góp)
              { key: 'status', header: 'Trạng thái', value: (r) => trangThaiThe(r, kind), render: (r) => <span className={`badge ${r.status === 'in_use' && r.remaining > 0 ? 'badge-ok' : 'badge-gray'}`}>{trangThaiThe(r, kind)}</span> },
            ] satisfies Column<Asset>[]}
          />
        )}
      </div>
      {editing && <AssetForm value={editing} kind={kind} printScreen={meta.code} onClose={() => setEditing(null)} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      {tuChungTu && <ChonChungTuMua kind={kind} onClose={() => setTuChungTu(false)} onPick={(u) => { setTuChungTu(false); lapTuDong(u); }} />}
      {soDuCho && <SoDuChoGhiTang onClose={() => setSoDuCho(false)} onPick={(u) => { setSoDuCho(false); lapTuDong(u); }} />}
    </>
  );
}

// [2026-12-04 09:50 PM Nguyễn Văn Thủy] HD — chọn dòng chứng từ mua đã ghi sổ (Nợ 211 / 213 / 242, đối ứng phải trả / tiền) chưa có thẻ → mở thẻ điền sẵn; lập thẻ không ghi sổ lại (tài liệu 40 B4) (đóng góp)
// [2026-12-09 kiennt] NT-MH-053 — dòng chờ ghi tăng (Nợ 2411): amount = số còn lại, lineAmount = tiền dòng; lập thẻ dần, mỗi thẻ ghi Nợ TK nguyên giá / Có 2411 (đóng góp)
interface UngVien { eventId: string; lineNo: number; docNo: string; docDate: string; branchCode: string; account: string; amount: number; lineAmount?: number; choGhiTang?: boolean; description: string; sku: string | null; productName: string | null; partnerName: string | null }
interface SoDuCho { to: string; total: number; ledgerBalance: number; rows: { eventId: string; lineNo: number; docNo: string; docDate: string; branchCode: string; account: string; description: string; partnerName: string | null; lineAmount: number; increased: number; remaining: number }[] }
function ChonChungTuMua({ kind, onClose, onPick }: { kind: AssetKind; onClose: () => void; onPick: (u: UngVien) => void }) {
  const q = useQuery({ queryKey: ['assets', 'from-purchases', kind], staleTime: 0, queryFn: () => api.get<UngVien[]>('/api/v1/assets/from-purchases', { kind }) });
  return (
    <Modal title="Lập thẻ từ chứng từ (mua, xuất kho)" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid storageKey={`ghi-tang-tu-ct-${kind}`} rows={q.data ?? []} rowKey={(r) => `${r.eventId}-${r.lineNo}`} onRowDoubleClick={onPick}
            emptyText="Không còn chứng từ mua nào chờ lập thẻ (chứng từ phải duyệt, ghi sổ trước)"
            columns={[
              { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 92 },
              { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
              { key: 'partnerName', header: 'Nhà cung cấp', width: 200 },
              { key: 'description', header: 'Diễn giải' },
              { key: 'account', header: 'TK Nợ', type: 'code', width: 80 },
              { key: 'cach', header: 'Cách', width: 110, value: (r) => (r.choGhiTang ? 'Chờ ghi tăng' : 'Ghi tăng ngay'), render: (r) => (r.choGhiTang ? <span className="badge badge-warn" title="Lập thẻ ghi Nợ TK nguyên giá / Có TK chờ ghi tăng; lập dần được đến hết số còn lại">Chờ ghi tăng</span> : <span className="muted">Ghi tăng ngay</span>) },
              { key: 'lineAmount', header: 'Tiền dòng', type: 'money', width: 120, value: (r) => r.lineAmount ?? r.amount },
              { key: 'amount', header: 'Còn lại', type: 'money', width: 120 },
              { key: 'chon', header: '', noFilter: true, noSort: true, width: 90, value: () => '', render: (r) => <button type="button" className="btn btn-sm btn-primary" onClick={() => onPick(r)}>Lập thẻ</button> },
            ] satisfies Column<UngVien>[]} />
        )}
      </div>
    </Modal>
  );
}

/**
 * [2026-12-09 kiennt] NT-MH-053 — SỐ DƯ CHỜ GHI TĂNG đến ngày: dòng mua Nợ 2411 còn chưa lập đủ thẻ; tổng còn lại so với số dư 2411 trên Sổ cái
 *   (lệch = có bút toán 2411 không qua thẻ). Cuối kỳ số dư phải về 0 (đóng góp)
 */
function SoDuChoGhiTang({ onClose, onPick }: { onClose: () => void; onPick: (u: UngVien) => void }) {
  const [den, setDen] = useState(today());
  const q = useQuery({ queryKey: ['assets', 'pending-increase', den], enabled: /^\d{4}-\d{2}-\d{2}$/.test(den), queryFn: () => api.get<SoDuCho>('/api/v1/assets/pending-increase', { to: den }) });
  const d = q.data;
  const lech = d ? Math.round(d.ledgerBalance - d.total) : 0;
  return (
    <Modal wide title="Số dư chờ ghi tăng (TK 2411)" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        <div className="row" style={{ gap: 12, alignItems: 'center', marginBottom: 6 }}>
          <Field label="Đến ngày"><NgayInput className="input" style={{ width: 140 }} value={den} onChange={(e) => setDen(e.target.value)} /></Field>
          {d && <span>Còn chờ ghi tăng <b>{money(d.total)}</b> · Số dư 2411 trên Sổ cái <b>{money(d.ledgerBalance)}</b>
            {lech !== 0 && <span className="text-warn" title="Có bút toán TK 2411 không qua thẻ (phiếu kế toán tay, XDCB…) — rà ở Sổ cái TK 2411"> · lệch {money(lech)}</span>}</span>}
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid storageKey="so-du-cho-ghi-tang" rows={d?.rows ?? []} rowKey={(r) => `${r.eventId}-${r.lineNo}`}
            emptyText="Không còn dòng mua nào chờ ghi tăng đến ngày này"
            columns={[
              { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 92 },
              { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
              { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 80 },
              { key: 'partnerName', header: 'Nhà cung cấp', width: 180 },
              { key: 'description', header: 'Diễn giải' },
              { key: 'account', header: 'TK', type: 'code', width: 70 },
              { key: 'lineAmount', header: 'Tiền dòng', type: 'money', width: 115 },
              { key: 'increased', header: 'Đã ghi tăng', type: 'money', width: 115 },
              { key: 'remaining', header: 'Còn lại', type: 'money', width: 115 },
              { key: 'chon', header: '', noFilter: true, noSort: true, width: 90, value: () => '', render: (r) => den === today() ? <button type="button" className="btn btn-sm btn-primary"
                onClick={() => onPick({ eventId: r.eventId, lineNo: r.lineNo, docNo: r.docNo, docDate: r.docDate, branchCode: r.branchCode, account: r.account, amount: r.remaining, lineAmount: r.lineAmount, choGhiTang: true, description: r.description, sku: null, productName: null, partnerName: r.partnerName })}>Lập thẻ</button> : null },
            ] satisfies Column<SoDuCho['rows'][number]>[]} />
        )}
      </div>
    </Modal>
  );
}

// [2026-12-05 12:30 AM Nguyễn Văn Thủy] MH22 — mở được từ hoá đơn đầu vào (MH22 › Lập chứng từ): `ghiTang` = chứng từ ghi tăng lập cùng lần Ghi thẻ (Nợ TK của thẻ, 1331 / Có phải trả) (đóng góp)
export interface GhiTangTuHoaDon { nhan: string; tao: (tk: string) => { docDate: string; description: string; partnerCode?: string; lines: unknown[] } }
/** [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — khai thẻ ngay từ dòng phiếu mua (tài liệu 48): SL theo dòng; "Mỗi chiếc một thẻ" thì một lần ghi ra đủ N thẻ mã liên tiếp (đóng góp) */
export interface KhaiTuDongMua { qty: number; onXong: (codes: string[]) => void }
const TIEN_TO_THE: Record<AssetKind, string> = { tool: 'CC', fixed_asset: 'TS', prepaid: 'TT' };
/** Mã kế tiếp: tiền tố + số; dãy N mã liên tiếp giữ độ dài phần số. */
const dayMa = (dau: string, n: number) => { const m = /^(.*?)(\d+)$/.exec(dau); if (!m) return n > 1 ? Array.from({ length: n }, (_, i) => `${dau}-${String(i + 1).padStart(2, '0')}`) : [dau]; return Array.from({ length: n }, (_, i) => m[1]! + String(Number(m[2]) + i).padStart(m[2]!.length, '0')); };
export function AssetForm({ value, kind, printScreen, onClose, ghiTang, onSaved, dongMua }: { value: Partial<Asset> & { isNew?: boolean }; kind: AssetKind; printScreen: string; onClose: () => void; ghiTang?: GhiTangTuHoaDon; onSaved?: () => void; dongMua?: KhaiTuDongMua }) {
  const qc = useQueryClient();
  const { can } = useAuth();
  const tt = useThaoTac('tai-san.the-tai-san');
  const ttBd = useThaoTac('tai-san.bien-dong');
  const readOnly = !can('catalog:write') || (value.isNew ? !tt.them : !tt.sua);
  // [2026-11-26 10:25 AM Nguyễn Văn Thủy] TSCD — thẻ mới cũng chọn được ảnh ngay (ghi thẻ xong tự lưu ảnh) và có sẵn dòng Kích thước (đóng góp)
  const [v, setV] = useState(value.isNew && !value.specs?.length ? { ...value, specs: [{ name: 'Kích thước', value: '' }] } : value);
  const [anhMoi, setAnhMoi] = useState<string | null>(null);
  const [eventKind, setEventKind] = useState<'revaluation' | 'transfer' | 'audit' | 'issue' | 'recall' | null>(null);
  const [posting, setPosting] = useState<'increase' | 'decrease' | null>(null);
  const [showPlan, setShowPlan] = useState(false);
  const set = (p: Partial<Asset>) => setV((x) => ({ ...x, ...p }));
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — khai từ phiếu mua: MỖI CÁI MỘT THẺ (định danh duy nhất, người dùng chốt 09/12) — bảng N dòng mã · tên · nguyên giá,
  //   điền sẵn (mã liên tiếp, giá chia đều, phần lẻ dồn dòng cuối), sửa được từng dòng; bỏ ô số lượng / ô tích "Mỗi chiếc một thẻ" (đóng góp)
  const soThe = dongMua ? Math.max(1, Math.round(dongMua.qty)) : 0;
  const [dsThe, setDsThe] = useState<{ code: string; name: string; cost: number }[]>([]);
  const lapDsThe = (dau: string) => {
    if (soThe > THE_TOI_DA) { setDsThe([]); return; }
    const tong = value.originalCost ?? 0, moi = Math.round(tong / soThe);
    setDsThe(dayMa(dau, soThe).map((code, i) => ({ code, name: value.name ?? '', cost: i === soThe - 1 ? tong - moi * (soThe - 1) : moi })));
  };
  useEffect(() => {
    if (!value.isNew || !dongMua) return;
    const tt = TIEN_TO_THE[kind];
    void api.get<{ code: string }[]>('/api/v1/assets', { kind }).then((ds) => {
      const max = ds.reduce((m, a) => { const x = new RegExp(`^${tt}([0-9]+)$`).exec(a.code); return x ? Math.max(m, Number(x[1])) : m; }, 0);
      const dau = `${tt}${String(max + 1).padStart(5, '0')}`;
      setV((o) => ({ ...o, code: dau })); lapDsThe(dau);
    }).catch(() => lapDsThe(`${tt}00001`)); // nuot-loi: không lấy được danh sách thẻ thì đánh từ 00001 (máy chủ báo trùng nếu có)
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const suaThe = (i: number, p: Partial<{ code: string; name: string; cost: number }>) => setDsThe((x) => x.map((t, j) => (j === i ? { ...t, ...p } : t)));
  const { data: branches = [] } = useBranches();
  const { data: categories = [] } = useCategories();
  const { data: costItems = [] } = useDim('cost_item');
  const { data: departments = [] } = useDim('department');
  const { data: contracts = [] } = useDim('contract');
  const { data: toolGroups = [] } = useDim('tool_group');
  const { data: usagePurposes = [] } = useDim('usage_purpose');
  const events = useQuery({ queryKey: ['asset-events', value.code], enabled: !value.isNew, queryFn: () => api.get<AssetEvent[]>('/api/v1/asset-events', { assetCode: value.code }) });
  const cats = categories.filter((c) => c.kind === kind && (c.isActive || c.code === v.categoryCode));
  const branchItems = branches.map((b) => ({ code: b.code, name: b.name }));
  // [2026-11-26 11:30 AM Nguyễn Văn Thủy] TSCD — DM-008/009: Nhóm tài sản (dòng cấp trên ở ACC37, gắn tài khoản) + Loại tài sản (dòng con thuộc nhóm);
  // chọn loại không khai tài khoản thì lấy tài khoản của nhóm (đóng góp)
  const catOf = (code: string | null | undefined) => (code ? categories.find((x) => x.code === code) : undefined);
  const curCat = catOf(v.categoryCode);
  const nhomCode = curCat ? (curCat.parentCode && catOf(curCat.parentCode) ? curCat.parentCode : curCat.code) : '';
  const nhoms = cats.filter((c) => !c.parentCode || !catOf(c.parentCode));
  const loais = cats.filter((c) => c.parentCode && c.parentCode === nhomCode);
  const pickCategory = (code: string) => {
    const c = catOf(code);
    const n = c?.parentCode ? catOf(c.parentCode) : undefined;
    const tk = (k: 'assetAccount' | 'depreciationAccount' | 'expenseAccount') => c?.[k] || n?.[k] || null;
    set({ categoryCode: code || null, ...(c && value.isNew ? { assetAccount: tk('assetAccount'), depreciationAccount: tk('depreciationAccount') ?? '', expenseAccount: tk('expenseAccount') ?? '', usefulLifeMonths: v.usefulLifeMonths || c.usefulLifeMonths || n?.usefulLifeMonths || undefined, allocationMethod: c.allocationMethod ?? n?.allocationMethod ?? v.allocationMethod } : {}) });
  };
  const base = v.depreciableAmount || v.originalCost;
  // [2026-11-26 11:30 AM Nguyễn Văn Thủy] TSCD — công thức theo kế toán: Giá trị còn lại = Giá trị tính KH − KH luỹ kế;
  // Số tháng còn lại = Số tháng KH − số tháng đã trích (Ngày bắt đầu trích → ngày luỹ kế, ÷ 30); Khấu hao mỗi tháng = Giá trị còn lại ÷ Số tháng còn lại.
  // Phần mềm tự điền, sửa tay được (đóng góp)
  const luyKe = v.openingAccumulated || 0;
  const giaTriConLai = base ? Math.max(base - luyKe, 0) : 0;
  const ngay = (d: string) => Date.parse(d + 'T00:00:00Z') / 86_400_000;
  const thangDaTrich = luyKe > 0 && v.startDate && v.openingAsOf ? Math.max(0, Math.round((ngay(v.openingAsOf) - ngay(v.startDate) + 1) / 30)) : 0;
  const thangConLaiTu = v.usefulLifeMonths ? Math.max(v.usefulLifeMonths - thangDaTrich, 0) : 0;
  const thangConLai = v.openingRemainingMonths ?? thangConLaiTu;
  const khTu = thangConLai > 0 ? Math.round(giaTriConLai / thangConLai) : giaTriConLai;
  const allocations = v.allocations ?? [];
  const allocTotal = allocations.reduce((s, a) => s + Number(a.percent || 0), 0);
  const setAlloc = (i: number, p: Partial<Allocation>) => set({ allocations: allocations.map((a, j) => (j === i ? { ...a, ...p } : a)) });
  const viewAgain = useViewAgain();
  const thieuGhi = dongMua && soThe > THE_TOI_DA ? `Dòng mua ${soThe.toLocaleString('vi-VN')} cái vượt ${THE_TOI_DA} thẻ một lần khai — kiểm tra lại mục đích mua hoặc số lượng trên chứng từ`
    : !v.code ? 'Chưa nhập mã thẻ' : !v.name ? 'Chưa nhập tên' : !v.startDate ? 'Chưa nhập ngày bắt đầu trích' : !v.originalCost ? 'Chưa nhập nguyên giá'
    : !v.usefulLifeMonths ? (kind === 'fixed_asset' ? 'Chưa nhập số tháng khấu hao' : 'Chưa nhập số tháng phân bổ')
    : kind === 'fixed_asset' && !v.assetAccount ? 'Chưa chọn TK nguyên giá (211x, 213x) — chọn Nhóm tài sản để điền sẵn'
    : !v.depreciationAccount ? (kind === 'fixed_asset' ? 'Chưa chọn TK hao mòn' : 'Chưa chọn TK chờ phân bổ') : !v.expenseAccount ? 'Chưa chọn TK chi phí'
    : allocations.length > 0 && Math.abs(allocTotal - 100) > 0.001 ? `Tổng tỷ lệ phân bổ phải bằng 100% (đang ${allocTotal}%)` : '';
  const save = useMutation({
    mutationFn: () => {
      const body = {
        code: v.code, name: v.name, kind, categoryCode: v.categoryCode || null, branchCode: v.branchCode || branches.find((b) => b.isActive)?.code, unit: v.unit ?? '', quantity: v.quantity ?? 1,
        acquiredDate: v.acquiredDate || null, startDate: v.startDate, originalCost: v.originalCost, depreciableAmount: v.depreciableAmount || null, usefulLifeMonths: v.usefulLifeMonths, allocationMethod: kind === 'fixed_asset' ? 'daily' : v.allocationMethod ?? 'daily',
        monthlyAmount: v.monthlyAmount || (luyKe > 0 && khTu ? khTu : null), openingAccumulated: v.openingAccumulated ?? 0, openingAsOf: v.openingAsOf || null,
        openingRemainingMonths: v.openingRemainingMonths ?? (luyKe > 0 && v.openingAsOf ? thangConLaiTu : null), assetAccount: v.assetAccount || null, depreciationAccount: v.depreciationAccount, expenseAccount: v.expenseAccount,
        costItemCode: v.costItemCode || null, departmentCode: v.departmentCode || null, contractCode: v.contractCode || null,
        toolGroupCode: v.toolGroupCode || null, usagePurposeCode: v.usagePurposeCode || null,
        specs: (v.specs ?? []).filter((s) => s.name.trim() && s.value.trim()),
        allocations: allocations.filter((a) => a.expenseAccount && a.percent).map((a) => ({ ...a, percent: Number(a.percent) })),
        status: v.status, disposedDate: v.disposedDate || null, note: v.note ?? '',
        sku: v.sku || null, ...(value.isNew && v.source ? { source: v.source } : {}),
        ...(value.isNew && ghiTang ? { ghiTang: ((g) => ({ ...g, lines: g.lines.map((l) => ({ ...(l as object), ...(v.departmentCode ? { department: v.departmentCode } : {}), ...(v.costItemCode ? { costItem: v.costItemCode } : {}) })) }))(ghiTang.tao((kind === 'fixed_asset' ? v.assetAccount : v.depreciationAccount) ?? '')) } : {}),
      };
      if (value.isNew && dongMua) {
        // Mỗi cái một thẻ: mỗi dòng bảng một thẻ SL 1 (mã, tên, nguyên giá theo dòng).
        const loi = dsThe.find((t) => !t.code.trim() || !t.name.trim() || !(t.cost > 0));
        if (!dsThe.length || loi) throw new Error('Mỗi thẻ cần mã, tên và nguyên giá lớn hơn 0');
        if (new Set(dsThe.map((t) => t.code.trim())).size !== dsThe.length) throw new Error('Mã thẻ trong bảng bị trùng');
        return (async () => {
          const xong: string[] = [];
          try {
            for (const t of dsThe) {
              await api.post('/api/v1/assets', { ...body, code: t.code.trim(), name: t.name.trim(), quantity: 1, originalCost: t.cost, depreciableAmount: null, monthlyAmount: null });
              xong.push(t.code.trim());
            }
          } finally { if (xong.length) dongMua.onXong(xong); }
        })();
      }
      return value.isNew ? api.post('/api/v1/assets', body) : api.put(`/api/v1/assets/${value.code}`, body);
    },
    onSuccess: async () => { if (value.isNew && anhMoi && v.code) { try { await api.put(`/api/v1/assets/${encodeURIComponent(v.code)}/photo`, { photo: anhMoi }); } catch (e) { window.alert(`Đã ghi thẻ nhưng chưa lưu được ảnh: ${errorText(e)} — mở thẻ ${v.code} chọn lại ảnh`); } } void qc.invalidateQueries({ queryKey: ['assets'] }); if (ghiTang) void qc.invalidateQueries({ queryKey: ['documents'] }); onSaved?.(); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/api/v1/assets/${value.code}`),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['assets'] }); onClose(); },
  });
  const num = (s: string) => parseMoney(s);
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew && !readOnly} wide title={value.isNew ? `Thêm ${KIND_LABEL[kind].toLowerCase()}` : `${KIND_LABEL[kind]} ${value.code}`} onClose={onClose}
      footer={<>
        {!value.isNew && value.code && <span data-view-ok><PrintButton screen={printScreen} templates={assetTemplates(kind, value.status === 'disposed' ? 'first' : false)} title="In thẻ theo nội dung đã ghi" getDocs={() => loadAssetCards([value as Asset])} /></span>}
        <button className="btn" onClick={onClose}>Đóng</button>
        {/* [2026-11-26 01:05 PM Nguyễn Văn Thủy] TSCD — #62 tab Test: thiếu ô bắt buộc (vd TK nguyên giá của TSCĐ) thì nút Ghi khoá và nói thiếu gì — trước: gửi lên mới bị chặn "Thẻ tài sản chưa đúng" (đóng góp) */}
        {!readOnly && <button className="btn btn-primary" disabled={save.isPending || Boolean(thieuGhi)} title={thieuGhi || undefined} onClick={() => {
          // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — AC3 tài liệu kế toán: thẻ CCDC / chi phí trả trước có nguyên giá đạt ngưỡng TSCĐ (30.000.000 đ) → cảnh báo,
          //   chỉ ghi khi kế toán xác nhận (đóng góp)
          const giaMax = dongMua ? Math.max(0, ...dsThe.map((t) => t.cost)) : v.originalCost ?? 0;
          if (kind !== 'fixed_asset' && giaMax >= NGUONG_TSCD && !window.confirm(`Nguyên giá ${money(giaMax)} đ đạt ngưỡng tài sản cố định (${money(NGUONG_TSCD)} đ). Cân nhắc ghi nhận ở phân hệ Tài sản cố định.

Vẫn ghi thẻ ${KIND_LABEL[kind].toLowerCase()}?`)) return;
          save.mutate();
        }}>Ghi</button>}
      </>}>
      {ghiTang && value.isNew && <div className="full muted" title="Ghi thẻ là ghi sổ luôn chứng từ ghi tăng theo hoá đơn — không phải hạch toán ghi tăng lại">{ghiTang.nhan} · Ghi: lập thẻ và hạch toán Nợ <b className="mono">{(kind === 'fixed_asset' ? v.assetAccount : v.depreciationAccount) || '…'}</b>, thuế GTGT / Có phải trả</div>}
      {/* [2026-12-05 06:00 PM Nguyễn Văn Thủy] HD — T03: nguyên giá thẻ lệch số trên sổ của chứng từ nguồn → báo + Lấy theo sổ (đóng góp) */}
      {v.sourceDocNo && v.nguyenGiaSo != null && Math.abs(v.nguyenGiaSo - (v.originalCost ?? 0)) >= 1 && (
        <div className="full text-warn">Sổ hiện ghi {money(v.nguyenGiaSo)} (giá vốn tháng tính lại hoặc chứng từ nguồn đã sửa){v.nguyenGiaSo === 0 ? ' — chứng từ nguồn không còn ghi sổ' : ''}
          {!readOnly && v.nguyenGiaSo > 0 && <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} title="Đặt nguyên giá bằng số trên sổ, rồi bấm Ghi" onClick={() => set({ originalCost: v.nguyenGiaSo!, ...(v.depreciableAmount ? { depreciableAmount: v.nguyenGiaSo! } : {}) })}>Lấy theo sổ</button>}
        </div>)}
      {v.sourceDocNo && <div className="full muted" title="Thẻ lập từ chứng từ mua đã ghi sổ: không hạch toán ghi tăng lại">Chứng từ nguồn: <b>{v.sourceDocNo}</b>{v.sku ? <> · Mã hàng <b>{v.sku}</b></> : null} · giá trị đã ghi sổ ở chứng từ mua</div>}
      {dongMua ? <div className="full">
        <label>Thẻ khai từ dòng mua — mỗi cái một thẻ ({soThe.toLocaleString('vi-VN')} thẻ)</label>
        {soThe > THE_CANH_BAO && <div className={`alert ${soThe > THE_TOI_DA ? 'alert-error' : 'alert-warn'}`} style={{ margin: '4px 0' }}>
          Dòng mua {soThe.toLocaleString('vi-VN')} cái — mỗi cái một thẻ sẽ lập {soThe.toLocaleString('vi-VN')} thẻ. Công cụ dụng cụ, tài sản thường mua số lượng ít:
          kiểm tra lại mục đích mua (hàng hoá nhập kho?) hoặc số lượng.{soThe > THE_TOI_DA ? ` Một lần khai tối đa ${THE_TOI_DA} thẻ.` : ''}</div>}
        <div style={{ maxHeight: 340, overflowY: 'auto' }}>
        <table className="table" style={{ width: '100%' }}>
          <thead><tr><th style={{ width: 40 }}>#</th><th style={{ width: 150 }}>Mã thẻ (*)</th><th>Tên (*)</th><th className="num" style={{ width: 170 }}>Nguyên giá (*)</th></tr></thead>
          <tbody>{dsThe.map((t, i) => <tr key={i}>
            <td>{i + 1}</td>
            <td><input className="input mono" style={{ width: '100%' }} value={t.code} onChange={(e) => suaThe(i, { code: e.target.value.trim() })} /></td>
            <td><input className="input" style={{ width: '100%' }} value={t.name} onChange={(e) => suaThe(i, { name: e.target.value })} /></td>
            <td><input className="input num" style={{ width: '100%' }} inputMode="numeric" value={t.cost ? money(t.cost) : ''} onChange={(e) => suaThe(i, { cost: num(e.target.value) ?? 0 })} /></td>
          </tr>)}</tbody>
          <tfoot style={{ position: 'sticky', bottom: 0, background: 'var(--surface, #fff)' }}><tr><td colSpan={3} className="muted">Cộng — tiền dòng mua {money(value.originalCost ?? 0)}{Math.round(dsThe.reduce((x, t) => x + t.cost, 0)) !== Math.round(value.originalCost ?? 0) ? ' (đang lệch)' : ''}</td><td className="num"><b>{money(dsThe.reduce((x, t) => x + t.cost, 0))}</b></td></tr></tfoot>
        </table>
        </div>
      </div> : <>
      <Field label="Mã thẻ (*)"><input className="input mono" value={v.code ?? ''} disabled={!value.isNew} onChange={(e) => set({ code: e.target.value.trim() })} autoFocus={value.isNew} /></Field>
      <Field label="Tên (*)" full><input className="input" value={v.name ?? ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      </>}
      <Field label="Nhóm tài sản" hint="Nhóm gắn tài khoản nguyên giá / khấu hao / chi phí (khai ở ACC37) — chọn là điền sẵn tài khoản và số tháng">
        <ListPicker items={nhoms.map((c) => ({ code: c.code, name: c.name }))} value={nhomCode} onChange={pickCategory} placeholder="Bấm để chọn" />
      </Field>
      <Field label="Loại tài sản" hint="Loại chi tiết thuộc nhóm (khai ở ACC37); loại không khai tài khoản thì lấy theo nhóm">
        {nhomCode ? <ListPicker items={loais.map((c) => ({ code: c.code, name: c.name }))} value={curCat?.parentCode ? curCat.code : ''} onChange={(code) => pickCategory(code || nhomCode)} placeholder={loais.length ? 'Bấm để chọn' : 'Nhóm chưa khai loại'} />
          : <input className="input" disabled title="Chọn Nhóm tài sản trước — loại hiện theo nhóm đã chọn" placeholder="Chọn nhóm trước" />}
      </Field>
      <Field label="Chi nhánh đang dùng" hint={value.isNew ? undefined : 'Đổi chi nhánh bằng Điều chuyển ở phần Lịch sử'}>
        <BranchPicker activeOnly value={v.branchCode ?? branches.find((b) => b.isActive)?.code ?? ''} disabled={!value.isNew} onChange={(branchCode) => set({ branchCode })} />
      </Field>
      {/* [2026-12-08 07:30 PM Nguyễn Văn Thủy] TS — khai ngay ở đây, không chọn mặt hàng ở danh mục: phần mềm tự tham chiếu mặt hàng cùng tên / tự tạo trong nhóm cố định (tài liệu 48).
          SL > 1 = quản lý theo số lượng, không tách mã từng chiếc (đóng góp) */}
      {dongMua ? <Field label="Đơn vị tính"><input className="input" style={{ width: 90 }} value={v.unit ?? ''} onChange={(e) => set({ unit: e.target.value })} placeholder="Cái" /></Field> :
      <Field label="Đơn vị tính / số lượng" hint="Số lượng 1: quản lý từng chiếc (mỗi chiếc một thẻ). Lớn hơn 1: quản lý theo số lượng, phân bổ chung">
        <div className="row" style={{ gap: 6 }}>
          <input className="input" style={{ width: 90 }} value={v.unit ?? ''} onChange={(e) => set({ unit: e.target.value })} placeholder="Cái" />
          <input className="input num" style={{ width: 80 }} inputMode="numeric" value={v.quantity ?? 1} onChange={(e) => set({ quantity: num(e.target.value) ?? 1 })} />
        </div>
      </Field>}
      <Field label="Ngày ghi tăng"><NgayInput className="input" value={v.acquiredDate ?? ''} onChange={(e) => set({ acquiredDate: e.target.value || null })} /></Field>
      <Field label="Ngày bắt đầu trích (*)" hint="Tháng đầu trích theo số ngày còn lại"><NgayInput className="input" value={v.startDate ?? ''} onChange={(e) => set({ startDate: e.target.value })} /></Field>
      {!dongMua && <Field label="Nguyên giá (*)"><input className="input num" inputMode="numeric" value={v.originalCost ? money(v.originalCost) : ''} onChange={(e) => set({ originalCost: num(e.target.value) })} /></Field>}
      <Field label="Giá trị tính khấu hao" hint="Trống = nguyên giá"><input className="input num" inputMode="numeric" value={v.depreciableAmount ? money(v.depreciableAmount) : ''} onChange={(e) => set({ depreciableAmount: num(e.target.value) ?? null })} /></Field>
      <Field label={kind === 'fixed_asset' ? 'Số tháng khấu hao (*)' : 'Số tháng phân bổ (*)'} hint={kind === 'fixed_asset' ? 'Theo khung Phụ lục I Thông tư 45/2013/TT-BTC' : undefined}>
        <input className="input num" inputMode="numeric" value={v.usefulLifeMonths ?? ''} onChange={(e) => set({ usefulLifeMonths: num(e.target.value) })} />
      </Field>
      {/* [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — BR-08a.1: phương pháp phân bổ của thẻ (lấy theo loại khi chọn loại) (đóng góp) */}
      {kind !== 'fixed_asset' && <Field label="Phương pháp phân bổ" hint="Theo số ngày thực tế: tháng bắt đầu tính theo số ngày sử dụng. Đều theo tháng: tháng bắt đầu tính trọn một tháng">
        <select className="select input" value={v.allocationMethod ?? 'daily'} onChange={(e) => set({ allocationMethod: e.target.value as 'daily' | 'monthly' })}>
          <option value="daily">Theo số ngày thực tế</option><option value="monthly">Đều theo tháng</option>
        </select></Field>}
      <Field label={kind === 'fixed_asset' ? 'KH luỹ kế' : 'Luỹ kế đã phân bổ'} hint="Đã trích trước khi dùng phần mềm (tài sản chuyển từ sổ cũ)"><input className="input num" inputMode="numeric" value={v.openingAccumulated ? money(v.openingAccumulated) : ''} onChange={(e) => set({ openingAccumulated: num(e.target.value) ?? 0 })} /></Field>
      <Field label="Luỹ kế tính tới ngày" hint="KH luỹ kế đã gồm cả tháng của ngày này — phần mềm trích từ tháng sau (vd ngày 31/10 → trích từ tháng 11)"><NgayInput className="input" value={v.openingAsOf ?? ''} onChange={(e) => set({ openingAsOf: e.target.value || null })} /></Field>
      <Field label="Giá trị còn lại" hint="= Giá trị tính khấu hao − KH luỹ kế (tự tính)"><input className="input num" disabled title="Ô tự tính = Giá trị tính khấu hao − KH luỹ kế; sửa nguyên giá / giá trị tính KH / KH luỹ kế để đổi" value={giaTriConLai ? money(giaTriConLai) : ''} /></Field>
      <Field label="Số tháng còn lại" hint={`= Số tháng khấu hao − số tháng đã trích (Ngày bắt đầu trích → Luỹ kế tính tới ngày, ÷ 30)${thangDaTrich ? ` = ${v.usefulLifeMonths} − ${thangDaTrich}` : ''}; trống = tự tính, sửa tay được`}><input className="input num" inputMode="numeric" value={v.openingRemainingMonths ?? ''} placeholder={thangConLaiTu ? String(thangConLaiTu) : ''} onChange={(e) => set({ openingRemainingMonths: e.target.value === '' ? null : num(e.target.value) ?? null })} /></Field>
      {/* [2026-11-26 10:15 AM Nguyễn Văn Thủy] TSCD — đổi tên theo yêu cầu kế toán: Mức trích mỗi tháng → Khấu hao mỗi tháng, Luỹ kế đã trích → KH luỹ kế (đóng góp) */}
      <Field label={kind === 'fixed_asset' ? 'Khấu hao mỗi tháng' : 'Phân bổ mỗi tháng'} hint={`= Giá trị còn lại ÷ Số tháng còn lại${khTu ? ` = ${money(khTu)}` : ''}; trống = tự tính, sửa tay được`}>
        <input className="input num" inputMode="numeric" value={v.monthlyAmount ? money(v.monthlyAmount, { decimals: true }) : ''} onChange={(e) => set({ monthlyAmount: e.target.value.trim() ? Number(e.target.value.replace(/\./g, '').replace(',', '.')) || null : null })} placeholder={khTu ? money(khTu) : ''} />
      </Field>
      {kind === 'fixed_asset' && <Field label="TK nguyên giá (*)"><AccountPicker postingOnly value={v.assetAccount ?? ''} onChange={(assetAccount) => set({ assetAccount })} placeholder="211x, 213x" /></Field>}
      <Field label={kind === 'fixed_asset' ? 'TK hao mòn (*)' : 'TK chờ phân bổ (*)'}><AccountPicker postingOnly value={v.depreciationAccount ?? ''} onChange={(depreciationAccount) => set({ depreciationAccount })} placeholder={kind === 'fixed_asset' ? '2141, 2143' : '24218, 24228'} /></Field>
      <Field label="TK chi phí (*)"><AccountPicker postingOnly value={v.expenseAccount ?? ''} onChange={(expenseAccount) => set({ expenseAccount })} placeholder="6424, 6414, 64231…" /></Field>
      <Field label="Khoản mục"><ListPicker items={costItems.filter((d) => d.isActive || d.code === v.costItemCode)} value={v.costItemCode ?? ''} onChange={(costItemCode) => set({ costItemCode })} placeholder={costItems.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
      <Field label="Bộ phận"><ListPicker items={departments.filter((d) => d.isActive || d.code === v.departmentCode)} value={v.departmentCode ?? ''} onChange={(departmentCode) => set({ departmentCode })} placeholder={departments.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
      {/* [2026-11-26 11:30 AM Nguyễn Văn Thủy] TSCD — DM-008: thẻ khai mã danh mục quản lý liên quan (Hợp đồng mua / thuê tài sản) (đóng góp) */}
      <Field label="Hợp đồng"><ListPicker items={contracts.filter((d) => d.isActive || d.code === v.contractCode)} value={v.contractCode ?? ''} onChange={(contractCode) => set({ contractCode })} placeholder={contracts.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
      {kind !== 'fixed_asset' && <Field label="Nhóm công cụ dụng cụ"><ListPicker items={toolGroups.filter((d) => d.isActive || d.code === v.toolGroupCode)} value={v.toolGroupCode ?? ''} onChange={(toolGroupCode) => set({ toolGroupCode })} placeholder={toolGroups.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>}
      <Field label="Mục đích sử dụng"><ListPicker items={usagePurposes.filter((d) => d.isActive || d.code === v.usagePurposeCode)} value={v.usagePurposeCode ?? ''} onChange={(usagePurposeCode) => set({ usagePurposeCode })} placeholder={usagePurposes.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
      <Field label="Trạng thái">
        <select className="select input" value={v.status ?? 'in_use'} onChange={(e) => set({ status: e.target.value })}>
          {Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      {v.status === 'disposed' && <Field label="Ngày ghi giảm (*)" hint="Trích tới hết ngày trước ngày này"><NgayInput className="input" value={v.disposedDate ?? ''} onChange={(e) => set({ disposedDate: e.target.value || null })} /></Field>}
      <Field label="Ghi chú" full><input className="input" value={v.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></Field>

      <div className="full">
        <label className="field-title">Phân bổ chi phí cho nhiều nơi <span className="muted">(trống = toàn bộ vào TK chi phí, khoản mục, bộ phận ở trên, chi nhánh đang dùng)</span></label>
        {allocations.length > 0 && (
          <table className="grid voucher-lines" style={{ marginTop: 4 }}>
            <thead><tr><th style={{ width: 90 }} className="num">Tỷ lệ %</th><th style={{ width: 200 }}>Chi nhánh chịu chi phí</th><th style={{ width: 180 }}>TK chi phí</th><th>Khoản mục</th><th>Bộ phận</th><th style={{ width: 36 }} /></tr></thead>
            <tbody>
              {allocations.map((a, i) => (
                <tr key={i}>
                  <td><input className="input num" value={a.percent ?? ''} onChange={(e) => setAlloc(i, { percent: Number(e.target.value.replace(',', '.')) || 0 })} /></td>
                  <td><ListPicker items={branchItems} value={a.branchCode ?? ''} onChange={(branchCode) => setAlloc(i, { branchCode: branchCode || null })} placeholder="Chi nhánh đang dùng" /></td>
                  <td><AccountPicker postingOnly value={a.expenseAccount} onChange={(expenseAccount) => setAlloc(i, { expenseAccount })} /></td>
                  <td><ListPicker items={costItems} value={a.costItemCode ?? ''} onChange={(costItemCode) => setAlloc(i, { costItemCode: costItemCode || null })} /></td>
                  <td><ListPicker items={departments} value={a.departmentCode ?? ''} onChange={(departmentCode) => setAlloc(i, { departmentCode: departmentCode || null })} /></td>
                  <td><button className="btn btn-sm btn-ghost" title="Xoá dòng" onClick={() => set({ allocations: allocations.filter((_, j) => j !== i) })}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="row" style={{ marginTop: 6, gap: 10 }}>
          {!readOnly && <button className="btn btn-sm" onClick={() => set({ allocations: [...allocations, { percent: allocations.length ? Math.max(0, 100 - allocTotal) : 100, branchCode: null, expenseAccount: v.expenseAccount ?? '', costItemCode: null, departmentCode: null, contractCode: null }] })}><Plus size={14} /> Thêm dòng phân bổ</button>}
          {allocations.length > 0 && <span className={Math.abs(allocTotal - 100) > 0.001 ? 'text-bad' : 'muted'}>Tổng tỷ lệ: {allocTotal}%{Math.abs(allocTotal - 100) > 0.001 ? ' — phải bằng 100%' : ''}</span>}
        </div>
      </div>

      <SpecsEditor specs={v.specs ?? []} readOnly={readOnly} onChange={(specs) => set({ specs })} />
      {!value.isNew && value.code ? <PhotoBox code={value.code} readOnly={readOnly} /> : !readOnly && <AnhThe photo={anhMoi} onChange={setAnhMoi} />}
      {!value.isNew && (
        <div className="full">
          <div className="muted" style={{ marginBottom: 6 }}>
            Đã trích: <b>{money(value.accumulated ?? 0)}</b> · còn lại <b>{money(value.remaining ?? 0)}</b>{value.lastPeriod ? ` · trích tới tháng ${value.lastPeriod.slice(5)}/${value.lastPeriod.slice(0, 4)}` : ''}
          </div>
          <label className="field-title">Lịch sử</label>
          {events.data?.length ? (
            <table className="grid" style={{ marginTop: 4 }}>
              <thead><tr><th style={{ width: 100 }}>Ngày</th><th style={{ width: 120 }}>Nghiệp vụ</th><th style={{ width: 100 }}>Số chứng từ</th><th>Nội dung</th></tr></thead>
              <tbody>{events.data.map((e) => <tr key={e.id}><td>{date(e.date)}</td><td>{e.kindLabel}</td><td className="mono">{e.docNo}</td><td>{eventText(e)}</td></tr>)}</tbody>
            </table>
          ) : <div className="muted">Chưa có đánh giá lại, điều chuyển, kiểm kê, cấp phát, thu hồi.</div>}
          {!readOnly && (
            <div className="row" style={{ marginTop: 6, gap: 6 }}>
              {ttBd.them && <><button className="btn btn-sm" onClick={() => setEventKind('revaluation')}>Đánh giá lại</button>
              <button className="btn btn-sm" onClick={() => setEventKind('transfer')}>Điều chuyển</button>
              <button className="btn btn-sm" onClick={() => setEventKind('audit')}>Kiểm kê</button>
              {/* [2026-12-04 10:10 PM Nguyễn Văn Thủy] HD — cấp phát / thu hồi người giữ (0206, tài liệu 40 B5) (đóng góp) */}
              <button className="btn btn-sm" onClick={() => setEventKind('issue')} title="Giao thẻ cho nhân viên / bộ phận giữ, sử dụng">Cấp phát</button>
              <button className="btn btn-sm" disabled={!value.holderEmployeeCode && !value.holderDepartmentCode} title={value.holderEmployeeCode || value.holderDepartmentCode ? 'Nhận lại từ người giữ, ghi tình trạng' : 'Thẻ chưa cấp phát cho ai'} onClick={() => setEventKind('recall')}>Thu hồi</button></>}
              {tt.ghiSo && <button className="btn btn-sm" onClick={() => setPosting('increase')} title="Lập phiếu kế toán ghi tăng: Nợ TK nguyên giá / chờ phân bổ, Có TK đối ứng">Hạch toán ghi tăng</button>}
              {tt.ghiSo && <button className="btn btn-sm" onClick={() => setPosting('decrease')} title="Lập phiếu kế toán ghi giảm, thanh lý, nhượng bán; chuyển thẻ sang đã ghi giảm">Ghi giảm / thanh lý</button>}
            </div>
          )}
          <div className="row" style={{ marginTop: 6 }}><button className="btn btn-sm" onClick={() => setShowPlan(true)}>Lịch khấu hao / phân bổ</button></div>
        </div>
      )}
      <ErrorBox error={save.error ? errorText(save.error) : remove.error ? errorText(remove.error) : null} />
      {eventKind && value.code && <EventDialog kind={eventKind} assetCode={value.code} onClose={() => setEventKind(null)} />}
      {posting && value.code && <PostingDialog code={value.code} kind={posting} onClose={() => setPosting(null)} />}
      {showPlan && value.code && <PlanDialog code={value.code} onClose={() => setShowPlan(false)} />}
    </Modal>
  );
}

/** Thông số kỹ thuật của thẻ: danh sách tên – giá trị, gợi ý sẵn vài tên hay dùng. */
const SPEC_NAMES = ['Kích thước', 'Điện năng tiêu thụ', 'Model', 'Số khung / số máy', 'Biển số', 'Năm sản xuất', 'Nước sản xuất', 'Bảo hành đến'];
function SpecsEditor({ specs, readOnly, onChange }: { specs: { name: string; value: string }[]; readOnly: boolean; onChange: (s: { name: string; value: string }[]) => void }) {
  const set = (i: number, p: Partial<{ name: string; value: string }>) => onChange(specs.map((s, j) => (j === i ? { ...s, ...p } : s)));
  return (
    <div className="full">
      <label className="field-title">Thông số kỹ thuật</label>
      <datalist id="spec-names">{SPEC_NAMES.map((n) => <option key={n} value={n} />)}</datalist>
      {specs.length > 0 && (
        <table className="grid" style={{ marginTop: 4 }}>
          <tbody>
            {specs.map((s, i) => (
              <tr key={i}>
                <td style={{ width: 220 }}><input className="input" list="spec-names" value={s.name} disabled={readOnly} onChange={(e) => set(i, { name: e.target.value })} placeholder="Tên thông số" /></td>
                <td><input className="input" value={s.value} disabled={readOnly} onChange={(e) => set(i, { value: e.target.value })} placeholder="Giá trị" /></td>
                <td style={{ width: 40 }}>{!readOnly && <button className="btn btn-sm" title="Bỏ" onClick={() => onChange(specs.filter((_, j) => j !== i))}>×</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!readOnly && <button className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => onChange([...specs, { name: specs.length ? '' : 'Kích thước', value: '' }])}><Plus size={14} /> Thêm thông số</button>}
      {readOnly && !specs.length && <div className="muted">Chưa khai thông số.</div>}
    </div>
  );
}

/** Ảnh của thẻ đang thêm mới: giữ tạm, ghi thẻ xong mới lưu ảnh. */
function AnhThe({ photo, onChange }: { photo: string | null; onChange: (p: string | null) => void }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="full">
      <label className="field-title">Ảnh tài sản</label>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start', marginTop: 4 }}>
        <div style={{ width: 220, height: 150, border: '1px dashed var(--line)', borderRadius: 6, display: 'grid', placeItems: 'center', background: '#fff', overflow: 'hidden' }}>
          {photo ? <img src={photo} alt="Ảnh tài sản" style={{ maxWidth: 216, maxHeight: 146 }} /> : <span className="muted">Chưa có ảnh</span>}
        </div>
        <div style={{ display: 'grid', gap: 6 }}>
          <label className="btn btn-sm">
            Chọn ảnh…
            <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }}
              onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setErr(null); try { onChange(await shrinkImage(f, 800)); } catch (x) { setErr((x as Error).message); } }} />
          </label>
          {photo && <button className="btn btn-sm" onClick={() => onChange(null)}>Bỏ ảnh</button>}
          <span className="muted" style={{ fontSize: 12 }}>Ảnh lưu cùng lúc bấm Ghi thẻ.</span>
        </div>
      </div>
      <ErrorBox error={err} />
    </div>
  );
}

/** Ảnh thẻ tài sản: chọn ảnh (thu nhỏ về 800 điểm ảnh) là ghi luôn. */
function PhotoBox({ code, readOnly }: { code: string; readOnly: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['asset-photo', code], queryFn: () => api.get<{ photo: string | null }>(`/api/v1/assets/${encodeURIComponent(code)}/photo`) });
  const save = useMutation({
    mutationFn: (photo: string | null) => api.put(`/api/v1/assets/${encodeURIComponent(code)}/photo`, { photo }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-photo', code] }); void qc.invalidateQueries({ queryKey: ['assets'] }); },
  });
  const [err, setErr] = useState<string | null>(null);
  const photo = q.data?.photo;
  return (
    <div className="full">
      <label className="field-title">Ảnh tài sản</label>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start', marginTop: 4 }}>
        <div style={{ width: 220, height: 150, border: '1px dashed var(--line)', borderRadius: 6, display: 'grid', placeItems: 'center', background: '#fff', overflow: 'hidden' }}>
          {photo ? <a href={photo} target="_blank" rel="noreferrer"><img src={photo} alt={code} style={{ maxWidth: 216, maxHeight: 146 }} /></a> : <span className="muted">Chưa có ảnh</span>}
        </div>
        {!readOnly && (
          <div style={{ display: 'grid', gap: 6 }}>
            <label className="btn btn-sm">
              Chọn ảnh…
              <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }}
                onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setErr(null); try { save.mutate(await shrinkImage(f, 800)); } catch (x) { setErr((x as Error).message); } }} />
            </label>
            {photo && <button className="btn btn-sm" disabled={save.isPending} onClick={() => window.confirm('Bỏ ảnh của thẻ này?') && save.mutate(null)}>Bỏ ảnh</button>}
            <span className="muted" style={{ fontSize: 12 }}>Ảnh tự thu nhỏ trước khi lưu.</span>
          </div>
        )}
      </div>
      <ErrorBox error={err ?? (save.error ? errorText(save.error) : null)} />
    </div>
  );
}

function eventText(e: AssetEvent): string {
  if (e.kind === 'increase' || e.kind === 'decrease') return `Phiếu kế toán ${e.docNo}${e.note ? ` — ${e.note}` : ''}`;
  if (e.kind === 'transfer') return `Từ ${e.fromBranchCode} sang ${e.toBranchCode}${e.note ? ` — ${e.note}` : ''}`;
  if (e.kind === 'audit') return `${e.resultLabel ?? ''}${e.actualQuantity !== null && e.actualQuantity !== undefined ? ` · thực tế ${e.actualQuantity}/${e.bookQuantity ?? ''}` : ''}${e.note ? ` — ${e.note}` : ''}`;
  const parts = [];
  if (e.costDelta) parts.push(`nguyên giá ${e.costDelta > 0 ? '+' : ''}${money(e.costDelta)}`);
  if (e.accumulatedDelta) parts.push(`luỹ kế ${e.accumulatedDelta > 0 ? '+' : ''}${money(e.accumulatedDelta)}`);
  if (e.remainingMonths) parts.push(`còn ${e.remainingMonths} tháng`);
  if (e.monthlyAmount) parts.push(`mức tháng ${money(e.monthlyAmount)}`);
  return parts.join(', ') + (e.note ? ` — ${e.note}` : '');
}

/** Thêm một sự kiện cho tài sản: đánh giá lại, điều chuyển, kiểm kê. */
function EventDialog({ kind, assetCode, onClose }: { kind: AssetEvent['kind']; assetCode?: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: branches = [] } = useBranches();
  const assets = useAssets();
  const [f, setF] = useState({ assetCode: assetCode ?? '', date: today(), docNo: '', note: '', costDelta: '', accumulatedDelta: '', remainingMonths: '', monthlyAmount: '', toBranchCode: '', result: 'ok', actualQuantity: '', employeeCode: '', departmentCode: '', location: '', condition: 'good' });
  const nhanVien = useDimension('employee') as { code: string; name: string; isActive: boolean }[];
  const boPhan = useDimension('department') as { code: string; name: string; isActive: boolean }[];
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const save = useMutation({
    mutationFn: () => api.post(`/api/v1/assets/${encodeURIComponent(f.assetCode)}/events`, {
      kind, date: f.date, docNo: f.docNo, note: f.note,
      ...(kind === 'revaluation' ? { costDelta: parseMoney(f.costDelta) ?? 0, accumulatedDelta: parseMoney(f.accumulatedDelta) ?? 0, remainingMonths: f.remainingMonths ? Number(f.remainingMonths) : null, monthlyAmount: parseMoney(f.monthlyAmount) ?? null } : {}),
      ...(kind === 'transfer' ? { toBranchCode: f.toBranchCode } : {}),
      ...(kind === 'audit' ? { result: f.result, actualQuantity: f.actualQuantity === '' ? null : Number(f.actualQuantity) } : {}),
      ...(kind === 'issue' ? { employeeCode: f.employeeCode || null, departmentCode: f.departmentCode || null, location: f.location || null } : {}),
      ...(kind === 'recall' ? { condition: f.condition } : {}),
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-events'] }); void qc.invalidateQueries({ queryKey: ['assets'] }); onClose(); },
  });
  const title = kind === 'revaluation' ? 'Đánh giá lại tài sản' : kind === 'transfer' ? 'Điều chuyển tài sản' : kind === 'issue' ? 'Cấp phát' : kind === 'recall' ? 'Thu hồi' : 'Kiểm kê tài sản';
  return (
    <Modal title={title} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={save.isPending || !f.assetCode || !f.date} onClick={() => save.mutate()}>Ghi</button></>}>
      <Field label="Tài sản" full>
        <ListPicker items={(assets.data ?? []).map((a) => ({ code: a.code, name: `${a.name} (${a.branchCode})` }))} value={f.assetCode} disabled={Boolean(assetCode)} onChange={(c) => set({ assetCode: c })} placeholder="Bấm để chọn tài sản" />
      </Field>
      <Field label="Ngày"><NgayInput className="input" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
      <Field label="Số phiếu / biên bản"><input className="input mono" value={f.docNo} onChange={(e) => set({ docNo: e.target.value })} /></Field>
      {kind === 'revaluation' && <>
        <Field label="Chênh lệch nguyên giá" hint="Tăng ghi số dương, giảm ghi số âm"><input className="input num" value={f.costDelta} onChange={(e) => set({ costDelta: e.target.value })} /></Field>
        <Field label="Chênh lệch luỹ kế khấu hao"><input className="input num" value={f.accumulatedDelta} onChange={(e) => set({ accumulatedDelta: e.target.value })} /></Field>
        <Field label="Số tháng còn phải trích" hint="Tính từ tháng đánh giá lại; trống = giữ thời gian cũ"><input className="input num" value={f.remainingMonths} onChange={(e) => set({ remainingMonths: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Khấu hao / phân bổ mỗi tháng (mới)" hint="Trống = phần còn lại ÷ số tháng còn lại"><input className="input num" value={f.monthlyAmount} onChange={(e) => set({ monthlyAmount: e.target.value })} /></Field>
        <div className="full muted">Có hiệu lực từ tháng đánh giá lại. Bút toán chênh lệch (Nợ / Có 211, 214, 412…) lập bằng phiếu kế toán.</div>
      </>}
      {kind === 'transfer' && <>
        <Field label="Chi nhánh nhận">
          <BranchPicker activeOnly value={f.toBranchCode} onChange={(toBranchCode) => set({ toBranchCode })} />
        </Field>
        <div className="full muted">Tháng điều chuyển, số trích được chia cho hai chi nhánh theo số ngày dùng ở mỗi nơi. Dòng phân bổ đã chỉ định chi nhánh chịu chi phí thì không đổi.</div>
      </>}
      {kind === 'audit' && <>
        <Field label="Kết quả">
          <select className="select input" value={f.result} onChange={(e) => set({ result: e.target.value })}>{Object.entries(AUDIT_RESULT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </Field>
        <Field label="Số lượng thực tế"><input className="input num" value={f.actualQuantity} onChange={(e) => set({ actualQuantity: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
      </>}
      {kind === 'issue' && <>
        <Field label="Người giữ"><ListPicker items={nhanVien.filter((x) => x.isActive)} value={f.employeeCode} onChange={(c) => set({ employeeCode: c })} placeholder="Bấm để chọn" /></Field>
        <Field label="Bộ phận"><ListPicker items={boPhan.filter((x) => x.isActive)} value={f.departmentCode} onChange={(c) => set({ departmentCode: c })} placeholder="Bấm để chọn" /></Field>
        <Field label="Vị trí" full><input className="input" value={f.location} placeholder="vd Phòng kế toán, quầy 2" onChange={(e) => set({ location: e.target.value })} /></Field>
        <div className="full muted">Chỉ đổi người giữ, không phát sinh bút toán.</div>
      </>}
      {kind === 'recall' && <Field label="Tình trạng">
        <select className="select input" value={f.condition} onChange={(e) => set({ condition: e.target.value })}><option value="good">Dùng tốt, tái sử dụng</option><option value="repair">Hỏng, cần sửa chữa</option><option value="dispose">Đề nghị thanh lý</option></select>
      </Field>}
      <Field label="Ghi chú" full><input className="input" value={f.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      <ErrorBox error={save.error ? errorText(save.error) : null} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ Nhập từ Excel */
function ImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<ParsedRow[] | null>(null);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [fileName, setFileName] = useState('');
  const [createBranches, setCreateBranches] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  type ImportResult = { created: number; updated: number; dryRun?: boolean; errors: { row: number; code: string; problems: string[] }[]; warnings: { row: number; code: string; warnings: string[] }[] };
  const run = useMutation({
    mutationFn: (dryRun: boolean) => api.post<ImportResult>('/api/v1/assets/import', { assets: rows!.map((r) => r.data), createBranches, dryRun }),
    onSuccess: (r) => { if (!r.errors.length && !r.dryRun) void qc.invalidateQueries({ queryKey: ['assets'] }); },
  });
  const checked = Boolean(run.data?.dryRun && !run.data.errors.length);
  const done = Boolean(run.data && !run.data.dryRun && !run.data.errors.length);
  const warnings = run.data?.warnings ?? [];
  const localErrors = rows?.filter((r) => r.problems.length) ?? [];
  const serverErrors = run.data?.errors ?? [];
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setReadError(null); run.reset();
    try {
      const r = await readAssetFile(file);
      setRows(r.rows); setUnknown(r.unknownHeaders); setFileName(file.name);
    } catch (e) { setReadError(`Không đọc được tệp: ${(e as Error).message}`); }
  };
  const summary = useMemo(() => {
    if (!rows) return null;
    const by: Record<string, number> = {};
    for (const r of rows) by[String(r.data.kind)] = (by[String(r.data.kind)] ?? 0) + 1;
    return { total: rows.length, cost: rows.reduce((s, r) => s + Number(r.data.originalCost ?? 0), 0), acc: rows.reduce((s, r) => s + Number(r.data.openingAccumulated ?? 0), 0), by };
  }, [rows]);
  return (
    <Modal wide title="Nhập tài sản từ Excel" onClose={onClose}
      footer={<>
        <button className="btn" style={{ marginRight: 'auto' }} onClick={() => void downloadTemplate()}><Download size={16} /> Tải tệp mẫu</button>
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn" disabled={!rows?.length || localErrors.length > 0 || run.isPending || done} onClick={() => run.mutate(true)}>Kiểm tra</button>
        <button className="btn btn-primary" disabled={!checked || run.isPending || done} onClick={() => run.mutate(false)} title={checked ? '' : 'Bấm Kiểm tra trước'}>{run.isPending ? 'Đang xử lý…' : `Nhập ${rows?.length ?? 0} thẻ`}</button>
      </>}>
      <div className="full">
        <p className="muted" style={{ marginTop: 0 }}>
          Chọn tệp .xlsx hoặc .csv theo tệp mẫu (một dòng một tài sản, gồm cả công cụ dụng cụ và chi phí chờ phân bổ). Tài sản chuyển sổ ghi luỹ kế đã khấu hao, tính tới ngày và số tháng còn lại:
          phần mềm trích từ tháng sau ngày đó. Bấm <b>Kiểm tra</b> trước (chưa ghi gì), không có lỗi thì bấm <b>Nhập</b>. Có dòng sai thì không ghi dòng nào. Mã đã có mà chưa trích tháng nào thì được cập nhật.
        </p>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => void pick(e.target.files?.[0])} />
        <label className="checkbox" style={{ marginLeft: 16 }}><input type="checkbox" checked={createBranches} onChange={(e) => setCreateBranches(e.target.checked)} /> Chi nhánh chưa có thì tự tạo</label>
        {readError && <div className="alert alert-bad" style={{ marginTop: 8 }}>{readError}</div>}
        {unknown.length > 0 && <div className="alert alert-warn" style={{ marginTop: 8 }}>Cột không nhận ra (bỏ qua): {unknown.join(', ')}</div>}
        {summary && (
          <div style={{ marginTop: 10 }}>
            <b>{fileName}</b>: {summary.total} dòng ({Object.entries(summary.by).map(([k, n]) => `${KIND_LABEL[k as AssetKind] ?? k}: ${n}`).join(', ')}) · nguyên giá {money(summary.cost)} · luỹ kế đầu {money(summary.acc)}
          </div>
        )}
        {checked && <div className="alert alert-ok" style={{ marginTop: 8 }}>Kiểm tra xong: không có lỗi{warnings.length ? `, ${warnings.length} thẻ cần xem lại (bên dưới)` : ''}. Bấm "Nhập" để ghi.</div>}
        {done && <div className="alert alert-ok" style={{ marginTop: 8 }}>Đã nhập: tạo mới {run.data!.created}, cập nhật {run.data!.updated} thẻ.</div>}
        {warnings.length > 0 && (
          <div style={{ marginTop: 8, maxHeight: 220, overflow: 'auto' }}>
            <div className="alert alert-warn">{warnings.length} thẻ có số liệu cần xem lại (vẫn nhập được, phần mềm nhận đúng số trong tệp):</div>
            <table className="grid" style={{ marginTop: 6 }}>
              <thead><tr><th style={{ width: 70 }}>Dòng</th><th style={{ width: 130 }}>Mã</th><th>Cần xem lại</th></tr></thead>
              <tbody>{warnings.map((w) => <tr key={`w${w.row}`}><td>{(rows?.[w.row - 1]?.row) ?? w.row}</td><td className="mono">{w.code}</td><td>{w.warnings.join('; ')}</td></tr>)}</tbody>
            </table>
          </div>
        )}
        {(localErrors.length > 0 || serverErrors.length > 0) && (
          <div style={{ marginTop: 8, maxHeight: 260, overflow: 'auto' }}>
            <div className="alert alert-bad">Có {localErrors.length || serverErrors.length} dòng cần sửa trong tệp (chưa ghi dòng nào):</div>
            <table className="grid" style={{ marginTop: 6 }}>
              <thead><tr><th style={{ width: 70 }}>Dòng</th><th style={{ width: 130 }}>Mã</th><th>Lỗi</th></tr></thead>
              <tbody>
                {localErrors.map((r) => <tr key={`l${r.row}`}><td>{r.row}</td><td className="mono">{String(r.data.code ?? '')}</td><td>{r.problems.join('; ')}</td></tr>)}
                {serverErrors.map((r) => <tr key={`s${r.row}`}><td>{(rows?.[r.row - 1]?.row) ?? r.row}</td><td className="mono">{r.code}</td><td>{r.problems.join('; ')}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
        <ErrorBox error={run.error ? errorText(run.error) : null} />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ Loại tài sản */
export function AssetCategoriesPage() {
  const { can } = useAuth();
  const tt = useThaoTac('tai-san.loai-tai-san');
  const qc = useQueryClient();
  const canWrite = can('catalog:write') && Boolean(tt.them || tt.sua || tt.xoa);
  const [editing, setEditing] = useState<Partial<Category> & { isNew?: boolean } | null>(null);
  const [sel, setSel] = useState<Category | null>(null);
  const exportRef = useRef<(() => void) | null>(null);
  const q = useCategories();
  // [2026-11-26 11:45 AM Nguyễn Văn Thủy] TSCD — DM-009 Nhóm tài sản (dòng cấp trên, gắn tài khoản hạch toán) và Loại tài sản (dòng thuộc nhóm) xem tách hai thẻ (đóng góp)
  const [cap, setCap] = useState<'nhom' | 'loai'>('nhom');
  const all = q.data ?? [];
  const coCha = (c: Category) => Boolean(c.parentCode && all.some((p) => p.code === c.parentCode));
  const rows = all.filter((c) => (cap === 'nhom' ? !coCha(c) : coCha(c)));
  const tenNhom = (code: string | null) => all.find((p) => p.code === code)?.name ?? '';
  const del = useMutation({ mutationFn: (code: string) => api.delete(`/api/v1/asset-categories/${encodeURIComponent(code)}`), onSuccess: () => { setSel(null); void qc.invalidateQueries({ queryKey: ['asset-categories'] }); } });
  return (
    <>
      <PageHeader title="Nhóm, loại tài sản" code="ACC37" subtitle="Nhóm tài sản gắn tài khoản hạch toán (sinh bút toán tự động lên sổ cái) và số tháng ngầm định; loại tài sản là phân loại chi tiết thuộc nhóm" helpKey="tai-san" />
      <div className="card">
        <CatalogToolbar
          trash={{ catalog: 'asset-categories', title: 'Loại tài sản', sel: sel ? { key: sel.code, label: sel.name } : null }}
          phai
          canWrite={canWrite}
          hasSelection={Boolean(sel)}
          busy={del.isPending}
          onAdd={() => setEditing({ isNew: true, kind: sel?.kind ?? 'fixed_asset', isActive: true, parentCode: cap === 'nhom' ? null : (sel?.parentCode ?? null) })}
          onEdit={() => sel && setEditing(sel)}
          onDelete={() => { if (sel && window.confirm(`Bạn có chắc chắn muốn xoá loại ${sel.code} - ${sel.name}?`)) del.mutate(sel.code); }}
          onRefresh={() => q.refetch()}
          onExport={() => exportRef.current?.()}
        />
        <ErrorBox error={q.error ? errorText(q.error) : del.error ? errorText(del.error) : null} />
        <div className="tabs" style={{ margin: '4px 0' }}>
          <button type="button" className={cap === 'nhom' ? 'tab active' : 'tab'} onClick={() => { setCap('nhom'); setSel(null); }} title="Nhóm tài sản: gắn tài khoản nguyên giá / khấu hao / chi phí để sinh bút toán tự động lên sổ cái">Nhóm tài sản ({all.filter((c) => !coCha(c)).length})</button>
          <button type="button" className={cap === 'loai' ? 'tab active' : 'tab'} onClick={() => { setCap('loai'); setSel(null); }} title="Loại tài sản: phân loại chi tiết thuộc một nhóm; không khai tài khoản thì dùng tài khoản của nhóm">Loại tài sản ({all.filter(coCha).length})</button>
        </div>
        {q.isLoading ? <Loading /> : (
          <DataGrid key={cap} storageKey={cap === 'nhom' ? 'acc37-nhom' : 'acc37-loai'} exportName={cap === 'nhom' ? 'nhom-tai-san' : 'loai-tai-san'} groupable exportRef={exportRef} rows={rows} rowKey={(r) => r.code}
            onSelect={setSel} onRowDoubleClick={(r) => canWrite && tt.sua && setEditing(r)} rowClassName={(r) => (r.isActive ? '' : 'muted')} footerLabel={false}
            columns={[
              { key: 'code', header: cap === 'nhom' ? 'Mã nhóm TS' : 'Mã loại TS', type: 'code', width: 150 },
              { key: 'name', header: cap === 'nhom' ? 'Tên nhóm TS' : 'Tên loại TS', width: 280 },
              ...(cap === 'loai' ? [{ key: 'parentName', header: 'Thuộc nhóm', width: 220, value: (r: Category) => (r.parentCode ? `${r.parentCode} · ${tenNhom(r.parentCode)}` : '') }] : []),
              { key: 'assetAccount', header: 'Tài khoản nguyên giá', type: 'code', width: 150 },
              { key: 'depreciationAccount', header: 'Tài khoản khấu hao', type: 'code', width: 140 },
              { key: 'hidden', header: 'Ẩn', type: 'check', width: 50, value: (r) => !r.isActive },
              { key: 'kindLabel', header: 'Áp dụng cho', width: 150, hidden: cap === 'loai' },
              { key: 'expenseAccount', header: 'TK chi phí', type: 'code', width: 100 },
              { key: 'usefulLifeMonths', header: 'Số tháng', type: 'number', width: 80, hidden: true },
            ] satisfies Column<Category>[]} />
        )}
      </div>
      {editing && <CategoryForm value={editing} parents={all} cap={editing.isNew ? cap : editing.parentCode && all.some((p) => p.code === editing.parentCode) ? 'loai' : 'nhom'} onClose={() => setEditing(null)} />}
    </>
  );
}

function CategoryForm({ value, parents, cap = 'nhom', onClose }: { value: Partial<Category> & { isNew?: boolean }; parents: Category[]; cap?: 'nhom' | 'loai'; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState(value);
  const set = (p: Partial<Category>) => setV((x) => ({ ...x, ...p }));
  const viewAgain = useViewAgain();
  const save = useMutation({
    mutationFn: () => {
      const body = { code: v.code, name: v.name, kind: v.kind, assetAccount: v.kind === 'fixed_asset' ? v.assetAccount || null : null, depreciationAccount: v.depreciationAccount, expenseAccount: v.expenseAccount, usefulLifeMonths: v.usefulLifeMonths || null, allocationMethod: v.allocationMethod ?? 'daily', parentCode: v.parentCode || null, isActive: v.isActive ?? true };
      return value.isNew ? api.post('/api/v1/asset-categories', body) : api.patch(`/api/v1/asset-categories/${value.code}`, body);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-categories'] }); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  const isGroup = !value.isNew && parents.some((p) => p.parentCode === value.code);
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} title={cap === 'nhom' ? 'Nhóm tài sản' : 'Loại tài sản'} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={save.isPending || !v.code || !v.name || !v.depreciationAccount || !v.expenseAccount || (cap === 'loai' && !v.parentCode)} title={cap === 'loai' && !v.parentCode ? 'Chọn nhóm tài sản cho loại này' : undefined} onClick={() => save.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <Field label="Mã (*)"><input className="input mono" value={v.code ?? ''} disabled={!value.isNew} onChange={(e) => set({ code: e.target.value.trim() })} /></Field>
      <Field label="Tên" full><input className="input" value={v.name ?? ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      {cap === 'loai' && <Field label="Thuộc nhóm (*)" hint="Chọn nhóm là điền sẵn tài khoản, số tháng của nhóm (sửa được)"><ListPicker items={parents.filter((p) => p.code !== v.code && (!p.parentCode || !parents.some((x) => x.code === p.parentCode))).map((p) => ({ code: p.code, name: p.name }))} value={v.parentCode ?? ''}
        onChange={(parentCode) => { const n = parents.find((p) => p.code === parentCode); set({ parentCode: parentCode || null, ...(n ? { kind: n.kind, assetAccount: v.assetAccount || n.assetAccount, depreciationAccount: v.depreciationAccount || n.depreciationAccount, expenseAccount: v.expenseAccount || n.expenseAccount, usefulLifeMonths: v.usefulLifeMonths || n.usefulLifeMonths } : {}) }); }} placeholder="Bấm để chọn" /></Field>}
      <Field label=" "><label className="checkbox"><input type="checkbox" checked={v.isActive !== false} onChange={(e) => set({ isActive: e.target.checked })} /> Theo dõi</label></Field>
      {v.kind === 'fixed_asset' && <Field label="Tài khoản nguyên giá"><AccountPicker postingOnly={!isGroup} value={v.assetAccount ?? ''} onChange={(assetAccount) => set({ assetAccount })} /></Field>}
      <Field label={v.kind === 'fixed_asset' ? 'Tài khoản khấu hao' : 'Tài khoản chờ phân bổ'}><AccountPicker postingOnly={!isGroup} value={v.depreciationAccount ?? ''} onChange={(depreciationAccount) => set({ depreciationAccount })} /></Field>
      <Field label="Áp dụng cho">
        <select className="select input" value={v.kind} onChange={(e) => set({ kind: e.target.value as AssetKind })}>
          {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      <Field label="Tài khoản chi phí"><AccountPicker postingOnly={!isGroup} value={v.expenseAccount ?? ''} onChange={(expenseAccount) => set({ expenseAccount })} /></Field>
      <Field label="Số tháng ngầm định"><input className="input num" inputMode="numeric" value={v.usefulLifeMonths ?? ''} onChange={(e) => set({ usefulLifeMonths: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })} /></Field>
      {v.kind !== 'fixed_asset' && <Field label="Phương pháp phân bổ" hint="Thẻ thuộc loại này lấy sẵn phương pháp, sửa được trên thẻ">
        <select className="select input" value={v.allocationMethod ?? 'daily'} onChange={(e) => set({ allocationMethod: e.target.value as 'daily' | 'monthly' })}>
          <option value="daily">Theo số ngày thực tế</option><option value="monthly">Đều theo tháng</option>
        </select></Field>}
      <ErrorBox error={save.error ? errorText(save.error) : null} />
    </Modal>
  );
}

/* ------------------------------------------------------------------ ACC32, ACC33, ACC35 */
type EventPageKind = 'revaluation' | 'transfer' | 'audit';
const EVENT_META: Record<EventPageKind, { title: string; code: string; subtitle: string }> = {
  revaluation: { title: 'Đánh giá lại tài sản', code: 'ACC32', subtitle: 'Điều chỉnh nguyên giá, khấu hao luỹ kế, thời gian sử dụng còn lại; mức trích mới tính từ tháng đánh giá lại' },
  transfer: { title: 'Điều chuyển tài sản', code: 'ACC33', subtitle: 'Chuyển tài sản giữa chi nhánh; tháng điều chuyển chia số trích theo ngày cho hai nơi' },
  audit: { title: 'Kiểm kê tài sản', code: 'ACC35', subtitle: 'Ghi kết quả kiểm kê từng tài sản: còn, hỏng, không dùng, thiếu' },
};

export function AssetEventsPage({ kind }: { kind: EventPageKind }) {
  const meta = EVENT_META[kind];
  const qc = useQueryClient();
  const { can } = useAuth();
  const ttThe = useThaoTac('tai-san.the-tai-san');
  const tt = useThaoTac('tai-san.bien-dong');
  const [f, setF] = useState({ from: `${new Date().getFullYear()}-01-01`, to: defaultTo() });
  const [adding, setAdding] = useState(false);
  const [posting, setPosting] = useState<AssetEvent | null>(null);
  const q = useQuery({ queryKey: ['asset-events', kind, f], queryFn: () => api.get<AssetEvent[]>('/api/v1/asset-events', { kind, ...f }) });
  const del = useMutation({ mutationFn: (id: string) => api.delete(`/api/v1/asset-events/${id}`), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-events'] }); void qc.invalidateQueries({ queryKey: ['assets'] }); } });
  const cols: Column<AssetEvent>[] = [
    { key: 'date', header: 'Ngày', type: 'date' },
    { key: 'docNo', header: 'Số chứng từ', type: 'code' },
    { key: 'assetCode', header: 'Mã tài sản', type: 'code' },
    { key: 'assetName', header: 'Tên tài sản' },
    ...(kind === 'revaluation' ? ([
      { key: 'costDelta', header: 'Chênh lệch nguyên giá', type: 'money', sum: true },
      { key: 'accumulatedDelta', header: 'Chênh lệch luỹ kế', type: 'money', sum: true },
      { key: 'remainingMonths', header: 'Số tháng còn lại', type: 'number' },
      { key: 'monthlyAmount', header: 'Mức tháng mới', type: 'money' },
    ] satisfies Column<AssetEvent>[]) : kind === 'transfer' ? ([
      { key: 'fromBranchCode', header: 'Từ chi nhánh', type: 'code' },
      { key: 'toBranchCode', header: 'Đến chi nhánh', type: 'code' },
      {
        key: 'postings', header: 'Hạch toán', noFilter: true, value: (r) => (r.postings ?? []).map((p) => p.docNo).join(', '),
        render: (r) => r.postings?.length
          ? <span className="mono">{r.postings.map((p) => p.docNo).join(', ')}</span>
          : can('documents:write') && ttThe.ghiSo ? <button className="btn btn-sm" onClick={(e) => { e.stopPropagation(); setPosting(r); }}>Hạch toán…</button> : null,
      },
    ] satisfies Column<AssetEvent>[]) : ([
      { key: 'branchCode', header: 'Chi nhánh', type: 'code' },
      { key: 'resultLabel', header: 'Kết quả' },
      { key: 'bookQuantity', header: 'SL sổ', type: 'number' },
      { key: 'actualQuantity', header: 'SL thực tế', type: 'number' },
      // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — BR-08c.4: chênh lệch kiểm kê so với sổ theo dõi (thực tế − sổ); âm = thiếu, kế toán xử lý ghi giảm (đóng góp)
      { key: 'chenhLech', header: 'Chênh lệch', type: 'number', title: 'SL thực tế − SL sổ. Âm: thiếu so với sổ (xử lý ghi giảm); dương: thừa so với sổ',
        value: (r) => (r.actualQuantity === null || r.actualQuantity === undefined ? '' : String(r.actualQuantity - (r.bookQuantity ?? 0))),
        render: (r) => { if (r.actualQuantity === null || r.actualQuantity === undefined) return null; const d = r.actualQuantity - (r.bookQuantity ?? 0); return <span className={d < 0 ? 'text-bad' : d > 0 ? 'text-warn' : 'muted'}>{d > 0 ? `+${d}` : d}</span>; } },
    ] satisfies Column<AssetEvent>[])),
    { key: 'note', header: 'Ghi chú' },
  ];
  return (
    <>
      <PageHeader title={meta.title} code={meta.code} subtitle={meta.subtitle} helpKey="tai-san"
/>
      <FilterLayout
        filters={
          <>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => setF({ from, to })} />
          </>
        }
      >
        <div className="card">
          <div className="vf-toolbar">{/* [2026-11-25 Nguyễn Văn Thủy] nút tạo mới đứng đầu thanh nút, góc trái (quy ước NutTao) (đóng góp) */}{can('catalog:write') && tt.them && <NutTao onClick={() => setAdding(true)}>Thêm</NutTao>}</div>
          {kind === 'revaluation' && <div className="card-body" style={{ paddingTop: 0 }}><GoiY>Không tự ghi sổ cái; bút toán (nếu có) lập bằng phiếu kế toán.<Hoi text="Phần mềm dùng số liệu ở đây để tính khấu hao các tháng sau." /></GoiY></div>}
          {kind === 'transfer' && <div className="card-body" style={{ paddingTop: 0 }}><GoiY>Sang đơn vị hạch toán khác: bấm <b>Hạch toán…</b> để lập phiếu ở cả hai bên.<Hoi text="Cùng đơn vị hạch toán: không ghi sổ, tháng điều chuyển chia số trích theo ngày cho hai nơi. Khác đơn vị: phiếu kế toán bên giao và bên nhận qua phải thu / phải trả nội bộ." /></GoiY></div>}
          <ErrorBox error={q.error ? errorText(q.error) : del.error ? errorText(del.error) : null} />
          {q.isLoading ? <Loading /> : !q.data?.length ? <Empty text="Chưa có dòng nào trong khoảng ngày này" /> : <DataGrid storageKey={meta.code.toLowerCase()} rows={q.data} rowKey={(r) => r.id} columns={cols} />}
        </div>
      </FilterLayout>
      {adding && <EventDialog kind={kind} onClose={() => setAdding(false)} />}
      {posting && <TransferPostingDialog event={posting} onClose={() => setPosting(null)} />}
    </>
  );
}

interface TransferSuggestion {
  date: string; sameUnit: boolean; warnings: string[]; accumulated: number; remaining: number; posted: { docNo: string }[];
  asset: { code: string; name: string; cost: number }; from: { code: string; name: string }; to: { code: string; name: string };
  parts: { side: 'out' | 'in'; branchCode: string; description: string; lines: { debitAccount: string; creditAccount: string; amount: number; description: string; partnerCode?: string }[] }[];
}

/** FA-004: hạch toán một lần điều chuyển sang đơn vị hạch toán khác — hai phiếu kế toán, mỗi bên một phiếu. */
function TransferPostingDialog({ event, onClose }: { event: AssetEvent; onClose: () => void }) {
  const qc = useQueryClient();
  const [docDate, setDocDate] = useState(event.date);
  const q = useQuery({ queryKey: ['asset-transfer-posting', event.id], queryFn: () => api.get<TransferSuggestion>(`/api/v1/asset-events/${event.id}/transfer-posting`) });
  const save = useMutation({
    mutationFn: () => api.post(`/api/v1/asset-events/${event.id}/transfer-posting`, { docDate }),
    onSuccess: () => { for (const k of [['asset-events'], ['documents'], ['asset-transfer-posting']]) void qc.invalidateQueries({ queryKey: k }); onClose(); },
  });
  const s = q.data;
  const canPost = s && !s.sameUnit && !s.posted.length && s.parts.some((p) => p.lines.length);
  return (
    <Modal wide title={`Hạch toán điều chuyển ${event.assetCode} — ${event.fromBranchCode} → ${event.toBranchCode}`} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={!canPost || save.isPending} onClick={() => save.mutate()}>Lập 2 phiếu kế toán</button>
      </>}>
      <div className="field"><label>Ngày hạch toán</label><NgayInput className="input" value={docDate} onChange={(e) => setDocDate(e.target.value || event.date)} /></div>
      <ErrorBox error={q.error ? errorText(q.error) : save.error ? errorText(save.error) : null} />
      {q.isLoading || !s ? <Loading /> : (
        <div className="full">
          <p style={{ margin: '4px 0 8px' }}>
            {s.asset.name}: nguyên giá <b>{money(s.asset.cost)}</b> · luỹ kế đến tháng trước điều chuyển <b>{money(s.accumulated)}</b> · còn lại <b>{money(s.remaining)}</b>
          </p>
          {s.warnings.map((w) => <div key={w} className="alert alert-warn" style={{ marginBottom: 6 }}>{w}</div>)}
          {!s.sameUnit && s.parts.map((p) => (
            <div key={p.side} style={{ marginTop: 8 }}>
              <b>{p.side === 'out' ? 'Bên giao' : 'Bên nhận'} — chi nhánh {p.branchCode}</b> <span className="muted">· {p.description}</span>
              {p.lines.length ? (
                <table className="grid" style={{ marginTop: 4 }}>
                  <thead><tr><th>Nợ</th><th>Có</th><th>Đối tượng</th><th>Diễn giải</th><th className="num">Số tiền</th></tr></thead>
                  <tbody>{p.lines.map((l, i) => <tr key={i}><td className="mono">{l.debitAccount}</td><td className="mono">{l.creditAccount}</td><td className="mono">{l.partnerCode ?? ''}</td><td>{l.description}</td><td className="num">{money(l.amount)}</td></tr>)}</tbody>
                </table>
              ) : <div className="muted">Không có dòng nào.</div>}
            </div>
          ))}
          <p className="muted" style={{ marginTop: 10 }}>Phiếu ghi vào sổ nhật ký chung. Cần sửa số thì huỷ phiếu và lập phiếu kế toán tay.</p>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ ACC31 tính khấu hao, phân bổ */
interface RunResult {
  period: string;
  total: number; catchUpTotal: number; catchUpAssets: number; items: { code: string; name: string; kind: string; branchCode: string; amount: number; catchUp: number; overridden: boolean }[]; branches: { branchCode: string; status: string; docNo?: string; total: number }[]; missing: { assetCode: string; firstMissing: string; months: number }[];
}

export function DepreciationPage() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const tt = useThaoTac('tai-san.khau-hao');
  const [period, setPeriod] = useState(thisMonth());
  const [override, setOverride] = useState<RegisterRow | null>(null);
  const [catchUp, setCatchUp] = useState(false);
  const run = useMutation({
    mutationFn: () => api.post<RunResult>('/api/v1/assets/depreciation', { period, catchUp }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['assets'] }); void qc.invalidateQueries({ queryKey: ['asset-register'] }); },
  });
  const mm = `${period.slice(5)}/${period.slice(0, 4)}`;
  const preview = useQuery({ queryKey: ['asset-register', 'month', period], queryFn: () => api.get<RegisterData>('/api/v1/assets/register', { from: `${period}-01`, to: lastDay(period) }) });
  return (
    <>
      <PageHeader title="Tính khấu hao, phân bổ" code="ACC31" subtitle="Khấu hao tài sản cố định, phân bổ công cụ dụng cụ và chi phí chờ phân bổ trong tháng; ghi sổ một chứng từ cho mỗi chi nhánh" helpKey="tai-san"
        actions={<button className="btn btn-primary" disabled={run.isPending || !can('periods:lock') || !tt.tinh} title={!can('periods:lock') || !tt.tinh ? 'Tài khoản chưa được quyền tính khấu hao, phân bổ (cần quyền khoá sổ + thao tác Tính ở ACC31) — nhờ quản trị cấp quyền' : 'Tính khấu hao TSCĐ, phân bổ CCDC và chi phí chờ phân bổ của tháng, ghi sổ một chứng từ cho mỗi chi nhánh'} onClick={() => run.mutate()}>{run.isPending ? 'Đang tính…' : `Tính và ghi sổ tháng ${mm}`}</button>} />
      <div className="card">
        <div className="filters">
          <div className="field"><label>Tháng</label><input type="month" className="input w-md" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} /></div>
          <label className="checkbox" style={{ marginBottom: 8 }} title="Thẻ còn tháng trước chưa trích (thường do chuyển sổ): tính từng tháng thiếu và ghi dồn vào tháng này"><input type="checkbox" checked={catchUp} onChange={(e) => setCatchUp(e.target.checked)} /> Dồn các tháng chưa trích vào tháng này</label>
        </div>
        <div className="card-body" style={{ paddingTop: 8, paddingBottom: 8 }}>
          <GoiY style={{ margin: 0 }}>
            Thứ tự cuối tháng: <b>tính giá vốn → khấu hao, phân bổ → kết chuyển → khoá sổ</b>. Bấm một dòng để sửa tay số trích; tính lại bao nhiêu lần cũng được.
            <Hoi text="Đường thẳng: mức tháng = giá trị tính khấu hao ÷ số tháng; tháng đầu, tháng ghi giảm theo số ngày; tháng cuối trích nốt phần còn lại; làm tròn đồng. Ghi sổ ngày cuối tháng: Nợ TK chi phí / Có 214x hoặc 242x, chia theo dòng phân bổ của thẻ. Tính lại: bút toán cũ tự ghi số âm." />
          </GoiY>
        </div>
        <ErrorBox error={run.error ? errorText(run.error) : preview.error ? errorText(preview.error) : null} />
        {run.data && (
          <div className="card-body">
            {[run.data].map((b) => (
              <div key="kq" style={{ marginBottom: 8 }}>
                Đã ghi sổ: {b.items.length} thẻ · tổng trích <b>{money(b.total)}</b>
                {/* [2026-11-26 01:20 PM Nguyễn Văn Thủy] TSCD — #64 tab Test: tính ra 0 thẻ thì nói vì sao (thẻ có KH luỹ kế tính tới ngày trong / sau tháng này trích từ tháng sau; thẻ bắt đầu trích sau tháng; thẻ tạm ngừng / đã trích hết) (đóng góp) */}
                {b.items.length === 0 && (preview.data?.rows.length ?? 0) > 0 && (
                  <div className="alert alert-info" style={{ marginTop: 6 }}>
                    Tháng {mm} không thẻ nào phải trích. Thường do: thẻ đã khai <b>KH luỹ kế</b> với <b>Luỹ kế tính tới ngày</b> nằm trong tháng {mm} hoặc sau đó — luỹ kế đã gồm tháng này, phần mềm trích từ tháng sau;
                    thẻ có <b>Ngày bắt đầu trích</b> sau tháng {mm}; thẻ <b>Tạm ngừng</b>; hoặc đã trích hết giá trị. Mở thẻ (ACC28) kiểm hai ô trên rồi tính lại.
                  </div>
                )}
                {b.items.some((i) => i.overridden) && <span className="muted"> · {b.items.filter((i) => i.overridden).length} thẻ sửa tay</span>}
                {b.catchUpTotal > 0 && <span> · trong đó trích bổ sung các tháng chưa trích của {b.catchUpAssets} thẻ: <b>{money(b.catchUpTotal)}</b></span>}
                {b.branches.length > 0 && <span className="muted"> ({b.branches.map((x) => `${x.branchCode}: ${money(x.total)}`).join('; ')})</span>}
                {b.missing.length > 0 && <div className="alert alert-warn" style={{ marginTop: 6 }}>Có {b.missing.length} thẻ còn tháng trước chưa trích (ví dụ {b.missing.slice(0, 3).map((m) => `${m.assetCode}: ${m.months} tháng từ ${m.firstMissing.slice(5)}/${m.firstMissing.slice(0, 4)}`).join(', ')}). Tính lần lượt các tháng đó, hoặc đánh dấu "Dồn các tháng chưa trích vào tháng này" rồi tính lại.</div>}
              </div>
            ))}
          </div>
        )}
        {preview.isLoading ? <Loading /> : !preview.data?.rows.length ? <Empty text="Chưa có thẻ tài sản nào đang trích trong tháng này" /> : (
          <RegisterGrid data={preview.data} storageKey="acc31" onRowClick={can('periods:lock') && tt.suaTay ? setOverride : undefined} />
        )}
      </div>
      {override && <OverrideDialog row={override} period={period} onClose={() => setOverride(null)} />}
    </>
  );
}

function OverrideDialog({ row, period, onClose }: { row: RegisterRow; period: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState(row.overridden ? money(row.charge) : '');
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: (clear: boolean) => api.put(`/api/v1/assets/${encodeURIComponent(row.code)}/override`, { period, amount: clear ? null : parseMoney(amount) ?? 0, reason }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-register'] }); onClose(); },
  });
  return (
    <Modal title={`Sửa tay số trích tháng ${period.slice(5)}/${period.slice(0, 4)} — ${row.code}`} onClose={onClose}
      footer={<>
        {row.overridden && <button className="btn" style={{ marginRight: 'auto' }} disabled={save.isPending} onClick={() => save.mutate(true)}>Bỏ sửa tay</button>}
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={save.isPending || amount === '' || !reason.trim()} onClick={() => save.mutate(false)}>Ghi</button>
      </>}>
      <div className="full">{row.name} · số đang tính: <b>{money(row.charge)}</b></div>
      <Field label="Số trích tháng này"><input className="input num" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></Field>
      <Field label="Lý do (*)" full><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: tài sản tạm dừng sửa chữa nửa tháng" /></Field>
      <div className="full muted">Ghi xong bấm "Tính tháng" lại để áp dụng.</div>
      <ErrorBox error={save.error ? errorText(save.error) : null} />
    </Modal>
  );
}

const lastDay = (period: string) => new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).toISOString().slice(0, 10);

/* ------------------------------------------------------------------ Sổ tài sản */
interface RegisterRow {
  code: string; name: string; kind: AssetKind; kindLabel: string; categoryName: string; branchCode: string; unit: string; quantity: number; startDate: string; usefulLifeMonths: number;
  assetAccount: string; depreciationAccount: string; expenseAccount: string; status: string; disposedDate: string | null; increased: boolean; decreased: boolean; overridden: boolean; chargeNote?: string;
  originalCost: number; costAdjust: number; opening: number; charge: number; adjust: number; closing: number; remaining: number;
}
interface RegisterData { rows: RegisterRow[]; totals: { originalCost: number; opening: number; charge: number; adjust: number; closing: number; remaining: number } }

function RegisterGrid({ data, storageKey, onRowClick }: { data: RegisterData; storageKey: string; onRowClick?: (r: RegisterRow) => void }) {
  return (
    <DataGrid
      storageKey={storageKey}
      rows={data.rows}
      rowKey={(r) => r.code}
      onRowClick={onRowClick}
      columns={[
        { key: 'kindLabel', header: 'Nhóm' },
        { key: 'code', header: 'Mã', type: 'code' },
        { key: 'name', header: 'Tên' },
        { key: 'categoryName', header: 'Loại', hidden: true },
        { key: 'branchCode', header: 'Chi nhánh', type: 'code' },
        { key: 'startDate', header: 'Ngày bắt đầu tính khấu hao', type: 'date' },
        { key: 'usefulLifeMonths', header: 'Số tháng', type: 'number' },
        { key: 'originalCost', header: 'Nguyên giá', type: 'money', sum: true },
        { key: 'costAdjust', header: 'Đánh giá lại NG', type: 'money', sum: true, hidden: true },
        { key: 'opening', header: 'Luỹ kế đầu kỳ', type: 'money', sum: true },
        { key: 'charge', header: 'Trích trong kỳ', type: 'money', sum: true, bold: true },
        { key: 'adjust', header: 'Điều chỉnh luỹ kế', type: 'money', sum: true, hidden: true },
        { key: 'closing', header: 'Luỹ kế cuối kỳ', type: 'money', sum: true },
        { key: 'remaining', header: 'Giá trị còn lại', type: 'money', sum: true },
        { key: 'expenseAccount', header: 'TK chi phí', type: 'code' },
        { key: 'depreciationAccount', header: 'TK ghi Có', type: 'code' },
        { key: 'status', header: 'Tình trạng', title: 'Tình trạng của thẻ trong kỳ; không trích vì luỹ kế đầu kỳ đã gồm tới ngày trong kỳ thì ghi rõ', value: (r) => (r.chargeNote ? r.chargeNote : r.overridden ? 'Sửa tay' : r.decreased ? 'Giảm trong kỳ' : r.increased ? 'Tăng trong kỳ' : STATUS_LABEL[r.status] ?? r.status) },
      ] satisfies Column<RegisterRow>[]}
    />
  );
}

export interface RegisterPreset { title: string; code: string; subtitle: string; kind?: AssetKind }

export function AssetRegisterPage({ preset }: { preset: RegisterPreset }) {
  const [f, setF] = useState({ from: periodFrom(), to: defaultTo(), branchCodes: '', kind: preset.kind ?? '' });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const q = useQuery({ queryKey: ['asset-register', f], queryFn: () => api.get<RegisterData>('/api/v1/assets/register', { ...f, kind: f.kind || undefined }) });
  const d = q.data;
  // Báo cáo phân bổ chi phí cần tên tài khoản chi phí: nạp khi bấm In.
  const sheet = async (): Promise<RegisterSheet[]> => {
    if (!d) return [];
    const accountNames = preset.code === 'ACC27'
      ? Object.fromEntries((await api.get<{ code: string; name: string }[]>('/api/v1/accounts', {}).catch(() => [])).map((a) => [a.code, a.name]))
      : undefined;
    return [{ code: preset.code, title: preset.title, from: f.from, to: f.to, branchCodes: f.branchCodes, kind: f.kind, rows: d.rows, accountNames }];
  };
  return (
    <>
      <PageHeader title={preset.title} code={preset.code} subtitle={preset.subtitle} helpKey="tai-san" />
      <FilterLayout
        print={<PrintButton screen={preset.code} templates={registerTemplates(preset.code)} disabled={!d?.rows.length} getDocs={sheet} />}
        filters={
          <>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
            <BranchSelect value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes })} />
            <div className="field">
              <label>Nhóm</label>
              <select className="select input w-md" value={f.kind} onChange={(e) => set({ kind: e.target.value })}>
                <option value="">Tất cả</option>
                {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
          </>
        }
      >
        <div className="card">
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : !q.data?.rows.length ? <Empty /> : <RegisterGrid data={q.data} storageKey={preset.code.toLowerCase()} />}
        </div>
      </FilterLayout>
    </>
  );
}
