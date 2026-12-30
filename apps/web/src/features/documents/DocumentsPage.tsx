// [2026-11-02 04:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-21b: cảnh báo kiểm chuẩn cho các chứng từ đang chọn (chỉ thông tin) — hiện trên lưới và trong hộp xác nhận; định khoản xong thì một dòng bằng chứng cho cả lô.
// [2026-11-03 10:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W3 (S021-13): Trạm kiểm tra — thêm thẻ Cần sửa (bể chờ open), Đã xử lý (đóng 7 ngày), Thử của tôi cạnh Chờ / Lỗi định khoản
/**
 * Định khoản tự động (ACC14) — trạm điều khiển chứng từ trước khi vào sổ nhật ký chung.
 * Phiếu mua, bán, chuyển kho, điều chỉnh lập ở hệ thống bán hàng (multisite, WooCommerce…). Đường chính: hệ thống nguồn
 * TỰ ĐẨY từng phiếu ngay khi lưu / sửa / xoá (sự kiện thời gian thực); loại chứng từ đặt "Tự động" thì định khoản luôn,
 * "Chờ định khoản" thì vào cổng chờ. Nút "Kéo chứng từ" (chỉ khi bấm, mở màn KHÔNG tự kéo) để lấy phiếu cũ / bù phiếu sót.
 * Chứng từ luôn với nội dung MỚI NHẤT. Bấm một dòng: xem trước bút toán sẽ ghi, thấy đúng mới định khoản.
 *   thẻ Cần sửa / Đã xử lý / Thử của tôi: bể chờ đầu vào — chứng từ cửa nạp đã từ chối (Trạm kiểm tra, PHASE-021 W3, IntakeStation.tsx);
 *   thẻ Chờ định khoản : chứng từ mới, hoặc đã định khoản nhưng có phiên bản mới (sổ còn theo phiên bản cũ);
 *   thẻ Lỗi định khoản : không ghi được (thiếu cấu hình…), sửa cấu hình rồi định khoản lại;
 *   thẻ Tự động định khoản: phiếu nguồn đẩy vào và tự ghi sổ (chế độ Tự động) — xem nhanh đã hạch toán thế nào;
 *   thẻ Đã định khoản  : đang nằm trong sổ; "Định khoản lại" khi đổi cấu hình hạch toán;
 *   thẻ Tất cả         : mọi chứng từ;
 *   thẻ Nhật ký định khoản: từng lần nhận phiên bản, định khoản, định khoản lại, lỗi, huỷ — ai, lúc nào, bút toán nào.
 * Định khoản lại không sửa, không xoá bút toán cũ: bút toán cũ được đảo bằng ghi số âm (có liên kết), rồi ghi bút toán mới.
 * Nút "Chế độ định khoản": loại chứng từ nào chờ định khoản (mặc định), loại nào định khoản ngay khi tới.
 */
// [2026-12-15 11:47 AM Võ Hoàng] PHASE-047 — S047-42: khuôn MH11 (§3g) — bỏ bảng lọc trái, nút đầu trang và thanh nút tự dựng; thẻ TheDanhSach + một ThanhDanhSach: Kỳ · Chi nhánh (áp ngay)
//   ‖ Thêm ▾ (Kéo chứng từ; ▾ Định khoản tất cả đang hiện · Kết nối · Chế độ định khoản) · Làm mới · Xuất · In · Bộ lọc (Loại chứng từ, Nguồn, Tìm) · Cột · Hướng dẫn;
//   Định khoản / Định khoản lại / Huỷ chứng từ trên thanh "Đã chọn N" (useChonDong); kỳ mặc định tháng này (đóng góp)
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, RefreshCcw, X } from 'lucide-react';
import { APPROVABLE_DOC_TYPES, DOC_TYPE_LABELS, type DocType, type PostingModes } from '@ketoan/contracts';
import { api, errorText, ALL_ROWS } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { defaultTo, periodFrom, num } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { BRANCH_NONE } from '@/components/ReportPanel';
import { ErrorBox, Loading, Modal, StatusBadge } from '@/components/ui';
import { BangDong, TheDanhSach, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import type { LuaChonThem } from '@/components/khung/NutMenu';
import { useT } from '@bizcity/web-shell/i18n';
import { dateTimeShort } from '@/components/voucher/VoucherListPage';
import { DocumentDetail } from './DocumentDetail';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ConnectionsModal, PullModal, useConnections } from './Connections';
import { DocumentGateBanner, advisoryText, useBatchGate } from '@/components/PostingGate';
import { IntakeList, type IntakeTab } from './IntakeStation';
// [2026-12-25 08:27 AM Võ Hoàng] BH31 — bước 3: thẻ Chờ Store Day (chỉ đọc, không có nút ghi sổ) và nhãn Chờ Store Day ở cột Trạng thái cho chứng từ máy bán đang chờ (đóng góp)
import { STORE_DAY_QUERY, STORE_DAY_TAB, laChoStoreDay } from './store-day';

