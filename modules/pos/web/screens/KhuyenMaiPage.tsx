/**
 * BH18 Khuyến mại (phiếu NT-BH-016, chữ chốt docs/nghiep-vu/22): danh sách khuyến mại (khuôn `sale.promo.*` ở sổ đăng ký chính sách của Core),
 * Thêm theo 6 loại, Sửa (bản mới từ ngày chọn), Ngừng (bản mới kết thúc hôm trước ngày ngừng), Thử tính trên giỏ hàng. Chỉ gọi API chính sách
 * có sẵn của Core — module không lưu gì.
 * 15/11 (phiếu NT-BH-018): một màn *Chương trình khuyến mại* — gộp Chương trình bán có hạn mức (trước là BH12): thẻ *Có hạn mức*, *Báo cáo hạn
 * mức* (API /api/v1/sale-programs giữ nguyên), Thêm có 8 loại (6 khuyến mại + tặng hàng / giảm giá có hạn mức), Thử tính chung mọi chương trình.
 * Đường cũ /ban-hang/chuong-trinh chuyển về đây, thẻ Có hạn mức (?the=han-muc).
 * 07/12 (NT-BH-096): một giao diện duy nhất — thêm / sửa / nhân bản / sửa nháp chỉ mở PolicyForm (8 loại cũ), bỏ form KmForm; nội dung đọc theo mã
 * (?key=, không lọc thời gian trong nội dung) nên chương trình đã ngừng / hết hạn mở sửa được; chương trình không chuyển được thì ẩn khỏi danh sách.
 */
// [2026-11-14 01:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-016: màn Khuyến mại BH18 (đóng góp)
// [2026-11-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-018: gộp BH12 vào BH18 thành một màn Chương trình khuyến mại (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: Thêm / Sửa lưu nháp → duyệt → phát hành; thẻ Nháp / chờ duyệt, Báo cáo khuyến mại; ngừng ghi nhật ký (đóng góp)
import { useEffect, useMemo, useRef, useState } from 'react';
import { BranchPicker, DataGrid, ErrorBox, Field, Loading, Modal, PageHeader, errorText, useApi, useCan, useFormParam, useMutation, useQuery, useQueryClient, type GridColumn } from '@bizcity/ui-kit';
import { Badge, M, RangeLayout, SideStats, ngay, useRange, vnd } from '../lib';
// [2026-12-07 11:18 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G5: thẻ Khuyến mại / Nháp khung hai cột — lọc chi nhánh + kỳ hiệu lực chạm kỳ (mặc định trống), số tổng theo trạng thái bấm để lọc (đóng góp)
import { THU_TU_TRANG_THAI, demTrangThai, locChuongTrinh, locKyChiNhanh } from './khuyen-mai/loc-chuong-trinh';
import { DraftsTab, PromoReportTab } from './khuyen-mai/Drafts';
import { HanMucForm } from './khuyen-mai/HanMucForm';
import { HanMucList, HanMucReport } from './khuyen-mai/HanMucTab';
import { QUOTA_KINDS, type Program } from './khuyen-mai/han-muc';
// [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M2, M3, M4): bỏ hẳn form KmForm (mẫu dựng sẵn, chọn 9 loại mới) — mọi đường mở chỉ dùng PolicyForm; đọc nội dung theo mã
// (GET /api/v1/policies?key=) nên chương trình đã ngừng / hết hạn mở được; chương trình không chuyển được sang 8 loại cũ ẩn khỏi danh sách (đóng góp)
import { KIND_BY_CONTRACT, KIND_INFO, STATUS_LABEL, STOP_REASON, editEffectiveFrom, liveVersion, noteOf, paramsAt, rowStatus, stopParams, type PromoKind } from './khuyen-mai/model';
// [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (S-CD-14, S-CD-15, S-CD-18): Thêm mở form kiểu plugin cũ (loại chọn trong form, chỉ 7 loại cũ);
// loại mới của màn (bậc, combo món, flash sale, hạn mức…) ẩn khỏi Thêm — chương trình đã có vẫn mở bằng form cũ; thanh nút như màn danh mục (đóng góp)
import { PolicyForm } from './khuyen-mai/PolicyForm';
import { OLD_TYPE, emptyOld, hienTrenBh18, nextPolicyCode, oldFromParams, type OldForm } from './khuyen-mai/old-types';
import type { Draft } from './khuyen-mai/Drafts';
// [2026-12-03 08:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: BH18 gom mọi màn chính sách khuyến mại — BH24 Chi phí KM, BH25 Quyết toán quà thành thẻ; thẻ theo quyền,
// khai báo trước báo cáo sau, thanh nút chỉ ở thẻ khai báo, thẻ ghi trên địa chỉ (đóng góp)
import { ChiPhiKmPage } from './ChiPhiKmPage';
import { QuyetToanQuaPage } from './QuyetToanQuaPage';
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: thẻ Kiểm soát (đóng góp)
import { KiemSoatTab } from './khuyen-mai/KiemSoatTab';
import { QUYEN_KM, diaChiThe, theDuocXem, theTuDiaChi, type TheBh18 } from './khuyen-mai/the-bh18';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: cột % ngân sách có màu (chỉ người có pos:report), nút Hạn mức SL / ngân sách (sửa ngay, nhật ký), danh sách CTKM có hạn mức số lượng ở thẻ Có hạn mức (đóng góp)
import { HanMucSoLuong } from './khuyen-mai/HanMucForm';
import { HanMucCtkmList } from './khuyen-mai/HanMucTab';
import { budgetColor } from './khuyen-mai/han-muc';

