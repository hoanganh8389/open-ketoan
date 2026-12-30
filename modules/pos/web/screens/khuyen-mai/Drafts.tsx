/**
 * Màn Chương trình khuyến mại (BH18), phiếu NT-BH-025: thẻ "Nháp / chờ duyệt" (gửi duyệt, duyệt → phát hành bằng quyền người duyệt,
 * từ chối kèm lý do, nhật ký), cảnh báo chương trình trùng, thẻ "Báo cáo khuyến mại" (chương trình × cửa hàng × kỳ, bấm xem đơn, Excel).
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: nháp / duyệt / báo cáo khuyến mại (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState, type ReactNode } from 'react';
import { useT, DataGrid, ErrorBox, Field, Loading, Modal, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useMutation, useNutBang, useQuery, useQueryClient, type BoLocDanhSach, type ChonDongThanh, type GridColumn, type NutBang } from '@ketoan/ui-kit';
// [2026-12-07 11:18 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G5: thẻ Nháp lọc theo chi nhánh + kỳ hiệu lực (bảng lọc của màn), Báo cáo khuyến mại khung hai cột; NT-BH-098 H7: cột ngày / ngày giờ khai kiểu, kỳ tiêu đề Excel dd/mm/yyyy (đóng góp)
import { Badge, GoiY, M, RangeLayout, SideInput, SideStats, ky, ngay, useRange } from '../../lib';
import { ChiTietCtkm, type BanPhatHanh } from './ChiTietCtkm';
import { oldFromParams, type OldForm } from './old-types';
import { paramsAt } from './model';
import { apChiNhanh, chamKy, chiNhanhDaChon, type KyLoc } from './loc-chuong-trinh';
import { DRAFT_STATUS_LABEL, KIND_BY_CONTRACT, KIND_INFO, LOG_LABEL, type DraftStatus, type Quota } from './model';
// [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M3, M4): bỏ draftToForm (form KmForm đã bỏ); nháp không chuyển được sang 8 loại cũ ẩn khỏi thẻ (đóng góp)
import { hienTrenBh18 } from './old-types';
import type { BranchGroup } from './han-muc';

// [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 11: kèm áp riêng / ưu tiên của chương trình kia + thời gian giao (API overlapsFor); bản cũ của API thiếu thì lùi về from / to (đóng góp)
export type Overlap = {
  key: string; source: 'published' | 'draft'; status: string; name: string; branches: string[]; from: string; to: string | null; skus: string[] | null;
  exclusive?: boolean; priority?: number; overlapFrom?: string; overlapTo?: string | null;
};
export type Draft = {
  id: string; key: string; ruleContract: string; params: Record<string, unknown>; branchCodes: string[]; effectiveFrom: string; reason: string;
  quota: Quota | null; status: DraftStatus; source: string; sourceRef: string | null; createdBy: string; createdByName: string; createdAt: string;
  updatedAt: string; approvedByName: string; rejectReason: string; publishedVersion: number | null;
};
type LogRow = { action: string; actorName: string; actor: string; note: string; at: string };

// [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 11: hộp cảnh báo trùng thành bảng gọn — bấm mã chương trình mở hộp thứ hai xem chi tiết (ChiTietCtkm), đóng thì về hộp cảnh báo (đóng góp)
const homNay = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
type RegPolicy = { policyKey: string; ruleContract: string; versions: (BanPhatHanh & { scope?: { branchCodes?: string[] } })[] };
type PolicyView = { policyKey: string; ruleContract: string; params: Record<string, unknown> | null; scope?: { branchCodes?: string[] } };
const dsNhap = (x: Draft[] | { items?: Draft[] }) => (Array.isArray(x) ? x : x.items ?? []);

/**
 * Nội dung chương trình trùng đọc thành form xem — cùng endpoint màn BH18 (KhuyenMaiPage.formOf): đã phát hành → sổ chính sách
 * (`/api/v1/policy-registry` + `/api/v1/policies?key=&at=paramsAt`) + tên / hạn mức của nháp đã phát hành; chờ duyệt → nội dung nháp.
 */