/** Phiếu xuất điều chỉnh: chứng từ bán nội bộ có lý do (sourceRef.type = export_adjust), hiện thành loại riêng. */
const EXPORT_ADJUST = 'export_adjust';
const typeLabel = (r: { docType: DocType; sourceType?: string | null }) => (r.sourceType === EXPORT_ADJUST ? 'Phiếu xuất điều chỉnh' : DOC_TYPE_LABELS[r.docType] ?? r.docType);
/** Ô lọc Loại chứng từ → tham số API: "Phiếu xuất điều chỉnh" = sale + export_adjust; "Hoá đơn bán hàng" không lẫn phiếu đó. */
const typeParams = (docType: string) => (docType === EXPORT_ADJUST ? { docType: 'sale', sourceType: EXPORT_ADJUST } : docType === 'sale' ? { docType, sourceType: `!${EXPORT_ADJUST}` } : { docType });

interface DocRow {
  id: string; docKey: string; version: number; postedVersion: number | null; docType: DocType; docNo: string; docDate: string;
  invoiceNo: string | null; total: number; status: string; errorMessage: string | null; cancelRequestedAt?: string | null; cancelReason?: string | null; branchCode: string; partnerName: string | null; sourceSystem: string;
  sourceType: string | null; sourceLabel: string | null; sourceUrl: string | null;
}
export interface LogRow {
  id: string; eventId: string; docType: DocType; docNo: string; version: number; action: 'receive' | 'post' | 'repost' | 'error' | 'cancel' | 'cancel_request' | 'unpost'; branchCode: string;
  entryNos: string[]; reversed: number; total: number | null; message: string | null; actorName: string; createdAt: string; docStatus: string; docVersion: number;
}
type Tab = 'pending' | typeof STORE_DAY_TAB | 'error' | 'auto' | 'posted' | '' | 'log' | IntakeTab;
const INTAKE_TABS: readonly string[] = ['inbox', 'resolved', 'trial'];
export const ACTION_TEXT: Record<LogRow['action'], string> = { receive: 'Nhận phiên bản', post: 'Định khoản', repost: 'Định khoản lại', error: 'Lỗi định khoản', cancel: 'Huỷ', cancel_request: 'Nguồn báo xoá (chờ huỷ)', unpost: 'Bỏ định khoản' };

/** Trạng thái hiển thị: chờ định khoản lại khi sổ còn theo phiên bản cũ. */
export const statusText = (r: { status: string; version: number; postedVersion: number | null; cancelRequestedAt?: string | null }) =>
  r.status === 'pending' && r.cancelRequestedAt ? 'Chờ huỷ (phiếu đã xoá ở nguồn)' : r.status === 'pending' && r.postedVersion ? `Chờ định khoản lại (sổ theo v${r.postedVersion})` : ({ posted: 'Đã định khoản', pending: 'Chờ định khoản', error: 'Lỗi định khoản', cancelled: 'Đã huỷ' } as Record<string, string>)[r.status] ?? r.status;