type Version = { version: number; effectiveFrom: string | null; effectiveTo: string | null; status: string; scope: { branchCodes?: string[] }; reason: string | null; applied: number; publishedBy: string; publishedAt: string };
type RegPolicy = { policyKey: string; ruleContract: string; versions: Version[]; current: number | null };
type PolicyView = { policyKey: string; version: number; ruleContract: string; params: Record<string, unknown> | null; scope: { branchCodes?: string[] }; effectiveFrom: string | null };
type Row = {
  key: string; kind: PromoKind; contract: string; version: number; branches: string; branchCodes: string[]; from: string; to: string; status: keyof typeof STATUS_LABEL; applied: number; note: string; last: Version; live: Version | null;
  /** Tên loại theo plugin cũ khi nội dung khớp một loại cũ. */
  oldLabel?: string;
  /** NT-BH-088: % ngân sách đã dùng (BH24 tổng chi phí / ngân sách) — chỉ người có pos:report. */
  budgetPct?: number | null; budgetLevel?: 'near' | 'over' | null;
};
type LimitItem = { key: string; budget?: { budget: number; used: number; pct: number | null; level: 'near' | 'over' | null } };
const budgetCol: GridColumn<Row> = {
  key: 'budgetPct', header: '% ngân sách', type: 'number', width: 100, value: (r) => r.budgetPct ?? null,
  render: (r) => (r.budgetPct === undefined || r.budgetPct === null ? '' : <b style={{ color: budgetColor(r.budgetLevel) }}>{r.budgetPct} %</b>),
  title: 'Đã dùng / ngân sách. Đã dùng = tổng chi phí BH24 (tiền giảm + giá vốn quà). Xanh < 80 %, vàng sắp hết ≥ 80 %, đỏ vượt > 100 % — chỉ cảnh báo, vẫn bán',
};

const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

const cols: GridColumn<Row>[] = [
  { key: 'key', header: 'Mã', type: 'code', width: 150 },
  { key: 'kind', header: 'Loại', width: 230, value: (r) => r.oldLabel ?? KIND_INFO[r.kind].label },
  { key: 'branches', header: 'Cửa hàng', width: 150 },
  // [2026-12-07 11:18 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H6 (làm trong NT-BH-097 G5): Từ ngày / Đến ngày kiểu ngày dd/mm/yyyy, sắp theo ngày gốc; Đến ngày trống → "không hạn" (đóng góp)
  { key: 'from', header: 'Từ ngày', type: 'date', width: 100 },
  { key: 'to', header: 'Đến ngày', type: 'date', width: 100, render: (r) => (r.to ? ngay(r.to) : <span className="muted">không hạn</span>), title: 'Ngày cuối chương trình áp; trống = không hạn' },
  { key: 'status', header: 'Trạng thái', width: 100, value: (r) => STATUS_LABEL[r.status].label, render: (r) => <Badge map={STATUS_LABEL} value={r.status} /> },
  { key: 'version', header: 'Bản', type: 'number', width: 60 },
  { key: 'applied', header: 'Chứng từ đã áp', type: 'number', sum: true, width: 110 },
  { key: 'note', header: 'Tên / ghi chú', width: 260 },
];

type Tab = TheBh18;