function XemCtkmTrung({ o, onClose }: { o: Overlap; onClose: () => void }) {
  const { t } = useT();
  const api = useApi();
  const d0 = homNay();
  const reg = useQuery({ queryKey: ['km', 'registry'], enabled: o.source === 'published', queryFn: () => api.get<{ items: RegPolicy[] }>('/api/v1/policy-registry') });
  const rp = reg.data?.items.find((p) => p.policyKey === o.key) ?? null;
  const form = useQuery({
    queryKey: ['km', 'xem-trung', o.source, o.key, rp?.versions.length ?? 0], retry: false, enabled: o.source === 'draft' || Boolean(rp),
    queryFn: async (): Promise<OldForm | null> => {
      if (o.source === 'draft') {
        const d = dsNhap(await api.get<Draft[] | { items?: Draft[] }>(`${M}/promo/drafts`, { q: o.key })).find((x) => x.key === o.key && x.status !== 'published');
        if (!d) throw new Error(t('pos:ov.not_found', { key: o.key }));
        return oldFromParams(d.ruleContract, d.params, { key: d.key, reason: d.reason, branchCodes: d.branchCodes, quota: d.quota, today: d0, effectiveFrom: d.effectiveFrom });
      }
      const last = rp!.versions[rp!.versions.length - 1]!;
      const p = (await api.get<{ items: PolicyView[] }>('/api/v1/policies', { domain: 'sale', key: o.key, at: paramsAt(last, d0) })).items.find((x) => x.policyKey === o.key);
      if (!p?.params) throw new Error(t('pos:ov.not_found', { key: o.key }));
      // nuot-loi: chưa có nháp đã phát hành (chuyển từ website) thì tên lấy theo dòng trùng, không hạn mức
      const pub = dsNhap(await api.get<Draft[] | { items?: Draft[] }>(`${M}/promo/drafts`, { status: 'published', q: o.key }).catch(() => [] as Draft[])).find((x) => x.key === o.key);
      return oldFromParams(rp!.ruleContract, p.params, { key: o.key, reason: pub?.reason ?? o.name, branchCodes: p.scope?.branchCodes, quota: pub?.quota ?? null, today: d0, effectiveFrom: d0 });
    },
  });
  const versions = rp?.versions ?? [];
  return (
    <Modal wide title={t('pos:ov.view_title', { key: o.key })} onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button>}>
      <div style={{ gridColumn: '1 / -1' }}>
        <ChiTietCtkm policyKey={o.key} form={form.data ?? null} loading={reg.isLoading || form.isLoading} error={reg.error ?? form.error ?? (o.source === 'published' && reg.data && !rp ? new Error(t('pos:ov.not_found', { key: o.key })) : null)}
          versions={versions} from={versions[0]?.effectiveFrom ?? o.from} today={d0} actions={null} onBack={onClose} />
      </div>
    </Modal>
  );
}

/** Ảnh hưởng khi cùng áp một đơn: một trong hai "áp riêng" → chỉ một chương trình được áp (theo ưu tiên); cả hai đồng thời → cộng dồn. */
export const anhHuongTrung = (o: Pick<Overlap, 'exclusive'>, me?: { exclusive?: boolean }) => (o.exclusive || me?.exclusive ? 'solo' : 'stack') as 'solo' | 'stack';

/** Danh sách chương trình trùng (chỉ cảnh báo) — bảng: mã (bấm xem), tên, trạng thái, mã hàng trùng, cửa hàng trùng, thời gian trùng, ảnh hưởng. */
export function OverlapList({ overlaps, me }: { overlaps: Overlap[]; /** Chương trình đang lưu / duyệt: áp riêng? */ me?: { exclusive?: boolean } }) {
  const { t } = useT();
  const [xem, setXem] = useState<Overlap | null>(null);
  if (!overlaps.length) return <span className="muted">{t('pos:ov.none')}</span>;
  const cols: GridColumn<Overlap>[] = [
    { key: 'key', header: t('pos:ov.c_key'), type: 'code', width: 130, value: (o) => o.key,
      render: (o) => <button type="button" className="btn btn-link btn-sm" title={t('pos:ov.c_key_tip')} onClick={() => setXem(o)}>{o.key}</button> },
    { key: 'name', header: t('pos:ov.c_name'), width: 200 },
    { key: 'status', header: t('pos:ov.c_status'), width: 95, value: (o) => (o.source === 'published' ? t('pos:ov.st_live') : t('pos:ov.st_pending')) },
    { key: 'skus', header: t('pos:ov.c_skus'), width: 180, value: (o) => (o.skus ? o.skus.join(', ') : t('pos:ov.whole_order')) },
    { key: 'branches', header: t('pos:ov.c_branches'), width: 130, value: (o) => (o.branches.length ? o.branches.join(', ') : t('pos:ov.all_shops')) },
    { key: 'time', header: t('pos:ov.c_time'), width: 170, value: (o) => {
      const from = o.overlapFrom ?? o.from, to = o.overlapTo !== undefined ? o.overlapTo : o.to;
      return `${from ? ngay(from) : '…'} – ${to ? ngay(to) : t('pos:ov.no_end')}`;
    } },
    { key: 'impact', header: t('pos:ov.c_impact'), width: 250, value: (o) => (anhHuongTrung(o, me) === 'solo'
      ? `${t('pos:ov.solo')}${o.priority ? ` (${t('pos:ov.priority', { n: o.priority })})` : ''}` : t('pos:ov.stack')) },
  ];
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <b>⚠ {t('pos:ov.head', { n: overlaps.length })}</b>
      <DataGrid gon rows={overlaps} columns={cols} rowKey={(o) => `${o.source}-${o.key}`} storageKey="pos.khuyen-mai.trung" maxHeight="50vh" exportName="khuyen-mai-trung" />
      {xem && <XemCtkmTrung o={xem} onClose={() => setXem(null)} />}
    </div>
  );
}

