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
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Trash2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useDimension } from '@/components/voucher/lookups';
import { date, defaultFrom, defaultTo, money, periodFrom } from '@/lib/format';
import { useAuth, useQuyenMan } from '@/lib/auth';
// [2026-11-13 08:00 PM kiennt] NT-HT-003 — nút tài sản theo thao tác màn đã đăng ký (ACC28 thẻ tài sản, ACC32 biến động, ACC31 khấu hao, ACC37 loại tài sản) (đóng góp)
import { useScreenActions } from '@/lib/screenActions';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange, useBranches, SearchFilter, searchRows, BranchPicker } from '@/components/filters';
import { Empty, ErrorBox, Field, Hoi, Loading, Modal, useViewAgain } from '@/components/ui';
import { GoiY } from '@/components/GoiY';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-15 11:19 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) — thẻ tài sản (ACC28/22/23/30), nhóm loại tài sản (ACC37), biến động (ACC32/33/35) dùng ThanhDanhSach:
//   Ghi tăng / Thêm vào Thêm ▾, ô lọc vào Bộ lọc, cảnh báo đếm (chưa gắn mặt hàng, lệch sổ, chờ ghi tăng) ở `trai`, In thẻ / Sửa / Xoá / Hạch toán là việc trên dòng đã tích;
//   giữ quyền (catalog:write, documents:write, thao tác màn) và hộp xác nhận; ACC31 (bảng chạy khấu hao) và sổ tài sản (báo cáo) giữ bố cục cũ (đóng góp)
import { TheDanhSach, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';
import { OXemThungRac, useThungRacDanhSach } from '../../../features/catalog/thungRacDanhSach';
import { AccountPicker, ListPicker } from '@/components/pickers';
import { downloadTemplate, readAssetFile, type ParsedRow } from './assetImport';
import { PrintButton } from '@/components/print';
import { assetTemplates, loadAssetCards } from './assetPrint';
import { registerTemplates, type RegisterSheet } from './mauIn/soTaiSan';
import { NgayInput } from '@/components/NgayInput';
import { ThemDanhMucNhanh } from '@/components/phieu-hang/ThemDanhMucNhanh';
import type { DimensionKind } from '@ketoan/contracts';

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
  assetAccount: string | null; depreciationAccount: string; expenseAccount: string; costItemCode: string | null; departmentCode: string | null; contractCode: string | null; contractSeq?: number | null;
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
  const tt = useScreenActions('tai-san.the-tai-san');
  const [editing, setEditing] = useState<Partial<Asset> & { isNew?: boolean } | null>(null);
  // [2026-12-29 02:31 PM Nguyễn Văn Thủy] NHAP-DAU-KY — ?nhap=1 (từ TI14 bước chuyển giao đầu kỳ): mở ngay hộp nhập Excel (đóng góp)
  const [importing, setImporting] = useState(() => !decrease && new URLSearchParams(window.location.search).get('nhap') === '1');
  // ?tu-chung-tu=1 (từ MH22 sau khi lập chứng từ CCDC / TSCĐ / chờ phân bổ): mở ngay hộp chọn chứng từ mua.
  const [tuChungTu, setTuChungTu] = useState(() => new URLSearchParams(window.location.search).get('tu-chung-tu') === '1');
  const [showDisposed, setShowDisposed] = useState(false);
  const nb = useNutBang();
  const q = useAssets(kind);
  // [2026-12-09 kiennt] NT-MH-053 — số dòng mua còn chờ ghi tăng (Nợ 2411 chưa lập đủ thẻ) → nút Chờ ghi tăng (n) mở báo cáo số dư (đóng góp)
  const [soDuCho, setSoDuCho] = useState(false);
  const choQ = useQuery({ queryKey: ['assets', 'pending-increase', today()], staleTime: 30_000, queryFn: () => api.get<SoDuCho>('/api/v1/assets/pending-increase', { to: today() }) });
  const soCho = choQ.data?.rows.length ?? 0;
  /** Mở thẻ mới điền sẵn từ dòng chứng từ. Dòng chờ ghi tăng (2411): nguyên giá = số còn lại, TK lấy theo nhóm (không lấy 2411), ngày ghi tăng = hôm nay. */
  // [2026-12-17 09:45 PM kiennt] NT-KT-002 — SL / ĐVT điền sẵn từ dòng phiếu mua; gợi ý ACC33 tách TSCĐ (chia ngày) / CCDC (tháng sau mới đổi nơi) — mượn tệp của dòng DIEUCHINH, chỉ các câu này (đóng góp)
  const lapTuDong = (u: UngVien) => setEditing({ isNew: true, kind, status: 'in_use', quantity: u.qty ?? 1, ...(u.unit ? { unit: u.unit } : {}), allocations: [], name: u.productName || u.description.replace(/\s+của\s+.*$/i, '').replace(/\s+—\s+[^—]*$/, '').slice(0, 200), branchCode: u.branchCode,
    ...(u.choGhiTang
      ? { acquiredDate: today() < u.docDate ? u.docDate : today(), startDate: today() < u.docDate ? u.docDate : today() }
      : { acquiredDate: u.docDate, startDate: u.docDate, ...(kind === 'fixed_asset' ? { assetAccount: u.account } : { depreciationAccount: u.account }) }),
    originalCost: u.amount, source: { eventId: u.eventId, lineNo: u.lineNo }, sourceDocNo: u.docNo, sku: u.sku });
  // [2026-12-14 06:10 PM Nguyễn Văn Thủy] UXMH — M01: ?lap-tu-hd=<mã HĐ>&ky=<số kỳ> (nút "Lập thẻ chi phí" ở Kỳ thanh toán của hợp đồng): mở hộp chọn chứng từ nguồn
  //   đã ghi sổ Nợ 242; chọn dòng → thẻ điền sẵn hợp đồng, kỳ, ngày bắt đầu phân bổ = sử dụng từ, số tháng theo khoảng sử dụng (đóng góp)
  const [tuHd, setTuHd] = useState(() => { const s = new URLSearchParams(window.location.search); const c = s.get('lap-tu-hd'); return c ? { code: c, seq: Number(s.get('ky')) || 0, ncc: s.get('ncc') ?? '', nguon: s.get('nguon') ?? '' } : null; });
  // [2026-12-14 09:40 PM Nguyễn Văn Thủy] CPTT — kỳ thanh toán chờ lập thẻ (cảnh báo tự động) + lập thẻ một bấm với chứng từ nguồn đã tự ghép (tài liệu M01) (đóng góp)
  const choQ2 = useQuery({ enabled: kind === 'prepaid' && !decrease, queryKey: ['assets', 'ky-cho-lap-the'], queryFn: () => api.get<{ rows: KyCho[]; duDieuKien: number }>('/api/v1/assets/ky-cho-lap-the') });
  const [xemKyCho, setXemKyCho] = useState(false);
  const nhomCpQ = useQuery({ enabled: kind === 'prepaid' && !decrease, queryKey: ['asset-categories'], queryFn: () => api.get<{ code: string; kind: string; depreciationAccount: string | null; expenseAccount: string | null }[]>('/api/v1/asset-categories') });
  const lapTheTuKy = (k: KyCho) => {
    if (!k.nguon) return;
    const u: UngVien = { eventId: k.nguon.eventId, lineNo: k.nguon.lineNo, docNo: k.nguon.docNo, docDate: k.nguon.docDate, branchCode: k.nguon.branchCode, account: k.nguon.account, amount: k.nguon.amount,
      description: `Chi phí ${k.contractName || 'thuê'} — HĐ ${k.contractCode} kỳ ${k.seq}`, sku: null, productName: null, partnerName: k.partnerName };
    lapTuDong(u);
    const nhom = nhomCpQ.data?.find((c) => c.kind === 'prepaid' && c.expenseAccount);
    setEditing((e) => e && { ...e, code: e.code || `TT-${k.contractCode}-K${k.seq}`.slice(0, 40), name: `Chi phí ${k.contractName || 'thuê'} — HĐ ${k.contractCode} kỳ ${k.seq}`, contractCode: k.contractCode, contractSeq: k.seq,
      ...(nhom ? { categoryCode: nhom.code, expenseAccount: e.expenseAccount || nhom.expenseAccount || '', depreciationAccount: e.depreciationAccount || nhom.depreciationAccount || '' } : {}),
      ...(k.serviceFrom ? { startDate: k.serviceFrom, acquiredDate: k.serviceFrom } : {}), ...(k.serviceFrom && k.serviceTo ? { usefulLifeMonths: soThang(k.serviceFrom, k.serviceTo) } : {}) });
  };
  useEffect(() => {
    if (!tuHd || !choQ2.data) return;
    const k = choQ2.data.rows.find((x) => x.contractCode === tuHd.code && x.seq === tuHd.seq);
    if (k?.nguon && (!tuHd.nguon || tuHd.nguon === `${k.nguon.eventId}:${k.nguon.lineNo}`)) { lapTheTuKy(k); setTuHd(null); }
  }, [tuHd, choQ2.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const kyHd = useQuery({ enabled: Boolean(tuHd), queryKey: ['contract-schedules', tuHd?.code], queryFn: () => api.get<{ seq: number; dueDate: string; amount: number; description: string; serviceFrom: string | null; serviceTo: string | null }[]>(`/api/v1/contracts/${encodeURIComponent(tuHd!.code)}/schedules`) });
  const kyTt = kyHd.data?.find((k) => k.seq === tuHd?.seq);
  function soThang(a: string, b: string) { const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number); return Math.max(1, (y2! - y1!) * 12 + (m2! - m1!) + (d2! >= d1! ? 1 : 0)); };
  const lapTuKy = (u: UngVien) => {
    lapTuDong(u);
    setEditing((e) => e && tuHd ? { ...e, contractCode: tuHd.code, contractSeq: tuHd.seq,
      ...(kyTt?.serviceFrom ? { startDate: kyTt.serviceFrom } : {}), ...(kyTt?.serviceFrom && kyTt.serviceTo ? { usefulLifeMonths: soThang(kyTt.serviceFrom, kyTt.serviceTo) } : {}),
      name: e.name || `Chi phí ${kyTt?.description || 'theo hợp đồng'} — HĐ ${tuHd.code} kỳ ${tuHd.seq}` } : e);
    setTuHd(null);
  };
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
  // [2026-12-14 08:10 PM Nguyễn Văn Thủy] CPTT — M02: lọc theo hợp đồng / chi nhánh ở đầu màn (đóng góp)
  const [locHd, setLocHd] = useState('');
  const [locCn, setLocCn] = useState('');
  const rowsGoc = (q.data ?? []).filter((r) => !decrease || (showDisposed ? r.status === 'disposed' : r.status !== 'disposed'))
    .filter((r) => !chuaGan || (!r.sku && r.status !== 'disposed')).filter((r) => !lechSo || lech(r));
  const rows = rowsGoc.filter((r) => (!locHd || r.contractCode === locHd) && (!locCn || r.branchCode === locCn));
  const ch = useChonDong(rows, (r) => r.code);
  const picked = ch.daChon;
  // [2026-12-14 04:20 PM Nguyễn Văn Thủy] CPTT — M02: chọn tháng → mỗi thẻ có dự kiến trong kỳ (cùng hàm tính với ACC31), đã ghi trong kỳ, luỹ kế đã ghi, còn theo sổ; Mở lịch (M04) (đóng góp)
  const coKy = kind === 'prepaid' && !decrease;
  const [ky, setKy] = useState(thisMonth());
  const [lich, setLich] = useState<string | null>(null);
  const kyQ = useQuery({ enabled: coKy, queryKey: ['assets-ky', kind, ky], queryFn: () => api.get<{ period: string; rows: SoKy[] }>('/api/v1/assets/ky', { period: ky, kind }) });
  const soKy = useMemo(() => new Map((kyQ.data?.rows ?? []).map((r) => [r.code, r])), [kyQ.data]);
  const kyMm = `${ky.slice(5)}/${ky.slice(0, 4)}`;
  const conDuKien = rows.reduce((s, r) => s + (soKy.get(r.code)?.conDuKien ?? 0), 0);
  const thieuKy = (kyQ.data?.rows ?? []).filter((r) => r.thieu && rows.some((x) => x.code === r.code));
  const bl = useBoLoc({ gomTen, ky, locHd, locCn }, (v) => { setGomTen(v.gomTen); setKy(v.ky); setLocHd(v.locHd); setLocCn(v.locCn); ch.boChon(); }, { gomTen: false, ky: thisMonth(), locHd: '', locCn: '' });
  const theMoi = () => setEditing({ isNew: true, kind, status: 'in_use', quantity: 1, allocations: [] });
  // [2026-12-29 02:38 PM Nguyễn Văn Thủy] QUYEN-TS — nút ghi tăng / nhập Excel / sửa thẻ hỏi thao tác màn (tai-san:asset-card-*), bỏ đòi catalog:write: Kế toán tài sản làm được đúng phần việc (đóng góp)
  const ghiTang = !decrease && tt.create;
  return (
    <>
      <PageHeader title={meta.title} code={meta.code} subtitle={meta.subtitle} helpKey="tai-san" />
      <div className="card">
        {decrease && <TheDanhSach ds={[['dung', 'Tài sản đang dùng (chọn để ghi giảm)'], ['giam', 'Tài sản đã ghi giảm']] as const}
          chon={showDisposed ? 'giam' : 'dung'} onChon={(k) => { setShowDisposed(k === 'giam'); ch.boChon(); }} />}
        {/* [2026-12-09 07:10 AM Nguyễn Văn Thủy] TS — ghi tăng mặc định là THÊM THẺ ĐỘC LẬP (luồng tập trung: mua hàng đã bắt khai thẻ ngay trên chứng từ mua);
            lập thẻ từ chứng từ mua / xuất kho chỉ để xử lý chứng từ còn sót, đưa vào mũi tên (đóng góp) */}
        {/* Chi phí chờ phân bổ (thuê nhà, bảo hiểm…) không khai thẻ trên chứng từ mua: lập từ chứng từ vẫn là chính. */}
        <ThanhDanhSach huongDan="tai-san"
          them={ghiTang ? (kind === 'prepaid'
            ? { chinh: { key: 'ghi-tang', label: 'Ghi tăng', onClick: () => setTuChungTu(true) }, luaChon: [{ key: 'trong', label: 'Thêm thẻ trống (chuyển sổ)', onClick: theMoi }] }
            : { chinh: { key: 'ghi-tang', label: 'Ghi tăng', onClick: theMoi }, luaChon: [{ key: 'ct', label: 'Lập thẻ từ chứng từ mua / xuất kho còn sót', onClick: () => setTuChungTu(true) }] }) : undefined}
          lamMoi={() => { void q.refetch(); void choQ.refetch(); if (coKy) { void kyQ.refetch(); void choQ2.refetch(); } }}
          nhapExcel={ghiTang ? () => setImporting(true) : undefined}
          bang={nb}
          boLoc={bl.boLoc(<>
            <label className="checkbox"><input type="checkbox" checked={bl.nhap.gomTen} onChange={(e) => bl.dat('gomTen', e.target.checked)} /> Gom theo tên</label>
            {coKy && <Field label="Tháng"><input type="month" className="input" value={bl.nhap.ky} onChange={(e) => e.target.value && bl.dat('ky', e.target.value)} /></Field>}
            {coKy && <Field label="Lọc theo hợp đồng"><select className="select input" value={bl.nhap.locHd} onChange={(e) => bl.dat('locHd', e.target.value)}><option value="">Mọi hợp đồng</option>{[...new Set(rowsGoc.map((r) => r.contractCode).filter(Boolean))].map((c) => <option key={c!} value={c!}>{[c, (kyQ.data?.rows ?? []).find((x) => x.contractCode === c)?.partnerName].filter(Boolean).join(' · ')}</option>)}</select></Field>}
            {coKy && <Field label="Lọc theo chi nhánh"><select className="select input" value={bl.nhap.locCn} onChange={(e) => bl.dat('locCn', e.target.value)}><option value="">Mọi chi nhánh</option>{[...new Set(rowsGoc.map((r) => r.branchCode).filter(Boolean))].sort().map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>}
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <PrintButton bare screen={meta.code} templates={assetTemplates(kind, decrease ? 'first' : false)} label={`In ${picked.length} thẻ đã chọn`} getDocs={() => loadAssetCards(picked)} />
          </> }}
          trai={<>
          {(soChuaGan > 0 || chuaGan) && <button className="btn btn-sm" onClick={() => setChuaGan(!chuaGan)}
            title={chuaGan ? 'Hiện mọi thẻ' : 'Thẻ chưa gắn mặt hàng: mở thẻ, chọn mặt hàng để truy vết người giữ ở Hành trình mặt hàng (ACC95)'}>{chuaGan ? `Đang lọc: chưa gắn mặt hàng (${soChuaGan}) ✕` : `Chưa gắn mặt hàng (${soChuaGan})`}</button>}
          {(soLech > 0 || lechSo) && <button className="btn btn-sm" onClick={() => setLechSo(!lechSo)}
            title={lechSo ? 'Hiện mọi thẻ' : 'Nguyên giá trên thẻ khác số trên sổ của chứng từ nguồn (giá vốn tháng tính lại, chứng từ sửa / huỷ): mở thẻ, bấm Lấy theo sổ'}>{lechSo ? `Đang lọc: lệch sổ (${soLech}) ✕` : `Lệch sổ (${soLech})`}</button>}
          {!decrease && (soCho > 0 || (choQ.data?.ledgerBalance ?? 0) !== 0) && <button className="btn btn-sm" onClick={() => setSoDuCho(true)}
            title="Chứng từ mua ghi Nợ 2411 (Chờ ghi tăng) còn chưa lập đủ thẻ — xem số dư, lập thẻ">Chờ ghi tăng ({soCho})</button>}
          </>} />
        <div className="card-body" style={{ paddingTop: 10, paddingBottom: 6 }}>
          {/* [2026-12-07 Nguyễn Văn Thủy] VD bước 7 — một dòng gợi ý, chi tiết hạch toán vào dấu ? (đóng góp) */}
          <GoiY style={{ margin: 0 }}>
            {decrease
              ? <>Mở thẻ → <b>Ghi giảm / thanh lý</b>. Thu tiền thanh lý lập phiếu thu.<Hoi text="TSCĐ: Nợ 2141, Nợ 811 / Có 211x. CCDC, chờ phân bổ: Nợ TK chi phí phần còn lại / Có 242x. Thu thanh lý: Nợ 111, 112 / Có 711, 3331." /></>
              : kind === 'fixed_asset'
              ? <>Tài sản mua về được khai thẻ ngay trên chứng từ mua. Bấm <b>Ghi tăng</b> để thêm thẻ không qua mua; thẻ dùng để trích khấu hao hằng tháng.<Hoi text="Ghi tăng: Nợ 211x, 1331 / Có 331, 112… Chứng từ mua còn sót chưa lập thẻ: mũi tên cạnh Ghi tăng. Đánh giá lại, điều chuyển, kiểm kê: mở thẻ, phần Lịch sử." /></>
              : kind === 'prepaid'
              ? <>Kỳ thanh toán hợp đồng đã chi tiền tự báo ở khung dưới: bấm <b>Lập thẻ chi phí chờ phân bổ</b>, form điền sẵn. Chi phí không theo hợp đồng: <b>Ghi tăng</b>, chọn chứng từ đã ghi Nợ 242.<Hoi text="Nợ 242x / Có 111, 112, 331… Phân bổ tới 12 tháng dùng 2421x, trên 12 tháng dùng 2422x. Ghi sổ hằng tháng ở ACC31." /></>
              : <>CCDC mua về được khai thẻ ngay trên chứng từ mua. Bấm <b>Ghi tăng</b> để thêm thẻ không qua mua; thẻ dùng để phân bổ dần vào chi phí.<Hoi text="Nợ 242x / Có 153, 111, 331… Phân bổ tới 12 tháng dùng 2421x, trên 12 tháng dùng 2422x. Chứng từ mua / xuất kho còn sót chưa lập thẻ: mũi tên cạnh Ghi tăng." /></>}
          </GoiY>
        </div>
        {coKy && (choQ2.data?.rows.length ?? 0) > 0 && (() => {
          const ds = choQ2.data!.rows; const du = ds.filter((k) => !k.lyDo);
          return (
            <div className="card-body" style={{ paddingTop: 4 }}>
              <div style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 12px' }}>
                <div className="row" style={{ gap: 12, alignItems: 'center' }}>
                  <b>Kỳ thanh toán hợp đồng chờ lập thẻ chi phí</b>
                  <span>{du.length} kỳ đủ điều kiện{ds.length > du.length ? <span className="muted"> · {ds.length - du.length} kỳ chưa đủ điều kiện</span> : null}</span>
                  <span style={{ flex: 1 }} />
                  <button type="button" className="btn btn-sm" onClick={() => setXemKyCho(!xemKyCho)}>{xemKyCho ? 'Thu gọn' : 'Xem danh sách'}</button>
                </div>
                {xemKyCho && <div className="table-wrap" style={{ marginTop: 8, maxHeight: 320 }}><table className="grid">
                  <thead><tr><th>Hợp đồng</th><th>Kỳ thanh toán</th><th>Thời gian hưởng chi phí</th><th>Chứng từ nguồn / giá trị</th><th /></tr></thead>
                  <tbody>{ds.map((k) => (
                    <tr key={`${k.contractCode}-${k.seq}`}>
                      <td>{k.contractCode}{k.partnerName ? ` · ${k.partnerName}` : ''}</td>
                      <td>Kỳ {k.seq} · Hạn {k.dueDate.split('-').reverse().join('/')}</td>
                      <td>{k.serviceFrom ? `${k.serviceFrom.split('-').reverse().join('/')}–${(k.serviceTo ?? '').split('-').reverse().join('/')}` : ''}</td>
                      <td>{k.nguon ? `${k.nguon.docNo} · ${money(k.nguon.amount)}` : <span className="text-bad">{k.lyDo}</span>}</td>
                      <td>{k.lyDo ? <span className="muted" title={`Chưa đủ điều kiện lập thẻ: ${k.lyDo}`}>Chưa đủ điều kiện</span>
                        : <button type="button" className="btn btn-sm" disabled={!tt.create} title="Mở form thẻ điền sẵn hợp đồng, kỳ, thời gian hưởng chi phí, chứng từ nguồn — kiểm rồi Ghi" onClick={() => lapTheTuKy(k)}>Lập thẻ chi phí chờ phân bổ</button>}</td>
                    </tr>))}
                  </tbody></table></div>}
              </div>
            </div>
          );
        })()}
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : rows.length === 0 ? <Empty text={decrease ? 'Không có tài sản nào' : 'Chưa có thẻ nào. Bấm Thêm, hoặc Nhập từ Excel để chuyển cả danh sách tài sản sang.'} /> : (
          <DataGrid
            key={gomTen ? 'gom' : 'the'}
            gon
            columnsRef={nb.cot}
            exportRef={nb.xuat}
            exportName={meta.title}
            groupable
            defaultGroups={gomTen ? ['name'] : undefined}
            storageKey={`assets-${kind}${decrease ? '-giam' : ''}${coKy ? '-ky3' : '-v2'}`}
            rows={rows}
            rowKey={(r) => r.code}
            onRowClick={(r) => setEditing(r)}
            columns={[
              ch.cot,
              { key: 'code', header: coKy ? 'Mã thẻ' : 'Mã', type: 'code' },
              { key: 'name', header: 'Tên', hidden: coKy },
              ...(coKy ? [{ key: 'contractCode', header: 'Hợp đồng', width: 180, value: (r: Asset) => (r.contractCode ? [r.contractCode, soKy.get(r.code)?.partnerName].filter(Boolean).join(' · ') : '') } as Column<Asset>] : []),
              { key: 'sourceDocNo', header: coKy ? 'Kỳ TT / nguồn' : 'Chứng từ nguồn', width: coKy ? 160 : 120, value: (r) => (coKy ? [r.contractSeq ? `Kỳ ${r.contractSeq}` : '', r.sourceDocNo ?? ''].filter(Boolean).join(' / ') : r.sourceDocNo ?? '') },
              { key: 'holder', header: 'Người giữ', width: 140, hidden: true, value: (r) => [r.holderEmployeeCode, r.holderDepartmentCode].filter(Boolean).join(' · ') + (r.holderLocation ? ` (${r.holderLocation})` : '') },
              { key: 'categoryName', header: 'Loại', hidden: coKy },
              { key: 'branchCode', header: 'Chi nhánh', type: 'code', hidden: coKy },
              { key: 'startDate', header: kind === 'fixed_asset' ? 'Ngày bắt đầu tính khấu hao' : 'Ngày bắt đầu phân bổ', type: 'date', hidden: coKy },
              { key: 'usefulLifeMonths', header: kind === 'fixed_asset' ? 'Thời gian sử dụng (tháng)' : 'Số kỳ phân bổ', type: 'number', hidden: coKy },
              { key: 'currentCost', header: coKy ? 'Giá trị phân bổ' : 'Nguyên giá', type: 'money', sum: true },
              { key: 'accumulated', header: kind === 'fixed_asset' ? 'Hao mòn luỹ kế' : 'Giá trị đã phân bổ', type: 'money', sum: true, hidden: coKy },
              { key: 'remaining', header: 'Giá trị còn lại', type: 'money', sum: true, hidden: coKy },
              ...(coKy ? ([
                { key: 'kyLuyKe', header: 'Luỹ kế đã ghi', band: `Tháng ${kyMm}`, type: 'money', sum: true, title: 'Luỹ kế đầu kỳ chuyển sổ + mọi tháng đã ghi sổ đến hết tháng chọn', value: (r: Asset) => soKy.get(r.code)?.luyKe ?? 0 },
                { key: 'kyConSo', header: 'Còn theo sổ', band: `Tháng ${kyMm}`, type: 'money', sum: true, title: 'Giá trị phân bổ − luỹ kế đã ghi sổ đến hết tháng chọn', value: (r: Asset) => soKy.get(r.code)?.conTheoSo ?? 0 },
                { key: 'kyDuKien', header: 'Dự kiến trong kỳ', band: `Tháng ${kyMm}`, type: 'money', sum: true, title: 'Số sẽ ghi khi chạy tháng này ở ACC31 (cùng hàm tính); tháng đã ghi sổ thì về 0', value: (r: Asset) => soKy.get(r.code)?.duKien ?? 0,
                  render: (r: Asset) => { const s = soKy.get(r.code); return <span title={s?.thieu ? `Còn ${s.thieu.months} tháng trước chưa ghi sổ từ ${s.thieu.firstMissing.slice(5)}/${s.thieu.firstMissing.slice(0, 4)}` : ''} className={s?.thieu ? 'text-bad' : ''}>{s?.duKien ? money(s.duKien) : 0}{s?.thieu ? ' ⚠' : ''}</span>; } },
                { key: 'kyDaGhi', header: 'Đã ghi trong kỳ', band: `Tháng ${kyMm}`, type: 'money', sum: true, title: 'Số phân bổ đã ghi sổ của tháng chọn', value: (r: Asset) => soKy.get(r.code)?.daGhi ?? 0,
                  render: (r: Asset) => { const s = soKy.get(r.code); return <span title={s?.postedDocNo ?? ''}>{s?.daGhi ? money(s.daGhi) : 0}</span>; } },
                { key: 'kyLich', header: 'Lịch tháng', noFilter: true, noSort: true, width: 90, value: () => '',
                  render: (r: Asset) => <button type="button" className="btn btn-sm ct-link" onClick={(e) => { e.stopPropagation(); setLich(r.code); }}>Mở lịch</button> },
              ] as Column<Asset>[]) : []),
              ...(decrease ? [{ key: 'disposedDate', header: 'Ngày ghi giảm', type: 'date' } as Column<Asset>] : []),
              { key: 'lastPeriod', header: 'Trích tới tháng', type: 'code', hidden: true },
              { key: 'expenseAccount', header: 'TK chi phí', type: 'code', hidden: true, value: (r) => (r.allocations.length ? r.allocations.map((l) => l.expenseAccount).join(', ') : r.expenseAccount) },
              { key: 'depreciationAccount', header: meta.credit, type: 'code', hidden: true },
              // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — vòng đời thẻ theo tài liệu kế toán: Đang dùng (đang phân bổ / khấu hao) → Đã kết thúc (trích hết, còn lại 0)
              //   / Đã ghi giảm. "Đã kết thúc" suy từ số còn lại, không lưu riêng (đóng góp)
              { key: 'status', header: 'Trạng thái', hidden: coKy, value: (r) => trangThaiThe(r, kind), render: (r) => <span className={`badge ${r.status === 'in_use' && r.remaining > 0 ? 'badge-ok' : 'badge-gray'}`}>{trangThaiThe(r, kind)}</span> },
            ] satisfies Column<Asset>[]}
          />
        )}
      </div>
      {coKy && rows.length > 0 && kyQ.data && (
        <div className="card" style={{ marginTop: 8 }}><div className="card-body" style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
          <span>Còn lại cuối kỳ dự kiến tháng {kyMm}: <b>{money(conDuKien)}</b> <Hoi text="Còn theo sổ − dự kiến sẽ ghi trong tháng. Tháng trước bị bỏ sót (⚠) thì số này khác lịch toàn vòng đời — ghi lần lượt tháng thiếu ở ACC31." /></span>
          {thieuKy.length > 0 && <span className="text-bad">⚠ {thieuKy.length} thẻ còn tháng trước chưa ghi sổ ({thieuKy.slice(0, 3).map((x) => `${x.code} từ ${x.thieu!.firstMissing.slice(5)}/${x.thieu!.firstMissing.slice(0, 4)}`).join(', ')}) — ghi lần lượt ở ACC31</span>}
        </div></div>
      )}
      {lich && <PlanDialog code={lich} ky={ky} onClose={() => setLich(null)} />}
      {editing && <AssetForm value={editing} kind={kind} printScreen={meta.code} onClose={() => setEditing(null)} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      {tuChungTu && <ChonChungTuMua kind={kind} onClose={() => setTuChungTu(false)} onPick={(u) => { setTuChungTu(false); lapTuDong(u); }} />}
      {tuHd && <ChonChungTuMua kind={kind} partnerCode={tuHd.ncc || undefined} onClose={() => setTuHd(null)} onPick={lapTuKy}
        ghiChu={<>Lập thẻ cho <b>HĐ {tuHd.code} · kỳ {tuHd.seq}</b>{kyTt ? <> — hạn {kyTt.dueDate.split('-').reverse().join('/')}, {money(kyTt.amount)}{kyTt.serviceFrom ? <>, sử dụng {kyTt.serviceFrom.split('-').reverse().join('/')} – {(kyTt.serviceTo ?? '').split('-').reverse().join('/')}</> : null}</> : null}. Chọn dòng chứng từ đã ghi sổ <b>Nợ 242</b> làm nguồn. Chưa có dòng nào: kỳ chưa chi tiền — vào Mua hàng › Hợp đồng › Kỳ thanh toán, bấm <b>Lập yêu cầu thanh toán</b>, duyệt và chi; phiếu chi tự ghi Nợ 242 và kỳ tự hiện ở đây.</>} />}
      {soDuCho && <SoDuChoGhiTang onClose={() => setSoDuCho(false)} onPick={(u) => { setSoDuCho(false); lapTuDong(u); }} />}
    </>
  );
}

interface KyCho { contractCode: string; contractName: string; partnerCode: string | null; partnerName: string | null; seq: number; dueDate: string; amount: number; serviceFrom: string | null; serviceTo: string | null; lyDo: string;
  nguon: { eventId: string; lineNo: number; docNo: string; docDate: string; amount: number; account: string; branchCode: string } | null; soUngVien: number }
interface SoKy { code: string; contractCode?: string | null; contractSeq?: number | null; partnerName?: string | null; sourceDocNo?: string | null; depreciable: number; luyKe: number; conTheoSo: number; duKien: number; daGhi: number; conDuKien: number; postedDocNo: string | null; thieu: { assetCode: string; firstMissing: string; months: number } | null }

// [2026-12-04 09:50 PM Nguyễn Văn Thủy] HD — chọn dòng chứng từ mua đã ghi sổ (Nợ 211 / 213 / 242, đối ứng phải trả / tiền) chưa có thẻ → mở thẻ điền sẵn; lập thẻ không ghi sổ lại (tài liệu 40 B4) (đóng góp)
// [2026-12-09 kiennt] NT-MH-053 — dòng chờ ghi tăng (Nợ 2411): amount = số còn lại, lineAmount = tiền dòng; lập thẻ dần, mỗi thẻ ghi Nợ TK nguyên giá / Có 2411 (đóng góp)
interface UngVien { eventId: string; lineNo: number; docNo: string; docDate: string; branchCode: string; account: string; amount: number; lineAmount?: number; choGhiTang?: boolean; description: string; sku: string | null; productName: string | null; partnerName: string | null; qty?: number | null; unit?: string | null }
interface SoDuCho { to: string; total: number; ledgerBalance: number; rows: { eventId: string; lineNo: number; docNo: string; docDate: string; branchCode: string; account: string; description: string; partnerName: string | null; lineAmount: number; increased: number; remaining: number; sku?: string | null; productName?: string | null; qty?: number | null; unit?: string | null }[] }
function ChonChungTuMua({ kind, onClose, onPick, ghiChu, partnerCode }: { kind: AssetKind; onClose: () => void; onPick: (u: UngVien) => void; ghiChu?: React.ReactNode; /** Chỉ chứng từ của NCC này (kỳ thanh toán hợp đồng). */ partnerCode?: string }) {
  const q = useQuery({ queryKey: ['assets', 'from-purchases', kind, partnerCode ?? ''], staleTime: 0, queryFn: () => api.get<UngVien[]>('/api/v1/assets/from-purchases', { kind, ...(partnerCode ? { partnerCode } : {}) }) });
  return (
    <Modal title="Lập thẻ từ chứng từ (mua, xuất kho)" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        {ghiChu && <div style={{ marginBottom: 8 }}>{ghiChu}</div>}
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
                onClick={() => onPick({ eventId: r.eventId, lineNo: r.lineNo, docNo: r.docNo, docDate: r.docDate, branchCode: r.branchCode, account: r.account, amount: r.remaining, lineAmount: r.lineAmount, choGhiTang: true, description: r.description, sku: r.sku ?? null, productName: r.productName ?? null, partnerName: r.partnerName, qty: r.qty ?? null, unit: r.unit ?? null })}>Lập thẻ</button> : null },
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
  const tt = useScreenActions('tai-san.the-tai-san');
  const ttBd = useScreenActions('tai-san.bien-dong');
  const readOnly = (value.isNew ? !tt.create : !tt.update);
  // [2026-11-26 10:25 AM Nguyễn Văn Thủy] TSCD — thẻ mới cũng chọn được ảnh ngay (ghi thẻ xong tự lưu ảnh) và có sẵn dòng Kích thước (đóng góp)
  const [v, setV] = useState(value.isNew && !value.specs?.length ? { ...value, specs: [{ name: 'Kích thước', value: '' }] } : value);
  const [anhMoi, setAnhMoi] = useState<string | null>(null);
  // [2026-12-23 04:25 PM kiennt] TS — nút + thêm nhanh ở các ô danh mục của thẻ (khoản mục, bộ phận, hợp đồng, nhóm CCDC, mục đích) như phiếu mua (đóng góp)
  const [themDm, setThemDm] = useState<{ kind: DimensionKind; text: string; chon: (c: string) => void } | null>(null);
  const themNhanh = (kind: DimensionKind, chon: (c: string) => void) => (readOnly ? undefined : (text: string) => setThemDm({ kind, text, chon }));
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
  // [2026-12-23 04:45 PM kiennt] TS — thêm nhanh Nhóm / Loại tài sản ngay tại thẻ (cùng hộp khai của ACC37), ghi xong chọn luôn (đóng góp)
  const [themCat, setThemCat] = useState<{ cap: 'nhom' | 'loai'; value: Partial<Category> & { isNew?: boolean } } | null>(null);
  const pickCategory = (code: string, moi?: Category) => {
    const c = moi ?? catOf(code);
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
        costItemCode: v.costItemCode || null, departmentCode: v.departmentCode || null, contractCode: v.contractCode || null, contractSeq: v.contractCode ? v.contractSeq ?? null : null,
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
          if (kind === 'tool' && giaMax >= NGUONG_TSCD && !window.confirm(`Nguyên giá ${money(giaMax)} đ đạt ngưỡng tài sản cố định (${money(NGUONG_TSCD)} đ). Cân nhắc ghi nhận ở phân hệ Tài sản cố định.

Vẫn ghi thẻ ${KIND_LABEL[kind].toLowerCase()}?`)) return;
          save.mutate();
        }}>Ghi</button>}
      </>}>
      {/* [2026-12-14 09:40 PM Nguyễn Văn Thủy] CPTT — M01 "Dữ liệu điền sẵn khi mở form thẻ" (đóng góp) */}
      {kind === 'prepaid' && value.isNew && value.contractCode && value.contractSeq ? (
        <div className="full" style={{ border: '1px solid var(--line)', borderRadius: 8, overflow: 'hidden', marginBottom: 6 }}>
          <div style={{ padding: '6px 10px', fontWeight: 600 }}>Dữ liệu điền sẵn từ kỳ thanh toán</div>
          <table className="grid" style={{ width: '100%' }}>
            <thead><tr><th>Hợp đồng</th><th>Kỳ thanh toán</th><th>Thời gian hưởng chi phí</th><th>Chứng từ nguồn / giá trị</th></tr></thead>
            <tbody><tr>
              <td>{value.contractCode}</td><td>Kỳ {value.contractSeq}</td>
              <td>{v.startDate ? (() => { const x = new Date(`${v.startDate}T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() + (v.usefulLifeMonths ?? 0)); x.setUTCDate(x.getUTCDate() - 1); return `${v.startDate.split('-').reverse().join('/')}–${x.toISOString().slice(0, 10).split('-').reverse().join('/')}`; })() : ''}</td>
              <td>{value.sourceDocNo ?? ''}{v.originalCost ? ` · ${money(v.originalCost)}` : ''}</td>
            </tr></tbody>
          </table>
        </div>
      ) : null}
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
        <ListPicker items={nhoms.map((c) => ({ code: c.code, name: c.name }))} value={nhomCode} onChange={(code) => pickCategory(code)} placeholder="Bấm để chọn"
          onAdd={readOnly ? undefined : (text) => setThemCat({ cap: 'nhom', value: { isNew: true, kind, isActive: true, parentCode: null, name: text.trim() } })} addLabel="Thêm nhóm tài sản" />
      </Field>
      <Field label="Loại tài sản" hint="Loại chi tiết thuộc nhóm (khai ở ACC37); loại không khai tài khoản thì lấy theo nhóm">
        {nhomCode ? <ListPicker items={loais.map((c) => ({ code: c.code, name: c.name }))} value={curCat?.parentCode ? curCat.code : ''} onChange={(code) => pickCategory(code || nhomCode)} placeholder={loais.length ? 'Bấm để chọn' : 'Nhóm chưa khai loại'}
          onAdd={readOnly ? undefined : (text) => { const n = catOf(nhomCode); setThemCat({ cap: 'loai', value: { isNew: true, kind, isActive: true, parentCode: nhomCode, name: text.trim(), assetAccount: n?.assetAccount ?? null, depreciationAccount: n?.depreciationAccount ?? '', expenseAccount: n?.expenseAccount ?? '', usefulLifeMonths: n?.usefulLifeMonths ?? null, allocationMethod: n?.allocationMethod } }); }} addLabel="Thêm loại tài sản" />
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
      <Field label="Khoản mục"><ListPicker items={costItems.filter((d) => d.isActive || d.code === v.costItemCode)} value={v.costItemCode ?? ''} onChange={(costItemCode) => set({ costItemCode })} onAdd={themNhanh('cost_item', (costItemCode) => set({ costItemCode }))} addLabel="Thêm khoản mục" placeholder={costItems.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
      <Field label="Bộ phận"><ListPicker items={departments.filter((d) => d.isActive || d.code === v.departmentCode)} value={v.departmentCode ?? ''} onChange={(departmentCode) => set({ departmentCode })} onAdd={themNhanh('department', (departmentCode) => set({ departmentCode }))} addLabel="Thêm bộ phận" placeholder={departments.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
      {/* [2026-11-26 11:30 AM Nguyễn Văn Thủy] TSCD — DM-008: thẻ khai mã danh mục quản lý liên quan (Hợp đồng mua / thuê tài sản) (đóng góp) */}
      <Field label="Hợp đồng"><ListPicker items={contracts.filter((d) => d.isActive || d.code === v.contractCode)} value={v.contractCode ?? ''} onChange={(contractCode) => set({ contractCode, contractSeq: null })} onAdd={themNhanh('contract', (contractCode) => set({ contractCode, contractSeq: null }))} addLabel="Thêm hợp đồng" placeholder={contracts.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
      {/* [2026-12-14 06:10 PM Nguyễn Văn Thủy] UXMH — 0244 kỳ thanh toán của hợp đồng mà thẻ lập từ đó (đóng góp) */}
      {kind === 'prepaid' && v.contractCode && <Field label="Kỳ thanh toán"><input className="input" type="number" min={1} style={{ width: 90 }} value={v.contractSeq ?? ''} onChange={(e) => set({ contractSeq: e.target.value ? Number(e.target.value) : null })} placeholder="Số kỳ" title="Số kỳ trong lịch thanh toán của hợp đồng (Mua hàng › Hợp đồng › Kỳ thanh toán)" /></Field>}
      {kind !== 'fixed_asset' && <Field label="Nhóm công cụ dụng cụ"><ListPicker items={toolGroups.filter((d) => d.isActive || d.code === v.toolGroupCode)} value={v.toolGroupCode ?? ''} onChange={(toolGroupCode) => set({ toolGroupCode })} onAdd={themNhanh('tool_group', (toolGroupCode) => set({ toolGroupCode }))} addLabel="Thêm nhóm công cụ dụng cụ" placeholder={toolGroups.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>}
      <Field label="Mục đích sử dụng"><ListPicker items={usagePurposes.filter((d) => d.isActive || d.code === v.usagePurposeCode)} value={v.usagePurposeCode ?? ''} onChange={(usagePurposeCode) => set({ usagePurposeCode })} onAdd={themNhanh('usage_purpose', (usagePurposeCode) => set({ usagePurposeCode }))} addLabel="Thêm mục đích sử dụng" placeholder={usagePurposes.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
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
                  <td><ListPicker items={costItems} value={a.costItemCode ?? ''} onChange={(costItemCode) => setAlloc(i, { costItemCode: costItemCode || null })} onAdd={themNhanh('cost_item', (costItemCode) => setAlloc(i, { costItemCode: costItemCode || null }))} addLabel="Thêm khoản mục" /></td>
                  <td><ListPicker items={departments} value={a.departmentCode ?? ''} onChange={(departmentCode) => setAlloc(i, { departmentCode: departmentCode || null })} onAdd={themNhanh('department', (departmentCode) => setAlloc(i, { departmentCode: departmentCode || null }))} addLabel="Thêm bộ phận" /></td>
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
              {ttBd.create && <><button className="btn btn-sm" onClick={() => setEventKind('revaluation')}>Đánh giá lại</button>
              <button className="btn btn-sm" onClick={() => setEventKind('transfer')}>Điều chuyển</button>
              <button className="btn btn-sm" onClick={() => setEventKind('audit')}>Kiểm kê</button>
              {/* [2026-12-04 10:10 PM Nguyễn Văn Thủy] HD — cấp phát / thu hồi người giữ (0206, tài liệu 40 B5) (đóng góp) */}
              <button className="btn btn-sm" onClick={() => setEventKind('issue')} title="Giao thẻ cho nhân viên / bộ phận giữ, sử dụng">Cấp phát</button>
              <button className="btn btn-sm" disabled={!value.holderEmployeeCode && !value.holderDepartmentCode} title={value.holderEmployeeCode || value.holderDepartmentCode ? 'Nhận lại từ người giữ, ghi tình trạng' : 'Thẻ chưa cấp phát cho ai'} onClick={() => setEventKind('recall')}>Thu hồi</button></>}
              {tt.post && <button className="btn btn-sm" onClick={() => setPosting('increase')} title="Lập phiếu kế toán ghi tăng: Nợ TK nguyên giá / chờ phân bổ, Có TK đối ứng">Hạch toán ghi tăng</button>}
              {tt.post && <button className="btn btn-sm" onClick={() => setPosting('decrease')} title="Lập phiếu kế toán ghi giảm, thanh lý, nhượng bán; chuyển thẻ sang đã ghi giảm">Ghi giảm / thanh lý</button>}
            </div>
          )}
          <div className="row" style={{ marginTop: 6 }}><button className="btn btn-sm" onClick={() => setShowPlan(true)}>Lịch khấu hao / phân bổ</button></div>
        </div>
      )}
      <ErrorBox error={save.error ? errorText(save.error) : remove.error ? errorText(remove.error) : null} />
      {eventKind && value.code && <EventDialog kind={eventKind} assetCode={value.code} onClose={() => setEventKind(null)} />}
      {posting && value.code && <PostingDialog code={value.code} kind={posting} onClose={() => setPosting(null)} />}
      {showPlan && value.code && <PlanDialog code={value.code} onClose={() => setShowPlan(false)} />}
      {themCat && <CategoryForm value={themCat.value} parents={categories} cap={themCat.cap} onClose={() => setThemCat(null)} onSaved={(c) => pickCategory(c.code, c)} />}
      {themDm && <ThemDanhMucNhanh kind={themDm.kind} text={themDm.text} onClose={() => setThemDm(null)} onSaved={(c) => themDm.chon(c)} />}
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
        <div className="full muted">{(assets.data ?? []).find((a) => a.code === f.assetCode)?.kind === 'fixed_asset' ? 'Tháng điều chuyển, số khấu hao được chia cho hai chi nhánh theo số ngày dùng ở mỗi nơi.' : 'Tháng điều chuyển vẫn phân bổ cho chi nhánh cũ; từ tháng sau phân bổ cho chi nhánh nhận.'} Dòng phân bổ đã chỉ định chi nhánh chịu chi phí thì không đổi.</div>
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
  // [2026-12-29 09:47 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — Thêm / Sửa luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const khoaSua = useQuyenMan('tai-san.loai-tai-san').lyDo('update');
  const { t } = useT();
  const [editing, setEditing] = useState<Partial<Category> & { isNew?: boolean } | null>(null);
  const nb = useNutBang();
  const tr = useThungRacDanhSach('asset-categories', 'Loại tài sản');
  const q = useCategories();
  // [2026-11-26 11:45 AM Nguyễn Văn Thủy] TSCD — DM-009 Nhóm tài sản (dòng cấp trên, gắn tài khoản hạch toán) và Loại tài sản (dòng thuộc nhóm) xem tách hai thẻ (đóng góp)
  const [cap, setCap] = useState<'nhom' | 'loai'>('nhom');
  const all = q.data ?? [];
  const coCha = (c: Category) => Boolean(c.parentCode && all.some((p) => p.code === c.parentCode));
  const rows = all.filter((c) => (cap === 'nhom' ? !coCha(c) : coCha(c)));
  const tenNhom = (code: string | null) => all.find((p) => p.code === code)?.name ?? '';
  const ch = useChonDong(rows, (r) => r.code);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ xem: tr.xem }, (v) => { tr.setXem(v.xem); ch.boChon(); }, { xem: 'dung' as const });
  return (
    <>
      <PageHeader title="Nhóm, loại tài sản" code="ACC37" subtitle="Nhóm tài sản gắn tài khoản hạch toán (sinh bút toán tự động lên sổ cái) và số tháng ngầm định; loại tài sản là phân loại chi tiết thuộc nhóm" helpKey="tai-san" />
      <div className="card">
        <TheDanhSach ds={[['nhom', <>Nhóm tài sản ({all.filter((c) => !coCha(c)).length})</>], ['loai', <>Loại tài sản ({all.filter(coCha).length})</>]] as const}
          chon={cap} onChon={(k) => { setCap(k); ch.boChon(); }} />
        <ThanhDanhSach huongDan="tai-san"
          them={{ nut: 'create', chinh: { key: 'them', label: t('ketoan:action.add'), onClick: () => setEditing({ isNew: true, kind: sel?.kind ?? 'fixed_asset', isActive: true, parentCode: cap === 'nhom' ? null : (sel?.parentCode ?? null) }) }, luaChon: [] }}
          lamMoi={() => { void q.refetch(); void tr.refetch(); }}
          bang={nb}
          boLoc={bl.boLoc(<OXemThungRac value={bl.nhap.xem} onChange={(v) => bl.dat('xem', v)} so={tr.so} />)}
          chon={tr.dangXoa ? tr.chon : { so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!sel || !!khoaSua} title={khoaSua ?? t('ketoan:hint.select_row')} onClick={() => sel && setEditing(sel)}>{t('modal.edit')}</button>
            {tr.nutXoa(ch.daChon.map((c) => ({ key: c.code, label: c.name })), ch.so === all.length, ch.boChon)}
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {tr.dangXoa ? tr.luoi(nb) : q.isLoading ? <Loading /> : (
          <DataGrid key={cap} gon columnsRef={nb.cot} storageKey={cap === 'nhom' ? 'acc37-nhom' : 'acc37-loai'} exportName={cap === 'nhom' ? 'nhom-tai-san' : 'loai-tai-san'} groupable exportRef={nb.xuat} rows={rows} rowKey={(r) => r.code}
            onRowDoubleClick={(r) => setEditing(r)} rowClassName={(r) => (r.isActive ? '' : 'muted')} footerLabel={false}
            columns={[
              ch.cot,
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

function CategoryForm({ value, parents, cap = 'nhom', onClose, onSaved }: { value: Partial<Category> & { isNew?: boolean }; parents: Category[]; cap?: 'nhom' | 'loai'; onClose: () => void; /** Thêm mới xong (thêm nhanh từ thẻ): trả mục vừa ghi để ô tự chọn. */ onSaved?: (c: Category) => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState(value);
  const set = (p: Partial<Category>) => setV((x) => ({ ...x, ...p }));
  const viewAgain = useViewAgain();
  const save = useMutation({
    mutationFn: () => {
      const body = { code: v.code, name: v.name, kind: v.kind, assetAccount: v.kind === 'fixed_asset' ? v.assetAccount || null : null, depreciationAccount: v.depreciationAccount, expenseAccount: v.expenseAccount, usefulLifeMonths: v.usefulLifeMonths || null, allocationMethod: v.allocationMethod ?? 'daily', parentCode: v.parentCode || null, isActive: v.isActive ?? true };
      return value.isNew ? api.post('/api/v1/asset-categories', body) : api.patch(`/api/v1/asset-categories/${value.code}`, body);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-categories'] }); if (value.isNew) { onSaved?.({ ...v, code: v.code ?? '', parentCode: v.parentCode || null } as Category); onClose(); } else viewAgain[1](); },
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
  transfer: { title: 'Điều chuyển tài sản', code: 'ACC33', subtitle: 'Chuyển tài sản giữa chi nhánh; TSCĐ chia số trích tháng điều chuyển theo ngày, CCDC / chờ phân bổ đổi nơi từ tháng sau' },
  audit: { title: 'Kiểm kê tài sản', code: 'ACC35', subtitle: 'Ghi kết quả kiểm kê từng tài sản: còn, hỏng, không dùng, thiếu' },
};

export function AssetEventsPage({ kind }: { kind: EventPageKind }) {
  const meta = EVENT_META[kind];
  const qc = useQueryClient();
  const ttThe = useScreenActions('tai-san.the-tai-san');
  const tt = useScreenActions('tai-san.bien-dong');
  const { t } = useT();
  const nb = useNutBang();
  const [f, setF] = useState({ from: periodFrom(), to: defaultTo() });
  const [adding, setAdding] = useState(false);
  const [posting, setPosting] = useState<AssetEvent | null>(null);
  const q = useQuery({ queryKey: ['asset-events', kind, f], queryFn: () => api.get<AssetEvent[]>('/api/v1/asset-events', { kind, ...f }) });
  const del = useMutation({ mutationFn: (id: string) => api.delete(`/api/v1/asset-events/${id}`), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-events'] }); void qc.invalidateQueries({ queryKey: ['assets'] }); } });
  const ch = useChonDong(q.data ?? [], (r) => r.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const hachToan = kind === 'transfer' && ttThe.post;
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
        render: (r) => (r.postings?.length ? <span className="mono">{r.postings.map((p) => p.docNo).join(', ')}</span> : null),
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
      <div>
        <div className="card">
          <ThanhDanhSach huongDan="tai-san"
            ky={{ from: f.from, to: f.to, onChange: (from, to) => { setF({ from, to }); ch.boChon(); } }}
            them={tt.create ? { chinh: { key: 'them', label: 'Thêm', onClick: () => setAdding(true) }, luaChon: [] } : undefined}
            lamMoi={() => void q.refetch()}
            bang={nb}
            chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
              {hachToan && <button type="button" className="btn btn-sm" disabled={!mot || Boolean(mot.postings?.length)} title={t('ketoan:hint.select_row')} onClick={() => mot && setPosting(mot)}>Hạch toán…</button>}
            </> }} />
          {kind === 'revaluation' && <div className="card-body" style={{ paddingTop: 0 }}><GoiY>Không tự ghi sổ cái; bút toán (nếu có) lập bằng phiếu kế toán.<Hoi text="Phần mềm dùng số liệu ở đây để tính khấu hao các tháng sau." /></GoiY></div>}
          {kind === 'transfer' && <div className="card-body" style={{ paddingTop: 0 }}><GoiY>Sang đơn vị hạch toán khác: bấm <b>Hạch toán…</b> để lập phiếu ở cả hai bên.<Hoi text="Cùng đơn vị hạch toán: không ghi sổ. TSCĐ: tháng điều chuyển chia số khấu hao theo ngày cho hai nơi. CCDC, chi phí chờ phân bổ: tháng điều chuyển vẫn phân bổ cho nơi cũ, từ tháng sau cho nơi nhận. Khác đơn vị: phiếu kế toán bên giao và bên nhận qua phải thu / phải trả nội bộ." /></GoiY></div>}
          <ErrorBox error={q.error ? errorText(q.error) : del.error ? errorText(del.error) : null} />
          {q.isLoading ? <Loading /> : !q.data?.length ? <Empty text="Chưa có dòng nào trong khoảng ngày này" /> : <DataGrid gon columnsRef={nb.cot} exportRef={nb.xuat} exportName={meta.title} storageKey={meta.code.toLowerCase()} rows={q.data} rowKey={(r) => r.id} columns={[ch.cot, ...cols]} />}
        </div>
      </div>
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

// [2026-12-14 05:10 PM Nguyễn Văn Thủy] CPTT — M03 ACC31 gọn theo kế toán: một hàng công cụ (Tháng · Dồn tháng thiếu · Xem trước · Ghi sổ · Bỏ ghi sổ), một dòng tình trạng tháng,
//   MỘT bảng có cột (Nhóm, Mã thẻ, Tên, Hợp đồng, Chi nhánh, TK Nợ, TK Có, Số phân bổ kỳ này, Đã ghi sổ, Tình trạng); chữ thường, không nhãn màu. Số "kỳ này" tính
//   bằng cùng hàm với lúc ghi sổ (xem trước không ghi gì). Ghi sổ / Bỏ ghi sổ như chứng từ mua: chứng từ "KH mm/yyyy <chi nhánh>" ở sổ chứng từ (asset.depreciation) (đóng góp)
interface XemTruoc { period: string; total: number; catchUpTotal: number; missing: RunResult['missing']; nguonHuy?: { assetCode: string; docNo: string | null }[]; docNos?: string[];
  items: { code: string; name: string; kind: string; branchCode: string; contractCode: string | null; contractSeq?: number | null; amount: number; catchUp: number; overridden: boolean; posted: number; postedDocNo: string | null; expenseAccount: string; creditAccount: string }[] }
type DongXem = XemTruoc['items'][number];

// [2026-12-14 07:10 PM Nguyễn Văn Thủy] CPTT — ACC31 một luồng như chứng từ mua: chọn tháng → bảng tự tính số trích → MỘT nút theo trạng thái tháng
//   (chưa ghi: Ghi sổ · đã ghi: Bỏ ghi sổ; muốn sửa thì Bỏ ghi sổ → sửa → Ghi sổ). Bỏ nút Xem trước, gộp cột số, bỏ cột tình trạng từng dòng;
//   ô "Dồn tháng chưa trích" chỉ hiện khi có tháng thiếu; "Ghi sổ lại" chỉ hiện khi tháng đã ghi mà có thẻ mới chưa vào chứng từ (đóng góp)
export function DepreciationPage() {
  const qc = useQueryClient();
  const { can } = useAuth();
  const tt = useScreenActions('tai-san.khau-hao');
  const [period, setPeriod] = useState(thisMonth());
  const [override, setOverride] = useState<(RegisterRow & { dangTinh?: number }) | null>(null);
  const [lichThe, setLichThe] = useState<string | null>(null); // [2026-12-15 10:00 AM Nguyễn Văn Thủy] CPTT — M04 mở từ kết quả ACC31 (đóng góp)
  const [catchUp, setCatchUp] = useState(false);
  const [xacNhan, setXacNhan] = useState<'ghi' | 'bo' | null>(null);
  const [baoTin, setBaoTin] = useState('');
  const lamMoi = () => { for (const k of ['assets', 'asset-register', 'assets-ky', 'asset-plan']) void qc.invalidateQueries({ queryKey: [k] }); };
  const mm = `${period.slice(5)}/${period.slice(0, 4)}`;
  const run = useMutation({
    mutationFn: () => api.post<RunResult>('/api/v1/assets/depreciation', { period, catchUp }),
    onSuccess: (r) => { setBaoTin(`Đã ghi sổ tháng ${mm}: ${r.items.length} thẻ, tổng ${money(r.total)}. Mở chứng từ ở dòng Tình trạng. Muốn ghi tháng tiếp theo, chuyển Tháng chạy sang tháng đó rồi Xem trước.`); lamMoi(); },
  });
  const bo = useMutation({
    mutationFn: () => api.post<{ period: string; docNos: string[] }>('/api/v1/assets/depreciation/unpost', { period }),
    onSuccess: (r) => { setBaoTin(`Đã bỏ ghi sổ tháng ${mm} (chứng từ ${r.docNos.join(', ')} chuyển Huỷ). Sửa xong bấm Ghi sổ.`); lamMoi(); },
  });
  const so = useQuery({ queryKey: ['asset-register', 'month', period], queryFn: () => api.get<RegisterData>('/api/v1/assets/register', { from: `${period}-01`, to: lastDay(period) }) });
  const xem = useQuery({ queryKey: ['asset-register', 'xem-truoc', period, catchUp], queryFn: () => api.get<XemTruoc>('/api/v1/assets/depreciation/preview', { period, catchUp: catchUp ? 'true' : 'false' }) });
  const rows = useMemo(() => [...(xem.data?.items ?? [])].sort((x, y) => x.kind.localeCompare(y.kind) || x.code.localeCompare(y.code)), [xem.data]);
  const daGhi = rows.some((r) => r.posted > 0);
  const theMoi = daGhi ? rows.filter((r) => r.posted === 0 && r.amount > 0) : [];
  // [2026-12-23 10:45 PM Nguyễn Văn Thủy] LOI-HDSD-#58 — dòng Tình trạng hiện mọi chứng từ khấu hao của tháng (mỗi chi nhánh một chứng từ) do máy chủ trả (đóng góp)
  const chungTu = (xem.data?.docNos?.length ? xem.data.docNos : [...new Set(rows.map((r) => r.postedDocNo).filter(Boolean))]) as string[];
  const soThang = (r: DongXem) => (r.posted > 0 ? r.posted : r.amount);
  const tong = rows.reduce((s, r) => s + soThang(r), 0);
  const thieu = xem.data?.missing ?? [];
  const nguonHuy = xem.data?.nguonHuy ?? [];
  const quyen = can('periods:lock') && tt.calculate;
  const khongQuyen = 'Tài khoản chưa được quyền (cần quyền khoá sổ + thao tác Tính ở ACC31) — nhờ quản trị cấp quyền';
  // [2026-12-14 08:40 PM Nguyễn Văn Thủy] CPTT — M03 đúng mẫu: Nhóm · Thẻ · Hợp đồng · Tháng · Dự kiến kỳ này · Đã ghi sổ · TK Nợ / Có · Trạng thái (đóng góp)
  const columns: Column<DongXem>[] = [
    { key: 'kind', header: 'Nhóm', width: 150, value: (r) => KIND_LABEL[r.kind as AssetKind] ?? r.kind },
    { key: 'code', header: 'Thẻ', type: 'code', width: 120, title: 'Mã thẻ — rê chuột xem tên', render: (r) => <button type="button" className="btn btn-sm ct-link mono" title={`${r.name} — mở lịch phân bổ của thẻ`} onClick={(e) => { e.stopPropagation(); setLichThe(r.code); }}>{r.code}</button> },
    { key: 'contractCode', header: 'Hợp đồng', width: 130, value: (r) => (r.contractCode ? `${r.contractCode}${r.contractSeq ? ` · Kỳ ${r.contractSeq}` : ''}` : '') },
    { key: 'thang', header: 'Tháng', width: 90, value: () => mm },
    { key: 'duKien', header: 'Dự kiến kỳ này', type: 'money', sum: true, showZero: true, width: 140, title: 'Số sẽ ghi khi bấm Ghi sổ (tháng đã ghi sổ thì về 0)', value: (r) => (r.posted > 0 ? 0 : r.amount),
      render: (r) => <span title={r.overridden ? 'Số sửa tay' : ''}>{money(r.posted > 0 ? 0 : r.amount)}{r.overridden && r.posted === 0 ? ' *' : ''}</span> },
    ...(catchUp && !daGhi ? [{ key: 'catchUp', header: 'Trong đó tháng trước', type: 'money', sum: true, width: 150, title: 'Phần dồn của các tháng trước chưa trích', value: (r: DongXem) => r.catchUp } as Column<DongXem>] : []),
    { key: 'posted', header: 'Đã ghi sổ', type: 'money', sum: true, width: 130, showZero: true },
    { key: 'tk', header: 'TK Nợ / Có', type: 'code', width: 120, value: (r) => `${r.expenseAccount} / ${r.creditAccount}` },
    { key: 'tt', header: 'Trạng thái', width: 120, value: (r) => (r.posted > 0 ? 'Đã ghi sổ' : 'Chưa ghi sổ') },
  ];
  void soThang; void tong;
  return (
    <>
      <PageHeader title="Tính khấu hao, phân bổ" code="ACC31" subtitle="Khấu hao TSCĐ, phân bổ CCDC và chi phí chờ phân bổ theo tháng; mỗi chi nhánh một chứng từ" helpKey="tai-san" />
      <div className="card">
        <div className="filters" style={{ alignItems: 'flex-end' }}>
          <div className="field"><label>Tháng chạy</label><input type="month" className="input w-md" value={period} onChange={(e) => { if (e.target.value) { setPeriod(e.target.value); setBaoTin(''); setCatchUp(false); } }} /></div>
          {!daGhi && <label className="checkbox" style={{ marginBottom: 8 }} title="Thẻ còn tháng trước chưa trích: tính các tháng thiếu và ghi dồn vào tháng này (số bổ sung hiện riêng)"><input type="checkbox" checked={catchUp} onChange={(e) => setCatchUp(e.target.checked)} /> Dồn các tháng chưa trích</label>}
          <div style={{ marginBottom: 8 }}>
            Tình trạng: <b>{daGhi ? 'Đã ghi sổ' : 'Chưa ghi sổ'}</b>{chungTu.length ? <span className="muted"> · chứng từ {chungTu.map((c, i) => <span key={c}>{i ? ', ' : ''}<a href={`/he-thong/so-chung-tu?q=${encodeURIComponent(c)}&xem=danh-sach&trang-thai=all`} className="ct-link mono" title="Mở chứng từ ở Sổ chứng từ (HT18)">{c}</a></span>)}</span> : null}
          </div>
          <span style={{ flex: 1 }} />
          {daGhi
            ? <>
              {theMoi.length > 0 && <button type="button" className="btn" style={{ marginBottom: 2 }} disabled={!quyen || run.isPending} title={!quyen ? khongQuyen : `Thêm ${theMoi.length} thẻ chưa có vào chứng từ tháng (bút toán cũ tự đảo)`} onClick={() => setXacNhan('ghi')}>Ghi sổ lại</button>}
              <button type="button" className="btn" style={{ marginBottom: 2 }} disabled={!quyen || bo.isPending} title={!quyen ? khongQuyen : 'Huỷ: đảo bút toán của tháng, chứng từ chuyển Đã huỷ (giữ để tham chiếu) — muốn sửa số thì Huỷ, sửa, rồi Ghi sổ lại'} onClick={() => setXacNhan('bo')}>{bo.isPending ? 'Đang huỷ…' : 'Huỷ'}</button>
            </>
            : <>
              <button type="button" className="btn" style={{ marginBottom: 2 }} onClick={() => { void xem.refetch(); setBaoTin(''); }} title="Tính lại số của tháng như lúc ghi sổ, chưa ghi gì">Xem trước tháng {mm}</button>
              <button type="button" className="btn btn-primary" style={{ marginBottom: 2 }} disabled={!quyen || run.isPending || !rows.length} title={!quyen ? khongQuyen : !rows.length ? 'Tháng này không có thẻ nào phải trích' : `Ghi sổ số trích tháng ${mm}`} onClick={() => setXacNhan('ghi')}>{run.isPending ? 'Đang ghi sổ…' : `Ghi sổ tháng ${mm}`}</button>
            </>}
        </div>
        <div className="card-body" style={{ paddingTop: 4, paddingBottom: 6 }}>
          <div className="muted">
            {daGhi ? 'Muốn sửa số: Huỷ (đảo bút toán tháng) → bấm dòng để sửa tay → Ghi sổ lại.' : 'Kiểm số trích từng thẻ (bấm dòng để sửa tay) → Ghi sổ.'}
            <Hoi text="Đường thẳng: mức tháng = giá trị ÷ số tháng; tháng đầu, tháng ghi giảm theo số ngày; tháng cuối trích nốt phần còn lại. Ghi sổ ngày cuối tháng, mỗi chi nhánh một chứng từ: Nợ TK chi phí / Có 214x (TSCĐ) hoặc 242x (CCDC, chờ phân bổ). Thứ tự cuối tháng: tính giá vốn → khấu hao, phân bổ → kết chuyển → khoá sổ. Tháng sau đã ghi sổ thì phải huỷ tháng sau trước." />
          </div>
          {baoTin && <div style={{ marginTop: 6, padding: '6px 10px', border: '1px solid var(--line)', borderRadius: 6 }}>{baoTin}</div>}
          {/* [2026-12-15 09:00 AM Nguyễn Văn Thủy] CPTT — tình huống 05: nguồn Nợ 242 của thẻ theo hợp đồng đã huỷ → thẻ không ghi tháng này, báo để xử lý (đóng góp) */}
          {nguonHuy.length > 0 && (
            <div className="text-bad" style={{ marginTop: 4 }}>
              {nguonHuy.length} thẻ theo hợp đồng không ghi sổ tháng này vì chứng từ nguồn đã huỷ: {nguonHuy.slice(0, 3).map((n) => `${n.assetCode}${n.docNo ? ` (${n.docNo})` : ''}`).join(', ')}
              <span className="muted"> — lập lại chứng từ chi cho kỳ thanh toán, hoặc ghi giảm thẻ ở ACC23, rồi Xem trước lại.</span>
            </div>
          )}
          {thieu.length > 0 && !daGhi && (
            <div className="row" style={{ gap: 12, marginTop: 4, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="text-bad">{thieu.length} thẻ còn tháng trước chưa ghi sổ (vd {thieu.slice(0, 3).map((m) => `${m.assetCode} từ ${m.firstMissing.slice(5)}/${m.firstMissing.slice(0, 4)}`).join(', ')}) — </span>
              <button type="button" className="btn btn-sm" title="Chuyển sang tháng thiếu sớm nhất để ghi trước" onClick={() => { const m = [...thieu].sort((a, b) => a.firstMissing.localeCompare(b.firstMissing))[0]!; setPeriod(m.firstMissing.slice(0, 7)); setBaoTin(''); setCatchUp(false); }}>Về tháng {[...thieu].sort((a, b) => a.firstMissing.localeCompare(b.firstMissing))[0]!.firstMissing.slice(5, 7)}/{thieu[0]!.firstMissing.slice(0, 4)}</button>
              <span className="muted">hoặc tích "Dồn các tháng chưa trích".</span>
            </div>
          )}
        </div>
        <ErrorBox error={run.error ? errorText(run.error) : bo.error ? errorText(bo.error) : xem.error ? errorText(xem.error) : null} />
        {xem.isLoading ? <Loading /> : !rows.length ? <Empty text={`Tháng ${mm} không có thẻ nào phải trích (thẻ chưa đến ngày bắt đầu, đã trích hết, tạm ngừng hoặc đã khai luỹ kế gồm tháng này)`} /> : (
          <DataGrid storageKey="acc31-v3" rows={rows} rowKey={(r) => r.code} columns={columns}
            onRowClick={quyen && tt.manualUpdate && !daGhi ? (r) => { const x = so.data?.rows.find((y) => y.code === r.code); if (x) setOverride({ ...x, dangTinh: r.amount }); } : undefined} />
        )}
      </div>
      {xacNhan && (
        <Modal small title={xacNhan === 'ghi' ? `Ghi sổ tháng ${mm}` : `Huỷ chứng từ khấu hao tháng ${mm}`} onClose={() => setXacNhan(null)}
          footer={<><button className="btn" onClick={() => setXacNhan(null)}>Không</button><button className="btn btn-primary" onClick={() => { const v = xacNhan; setXacNhan(null); if (v === 'ghi') run.mutate(); else bo.mutate(); }}>{xacNhan === 'ghi' ? 'Ghi sổ' : 'Huỷ'}</button></>}>
          {xacNhan === 'ghi'
            ? <p style={{ margin: 0 }}>Ghi sổ {rows.length} thẻ, tổng <b>{money(xem.data?.total ?? tong)}</b>{catchUp && (xem.data?.catchUpTotal ?? 0) > 0 ? <> (trong đó tháng trước {money(xem.data!.catchUpTotal)})</> : null}, ngày cuối tháng {mm}; mỗi chi nhánh một chứng từ.</p>
            : <p style={{ margin: 0 }}>Đảo bút toán tháng {mm}{chungTu.length ? <> ({chungTu.join(', ')})</> : null}; chứng từ chuyển Huỷ. Số trích sửa tay được giữ.</p>}
        </Modal>
      )}
      {override && <OverrideDialog row={override} period={period} onClose={() => setOverride(null)} />}
      {lichThe && <PlanDialog code={lichThe} ky={period} onClose={() => setLichThe(null)} />}
    </>
  );
}

// [2026-12-23 10:45 PM Nguyễn Văn Thủy] LOI-HDSD-#57 — "số đang tính" = Dự kiến kỳ này của dòng ACC31 (xem trước, cùng hàm lúc ghi sổ); sổ tài sản tháng chưa ghi sổ ra 0 (đóng góp)
function OverrideDialog({ row, period, onClose }: { row: RegisterRow & { dangTinh?: number }; period: string; onClose: () => void }) {
  const qc = useQueryClient();
  const dangTinh = row.dangTinh ?? row.charge;
  const [amount, setAmount] = useState(row.overridden ? money(dangTinh) : '');
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: (clear: boolean) => api.put(`/api/v1/assets/${encodeURIComponent(row.code)}/override`, { period, amount: clear ? null : parseMoney(amount) ?? 0, reason }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-register'] }); onClose(); },
  });
  return (
    // [2026-12-14 07:00 PM Nguyễn Văn Thủy] CPTT — hộp nhỏ; chữ hướng dẫn theo nút mới của ACC31 (Ghi sổ / Ghi sổ lại) (đóng góp)
    <Modal small title={`Sửa tay số trích tháng ${period.slice(5)}/${period.slice(0, 4)} — ${row.code}`} onClose={onClose}
      footer={<>
        {row.overridden && <button className="btn" style={{ marginRight: 'auto' }} disabled={save.isPending} onClick={() => save.mutate(true)}>Bỏ sửa tay</button>}
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={save.isPending || amount === '' || !reason.trim()} title={amount === '' ? 'Nhập số trích tháng này' : !reason.trim() ? 'Nhập lý do sửa tay' : 'Lưu số sửa tay'} onClick={() => save.mutate(false)}>Ghi</button>
      </>}>
      <div className="full">{row.name} · số đang tính: <b>{money(dangTinh)}</b></div>
      <Field label="Số trích tháng này"><input className="input num" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></Field>
      <Field label="Lý do (*)" full><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: tài sản tạm dừng sửa chữa nửa tháng" /></Field>
      <div className="full muted">Số sửa tay dùng thay số máy tính khi bấm <b>Ghi sổ</b>.</div>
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

// [2026-12-17 10:15 PM kiennt] NT-KT-002 — soLuong: cột ĐVT, Số lượng (ACC85, người dùng yêu cầu 17/12); không cộng dòng tổng vì khác đơn vị tính (đóng góp)
function RegisterGrid({ data, storageKey, onRowClick, soLuong }: { data: RegisterData; storageKey: string; onRowClick?: (r: RegisterRow) => void; soLuong?: boolean }) {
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
        ...(soLuong ? [{ key: 'unit', header: 'ĐVT' }, { key: 'quantity', header: 'Số lượng', type: 'number' }] satisfies Column<RegisterRow>[] : []),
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
          {q.isLoading ? <Loading /> : !q.data?.rows.length ? <Empty /> : <RegisterGrid data={q.data} storageKey={preset.code.toLowerCase()} soLuong={preset.code === 'ACC85'} />}
        </div>
      </FilterLayout>
    </>
  );
}