export function DocumentsPage() {
  const [params] = useSearchParams();
  const { t } = useT();
  const { co, lyDo } = useQuyenMan('ke-toan.cn-chung-tu');
  const [tab, setTab] = useState<Tab>((params.get('status') as Tab | null) ?? 'pending');
  // [2026-11-03 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — W1: mở từ Hành trình mặt hàng: /chung-tu?status=&search=<số chứng từ>&from=&to= (lọc đúng chứng từ đó)
  const [f, setF] = useState({ from: params.get('from') || periodFrom(), to: params.get('to') || defaultTo(), branchCodes: '', docType: '', sourceSystem: '', search: params.get('search') ?? '', page: 1 });
  const [openId, setOpenId] = useState<string | null>(null);
  const [modes, setModes] = useState(false);
  const [connOpen, setConnOpen] = useState(false);
  const [pullOpen, setPullOpen] = useState(false);
  const connections = useConnections();
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch, page: patch.page ?? 1 }));
  const qc = useQueryClient();
  const intakeTab = INTAKE_TABS.includes(tab);
  /** Thẻ đọc accounting_events (không phải Nhật ký, không phải bể chờ). */
  const docTab = tab !== 'log' && !intakeTab;
  /** Thẻ Chờ Store Day: chỉ đọc — không chọn dòng, không Định khoản tất cả. */
  const sdTab = tab === STORE_DAY_TAB;

  const q = useQuery({
    queryKey: ['documents', f, tab],
    enabled: docTab,
    queryFn: () => api.getPage<DocRow[]>('/api/v1/documents', { ...f, ...typeParams(f.docType), ...(sdTab ? STORE_DAY_QUERY : { status: tab || undefined }), pageSize: ALL_ROWS }),
    placeholderData: keepPreviousData,
  });
  const logQ = useQuery({
    queryKey: ['posting-log', f],
    enabled: tab === 'log',
    queryFn: () => api.get<LogRow[]>('/api/v1/posting-log', { from: f.from, to: f.to, docType: (f.docType === EXPORT_ADJUST ? 'sale' : f.docType) || undefined, branchCodes: f.branchCodes || undefined }),
    placeholderData: keepPreviousData,
  });
  const pendingCount = useQuery({ queryKey: ['documents', 'count', 'pending', f], queryFn: async () => Number((await api.getPage<DocRow[]>('/api/v1/documents', { ...f, ...typeParams(f.docType), status: 'pending', pageSize: 1 })).meta?.total ?? 0) }).data ?? 0;
  // [2026-12-30 03:07 AM Nguyễn Văn Thủy] VFER-D1 — bể chờ là của toàn đơn vị (documents:read không theo chi nhánh): chỉ đếm khi có quyền toàn đơn vị, không gọi lệnh chắc chắn bị chặn (đóng góp)
  const docToanDonVi = Boolean(useAuth().user?.permissions.includes('documents:read'));
  const inboxCount = useQuery({ queryKey: ['intake', 'count'], enabled: docToanDonVi, retry: false, queryFn: async () => Number((await api.getQuiet<unknown[]>('/api/v1/intake', { status: 'open', limit: 1 })).meta?.total ?? 0) }).data ?? 0;
  const errorCount = useQuery({ queryKey: ['documents', 'count', 'error', f], queryFn: async () => Number((await api.getPage<DocRow[]>('/api/v1/documents', { ...f, ...typeParams(f.docType), status: 'error', pageSize: 1 })).meta?.total ?? 0) }).data ?? 0;
  const rows = q.data?.data ?? [];
  const ch = useChonDong(rows, (r) => r.id);
  const picked = ch.daChon;
  const changeTab = (t: Tab) => { setTab(t); ch.boChon(); setNotice(null); };
  const nb = useNutBang();
  const bl = useBoLoc({ docType: f.docType, sourceSystem: f.sourceSystem, search: f.search }, (v) => set(v), { docType: '', sourceSystem: '', search: '' });
  const canPost = co('post');
  const khoaPost = lyDo('post'); // thiếu quyền: thao tác đã chọn vẫn hiện, khoá kèm lý do
  const gate = useBatchGate(picked);

  // Chi nhánh đang chọn cho nút Kéo chứng từ: rỗng = tất cả (null: nguồn quét mọi cửa hàng), BRANCH_NONE = chưa chọn ([]).
  const pickedBranches: string[] | null = f.branchCodes === BRANCH_NONE ? [] : f.branchCodes ? f.branchCodes.split(',').map((x) => x.trim()).filter(Boolean) : null;
  const sourceName = (code: string) => (code === 'manual' ? 'Lập tay' : connections.find((c) => c.code === code)?.name ?? code);

  /** Định khoản / định khoản lại theo lô 50 chứng từ, hiện tiến độ sau mỗi lô. */
  const post = useMutation({
    mutationFn: async ({ list, repost }: { list: DocRow[]; repost: boolean }) => {
      let posted = 0;
      let unchanged = 0;
      const skipped: { docNo: string; message: string }[] = [];
      const errors: { docNo: string; message: string }[] = [];
      setProgress({ done: 0, total: list.length });
      for (let i = 0; i < list.length; i += 50) {
        const r = await api.post<{ posted: number; unchanged?: number; skipped: typeof skipped; errors: typeof errors }>('/api/v1/documents/post', { ids: list.slice(i, i + 50).map((x) => x.id), repost });
        posted += r.posted;
        unchanged += r.unchanged ?? 0;
        skipped.push(...r.skipped);
        errors.push(...r.errors);
        setProgress({ done: Math.min(i + 50, list.length), total: list.length });
      }
      return { posted, unchanged, skipped, errors, repost };
    },
    onSuccess: (r, vars) => {
      const notPosted = new Set([...r.skipped, ...r.errors].map((x) => x.docNo));
      gate.acknowledge(vars.list.filter((d) => !notPosted.has(d.docNo)));
      const few = (xs: { docNo: string; message: string }[]) => xs.slice(0, 5).map((x) => `${x.docNo} (${x.message})`).join('; ') + (xs.length > 5 ? '…' : '');
      setNotice(`Đã ${r.repost ? 'định khoản lại' : 'định khoản'} ${num(r.posted)} chứng từ.${r.unchanged ? ` Không có thay đổi (giữ nguyên bút toán): ${num(r.unchanged)}.` : ''}${r.skipped.length ? ` Bỏ qua ${r.skipped.length}: ${few(r.skipped)}.` : ''}${r.errors.length ? ` Lỗi ${r.errors.length}: ${few(r.errors)}.` : ''}`);
      ch.boChon();
    },
    onSettled: () => { setProgress(null); void qc.invalidateQueries(); },
  });
  const doPost = (list: DocRow[], repost: boolean) => {
    if (!list.length) return setNotice('Chưa tích ô Chọn ở chứng từ nào.');
    if (window.confirm(repost
      ? `Định khoản lại ${list.length} chứng từ theo cấu hình hiện tại?\nBút toán nào thay đổi thì ghi số âm để đảo (lưu vết) rồi ghi bút toán mới; bút toán không đổi giữ nguyên.`
      : `Định khoản ${list.length} chứng từ vào sổ nhật ký chung?`) + advisoryText(gate.advisories)) post.mutate({ list, repost });
  };
  const remove = useMutation({
    mutationFn: async ({ list, reason }: { list: DocRow[]; reason: string }) => { for (const r of list) await api.post('/api/v1/documents/cancel', { docKey: r.docKey, reason }); return list.length; },
    onSuccess: (n) => { setNotice(`Đã huỷ ${n} chứng từ.`); ch.boChon(); void qc.invalidateQueries({ queryKey: ['documents'] }); },
  });
  const doRemove = () => {
    if (!picked.length) return setNotice('Chưa tích ô Chọn ở chứng từ nào.');
    const reason = window.prompt(`Huỷ ${picked.length} chứng từ (chứng từ đã định khoản thì bút toán được ghi số âm để đảo). Lý do:`);
    if (reason) remove.mutate({ list: picked, reason });
  };

  const columns: Column<DocRow>[] = [
    ...(sdTab ? [] : [ch.cot]),
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date' },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', render: (r) => <>{r.docNo}{r.version > 1 ? <span className="muted"> (v{r.version})</span> : null}</> },
    { key: 'docType', header: 'Loại', value: typeLabel },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code' },
    { key: 'partnerName', header: 'Đối tượng' },
    { key: 'invoiceNo', header: 'Số hoá đơn', type: 'code' },
    { key: 'total', header: 'Tổng tiền', type: 'money', sum: true, value: (r) => (r.docType === 'sale_return' ? -r.total : r.total) },
    { key: 'status', header: 'Trạng thái', value: (r) => (laChoStoreDay(r) ? t('pos:sd.badge') : statusText(r)), render: (r) => (laChoStoreDay(r) ? <span className="badge badge-info" title={t('pos:sd.badge_tip')}>{t('pos:sd.badge')}</span> : r.status === 'pending' && r.cancelRequestedAt ? <b className="text-bad" title={r.cancelReason ?? ''}>{statusText(r)}</b> : r.status === 'pending' && r.postedVersion ? <b className="text-warn" title={`Sổ đang theo phiên bản ${r.postedVersion}, chứng từ đã có phiên bản ${r.version}`}>{statusText(r)}</b> : <span title={r.errorMessage ?? ''}><StatusBadge status={r.status} /></span>) },
    { key: 'source', header: 'Nguồn', value: (r) => sourceName(r.sourceSystem) },
    { key: 'sourceLabel', header: 'Phiếu nguồn', value: (r) => r.sourceLabel ?? '', render: (r) => (r.sourceUrl ? <a href={r.sourceUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{r.sourceLabel ?? 'Mở'}</a> : r.sourceLabel ?? '') },
    ...(tab === 'error' ? [{ key: 'errorMessage', header: 'Lỗi', value: (r: DocRow) => r.errorMessage ?? '' } as Column<DocRow>] : []),
  ];
  const logColumns: Column<LogRow>[] = [
    { key: 'createdAt', header: 'Thời gian', value: (r) => dateTimeShort(r.createdAt) },
    { key: 'docNo', header: 'Số chứng từ', type: 'code' },
    { key: 'docType', header: 'Loại', value: (r) => DOC_TYPE_LABELS[r.docType] ?? r.docType },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code' },
    { key: 'version', header: 'Phiên bản', type: 'number' },
    { key: 'action', header: 'Hành động', value: (r) => ACTION_TEXT[r.action], render: (r) => <span className={r.action === 'error' ? 'text-bad' : r.action === 'repost' ? 'text-warn' : undefined}>{ACTION_TEXT[r.action]}</span> },
    { key: 'entryNos', header: 'Bút toán ghi', value: (r) => r.entryNos.join(', ') },
    { key: 'reversed', header: 'Số bút toán đảo', type: 'number' },
    { key: 'total', header: 'Tổng tiền', type: 'money' },
    { key: 'actorName', header: 'Người làm' },
    { key: 'message', header: 'Ghi chú', value: (r) => r.message ?? '' },
  ];

  const busy = post.isPending || remove.isPending;
  // Thêm ▾: Kéo chứng từ (phần chính) · Định khoản tất cả đang hiện · Kết nối · Chế độ định khoản (trước là nút đầu trang / thanh nút tự dựng).
  // [2026-12-30 06:28 AM Nguyễn Văn Thủy] VFER-D2 — nút không giấu: Kéo chứng từ / Định khoản tất cả luôn hiện, khoá theo nút `post` của màn kèm lý do;
  //   Kết nối khoá theo thao tác `connections` của màn (documents:read — quyền máy chủ đòi khi đọc danh sách kết nối) — thanh chung lo phần mờ + lý do (đóng góp)
  const keo: LuaChonThem = { key: 'keo', label: 'Kéo chứng từ', nut: 'post', onClick: () => setPullOpen(true) };
  const luaChon: LuaChonThem[] = [
    keo,
    ...(docTab && !sdTab && tab !== 'posted' && tab !== 'auto' && !busy && rows.length ? [{ key: 'dk-tat-ca', label: 'Định khoản tất cả đang hiện', nut: 'post', onClick: () => doPost(rows.filter((r) => r.status === 'pending' || r.status === 'error'), false) }] : []),
    { key: 'ket-noi', label: t('ketoan:field.connection'), nut: 'connections', onClick: () => setConnOpen(true) },
    { key: 'che-do', label: 'Chế độ định khoản', onClick: () => setModes(true) },
  ];
  return (
    <>
      <PageHeader
        title="Chứng từ chờ vào sổ" code="ACC14" helpKey="chung-tu"
        subtitle="Cổng chờ chung: chứng từ nghiệp vụ đã duyệt từ mọi nguồn (máy POS, website, Mua hàng, Kho) dừng ở đây trước khi vào sổ — chờ định khoản, lỗi, đã ghi, đã đảo. Đơn đặt hàng không phát sinh kế toán nên không vào đây"
      />
      <TheDanhSach<Tab>
        ds={[
          ['inbox', `Cần sửa${inboxCount ? ` (${num(inboxCount)})` : ''}`],
          ['pending', `Chờ định khoản${pendingCount ? ` (${num(pendingCount)})` : ''}`],
          [STORE_DAY_TAB, t('pos:sd.tab')],
          ['error', `Lỗi định khoản${errorCount ? ` (${num(errorCount)})` : ''}`],
          ['auto', 'Tự động định khoản'], ['posted', 'Đã định khoản'], ['', 'Tất cả chứng từ'], ['log', 'Nhật ký định khoản'],
          ['resolved', 'Đã xử lý'], ['trial', 'Thử của tôi'],
        ]}
        chon={tab} onChon={changeTab}
      />
      <div className="card" style={{ padding: 0 }}>
        <ThanhDanhSach huongDan="chung-tu"
          ky={{ from: f.from, to: f.to, onChange: (from, to) => set({ from, to }) }}
          chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => set({ branchCodes }) }}
          them={{ chinh: keo, luaChon: luaChon.slice(1) }}
          lamMoi={() => void qc.invalidateQueries()}
          bang={intakeTab ? undefined : nb}
          boLoc={bl.boLoc(<>
            <div className="field">
              <label>Loại chứng từ</label>
              <select className="select input w-md" value={bl.nhap.docType} onChange={(e) => bl.dat('docType', e.target.value)}>
                <option value="">Tất cả</option>
                {(Object.keys(DOC_TYPE_LABELS) as DocType[]).map((t) => <option key={t} value={t}>{DOC_TYPE_LABELS[t]}</option>)}
                <option value={EXPORT_ADJUST}>Phiếu xuất điều chỉnh</option>
              </select>
            </div>
            {docTab && (
              <div className="field">
                <label>Nguồn</label>
                <select className="select input w-md" value={bl.nhap.sourceSystem} onChange={(e) => bl.dat('sourceSystem', e.target.value)}>
                  <option value="">Tất cả</option>
                  {connections.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                  <option value="manual">Lập tay</option>
                </select>
              </div>
            )}
            {docTab && (
              <div className="field">
                <label>Tìm số chứng từ, số hoá đơn, khách</label>
                <input className="input w-lg" value={bl.nhap.search} onChange={(e) => bl.dat('search', e.target.value)} placeholder="Gõ để tìm…" />
              </div>
            )}
          </>)}
          chon={docTab && !sdTab ? { so: ch.so, boChon: ch.boChon, thaoTac: <>
            {tab !== 'posted' && tab !== 'auto' && (
              <button type="button" className="btn btn-sm" disabled={busy || !!khoaPost} onClick={() => doPost(picked, false)} title={khoaPost ?? 'Định khoản các chứng từ đã tích vào sổ nhật ký chung'}><CheckCheck size={15} className="text-ok" /> Định khoản {`${picked.length} chứng từ đã chọn`}</button>
            )}
            {tab !== 'pending' && (
              <button type="button" className="btn btn-sm" disabled={busy || !!khoaPost} onClick={() => doPost(picked, true)} title={khoaPost ?? 'Đảo bút toán cũ (ghi số âm), ghi lại theo cấu hình hạch toán hiện tại'}><RefreshCcw size={15} /> Định khoản lại {`${picked.length} chứng từ`}</button>
            )}
            <button type="button" className="btn btn-sm" disabled={busy || !!khoaPost} onClick={doRemove} title={khoaPost}><X size={15} className="text-bad" /> Huỷ chứng từ</button>
          </> } : undefined} />
        {progress && <div className="muted" style={{ margin: '6px 8px', fontSize: 12 }}>Đang định khoản {num(progress.done)} / {num(progress.total)}…</div>}
        {notice && <div className="alert alert-ok" style={{ margin: 8 }}>{notice}</div>}
        {canPost && picked.length > 0 && <DocumentGateBanner advisories={gate.advisories} subject={`${picked.length} chứng từ đang chọn`} />}
        {sdTab && <div className="muted" style={{ margin: '4px 8px', fontSize: 12 }}>{t('pos:sd.note')}</div>}
        {tab === 'auto' && <div className="muted" style={{ margin: '4px 8px', fontSize: 12 }}>Phiếu hệ thống nguồn đẩy vào ngay khi lưu / sửa và tự ghi sổ theo Chế độ định khoản "Tự động". Bấm một dòng để xem chứng từ và thẻ Bút toán.</div>}
        <ErrorBox error={(tab === 'log' ? logQ.error : q.error) ? errorText(tab === 'log' ? logQ.error : q.error) : post.error ? errorText(post.error) : remove.error ? errorText(remove.error) : null} />
        {intakeTab ? <IntakeList tab={tab as IntakeTab} /> : tab === 'log' ? (
          logQ.isLoading ? <Loading /> : (
            <DataGrid gon storageKey="acc14-log" rows={logQ.data ?? []} rowKey={(r) => r.id} onRowClick={(r) => setOpenId(r.eventId)} columns={logColumns} exportName={`ACC14-nhat-ky-${f.from}-${f.to}`}
              exportRef={nb.xuat} columnsRef={nb.cot} emptyText="Chưa có lần định khoản nào trong khoảng này" />
          )
        ) : q.isLoading ? <Loading /> : (
          <DataGrid gon storageKey={`acc14-${tab || 'all'}`} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => setOpenId(r.id)} columns={columns} exportName={`ACC14-${f.from}-${f.to}`}
            exportRef={nb.xuat} columnsRef={nb.cot}
            emptyText={tab === 'pending' ? 'Không có chứng từ nào chờ định khoản' : sdTab ? t('pos:sd.empty') : tab === 'error' ? 'Không có chứng từ lỗi định khoản' : tab === 'auto' ? 'Chưa có chứng từ tự động định khoản trong khoảng này' : undefined} />
        )}
      </div>
      {openId && <DocumentDetail id={openId} onClose={() => setOpenId(null)} />}
      {connOpen && <ConnectionsModal onClose={() => setConnOpen(false)} canEdit={co('settings')} />}
      {pullOpen && <PullModal from={f.from} to={f.to} branchCodes={pickedBranches} onClose={() => setPullOpen(false)} />}
      {modes && <PostingModesModal onClose={() => setModes(false)} canEdit={co('settings')} />}
    </>
  );
}