const quotaText = (q: Quota | null) => {
  if (!q) return '';
  const parts = [...(q.perBranch !== undefined ? [`${q.perBranch} / cửa hàng`] : []), ...Object.entries(q.branches ?? {}).map(([b, n]) => `${b}: ${n}`), ...(q.perCustomer !== undefined ? [`${q.perCustomer} / khách`] : [])];
  return parts.join(' · ');
};

const cols: GridColumn<Draft>[] = [
  { key: 'key', header: 'Mã', type: 'code', width: 140 },
  { key: 'kind', header: 'Loại', width: 200, value: (r) => (KIND_BY_CONTRACT[r.ruleContract] ? KIND_INFO[KIND_BY_CONTRACT[r.ruleContract]!].label : r.ruleContract) },
  { key: 'reason', header: 'Tên / ghi chú', width: 220 },
  { key: 'branchCodes', header: 'Cửa hàng', width: 130, value: (r) => r.branchCodes.join(', ') || 'Mọi cửa hàng' },
  { key: 'effectiveFrom', header: 'Áp từ', type: 'date', width: 100 },
  { key: 'quota', header: 'Hạn mức lượt', width: 140, value: (r) => quotaText(r.quota) },
  { key: 'status', header: 'Trạng thái', width: 150, value: (r) => DRAFT_STATUS_LABEL[r.status].label, render: (r) => <Badge map={DRAFT_STATUS_LABEL} value={r.status} /> },
  { key: 'createdByName', header: 'Người lập', width: 130, value: (r) => r.createdByName || r.createdBy },
  { key: 'source', header: 'Nguồn', width: 110, value: (r) => (r.source === 'migrate' ? 'Chuyển từ website' : 'Màn BH18') },
  { key: 'rejectReason', header: 'Lý do từ chối', width: 200 },
  { key: 'updatedAt', header: 'Sửa lúc', type: 'datetime', width: 130 },
];

/** Thẻ "Nháp / chờ duyệt". */
/** Nháp chạm kỳ + thuộc chi nhánh đang lọc: hiệu lực từ ngày áp đến Đến ngày trong nội dung (trống = không hạn). */
export const nhapTheoLoc = (d: Pick<Draft, 'effectiveFrom' | 'params' | 'branchCodes'>, loc: KyLoc & { branches?: string }): boolean => {
  const p = (d.params ?? {}) as { validFrom?: string; validTo?: string };
  return chamKy(p.validFrom || d.effectiveFrom, p.validTo, loc) && apChiNhanh(d.branchCodes, chiNhanhDaChon(loc.branches));
};

/**
 * Thanh danh sách của màn chứa (BH18): thẻ con nằm dưới thanh của màn nên không vẽ thanh thứ hai — màn đưa hàm dựng thanh của nó,
 * thẻ con nối Xuất Excel / Thiết lập cột (`bang`) và thanh "Đã chọn N" (`chon`) vào đó.
 */
// [2026-12-15 10:23 AM Võ Hoàng] PHASE-047 — S047-38: khuôn MH11 (§3g) — thẻ con dùng chung một ThanhDanhSach với màn BH18 (đóng góp)
export type ThanhCon = (x: { bang: NutBang; chon: ChonDongThanh; /** Ô lọc riêng của thẻ con — màn chứa gộp vào ngăn Bộ lọc của nó (`gopBoLoc`). */ boLoc?: BoLocDanhSach }) => ReactNode;