export function KhuyenMaiPage() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const writable = can('settings:write');
  /** Chương trình có hạn mức ghi qua /api/v1/sale-programs — quyền ghi danh mục. */
  const quotaWritable = can('catalog:write');
  const xem = theDuocXem(can);
  const canKm = can(QUYEN_KM);
  const [tab, setTabState] = useState<Tab>(() => theTuDiaChi(window.location.pathname, window.location.search, xem) ?? 'km');
  const setTab = (k: Tab) => {
    setTabState(k);
    // nuot-loi: không ghi được địa chỉ (trình duyệt chặn) thì thẻ vẫn đổi, chỉ mất ?the= khi tải lại
    try { window.history.replaceState(window.history.state, '', diaChiThe(k, window.location.search)); } catch { /* bỏ qua */ }
  };
  const khaiBao = xem.find((t) => t.key === tab)?.khaiBao ?? false;
  const [quotaForm, setQuotaForm] = useState<{ program: Program | null; mode: 'gift' | 'discount' } | null>(null);
  const reg = useQuery({ queryKey: ['km', 'registry'], enabled: canKm, queryFn: () => api.get<{ items: RegPolicy[] }>('/api/v1/policy-registry') });
  const cur = useQuery({ queryKey: ['km', 'current'], enabled: canKm, queryFn: () => api.get<{ items: PolicyView[] }>('/api/v1/policies', { domain: 'sale' }) });
  const [pick, setPick] = useState<Row | null>(null);
  const [oldForm, setOldFormState] = useState<{ f: OldForm; editing: boolean; draftId?: string } | null>(null);
  // [2026-11-29 04:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-066: Thêm / mở chương trình → form ngay trên màn (như MH29), URL ?ct=<mã> | ?ct=moi để tải lại /
  // Back của trình duyệt về danh sách (đóng góp)
  const [ct, setCt] = useFormParam('ct');
  const setOldForm = (x: { f: OldForm; editing: boolean; draftId?: string } | null) => { setOldFormState(x); setCt(x ? x.f.key.trim() || 'moi' : null); };
  const [chooseKind, setChooseKind] = useState(false);
  const [trial, setTrial] = useState<string[] | null>(null);
  const [stopOf, setStopOf] = useState<Row | null>(null);
  const [msg, setMsg] = useState('');
  const [limitOf, setLimitOf] = useState<string | null>(null);
  const d0 = today();
  // NT-BH-088: ngân sách đã dùng theo chương trình (meta.cost = người xem được xem giá vốn; không thì không có số).
  const limitsQ = useQuery({ queryKey: ['km', 'limits-all'], enabled: canKm, queryFn: () => api.getPage<{ items: LimitItem[] }>(`${M}/promo/limits/log`) });
  const budgetOn = Boolean(limitsQ.data?.meta?.cost);
  const budgetBy = useMemo(() => new Map((limitsQ.data?.data.items ?? []).filter((x) => x.budget).map((x) => [x.key, x.budget!])), [limitsQ.data]);
  // NT-BH-097 G5: bảng lọc thẻ Khuyến mại / Nháp — kỳ mặc định trống (thấy mọi chương trình, không giấu chương trình sắp chạy), mọi chi nhánh.
  const loc = useRange({ from: '', to: '' });
  const [st, setSt] = useState<keyof typeof STATUS_LABEL | ''>('');

  // [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M4): chương trình không có nội dung ở danh sách hôm nay (đã ngừng / hết hạn / sắp chạy) → đọc theo mã tại ngày
  // paramsAt của bản mới nhất (mỗi mã một lần gọi ?key=), để biết có chuyển được sang 8 loại cũ không — không phụ thuộc hôm nay (đóng góp)
  const missing = useMemo(() => {
    const has = new Set((cur.data?.items ?? []).filter((p) => p.params).map((p) => p.policyKey));
    return (reg.data?.items ?? []).filter((p) => KIND_BY_CONTRACT[p.ruleContract] && !has.has(p.policyKey))
      .map((p) => ({ key: p.policyKey, at: paramsAt(p.versions[p.versions.length - 1]!, d0) }));
  }, [reg.data, cur.data, d0]);
  const byKey = useQuery({
    queryKey: ['km', 'params-by-key', missing.map((m) => `${m.key}@${m.at}`).join(',')], enabled: canKm && Boolean(reg.data && cur.data),
    queryFn: () => Promise.all(missing.map((m) => api.get<{ items: PolicyView[] }>('/api/v1/policies', { domain: 'sale', key: m.key, at: m.at })
      // nuot-loi: một mã đọc lỗi thì coi như không có nội dung (ẩn khỏi danh sách), các mã khác vẫn hiện
      .then((x) => x.items.find((i) => i.policyKey === m.key) ?? null).catch(() => null))),
  });

  const rows: Row[] = useMemo(() => {
    const params = new Map((cur.data?.items ?? []).map((p) => [p.policyKey, p.params ?? {}]));
    const content = new Map<string, Record<string, unknown> | null>([
      ...(cur.data?.items ?? []).filter((p) => p.params).map((p) => [p.policyKey, p.params] as [string, Record<string, unknown> | null]),
      ...(byKey.data ?? []).filter((p): p is PolicyView => Boolean(p)).map((p) => [p.policyKey, p.params] as [string, Record<string, unknown> | null]),
    ]);
    return (reg.data?.items ?? []).filter((p) => KIND_BY_CONTRACT[p.ruleContract] && hienTrenBh18(p.ruleContract, content.get(p.policyKey), d0)).map((p) => {
      const last = p.versions[p.versions.length - 1]!;
      // [2026-12-03 11:05 AM Võ Hoàng] NGHIEM-THU — NT-BH-081: trạng thái + tên theo bản đang chạy hôm nay (trước: trạng thái theo bản mới
      // nhất → "Sắp chạy" khi bản sửa áp từ ngày mai; tên luôn của bản 1) (đóng góp)
      const live = liveVersion(p.versions, d0);
      const shown = live ?? p.versions.find((v) => v.version === p.current) ?? last;
      const pr = (params.get(p.policyKey) ?? {}) as { validFrom?: string; validTo?: string };
      const old = oldFromParams(p.ruleContract, (params.get(p.policyKey) ?? {}) as Record<string, unknown>, { key: p.policyKey, today: d0 });
      return {
        ...(old ? { oldLabel: OLD_TYPE[old.type].label } : {}),
        key: p.policyKey, kind: KIND_BY_CONTRACT[p.ruleContract]!, contract: p.ruleContract, version: last.version,
        branches: (shown.scope?.branchCodes ?? []).join(', ') || 'Mọi cửa hàng', branchCodes: shown.scope?.branchCodes ?? [], from: pr.validFrom ?? shown.effectiveFrom ?? '', to: pr.validTo ?? last.effectiveTo ?? '',
        status: rowStatus({ live, last, params: pr }, d0),
        applied: p.versions.reduce((s, v) => s + (v.applied ?? 0), 0), note: noteOf(p.versions, shown.version), last, live,
        ...(budgetBy.has(p.policyKey) ? { budgetPct: budgetBy.get(p.policyKey)!.pct, budgetLevel: budgetBy.get(p.policyKey)!.level } : {}),
      };
    }).sort((a, b) => b.from.localeCompare(a.from) || a.key.localeCompare(b.key));
  }, [reg.data, cur.data, byKey.data, d0, budgetBy]);

  /**
   * Nội dung bản mới nhất của một khuyến mại, đọc theo mã (NT-BH-096): không lọc theo thời gian trong nội dung → chương trình đã ngừng / hết hạn
   * mở được như đang chạy. Ngày hỏi: bản sắp chạy → ngày áp; bản đã đóng trước hôm nay → ngày áp đến của bản đó; còn lại hôm nay.
   */
  // [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M2): đọc ?key= tại paramsAt (đóng góp)
  const loadParams = async (r: Row) => {
    const at = paramsAt(r.last, d0);
    const list = (await api.get<{ items: PolicyView[] }>('/api/v1/policies', { domain: 'sale', key: r.key, at })).items;
    const p = list.find((x) => x.policyKey === r.key);
    if (!p?.params) throw new Error(`Không đọc được nội dung khuyến mại ${r.key} tại ngày ${at}`);
    return p;
  };
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['km'] })]);
  /** Bản nháp đã phát hành gần nhất của mã (tên, hạn mức lượt). */
  const lastPublished = async (key: string): Promise<Draft | undefined> => {
    const x = await api.get<{ items?: Draft[] } | Draft[]>(`${M}/promo/drafts`, { status: 'published', q: key });
    return (Array.isArray(x) ? x : x.items ?? []).filter((d) => d.key === key)[0];
  };
  // [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049: Thêm điền sẵn mã TGS_<MMYY>_<NN> kế tiếp (chương trình + nháp đang có), sửa được (đóng góp)
  const addNew = async () => {
    const drafts = await api.get<Draft[] | { items?: Draft[] }>(`${M}/promo/drafts`, { q: 'TGS_' }).then((x) => (Array.isArray(x) ? x : x.items ?? [])).catch(() => [] as Draft[]);
    const key = nextPolicyCode([...rows.map((r) => r.key), ...drafts.map((d) => d.key)], d0);
    setOldForm({ f: { ...emptyOld('ck', d0), key }, editing: false });
  };
  const edit = useMutation({
    mutationFn: async (r: Row): Promise<OldForm> => {
      const p = await loadParams(r);
      // [2026-12-03 11:05 AM Võ Hoàng] NGHIEM-THU — NT-BH-081: sửa chương trình đang chạy → bản mới áp từ hôm nay (Hoàng chốt 03/12) (đóng góp)
      const eff = editEffectiveFrom(r.last.effectiveFrom, d0);
      // nuot-loi: chưa có bản đã phát hành (chương trình mới) thì lấy nội dung từ dòng đang chọn
      const pub = await lastPublished(r.key).catch(() => undefined);
      const old = oldFromParams(r.contract, p.params!, { key: r.key, reason: pub?.reason ?? r.note, branchCodes: p.scope?.branchCodes, quota: pub?.quota ?? null, today: d0, effectiveFrom: eff });
      // NT-BH-096 (M3): không chuyển được sang 8 loại cũ thì không mở form nào (danh sách đã ẩn các chương trình này)
      if (!old) throw new Error(`Chương trình ${r.key} không thuộc 8 loại của form — không mở được ở màn`);
      return old;
    },
    onSuccess: (old) => setOldForm({ f: old, editing: true }),
  });
  // [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (K11): nhân bản — mở form Thêm chép nội dung khuyến mại đang chọn, mã để trống, áp từ hôm nay (đóng góp)
  const copy = useMutation({
    mutationFn: async (r: Row): Promise<OldForm> => {
      const p = await loadParams(r);
      const old = oldFromParams(r.contract, p.params!, { key: '', reason: `${r.note || r.key} (bản sao)`, branchCodes: p.scope?.branchCodes, today: d0, effectiveFrom: d0 });
      if (!old) throw new Error(`Chương trình ${r.key} không thuộc 8 loại của form — không nhân bản được ở màn`);
      return { ...old, key: '', validFrom: old.validFrom && old.validFrom < d0 ? d0 : old.validFrom };
    },
    onSuccess: (old) => setOldForm({ f: old, editing: false }),
  });
  // Back của trình duyệt (URL hết ?ct) → về danh sách; tải lại trang đang mở form → mở lại đúng chương trình.
  const reopened = useRef(false);
  useEffect(() => {
    if (!ct) { if (oldForm) setOldFormState(null); return; }
    if (oldForm || reopened.current || !reg.data || !cur.data || !byKey.data) return;
    reopened.current = true;
    if (ct === 'moi') { if (writable) void addNew(); else setCt(null); return; }
    const r = rows.find((x) => x.key === ct);
    if (r && writable) edit.mutate(r); else setCt(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy khi URL / dữ liệu đổi
  }, [ct, reg.data, cur.data, byKey.data]);
  const stop = useMutation({
    mutationFn: async ({ r, from }: { r: Row; from: string }) => {
      const p = await loadParams(r);
      return api.post('/api/v1/policies', {
        key: r.key, ruleContract: r.contract, params: stopParams(p.params!, from), effectiveFrom: from,
        ...(p.scope?.branchCodes?.length ? { scope: { branchCodes: p.scope.branchCodes } } : {}), reason: `${STOP_REASON} từ ${from}`,
      }).then(() => api.post(`${M}/promo/stopped`, { key: r.key, from }));
    },
    onSuccess: (_x, v) => { setStopOf(null); setMsg(`Đã ngừng ${v.r.key} từ ${v.from}.`); void refresh(); },
  });

  if (reg.isLoading || cur.isLoading || byKey.isLoading) return <Loading />;
  if (reg.error || cur.error) return <ErrorBox error={errorText(reg.error ?? cur.error)} />;
  const canAdd = writable || quotaWritable;
  if (oldForm) {
    return (
      <div>
        <PageHeader title="Chương trình khuyến mại" code="BH18" />
        <PolicyForm initial={oldForm.f} editing={oldForm.editing} {...(oldForm.draftId ? { draftId: oldForm.draftId } : {})} onClose={() => setOldForm(null)}
          onDone={(m) => { setOldForm(null); setMsg(m); setTab('nhap'); void refresh(); }} />
      </div>
    );
  }
  const a = loc.applied;
  const theoKy = locKyChiNhanh(rows, a);
  const dem = demTrangThai(theoKy);
  const rowsShown = locChuongTrinh(rows, { ...a, status: st });
  const toolbar = khaiBao ? <div className="catalog-toolbar canh-phai" style={{ border: '1px solid var(--line-soft, #e3e8ee)', borderRadius: 6 }}>
        {canAdd && <button type="button" className="btn btn-sm btn-primary" title={tab === 'han-muc' ? 'Thêm chương trình có hạn mức cửa hàng' : 'Thêm chương trình khuyến mại (loại chọn trong form, như plugin cũ)'}
          onClick={() => (tab === 'han-muc' ? setChooseKind(true) : void addNew())}>+ Thêm</button>}
        {tab === 'km' && writable && <button type="button" className="btn btn-sm" disabled={!pick || edit.isPending} title={pick ? '' : 'Chọn một khuyến mại ở bảng'} onClick={() => pick && edit.mutate(pick)}>Sửa</button>}
        {tab === 'km' && writable && <button type="button" className="btn btn-sm" disabled={!pick || copy.isPending} title={pick ? 'Thêm khuyến mại mới chép nội dung khuyến mại đang chọn (mã để trống)' : 'Chọn một khuyến mại ở bảng'} onClick={() => pick && copy.mutate(pick)}>Nhân bản</button>}
        {tab === 'km' && <button type="button" className="btn btn-sm" disabled={!pick} title={pick ? 'Tối đa SL quà / SL hàng được giảm (tổng + từng cửa hàng), ngân sách — áp ngay, không duyệt lại, có nhật ký' : 'Chọn một khuyến mại ở bảng'}
          onClick={() => pick && setLimitOf(pick.key)}>Hạn mức SL / ngân sách</button>}
        {tab === 'km' && writable && <button type="button" className="btn btn-sm" disabled={!pick || pick.status === 'stopped' || pick.status === 'ended'} title={!pick ? 'Chọn một khuyến mại ở bảng' : pick.status === 'stopped' || pick.status === 'ended' ? 'Khuyến mại đã ngừng / đã hết' : ''} onClick={() => setStopOf(pick)}>Ngừng</button>}
        <button type="button" className="btn btn-sm" title="Tính một giỏ hàng như máy bán — mọi chương trình đang chạy (cả có hạn mức), hoặc khuyến mại đang chọn; không ghi gì"
          onClick={() => setTrial(tab === 'km' && pick ? [pick.key] : [])}>Thử tính{tab === 'km' && pick ? ` ${pick.key}` : ' (mọi chương trình)'}</button>
        {tab === 'han-muc' && <span className="muted">Bấm một dòng để xem / sửa hạn mức.</span>}
        {msg && <span className="muted">{msg}</span>}
        {!canAdd && <span className="muted">Thêm / sửa cần quyền ghi cấu hình (khuyến mại) hoặc ghi danh mục (chương trình có hạn mức).</span>}
      </div> : null;
  const notes = (
    <>
      {!khaiBao && msg && <div className="muted">{msg}</div>}
      {edit.error && <ErrorBox error={errorText(edit.error)} />}
      {copy.error && <ErrorBox error={errorText(copy.error)} />}
    </>
  );
  return (
    <div>
      <PageHeader title="Chương trình khuyến mại" code="BH18" subtitle="Mọi ưu đãi bán hàng ở một chỗ — máy bán và phiếu bán áp tự động, Core tính chung. Khuyến mại theo 8 loại như plugin cũ và chương trình tặng hàng / giảm giá có hạn mức từng cửa hàng." />
      <div className="tabs" role="tablist" style={{ margin: '8px 0' }}>
        {xem.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`tab ${tab === t.key ? 'active' : ''}`} title={t.title} onClick={() => setTab(t.key)}>{t.label}</button>)}
      </div>
      {!xem.length && <div className="muted">Cần quyền đọc khuyến mại hoặc quyền báo cáo máy bán.</div>}
      {(tab === 'km' || tab === 'nhap') ? (
        // NT-BH-097 G5: khung hai cột như các thẻ báo cáo — cột trái: Kỳ (hiệu lực chạm kỳ), chi nhánh, Tìm kiếm + số tổng theo trạng thái; phải: nút + bảng
        <RangeLayout r={loc} id="pos-bh18-chuong-trinh" ghim side={tab === 'km' ? (
          <SideStats title="Chương trình" items={THU_TU_TRANG_THAI.map((k) => ({
            key: k, label: STATUS_LABEL[k].label, value: dem[k], active: st === k,
            tone: k === 'running' ? 'ok' : k === 'upcoming' ? 'info' : k === 'stopped' ? 'warn' : undefined,
            hint: `Số chương trình ${STATUS_LABEL[k].label.toLowerCase()} theo kỳ / chi nhánh đang lọc — bấm để chỉ xem nhóm này, bấm lại để bỏ lọc`,
            onClick: () => setSt(st === k ? '' : k),
          }))} />
        ) : undefined}>
          {toolbar}
          {notes}
          {tab === 'km' && (
            <DataGrid rows={rowsShown} columns={budgetOn ? [...cols, budgetCol] : cols} rowKey={(r) => r.key} storageKey="pos.khuyen-mai" onRowClick={setPick} onRowDoubleClick={(r) => writable && edit.mutate(r)}
              rowClassName={(r) => (r.key === pick?.key ? 'selected' : '')} emptyText={rows.length ? 'Không có khuyến mại theo bộ lọc — đổi kỳ / chi nhánh rồi bấm Tìm kiếm' : 'Chưa có khuyến mại — bấm Thêm'} exportName="khuyen-mai" exportTitle="Khuyến mại" />
          )}
          {tab === 'nhap' && <DraftsTab today={d0} loc={a} onMsg={setMsg} onEdit={(d) => {
            const old = oldFromParams(d.ruleContract, d.params, { key: d.key, reason: d.reason, branchCodes: d.branchCodes, quota: d.quota, today: d0, effectiveFrom: d.effectiveFrom });
            // NT-BH-096 (M3): chỉ PolicyForm; nháp không chuyển được đã ẩn khỏi thẻ — không mở form nào
            if (old) setOldForm({ f: old, editing: d.publishedVersion !== null, draftId: d.id });
            else setMsg(`Nháp ${d.key} không thuộc 8 loại của form — không mở được ở màn`);
          }} />}
        </RangeLayout>
      ) : (
        <>
          {toolbar}
          {notes}
        </>
      )}
      {tab === 'kiem-soat' && <KiemSoatTab today={d0} />}
      {tab === 'bao-cao-km' && <PromoReportTab today={d0} />}
      {tab === 'han-muc' && <HanMucCtkmList onOpen={setLimitOf} />}
      {tab === 'han-muc' && <HanMucList onOpen={(p) => setQuotaForm({ program: p, mode: p.mode })} />}
      {tab === 'bao-cao' && <HanMucReport today={d0} />}
      {tab === 'chi-phi-km' && <ChiPhiKmPage embedded />}
      {tab === 'quyet-toan-qua' && <QuyetToanQuaPage embedded />}

      {chooseKind && (
        <Modal title="Thêm chương trình có hạn mức — chọn loại" onClose={() => setChooseKind(false)}>
          <div style={{ display: 'grid', gap: 6, gridColumn: '1 / -1' }}>
            {(Object.keys(QUOTA_KINDS) as (keyof typeof QUOTA_KINDS)[]).map((m) => (
              <button key={m} type="button" className="btn" style={{ textAlign: 'left' }} disabled={!quotaWritable} title={quotaWritable ? '' : 'Cần quyền ghi danh mục (catalog:write)'}
                onClick={() => { setChooseKind(false); setTab('han-muc'); setQuotaForm({ program: null, mode: m }); }}>
                <b>{QUOTA_KINDS[m].label}</b><br /><span className="muted">{QUOTA_KINDS[m].hint}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {quotaForm && (
        <HanMucForm key={quotaForm.program?.id ?? `new-${quotaForm.mode}`} program={quotaForm.program} mode={quotaForm.mode} today={d0} writable={quotaWritable}
          onClose={() => setQuotaForm(null)} onDone={(code) => { setQuotaForm(null); setMsg(`Đã lưu chương trình ${code}.`); void refresh(); }} />
      )}
      {stopOf && <StopDialog row={stopOf} pending={stop.isPending} error={stop.error ? errorText(stop.error) : ''} onClose={() => setStopOf(null)} onStop={(from) => stop.mutate({ r: stopOf, from })} />}
      {trial && <TrialDialog keys={trial} onClose={() => setTrial(null)} />}
      {limitOf && (
        <Modal wide title={`Hạn mức số lượng / ngân sách — ${limitOf}`} onClose={() => setLimitOf(null)}>
          <div style={{ gridColumn: '1 / -1' }}><HanMucSoLuong policyKey={limitOf} onSaved={setMsg} /></div>
        </Modal>
      )}
    </div>
  );
}

function StopDialog({ row, pending, error, onClose, onStop }: { row: Row; pending: boolean; error: string; onClose: () => void; onStop: (from: string) => void }) {
  const [from, setFrom] = useState(today());
  return (
    <Modal title={`Ngừng khuyến mại ${row.key}`} onClose={onClose} footer={<div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary" disabled={pending || !from} onClick={() => onStop(from)}>Ngừng</button><button type="button" className="btn" onClick={onClose}>Đóng</button></div>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
      <Field label="Ngừng từ ngày" hint="Hôm nay = ngừng ngay: đơn từ ngày này không còn được giảm. Chứng từ đã bán giữ nguyên."><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
      {error && <ErrorBox error={error} />}
      </div>
    </Modal>
  );
}

type TrialLine = { sku: string; qty: string; price: string };
type EvalOut = {
  applied: { policyRef: { key: string; version: number }; explain: string }[]; skipped: { key: string; reason: string }[];
  discounts: { lineKey: string; sku: string; amount: number; policyRef: { key: string } }[]; gifts: { sku: string; qty: number; policyRef: { key: string } }[];
  capped?: { lineKey: string; key: string; before: number; after: number; capPct: number }[];
  /** NT-BH-049: chương trình quà lựa chọn chờ chọn quà. */
  pendingChoices?: { key: string; choose: number; options: { sku: string; qty: number }[]; problem?: string }[];
};

/** Thử tính trên giỏ hàng: gọi bộ tính của Core (như máy bán) với các khuyến mại đã phát hành; không ghi gì. */
function TrialDialog({ keys, onClose }: { keys: string[]; onClose: () => void }) {
  const api = useApi();
  const [date, setDate] = useState(today());
  const [branch, setBranch] = useState('');
  const [time, setTime] = useState('');
  const [coupon, setCoupon] = useState('');
  const [lines, setLines] = useState<TrialLine[]>([{ sku: '', qty: '1', price: '' }]);
  const [choice, setChoice] = useState<Record<string, string[]>>({});
  const [orderType, setOrderType] = useState<'retail' | 'wholesale' | 'so'>('retail');
  const [birthday, setBirthday] = useState('');
  const run = useMutation({
    mutationFn: () => api.post<EvalOut>('/api/v1/policies/evaluate', {
      docDate: date, ...(branch ? { branchCode: branch } : {}), ...(keys.length ? { policies: keys.map((key) => ({ key })) } : {}),
      ...(time ? { at: { time, weekday: ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1 } } : {}), ...(coupon.trim() ? { coupons: coupon.split(/[\s,]+/).filter(Boolean) } : {}),
      ...(Object.keys(choice).length ? { giftChoice: choice } : {}), orderType, ...(birthday ? { customer: { birthday } } : {}),
      lines: lines.filter((l) => l.sku.trim()).map((l, i) => ({ lineKey: `L${i + 1}`, sku: l.sku.trim(), qty: Number(l.qty) || 0, ...(l.price.trim() ? { price: Number(l.price.replace(/\./g, '')) } : {}) })),
    }),
  });
  const set = (i: number, p: Partial<TrialLine>) => setLines(lines.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const r = run.data;
  return (
    <Modal wide title={`Thử tính — ${keys.length ? keys.join(', ') : 'mọi khuyến mại đang hiệu lực'}`} onClose={onClose} footer={<div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary" disabled={run.isPending || !lines.some((l) => l.sku.trim())} onClick={() => run.mutate()}>Tính</button><button type="button" className="btn" onClick={onClose}>Đóng</button></div>}>
      <div style={{ display: 'grid', gap: 8, gridColumn: '1 / -1' }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Field label="Ngày bán"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Cửa hàng"><BranchPicker value={branch} onChange={setBranch} /></Field>
          <Field label="Giờ bán"><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
          <Field label="Mã giảm giá khách đọc"><input className="input" value={coupon} onChange={(e) => setCoupon(e.target.value)} /></Field>
          <Field label="Loại đơn"><select className="input" value={orderType} onChange={(e) => setOrderType(e.target.value as 'retail')}><option value="retail">Bán lẻ</option><option value="wholesale">Bán sỉ</option><option value="so">Đặt hàng</option></select></Field>
          <Field label="Ngày sinh khách"><input className="input" type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} /></Field>
        </div>
        <b>Giỏ hàng</b>
        {lines.map((l, i) => (
          <div key={i} className="row" style={{ gap: 6 }}>
            Mã <input className="input" style={{ width: 150 }} value={l.sku} onChange={(e) => set(i, { sku: e.target.value })} />
            SL <input className="input" style={{ width: 70 }} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} />
            Đơn giá <input className="input" style={{ width: 120 }} value={l.price} placeholder="gồm thuế" onChange={(e) => set(i, { price: e.target.value })} />
            {lines.length > 1 && <button type="button" className="btn btn-xs" onClick={() => setLines(lines.filter((_, j) => j !== i))}>×</button>}
          </div>
        ))}
        <div><button type="button" className="btn btn-xs" onClick={() => setLines([...lines, { sku: '', qty: '1', price: '' }])}>+ Thêm dòng</button></div>
        {run.error && <ErrorBox error={errorText(run.error)} />}
        {r && (
          <div style={{ display: 'grid', gap: 4 }}>
            <b>Áp được</b>
            {r.applied.length ? r.applied.map((a) => <div key={a.policyRef.key}>✔ {a.policyRef.key} (bản {a.policyRef.version}): {a.explain}</div>) : <div className="muted">Không khuyến mại nào áp.</div>}
            {r.discounts.map((d, i) => <div key={i} className="muted">— dòng {d.lineKey} {d.sku}: giảm {vnd(d.amount)} ({d.policyRef.key})</div>)}
            {r.gifts.map((g, i) => <div key={i} className="muted">— tặng {g.qty} {g.sku} ({g.policyRef.key})</div>)}
            {(r.capped ?? []).map((c, i) => <div key={i} className="muted">— dòng {c.lineKey}: {c.key} bị kẹp theo trần {c.capPct} % ({vnd(c.before)} → {vnd(c.after)})</div>)}
            {(r.pendingChoices ?? []).map((pc) => (
              <div key={pc.key} className="alert alert-warn" style={{ display: 'grid', gap: 4 }}>
                <span>{pc.key}: khách chọn {pc.choose} quà{pc.problem ? ` — ${pc.problem}` : ''}</span>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{pc.options.map((o) => (
                  <label key={o.sku}><input type="checkbox" checked={(choice[pc.key] ?? []).includes(o.sku)}
                    onChange={(e) => setChoice((c) => ({ ...c, [pc.key]: e.target.checked ? [...(c[pc.key] ?? []), o.sku] : (c[pc.key] ?? []).filter((x) => x !== o.sku) }))} /> {o.qty} {o.sku}</label>
                ))}</div>
                <span className="muted">Chọn xong bấm Tính lại.</span>
              </div>
            ))}
            {r.skipped.length > 0 && <><b>Không áp</b>{r.skipped.map((s, i) => <div key={i} className="muted">✘ {s.key}: {s.reason}</div>)}</>}
          </div>
        )}
      </div>
    </Modal>
  );
}