/** Chế độ định khoản theo loại chứng từ: chờ định khoản (mặc định) hay định khoản ngay. */
function PostingModesModal({ onClose, canEdit }: { onClose: () => void; canEdit: boolean }) {
  const { t } = useT();
  const khoa = canEdit ? undefined : t('bang:doc_mode.need_permission'); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút Ghi luôn hiện, khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['posting-modes'], queryFn: () => api.get<PostingModes>('/api/v1/settings/posting-modes') });
  const [draft, setDraft] = useState<PostingModes | null>(null);
  const cur = draft ?? q.data;
  const save = useMutation({
    mutationFn: (body: PostingModes) => api.put<PostingModes>('/api/v1/settings/posting-modes', body),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['posting-modes'] }); onClose(); },
  });
  return (
    <Modal title="Chế độ định khoản theo loại chứng từ" onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={(!draft || save.isPending) || !!khoa} title={khoa ?? (save.isPending ? t('bang:busy') : !draft ? t('bang:save.no_change') : undefined)} onClick={() => draft && save.mutate(draft)}>Ghi</button><button className="btn" onClick={onClose}>Đóng</button></>}>
      <div className="full muted" style={{ fontSize: 12, marginBottom: 8 }}>
        <b>Vào cổng chờ</b> (mặc định): phiếu hệ thống bán hàng đẩy sang chỉ được lưu, hiện ở thẻ Chờ định khoản; chưa vào sổ, kho, bán hàng, sổ hoá đơn cho tới khi kế toán định khoản. Phiếu bị xoá ở nguồn vào Chờ huỷ.
        <b> Tự động định khoản</b>: phiếu đẩy sang (ngay khi lưu / sửa ở cửa hàng) là vào sổ luôn; phiếu sửa thì tự định khoản lại phần thay đổi; phiếu bị xoá / bỏ duyệt thì tự huỷ (ghi số âm). Xem ở thẻ Tự động định khoản.
        Phiếu lấy bằng nút Kéo chứng từ luôn vào cổng chờ. Phiếu thu chi, phiếu kế toán kế toán tự lập ghi ngay ở chính phiếu.
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : save.error ? errorText(save.error) : null} />
      {cur && (
        // [2026-12-20 01:57 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt A: bảng thô → BangDong; ô chế độ bị khoá nói lý do (SC-UI-1) (đóng góp)
        <BangDong className="full" rows={[...APPROVABLE_DOC_TYPES]} rowKey={(loai) => loai} cot={[
          { key: 'loai', ten: 'Loại chứng từ', o: (loai) => DOC_TYPE_LABELS[loai] },
          { key: 'che-do', ten: 'Chế độ', o: (loai) => (
            <select className="select input" value={cur[loai]} disabled={!canEdit} title={canEdit ? undefined : t('bang:doc_mode.need_permission')} onChange={(e) => setDraft({ ...cur, [loai]: e.target.value as 'auto' | 'approve' })}>
              <option value="approve">Vào cổng chờ</option>
              <option value="auto">Tự động định khoản</option>
            </select>
          ) },
        ]} />
      )}
      {!canEdit && <div className="full muted" style={{ marginTop: 6, fontSize: 12 }}>Đổi chế độ cần quyền cấu hình (kế toán trưởng).</div>}
    </Modal>
  );
}