/** Gộp ngăn Bộ lọc của màn chứa với ô lọc riêng của thẻ con: một nút phễu, Lọc / Mặc định áp cho cả hai. */
export function gopBoLoc(a: BoLocDanhSach, b?: BoLocDanhSach): BoLocDanhSach {
  if (!b) return a;
  return {
    soLoc: a.soLoc + b.soLoc, children: <>{a.children}{b.children}</>,
    onMo: () => { a.onMo(); b.onMo(); }, onLoc: () => { a.onLoc(); b.onLoc(); }, onMacDinh: () => { a.onMacDinh(); b.onMacDinh(); },
  };
}

// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B3: thẻ Nháp / chờ duyệt gộp vào thẻ CTKM — trạng thái chọn ở cột trái của CTKM (fixedStatus), ẩn ô chọn trạng thái riêng (đóng góp)
// [2026-12-15 10:23 AM Võ Hoàng] PHASE-047 — S047-38: khuôn MH11 (§3g) — hàng nút riêng thành thanh "Đã chọn N" (Sửa nháp, Gửi duyệt, Duyệt, Từ chối, Nhật ký) trên cột ô tích
//   useChonDong; bảng nối Xuất Excel / Thiết lập cột của thanh; không có `thanh` của màn chứa thì tự vẽ ThanhDanhSach (Trạng thái trong ngăn Bộ lọc) (đóng góp)
export function DraftsTab({ today, onEdit, onMsg, loc, fixedStatus, thanh }: {
  today: string; onEdit: (d: Draft) => void; onMsg: (m: string) => void; loc?: KyLoc & { branches?: string };
  /** NT-BH-099: trạng thái do thẻ CTKM chọn (Nháp / Chờ duyệt / Bị từ chối) — có thì không hiện ô chọn trạng thái. */
  fixedStatus?: DraftStatus;
  /** Hàm dựng thanh danh sách của màn chứa (§3g) — không có thì thẻ tự vẽ thanh. */
  thanh?: ThanhCon;
}) {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const writable = can('settings:write');
  const approver = can('pos:promo-approve');
  const [ownStatus, setStatus] = useState<'' | DraftStatus>('');
  const status = fixedStatus ?? ownStatus;
  const [pick, setPick] = useState<Draft | null>(null);
  const [dialog, setDialog] = useState<'approve' | 'reject' | 'log' | null>(null);
  const list = useQuery({ queryKey: ['km', 'drafts', status], queryFn: () => api.get<Draft[]>(`${M}/promo/drafts`, status ? { status } : {}) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['km'] });
  const submit = useMutation({
    mutationFn: (d: Draft) => api.put(`${M}/promo/drafts/${d.id}`, {
      key: d.key, ruleContract: d.ruleContract, params: d.params, branchCodes: d.branchCodes, effectiveFrom: d.effectiveFrom,
      ...(d.reason ? { reason: d.reason } : {}), quota: d.quota, submit: true,
    }),
    onSuccess: (_x, d) => { onMsg(`Đã gửi duyệt ${d.key}.`); ch.boChon(); void refresh(); },
  });
  const rows = (list.data ?? []).filter((d) => hienTrenBh18(d.ruleContract, d.params, today) && (!loc || nhapTheoLoc(d, loc)));
  const ch = useChonDong(rows, (r) => r.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const nb = useNutBang();
  const bl = useBoLoc({ st: ownStatus }, (v) => { setStatus(v.st); ch.boChon(); }, { st: '' as '' | DraftStatus });
  const editable = mot && ['draft', 'pending', 'rejected'].includes(mot.status);
  const moHop = (k: 'approve' | 'reject' | 'log') => { if (mot) { setPick(mot); setDialog(k); } };
  const xong = (m: string) => { setDialog(null); setPick(null); ch.boChon(); onMsg(m); void refresh(); };
  const thaoTac = (
    <>
      {writable && <button type="button" className="btn btn-sm" disabled={!editable} onClick={() => mot && onEdit(mot)}>Sửa nháp</button>}
      {writable && <button type="button" className="btn btn-sm" disabled={!mot || !['draft', 'rejected'].includes(mot.status) || submit.isPending} onClick={() => mot && submit.mutate(mot)}>Gửi duyệt</button>}
      {approver && <button type="button" className="btn btn-sm btn-primary" disabled={!mot || !['draft', 'pending', 'approved', 'rejected'].includes(mot.status)} title="Duyệt và phát hành bản nháp đang chọn (người có quyền Duyệt khuyến mại, kể cả người lập)"
        onClick={() => moHop('approve')}>{mot?.status === 'approved' ? 'Phát hành lại' : 'Duyệt'}</button>}
      {approver && <button type="button" className="btn btn-sm" disabled={!mot || !['draft', 'pending', 'approved'].includes(mot.status)} onClick={() => moHop('reject')}>{t('ketoan:action.reject')}</button>}
      <button type="button" className="btn btn-sm" disabled={!mot} onClick={() => moHop('log')}>{t('ketoan:field.log')}</button>
      {!approver && <span className="muted" title='Duyệt cần quyền "Duyệt khuyến mại" (chủ đơn vị, kế toán trưởng)'>Không có quyền duyệt</span>}
    </>
  );
  const chon = { so: ch.so, boChon: ch.boChon, thaoTac };
  return (
    <div>
      {thanh ? thanh({ bang: nb, chon }) : (
        <ThanhDanhSach thayDauTrang={false} lamMoi={() => void refresh()} bang={nb} chon={chon}
          {...(!fixedStatus ? { boLoc: bl.boLoc(
            <select className="input" value={bl.nhap.st} onChange={(e) => bl.dat('st', e.target.value as '' | DraftStatus)}>
              <option value="">Chưa phát hành (nháp, chờ duyệt, từ chối)</option>
              {(Object.keys(DRAFT_STATUS_LABEL) as DraftStatus[]).map((s) => <option key={s} value={s}>{DRAFT_STATUS_LABEL[s].label}</option>)}
            </select>,
          ) } : {})} />
      )}
      {submit.error && <ErrorBox error={errorText(submit.error)} />}
      {list.isLoading ? <Loading /> : list.error ? <ErrorBox error={errorText(list.error)} /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(r) => r.id} storageKey="pos.khuyen-mai.nhap"
          onRowDoubleClick={(r) => writable && ['draft', 'pending', 'rejected'].includes(r.status) && onEdit(r)}
          emptyText="Không có bản nháp" exportName="khuyen-mai-nhap" exportTitle="Khuyến mại — nháp / chờ duyệt" />
      )}
      {pick && dialog === 'approve' && <ApproveDialog draft={pick} today={today} onClose={() => setDialog(null)} onDone={xong} />}
      {pick && dialog === 'reject' && <RejectDialog draft={pick} onClose={() => setDialog(null)} onDone={xong} />}
      {pick && dialog === 'log' && <LogDialog draft={pick} onClose={() => setDialog(null)} />}
    </div>
  );
}

/**
 * Duyệt + phát hành một bản nháp (dùng chung hộp Duyệt và nút "Duyệt (phát hành)" trong form chương trình): module ghi "đã duyệt" + hạn mức →
 * phát hành vào sổ chính sách (quyền người duyệt) → ghi bản đã phát hành. Trả số bản.
 */
// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049: tách hàm để form chương trình duyệt tại chỗ (đóng góp)
export async function approveAndPublish(api: ReturnType<typeof useApi>, draft: Draft, note?: string): Promise<number> {
  const d = draft.status === 'approved' ? draft : await api.post<Draft & { khau?: string }>(`${M}/promo/drafts/${draft.id}/approve`, note?.trim() ? { note: note.trim() } : {});
  // [2026-12-30 01:35 PM Nguyễn Văn Thủy] VONG-DOI — lần bấm chỉ làm xong một khâu (HT12 · Vòng đời chứng từ): chưa phát hành (đóng góp)
  if (d.status !== 'approved') throw new Error(`Đã duyệt khâu "${(d as { khau?: string }).khau ?? ''}" — chương trình còn chờ bước duyệt tiếp theo, chưa phát hành.`);
  const pub = await api.post<{ version: number }>('/api/v1/policies', {
    key: d.key, ruleContract: d.ruleContract, params: d.params, effectiveFrom: d.effectiveFrom,
    ...(d.branchCodes.length ? { scope: { branchCodes: d.branchCodes } } : {}), ...(d.reason ? { reason: d.reason } : {}),
  });
  await api.post(`${M}/promo/drafts/${draft.id}/published`, { version: pub.version });
  return pub.version;
}

/** Duyệt: hiện cảnh báo trùng → module ghi "đã duyệt" + hạn mức → màn phát hành vào sổ chính sách (quyền người duyệt) → ghi bản đã phát hành. */
function ApproveDialog({ draft, today, onClose, onDone }: { draft: Draft; today: string; onClose: () => void; onDone: (m: string) => void }) {
  const { t } = useT();
  const api = useApi();
  const [note, setNote] = useState('');
  const ov = useQuery({ queryKey: ['km', 'overlaps', draft.id], queryFn: () => api.get<Overlap[]>(`${M}/promo/drafts/${draft.id}/overlaps`) });
  const go = useMutation({
    mutationFn: () => approveAndPublish(api, draft, note),
    onSuccess: (v) => onDone(`Đã duyệt và phát hành ${draft.key} (bản ${v}) — máy bán áp từ ${draft.effectiveFrom}.`),
  });
  return (
    <Modal wide title={`${draft.status === 'approved' ? 'Phát hành lại' : 'Duyệt'} khuyến mại ${draft.key}`} onClose={onClose} footer={<div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary" disabled={go.isPending} onClick={() => go.mutate()}>{draft.status === 'approved' ? 'Phát hành' : 'Duyệt và phát hành'}</button>
      <button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button></div>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
        <div>{draft.reason || draft.key} · {KIND_BY_CONTRACT[draft.ruleContract] ? KIND_INFO[KIND_BY_CONTRACT[draft.ruleContract]!].label : draft.ruleContract} ·
          {' '}{draft.branchCodes.join(', ') || 'mọi cửa hàng'} · áp từ {draft.effectiveFrom}{draft.effectiveFrom < today ? ' (lùi ngày)' : ''}
          {draft.quota ? ` · hạn mức ${quotaText(draft.quota)}` : ''} · người lập {draft.createdByName || draft.createdBy}</div>
        {ov.isLoading ? <Loading /> : ov.error ? <ErrorBox error={errorText(ov.error)} /> : <OverlapList overlaps={ov.data ?? []} me={{ exclusive: draft.params.exclusive === true }} />}
        {draft.status !== 'approved' && <Field label="Ghi chú duyệt"><input className="input" style={{ width: 420 }} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
        {go.error && <ErrorBox error={errorText(go.error)} />}
      </div>
    </Modal>
  );
}

function RejectDialog({ draft, onClose, onDone }: { draft: Draft; onClose: () => void; onDone: (m: string) => void }) {
  const { t } = useT();
  const api = useApi();
  const [reason, setReason] = useState('');
  const go = useMutation({ mutationFn: () => api.post(`${M}/promo/drafts/${draft.id}/reject`, { reason: reason.trim() }), onSuccess: () => onDone(`Đã từ chối ${draft.key}.`) });
  return (
    <Modal title={`Từ chối khuyến mại ${draft.key}`} onClose={onClose} footer={<div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary" disabled={!reason.trim() || go.isPending} onClick={() => go.mutate()}>{t('ketoan:action.reject')}</button>
      <button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button></div>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
        <Field label={t('ketoan:field.reason_required')} hint="Người lập thấy lý do, sửa rồi gửi duyệt lại"><input className="input" style={{ width: 420 }} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        {go.error && <ErrorBox error={errorText(go.error)} />}
      </div>
    </Modal>
  );
}

function LogDialog({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['km', 'draft', draft.id], queryFn: () => api.get<Draft & { log: LogRow[] }>(`${M}/promo/drafts/${draft.id}`) });
  const logCols: GridColumn<LogRow>[] = [
    { key: 'at', header: 'Lúc', type: 'datetime', width: 130 },
    { key: 'action', header: 'Việc', width: 130, value: (r) => LOG_LABEL[r.action] ?? r.action },
    { key: 'actorName', header: 'Người làm', width: 160, value: (r) => r.actorName || r.actor },
    { key: 'note', header: 'Ghi chú', width: 280 },
  ];
  return (
    <Modal wide title={`Nhật ký ${draft.key}`} onClose={onClose}>
      <div style={{ gridColumn: '1 / -1' }}>
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
          <DataGrid rows={q.data?.log ?? []} columns={logCols} rowKey={(r) => `${r.at}-${r.action}`} storageKey="pos.khuyen-mai.nhat-ky" exportName={`nhat-ky-${draft.key}`} />
        )}
      </div>
    </Modal>
  );
}

// ── Báo cáo khuyến mại đã dùng ─────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: cột SL quà / SL hàng được giảm (ĐVT nhỏ nhất), hạn mức số lượng còn lại, chi nhánh; lọc chi nhánh (D9) (đóng góp)
type LimitCell = { total: number | null; shop: number | null; usedTotal: number; usedShop: number; remaining: number | null } | null;
type ReportRow = {
  key: string; name: string; branchCode: string; orders: number; released: number; discount: number; gifts: number; offlineOver: number; used: number; quota: number | null; left: number | null;
  unit?: string; giftBaseQty?: number; discountQty?: number; giftLimit?: LimitCell; discountQtyLimit?: LimitCell;
};
const limitCell = (c: LimitCell | undefined) => (c ? `${c.remaining === null ? '' : c.remaining.toLocaleString('vi-VN')}` : '');
const limitTitle = 'Còn lại = min(tổng chương trình còn, cửa hàng còn) — mọi kỳ; trống = không đặt hạn mức số lượng';
type UseRow = { source: string; refId: string; code: string; businessDate: string; discount: number; gifts: number; offlineOver: boolean; released: boolean; releaseReason: string };

const reportCols: GridColumn<ReportRow>[] = [
  { key: 'key', header: 'Mã chương trình', type: 'code', width: 140 },
  { key: 'name', header: 'Tên', width: 200 },
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 90 },
  { key: 'unit', header: 'Chi nhánh', type: 'code', width: 90, value: (r) => r.unit ?? '', title: 'Đơn vị cấp trên của cửa hàng theo cơ cấu tổ chức (DM16)' },
  { key: 'orders', header: 'Số đơn áp', type: 'number', sum: true, width: 90 },
  { key: 'discount', header: 'Tiền giảm', type: 'money', sum: true, width: 120 },
  { key: 'gifts', header: 'Số quà', type: 'qty', sum: true, width: 80 },
  { key: 'released', header: 'Đơn đã trả lượt', type: 'number', sum: true, width: 110 },
  { key: 'used', header: 'Lượt đang dùng', type: 'number', width: 100 },
  { key: 'quota', header: 'Hạn mức', type: 'number', width: 80 },
  { key: 'left', header: 'Còn', type: 'number', width: 70 },
  { key: 'giftBaseQty', header: 'SL quà (ĐVT nhỏ nhất)', type: 'qty', sum: true, width: 110, value: (r) => r.giftBaseQty ?? 0, title: 'Số quà theo chương trình quy ĐVT nhỏ nhất, đơn còn tính trong kỳ' },
  { key: 'giftLeft', header: 'Quà còn được tặng', type: 'qty', width: 110, value: (r) => limitCell(r.giftLimit), title: limitTitle },
  { key: 'discountQty', header: 'SL hàng được giảm', type: 'qty', sum: true, width: 110, value: (r) => r.discountQty ?? 0, title: 'Số lượng hàng được giảm theo chương trình quy ĐVT nhỏ nhất, đơn còn tính trong kỳ' },
  { key: 'dqLeft', header: 'Hàng giảm còn', type: 'qty', width: 100, value: (r) => limitCell(r.discountQtyLimit), title: limitTitle },
  { key: 'offlineOver', header: 'Vượt khi mất mạng', type: 'number', sum: true, width: 120, title: 'Đơn bán lúc mất mạng gửi bù khi đã hết lượt / hết hạn mức số lượng — vẫn nhận, đánh dấu' },
];
const useCols: GridColumn<UseRow>[] = [
  { key: 'code', header: 'Số phiếu', type: 'code', width: 130 },
  { key: 'source', header: 'Nguồn', width: 130, value: (r) => (r.source === 'pos' ? 'Máy bán' : 'Phiếu bán BH10') },
  { key: 'businessDate', header: 'Ngày bán', type: 'date', width: 100 },
  { key: 'discount', header: 'Tiền giảm', type: 'money', sum: true, width: 110 },
  { key: 'gifts', header: 'Số quà', type: 'qty', sum: true, width: 80 },
  { key: 'released', header: 'Trả lượt', width: 140, value: (r) => (r.released ? ({ return: 'Trả cả đơn', cancel: 'Huỷ đơn', unapprove: 'Bỏ duyệt' }[r.releaseReason] ?? 'Đã trả') : '') },
  { key: 'offlineOver', header: 'Ghi chú', width: 160, value: (r) => (r.offlineOver ? 'Vượt khi mất mạng' : '') },
];

export function PromoReportTab({ today }: { today: string }) {
  const { t } = useT();
  const api = useApi();
  // NT-BH-097 G5: khung báo cáo chung ghim trái (Kỳ, cửa hàng tích chọn, Mã chương trình, Chi nhánh) — Tìm kiếm mới tải; số tổng dưới nút
  const r = useRange({ from: `${today.slice(0, 8)}01`, to: today, key: '', unit: '' });
  const groups = useQuery({ queryKey: ['km', 'limit-groups'], queryFn: () => api.get<{ groups: BranchGroup[] }>(`${M}/promo/limits/log`, { only: 'groups' }), staleTime: 60_000 }).data?.groups ?? [];
  const f = r.applied;
  const [pick, setPick] = useState<ReportRow | null>(null);
  const q = useQuery({ queryKey: ['km', 'report', f], queryFn: () => api.get<ReportRow[]>(`${M}/promo/report`, Object.fromEntries(Object.entries(f).filter(([, v]) => v))) });
  const orders = useQuery({
    queryKey: ['km', 'report-orders', f, pick?.key, pick?.branchCode], enabled: Boolean(pick),
    queryFn: () => api.get<UseRow[]>(`${M}/promo/report/orders`, { key: pick!.key, branchCodes: pick!.branchCode, from: f.from, to: f.to }),
  });
  const rows = q.data ?? [];
  const sum = (k: 'orders' | 'discount' | 'gifts' | 'released') => (q.data ? rows.reduce((s, x) => s + (x[k] ?? 0), 0) : null);
  const search = { ...r, apply: () => { setPick(null); r.apply(); } };
  return (
    <RangeLayout r={search} id="pos-bao-cao-km" ghim
      more={(
        <>
          <SideInput label="Mã chương trình" value={r.draft.key ?? ''} onChange={(key) => r.setDraft({ ...r.draft, key })} />
          {groups.length > 0 && (
            <label className="rp-field" title="Mọi cửa hàng của chi nhánh (cơ cấu tổ chức DM16)">
              <span>{t('ketoan:org.branch')}</span>
              <select className="select input" value={r.draft.unit ?? ''} onChange={(e) => r.setDraft({ ...r.draft, unit: e.target.value })}>
                <option value="">{t('ketoan:choice.all')}</option>
                {groups.map((g) => <option key={g.code} value={g.code}>{g.code} — {g.name}</option>)}
              </select>
            </label>
          )}
        </>
      )}
      side={<SideStats title="Trong kỳ" items={[
        { key: 'orders', label: 'Số đơn áp', value: sum('orders'), tone: 'info', hint: 'Tổng số đơn áp khuyến mại trong kỳ (đơn còn tính lượt) — cộng cột Số đơn áp' },
        { key: 'discount', label: 'Tiền giảm', value: sum('discount'), hint: 'Tổng tiền giảm theo chương trình trong kỳ — cộng cột Tiền giảm' },
        { key: 'gifts', label: 'Số quà', value: sum('gifts'), hint: 'Tổng số quà theo chương trình trong kỳ — cộng cột Số quà' },
        { key: 'released', label: 'Đơn đã trả lượt', value: sum('released'), tone: 'warn', hint: 'Đơn trả cả đơn / huỷ / bỏ duyệt đã trả lại lượt — cộng cột Đơn đã trả lượt' },
      ]} />}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <DataGrid rows={rows} columns={reportCols} rowKey={(x) => `${x.key}|${x.branchCode}`} storageKey="pos.khuyen-mai.bao-cao" onRowClick={setPick}
          rowClassName={(x) => (pick && x.key === pick.key && x.branchCode === pick.branchCode ? 'selected' : '')} maxHeight="44vh"
          emptyText="Không có đơn áp khuyến mại trong kỳ" exportName="bao-cao-khuyen-mai" exportTitle={`Báo cáo khuyến mại đã dùng ${ky(f.from, f.to)}`} />
      )}
      <div className="card" style={{ marginTop: 8, padding: 8 }}>
        <b>Đơn đã áp · {pick ? `${pick.key} · ${pick.branchCode}` : 'bấm một dòng ở trên'}</b>
        {pick && (orders.isLoading ? <Loading /> : orders.error ? <ErrorBox error={errorText(orders.error)} /> : (
          <DataGrid rows={orders.data ?? []} columns={useCols} rowKey={(x) => `${x.source}-${x.refId}`} storageKey="pos.khuyen-mai.bao-cao.don" maxHeight="28vh"
            exportName={`khuyen-mai-${pick.key}-${pick.branchCode}`} exportTitle={`Đơn áp ${pick.key} ở ${pick.branchCode} ${ky(f.from, f.to)}`} />
        ))}
      </div>
      <GoiY text="Số đơn / tiền giảm / số quà tính các đơn còn tính lượt (không gồm đơn đã trả cả đơn, đã huỷ, phiếu đã bỏ duyệt). Lượt đang dùng / hạn mức / còn: mọi kỳ." />
    </RangeLayout>
  );
}
