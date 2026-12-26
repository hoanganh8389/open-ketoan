/**
 * BH18 — hộp "Tạo chương trình mới" theo mẫu plugin chính sách cũ (tgs_selling_policy, partials/policy-edit-modal.php): hai thẻ
 * "Thông tin chương trình" / "Khuyến mãi theo mặt hàng", bảng nhiều dòng cho MỌI loại (cả Mua X tặng Y), Thêm dòng, Import Excel (dán / tệp CSV),
 * Chọn cột, tên sản phẩm + đơn vị tự điền theo danh mục. Lưu = bản nháp ở module pos → người có quyền duyệt → phát hành.
 * 07/12 (NT-BH-096): form DUY NHẤT của chương trình khuyến mại ở BH18 (form KmForm đã bỏ) — thêm, sửa, nhân bản, sửa nháp đều mở ở đây.
 */
// [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M3): bỏ nhắc KmForm — PolicyForm là giao diện duy nhất (đóng góp)
// [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (S-CD-15…17): form chính sách như plugin cũ (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useEffect, useMemo, useState, type ReactNode } from 'react';
// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082: ô chọn cửa hàng + mục tuỳ chọn dùng chung từ ui-kit (đóng góp)
import { ChonCuaHang, FormPage, GioInput, ItemPicker, Modal, MucTuyChon, NgayInput, errorText, useApi, useCan, useMutation, useQuery, useT } from '@ketoan/ui-kit';
import { GoiY, KIEU_NUT_DUNG, M } from '../../lib';
import { OverlapList, approveAndPublish, type Draft, type Overlap } from './Drafts';
// [2026-12-04 03:41 PM Võ Hoàng] NGHIEM-THU — NT-BH-088 (D4, D7, D9): ô hạn mức số lượng quà / hàng được giảm + ngân sách (lưu riêng, áp ngay, nhật ký) và nút "Chọn cả chi nhánh"
// — cùng thành phần của KmForm / hộp Hạn mức SL (đóng góp)
import { ChonCaChiNhanh, HanMucSoLuong } from './HanMucForm';
import {
  OLD_TYPES, OLD_TYPE, PASTE_COLS, HSD_MODES, coTheDung, formDung, emptyCk, emptyFixed, emptyOld, emptyQty, emptyUnit, oldToParams, parsePaste, reasonOf,
  PASTE_COLS_BUNDLE, PASTE_COLS_POOL_COMBO, PASTE_COLS_POOL_TIERS, bundleRowsFromPaste, bundlesFromPaste, emptyBundle, parsePasteSo, so, tiersFromPaste,
  MSG_XUAT_VAT_KHONG_QUYEN, TIP_XUAT_VAT_CS, XUAT_VAT_PERMISSION, KHACH_FIELDS, KHACH_FIELD_LABEL,
  type CkRow, type ComboBundle, type FixedRow, type OldForm, type OldType, type PoolComboTier, type PoolTier, type QtyRow, type UnitRow,
} from './old-types';
import { num } from './model';

type Unit = { unit: string; ratio: number };
type Branch = { code: string; name: string; isActive?: boolean };
type ItemClass = { code: string; name: string; isActive: boolean };
const THU = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() + 7 * 3_600_000 - 86_400_000).toISOString().slice(0, 10);

/** Khung con có tiêu đề như "spe-subpanel" của màn cũ — dùng lớp chung card / card-body. */
const Panel = ({ title, children, style }: { title: string; children: ReactNode; style?: React.CSSProperties }) => (
  <section className="card card-body" style={{ display: 'grid', gap: 8, alignContent: 'start', margin: 0, ...style }}>
    <b>{title}</b>{children}
  </section>
);
const Check = ({ label, checked, onChange, disabled, title }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; title?: string }) => (
  <label className="checkbox" title={title} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', opacity: disabled ? 0.6 : 1 }}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /> {label}
  </label>
);
const Lbl = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <label style={{ display: 'grid', gap: 3 }} title={hint}><span className="muted" style={{ fontSize: 12.5 }}>{label}</span>{children}</label>
);

// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: bảng nhiều dòng của mục "Hàng & quà" khai ở NGOÀI PolicyForm — trước đây khai trong thân form nên
// mỗi lần gõ form vẽ lại thành một thành phần mới, ô đang gõ bị dựng lại và mất con trỏ sau 1 ký tự (đóng góp)
type Col<R> = { k: string; h: string; w?: number; opt?: boolean; cell: (r: R, i: number) => ReactNode };
// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143/NT-BH-144: BangDong dùng cho cả bảng mức (không có cột mã) — đếm theo `dem` / `nhanDem` (đóng góp)
const coMa = (r: object) => Boolean((r as { sku?: string }).sku?.trim());
function BangDong<R extends object>({ rows, cols, an, onAdd, onDel, addLabel, pasteTarget, pasteCols, onPaste, dem = coMa, nhanDem = 'mã' }: {
  rows: R[]; cols: Col<R>[]; /** Cột tuỳ chọn đang ẩn. */ an: string[]; onAdd: () => void; onDel: (i: number) => void; addLabel?: string;
  pasteTarget?: string; pasteCols: string; onPaste: (target: string) => void; dem?: (r: R) => boolean; nhanDem?: string;
}) {
  const { t } = useT();
  const vis = cols.filter((c) => !c.opt || !an.includes(c.k));
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ maxHeight: 420, overflow: 'auto', border: '1px solid var(--line, #dde3ea)', borderRadius: 6 }}>
        {/* vf-ngoai-le: lưới dòng nhập (thêm / xoá dòng, dán từ Excel) — chờ lưới sửa tại chỗ VFER-005 (open-silk #704) — [2026-12-14 06:10 PM Võ Hoàng] PHASE-047 S047-15 (đóng góp) */}
        <table className="grid full" style={{ margin: 0 }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}><tr><th style={{ width: 48 }} title="Số thứ tự">{t('ketoan:field.index')}</th>{vis.map((c) => <th key={c.k} style={{ width: c.w }} title={c.h}>{c.h}</th>)}<th style={{ width: 36 }} /></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td className="muted" style={{ textAlign: 'center' }}>{i + 1}</td>{vis.map((c) => <td key={c.k}>{c.cell(r, i)}</td>)}<td>{rows.length > 1 && <button type="button" className="btn btn-xs" title={t('ketoan:action.delete_line')} aria-label={t('ketoan:action.delete_line')} onClick={() => onDel(i)}>×</button>}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-sm" onClick={onAdd}>+ {addLabel ?? 'Thêm dòng'}</button>
        {pasteTarget && <button type="button" className="btn btn-sm" title={`Dán từ Excel hoặc mở tệp CSV: ${pasteCols}`} onClick={() => onPaste(pasteTarget)}>Import Excel</button>}
        <span className="muted" style={{ alignSelf: 'center' }}>{rows.filter(dem).length} {nhanDem}</span>
      </div>
    </div>
  );
}

/** NT-BH-133: rê chuột "ⓘ Lưu ý" ở khung Hạch toán — mặc định (không tích) đang hạch toán vào đâu. */
const TIP_HACH_TOAN_MAC_DINH = 'Mặc định (không tích): tiền giảm trừ thẳng vào doanh thu 511; giá vốn quà vào TK giá vốn hàng tặng ở ACC41 Quy tắc hạch toán.';

export function PolicyForm({ initial, editing, draftId, onClose, onDone }: { initial: OldForm; editing: boolean; draftId?: string; onClose: () => void; onDone: (msg: string, act?: 'draft' | 'submit' | 'approve') => void }) {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const [f, setF] = useState<OldForm>(initial);
  // [2026-12-15 01:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Mã Z (NT-BH-121) thống nhất thành ô Xuất VAT trên dòng quà / dòng mặt hàng — luôn hiện
  // (đặc tả BR-01); đổi ô cần quyền thue:vat-flag-clear (BR-06). Máy bán vẫn theo công tắc BH17 "Tách quà Z theo chương trình" cho quà (đóng góp)
  const quyenXuatVat = can(XUAT_VAT_PERMISSION);
  // [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-063: 4 bước ngang thay 2 thẻ; ngày bắt đầu áp lấy từ "Từ ngày" (bỏ ô ngày phát hành) (đóng góp)
  // [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082: bỏ trạng thái bước đang mở — 4 phần hiện liền như MH29, bấm bước ở menu thì cuộn tới (đóng góp)
  const [paste, setPaste] = useState<{ target: string; text: string } | null>(null);
  // [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B3: báo việc vừa làm (Ghi / Gửi duyệt / Duyệt) để thẻ CTKM mở đúng lọc trạng thái sau khi lưu (đóng góp)
  const [warn, setWarn] = useState<{ msg: string; act: 'draft' | 'submit' | 'approve'; overlaps: Overlap[] } | null>(null);
  const [hidden, setHidden] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('pos.km.cot-an') ?? '[]') as string[]; } catch { return []; } });
  const [colMenu, setColMenu] = useState(false);
  const set = (p: Partial<OldForm>) => setF((x) => ({ ...x, ...p }));
  // "Tất cả cửa hàng" là một trạng thái riêng: bỏ tích thì chưa cửa hàng nào được chọn (sửa lỗi ô cũ: chưa chọn hiện tích hết, bấm một ô lại bỏ ô đó).
  const [allBr, setAllBr] = useState(initial.branchCodes.length === 0);
  // NT-BH-099 B8 (6): `dung` = bản dừng (nút Dừng) — nội dung kết thúc hôm qua; ngày áp vẫn theo form đang sửa như ô tích cũ.
  const tinh = (dung: boolean) => {
    const o0 = oldToParams(dung ? formDung(f, yesterday()) : f);
    return !allBr && !f.branchCodes.length ? { ...o0, problems: [...o0.problems, 'Chọn ít nhất một cửa hàng áp dụng (hoặc tích Tất cả cửa hàng)'] } : o0;
  };
  const apTu = f.dateOn && f.validFrom && f.validFrom > f.effectiveFrom ? f.validFrom : f.effectiveFrom;
  const out = tinh(false);
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  const close = () => { if (!dirty || window.confirm('Còn thay đổi chưa lưu — bỏ thay đổi và đóng?')) onClose(); };

  // Danh mục: tên + cờ dưới 24 tháng, đơn vị quy đổi, cửa hàng, nhóm hàng, hạng thành viên.
  const allSkus = useMemo(() => [...new Set([...f.ckRows, ...f.fixedRows, ...f.buyRows, ...f.giftRows, ...f.moreCombos.flatMap((c) => [...c.buyRows, ...c.giftRows]), ...f.poolRows, ...f.lowRows, ...f.bundles.flatMap((b) => b.rows)].map((r) => r.sku.trim()).filter(Boolean))].sort(), [f]);
  const prods = useQuery({ queryKey: ['km', 'sp', allSkus.join(',')], enabled: allSkus.length > 0, staleTime: 60_000,
    queryFn: () => api.get<{ sku: string; name: string; unit?: string; isUnder24m?: boolean }[]>('/api/v1/products', { skus: allSkus.join(','), pageSize: 1000 }) });
  const units = useQuery({ queryKey: ['km', 'dvt', allSkus.join(',')], enabled: allSkus.length > 0, staleTime: 60_000,
    queryFn: () => api.get<Record<string, Unit[]>>('/api/v1/purchase/units', { skus: allSkus.join(',') }) });
  const branches = useQuery({ queryKey: ['km', 'branches'], queryFn: () => api.get<Branch[]>('/api/v1/branches'), staleTime: 300_000 });
  // [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-065: danh sách kênh bán (Kênh bán hàng) cho ô "Chọn kênh" (đóng góp)
  const channelList = useQuery({ queryKey: ['pos-kenh-ban'], staleTime: 300_000,
    queryFn: () => api.get<{ items: { code: string; name: string; kind: 'online' | 'offline'; active: boolean }[] }>(`${M}/channels`) });
  // NT-BH-133: hệ thống tài khoản cho ô Hạch toán thủ công (chỉ TK chi tiết, không TK ngoài bảng); không đọc được thì vẫn gõ số TK.
  const accounts = useQuery({ queryKey: ['km', 'accounts'], enabled: f.tkOn, retry: false, staleTime: 300_000,
    queryFn: () => api.get<{ code: string; name: string; isPosting: boolean; isActive?: boolean }[]>('/api/v1/accounts', {}) });
  const accList = (accounts.data ?? []).filter((a) => a.isPosting && a.isActive !== false && !a.code.startsWith('0'));
  const accName = (c: string) => accList.find((a) => a.code === c.trim())?.name;
  const groups = useQuery({ queryKey: ['km', 'item-classes', 'group'], queryFn: () => api.get<ItemClass[]>('/api/v1/item-classes/group'), staleTime: 300_000 });
  const tiers = useQuery({ queryKey: ['km', 'hang'], retry: false, staleTime: 300_000,
    queryFn: () => api.get<{ tiers?: { key: string; name: string }[]; content?: { tiers?: { key: string; name: string }[] } }>('/api/v1/m/loyalty/program') });
  const tierList = tiers.data?.tiers ?? tiers.data?.content?.tiers ?? [];
  const prodOf = (s: string) => (prods.data ?? []).find((p) => p.sku === s.trim());
  // NT-BH-144: dòng bộ dán từ Excel chỉ có tên ĐVT — tra tỉ lệ theo đơn vị quy đổi của mã (tên ĐVT gốc = 1); không tra được thì để trống, form báo lỗi.
  useEffect(() => {
    if (!units.data && !prods.data) return;
    const tra = (r: QtyRow): string | undefined => {
      const n = r.unitName.trim().toLowerCase();
      if (!n || r.unitRatio.trim()) return undefined;
      const u = (units.data?.[r.sku.trim()] ?? []).find((x) => x.unit.trim().toLowerCase() === n);
      if (u) return so(u.ratio);
      return prodOf(r.sku)?.unit?.trim().toLowerCase() === n ? '1' : undefined;
    };
    if (!f.bundles.some((b) => b.rows.some((r) => tra(r) !== undefined))) return;
    setF((x) => ({ ...x, bundles: x.bundles.map((b) => ({ ...b, rows: b.rows.map((r) => { const k = tra(r); return k === undefined ? r : { ...r, unitRatio: k }; }) })) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tra lại khi danh mục ĐVT / sản phẩm về hoặc danh sách bộ đổi
  }, [units.data, prods.data, f.bundles]);
  const under24 = (prods.data ?? []).filter((p) => p.isUnder24m);

  // [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049: chân form như phiếu BH10 / phiếu mua — Ghi · Gửi duyệt · Duyệt (phát hành) · Thoát; người có quyền
  // Duyệt khuyến mại duyệt ngay chương trình mình lập (bỏ luật hai người, Hoàng chốt 28/11) (đóng góp)
  const approver = can('pos:promo-approve');
  type Act = 'draft' | 'submit' | 'approve';
  const save = useMutation({
    mutationFn: async (x: Act | { act: Act; dung: true }) => {
      const act = typeof x === 'string' ? x : x.act;
      const o = typeof x === 'string' ? out : tinh(true);
      if (o.problems.length) throw new Error(o.problems.join('; '));
      const body = { key: f.key.trim(), ruleContract: o.contract, params: o.params, effectiveFrom: apTu, branchCodes: f.branchCodes,
        reason: reasonOf(f) || undefined, quota: o.quota, submit: act !== 'draft' };
      const r = draftId ? await api.put<{ draft: Draft; overlaps: Overlap[] }>(`${M}/promo/drafts/${draftId}`, body) : await api.post<{ draft: Draft; overlaps: Overlap[] }>(`${M}/promo/drafts`, body);
      const version = act === 'approve' ? await approveAndPublish(api, r.draft) : null;
      return { ...r, version };
    },
    onSuccess: (r, x) => {
      const act = typeof x === 'string' ? x : x.act;
      const msg = typeof x !== 'string' ? (act === 'approve' ? `Đã dừng ${f.key.trim()} (bản ${r.version}) — kết thúc ${yesterday()}.` : `Đã gửi duyệt bản dừng ${f.key.trim()} — dừng khi được duyệt.`)
        : act === 'approve' ? `Đã duyệt và phát hành ${f.key.trim()} (bản ${r.version}) — máy bán áp từ ${apTu}.`
        : `Đã lưu ${f.key.trim()}${act === 'submit' ? ', đã gửi duyệt' : ' (nháp)'} — máy bán áp sau khi được duyệt.`;
      if (r.overlaps.length) setWarn({ msg, act, overlaps: r.overlaps }); else onDone(msg, act);
    },
  });
  if (warn) {
    return (
      // [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 11: hộp rộng, bảng trùng gọn; bấm mã chương trình mở hộp chi tiết chồng lên, đóng thì về đây (đóng góp)
      <Modal wide title={`Đã lưu ${f.key.trim()} — có chương trình trùng`} onClose={() => onDone(warn.msg, warn.act)} footer={<button type="button" className="btn btn-primary" onClick={() => onDone(warn.msg, warn.act)}>Đã hiểu</button>}>
        <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}><span>{warn.msg}</span><OverlapList overlaps={warn.overlaps} me={{ exclusive: !f.allowStack }} /></div>
      </Modal>
    );
  }

  // ── ô dùng chung của bảng ──
  const inp = (v: string, on: (s: string) => void, o: { w?: number | string; ph?: string; right?: boolean; type?: 'date' | 'time'; title?: string } = {}) => {
    const O = o.type === 'date' ? NgayInput : o.type === 'time' ? GioInput : null; // ô ngày / giờ dd/mm/yyyy, 24 giờ (không theo ngôn ngữ trình duyệt)
    const style = { width: o.w ?? '100%', textAlign: o.right ? 'right' as const : undefined };
    return O ? <O className="input" style={style} value={v} placeholder={o.ph} title={o.title} onChange={(e) => on(e.target.value)} />
      : <input className="input" type="text" style={style} value={v} placeholder={o.ph} title={o.title} onChange={(e) => on(e.target.value)} />;
  };
  const unitSel = <R extends UnitRow>(r: R, on: (p: Partial<UnitRow>) => void) => {
    const us = units.data?.[r.sku.trim()] ?? [];
    const base = us.find((u) => u.ratio === 1)?.unit ?? prodOf(r.sku)?.unit ?? '';
    // Tỉ lệ ĐVT lẻ (2,5): giá trị ô chọn theo cách gõ của form (`so`), so khớp bằng `num` — không lệch giữa "2.5" và "2,5".
    const val = r.unitName && num(r.unitRatio || '1') !== 1 ? `${r.unitName}|${r.unitRatio}` : '';
    return (
      <select className="input" style={{ width: '100%' }} value={val} disabled={!r.sku.trim()} title="Đơn vị tính của dòng — số lượng quy về đơn vị nhỏ nhất"
        onChange={(e) => { const [n, k] = e.target.value.split('|'); on(e.target.value ? { unitName: n!, unitRatio: k! } : { unitName: '', unitRatio: '' }); }}>
        <option value="">{base || (r.sku.trim() ? 'Đơn vị nhỏ nhất' : 'Chưa cấu hình ĐVT')}</option>
        {us.filter((u) => u.ratio !== 1).map((u) => <option key={u.unit} value={`${u.unit}|${so(u.ratio)}`}>{u.unit} (= {so(u.ratio)})</option>)}
        {val && !us.some((u) => `${u.unit}|${so(u.ratio)}` === val) && <option value={val}>{r.unitName} (= {r.unitRatio})</option>}
      </select>
    );
  };
  const nameCell = (s: string) => <span className={prodOf(s) ? '' : 'muted'} style={{ fontSize: 12.5 }}>{s.trim() ? (prodOf(s)?.name ?? (prods.isLoading ? '…' : 'Không có trong danh mục')) : ''}</span>;
  const showCol = (k: string) => !hidden.includes(k);
  // nuot-loi: localStorage có thể bị trình duyệt chặn (chế độ riêng tư) — cột vẫn ẩn / hiện trong phiên, chỉ không nhớ lại
  const toggleCol = (k: string) => { const n = hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k]; setHidden(n); try { localStorage.setItem('pos.km.cot-an', JSON.stringify(n)); } catch { /* bỏ qua */ } };
  const delBtn = (onDel: () => void) => <button type="button" className="btn btn-xs" title={t('ketoan:action.delete_line')} aria-label={t('ketoan:action.delete_line')} onClick={onDel}>×</button>;
  const moPaste = (target: string) => setPaste({ target, text: '' });
  const upd = <K extends keyof OldForm>(k: K, i: number, p: object) => set({ [k]: (f[k] as unknown as object[]).map((x, j) => (j === i ? { ...x, ...p } : x)) } as Partial<OldForm>);
  const add = <K extends keyof OldForm>(k: K, mk: () => object) => set({ [k]: [...(f[k] as unknown as object[]), mk()] } as Partial<OldForm>);
  const del = <K extends keyof OldForm>(k: K, i: number) => set({ [k]: (f[k] as unknown as object[]).filter((_, j) => j !== i) } as Partial<OldForm>);
  // [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: ô Mã SKU = ô chọn mặt hàng chung (ItemPicker — gõ mã / tên, danh sách kết quả như phiếu bán, đơn đặt hàng) (đóng góp)
  const skuCol = <R extends UnitRow>(k: keyof OldForm, h = 'Mã SKU'): Col<R> => ({ k: 'sku', h, w: 220, cell: (r, i) => <ItemPicker value={r.sku} onChange={(v) => upd(k, i, { sku: v })} placeholder="Mã / tên hàng…" /> });
  const nameCol = <R extends UnitRow>(): Col<R> => ({ k: 'name', h: 'Tên sản phẩm', opt: true, cell: (r) => nameCell(r.sku) });
  const unitCol = <R extends UnitRow>(k: keyof OldForm): Col<R> => ({ k: 'unit', h: 'Đơn vị', w: 150, opt: true, cell: (r, i) => unitSel(r, (p) => upd(k, i, p)) });
  // [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064: cột "Lọc HSD" của dòng giá (như hsd_filter plugin cũ, thêm còn ≤ N ngày); loại "Theo lô hàng"
  // chỉ có ô số lô. Máy chủ tự chọn lô hạn gần trước, chỉ phần thuộc lô khớp được giảm; thu ngân không chọn lô (đóng góp)
  const hsdCol = <R extends CkRow | FixedRow>(k: 'ckRows' | 'fixedRows'): Col<R> => ({
    k: 'hsd', h: 'Lọc HSD / lô', w: 260, opt: true, cell: (r, i) => {
      const m = HSD_MODES.find((x) => x.v === r.hsdMode) ?? HSD_MODES[0]!;
      return (
        <div className="row" style={{ gap: 4 }}>
          <select className="input" style={{ width: r.hsdMode ? 140 : '100%' }} value={r.hsdMode} title="Chỉ giảm phần hàng xuất từ lô khớp (máy chủ tự chọn lô hạn gần trước)"
            onChange={(e) => upd(k, i, { hsdMode: e.target.value, ...(e.target.value ? {} : { hsdValue: '' }) })}>
            {HSD_MODES.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}
          </select>
          {r.hsdMode && inp(r.hsdValue, (v) => upd(k, i, { hsdValue: v }), { ph: m.ph })}
        </div>
      );
    },
  });
  const lotCol: Col<FixedRow> = { k: 'lot', h: 'Số lô', w: 200, cell: (r, i) => inp(r.hsdValue, (v) => upd('fixedRows', i, { hsdMode: 'lot', hsdValue: v }), { ph: 'số lô, cách dấu phẩy' }) };
  // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (F1): ô Lọc HSD / lô dùng chung cho hàng mua của Mua X tặng Y (mọi combo) và hàng tính tổng đơn của quà theo giá trị đơn (đóng góp)
  const hsdPick = (r: { hsdMode?: string; hsdValue?: string }, onPatch: (p: { hsdMode: string; hsdValue?: string }) => void, title: string) => {
    const mode = r.hsdMode ?? '';
    const m = HSD_MODES.find((x) => x.v === mode) ?? HSD_MODES[0]!;
    return (
      <div className="row" style={{ gap: 4 }}>
        <select className="input" style={{ width: mode ? 140 : '100%' }} value={mode} title={title}
          onChange={(e) => onPatch({ hsdMode: e.target.value, ...(e.target.value ? {} : { hsdValue: '' }) })}>
          {HSD_MODES.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}
        </select>
        {mode && inp(r.hsdValue ?? '', (v) => onPatch({ hsdMode: mode, hsdValue: v }), { ph: m.ph })}
      </div>
    );
  };
  const buyHsdTitle = 'Chỉ đếm phần hàng mua xuất từ lô khớp (máy chủ tự chọn lô hạn gần trước); quà không lọc lô';
  // NT-BH-124: ô Xuất VAT của dòng — tích (mặc định) = có hoá đơn; bỏ tích = không hoá đơn, đơn / phiếu bán áp chương trình kế thừa (sửa chương trình
  // không đổi đơn đã lưu). Không có quyền: bấm thì giữ nguyên ô và báo câu của đặc tả.
  const vatCol = <R extends { sku: string; xuatVat?: boolean }>(onV: (i: number, v: boolean) => void, gift = false): Col<R> => ({
    k: 'xuatVat', h: t('ketoan:vat.export'), w: 80,
    cell: (r, i) => (
      <label title={`${TIP_XUAT_VAT_CS}${gift ? ` ${t('ketoan:vat.gift_z_note')}` : ''}${quyenXuatVat ? '' : ` ${MSG_XUAT_VAT_KHONG_QUYEN}`}`} style={{ display: 'flex', justifyContent: 'center' }}>
        <input type="checkbox" aria-label={t(gift ? 'ketoan:vat.gift_row_aria' : 'ketoan:vat.item_row_aria', { code: r.sku || i + 1 })} checked={r.xuatVat !== false}
          onChange={(e) => { if (!quyenXuatVat) { e.preventDefault(); window.alert(MSG_XUAT_VAT_KHONG_QUYEN); return; } onV(i, e.target.checked); }} />
      </label>
    ),
  });
  const qtyRows = (k: 'buyRows' | 'giftRows', qtyLabel: string, addLabel: string) => (
    <BangDong<QtyRow> an={hidden} pasteCols={PASTE_COLS[f.type]} onPaste={moPaste} rows={f[k]} pasteTarget={k} addLabel={addLabel} onAdd={() => add(k, emptyQty)} onDel={(i) => del(k, i)}
      cols={[skuCol(k), nameCol(), { k: 'qty', h: qtyLabel, w: 100, cell: (r, i) => inp(r.qty, (v) => upd(k, i, { qty: v }), { right: true }) }, unitCol(k),
        ...(k === 'buyRows' && f.type === 'bxgy' ? [{ k: 'hsd', h: 'Lọc HSD / lô', w: 260, opt: true, cell: (r: QtyRow, i: number) => hsdPick(r, (pp) => upd(k, i, pp), buyHsdTitle) } as Col<QtyRow>] : []),
        vatCol<QtyRow>((i, v) => upd(k, i, { xuatVat: v }), k === 'giftRows')]} />
  );

  // NT-BH-143/144: dán bảng mức pool, cả chương trình Combo giá cố định (gom theo Mã bộ) hoặc hàng của một bộ (`bundle:<i>`).
  const pasteCols = (target: string) => target === 'giftRows' ? 'Mã SKU quà | Số lượng' : target === 'buyRows' ? 'Mã SKU | Số lượng'
    : target === 'poolTiers' ? PASTE_COLS_POOL_TIERS : target === 'poolComboTiers' ? PASTE_COLS_POOL_COMBO : target.startsWith('bundle:') ? PASTE_COLS_BUNDLE : PASTE_COLS[f.type];
  const pasteCount = (p: { target: string; text: string }) => p.target === 'bundles' ? bundlesFromPaste(p.text).length
    : p.target === 'poolTiers' || p.target === 'poolComboTiers' ? parsePasteSo(p.text).length : parsePaste(p.text).length;
  const applyPaste = () => {
    if (!paste) return;
    if (paste.target === 'bundles') {
      const keep = f.bundles.filter((b) => b.code.trim() && (b.name.trim() || b.rows.some((r) => r.sku.trim())));
      const moi = bundlesFromPaste(paste.text);
      // Mã bộ đã có thì thay bằng bộ dán (Import lại file đã sửa), mã mới thêm sau.
      const byCode = new Map(moi.map((b) => [b.code.toUpperCase(), b]));
      set({ bundles: [...keep.map((b) => byCode.get(b.code.toUpperCase()) ?? b), ...moi.filter((b) => !keep.some((k) => k.code.toUpperCase() === b.code.toUpperCase()))] });
      setPaste(null);
      return;
    }
    if (paste.target.startsWith('bundle:')) {
      const bi = Number(paste.target.slice(7));
      setB(bi, { rows: [...(f.bundles[bi]?.rows ?? []).filter((r) => r.sku.trim()), ...bundleRowsFromPaste(paste.text)] });
      setPaste(null);
      return;
    }
    if (paste.target === 'poolTiers' || paste.target === 'poolComboTiers') {
      const moi = tiersFromPaste(paste.text);
      if (paste.target === 'poolTiers') set({ poolTiers: [...f.poolTiers.filter((x) => x.minQty.trim()), ...moi.map((x) => ({ minQty: x.min, pct: x.pct, amount: x.amount }))] });
      else set({ poolComboTiers: [...f.poolComboTiers.filter((x) => x.minDistinct.trim() && (x.pct.trim() || (x.amount ?? '').trim())), ...moi.map((x) => ({ minDistinct: x.min, pct: x.pct, amount: x.amount }))] });
      setPaste(null);
      return;
    }
    const rows = parsePaste(paste.text);
    const t = paste.target as keyof OldForm;
    const mk = (c: string[]): object => {
      switch (t) {
        case 'ckRows': return { ...emptyCk(), sku: c[0] ?? '', fromQty: c[1] || '1', pct: c[2] ?? '', amount: c[3] ?? '', maxDiscount: c[4] ?? '' } satisfies CkRow;
        case 'fixedRows': return { ...emptyFixed(), sku: c[0] ?? '', fromQty: c[1] || '1', price: c[2] ?? '', ...(f.type === 'batch' && c[3] ? { hsdMode: 'lot' as const, hsdValue: c[3] } : {}) } satisfies FixedRow;
        case 'buyRows': case 'giftRows': return { ...emptyQty(), sku: c[0] ?? '', qty: c[1] || '1' } satisfies QtyRow;
        default: return { ...emptyUnit(), sku: c[0] ?? '' };
      }
    };
    const keep = (f[t] as unknown as UnitRow[]).filter((r) => r.sku.trim());
    set({ [t]: [...keep, ...rows.map(mk)] } as Partial<OldForm>);
    setPaste(null);
  };

  // NT-BH-144: sửa một bộ / một dòng của bộ; đổi thứ tự bộ (bộ xét từ trên xuống).
  function setB(bi: number, p: Partial<ComboBundle>) { set({ bundles: f.bundles.map((b, j) => (j === bi ? { ...b, ...p } : b)) }); }
  const setBR = (bi: number, i: number, p: Partial<QtyRow>) => setB(bi, { rows: f.bundles[bi]!.rows.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const moveB = (bi: number, d: -1 | 1) => { const xs = [...f.bundles]; const j = bi + d; if (j < 0 || j >= xs.length) return; [xs[bi], xs[j]] = [xs[j]!, xs[bi]!]; set({ bundles: xs }); };
  // NT-BH-143: câu gợi ý theo mức đang khai (mức đầu của mỗi bảng).
  const giamTxt = (t: { pct: string; amount?: string }) => (t.pct.trim() ? `giảm ${t.pct} %` : (t.amount ?? '').trim() ? `giảm ${t.amount} đ mỗi sản phẩm` : 'giảm …');
  const ct0 = f.poolComboTiers.find((x) => x.minDistinct.trim()), qt0 = f.poolTiers.find((x) => x.minQty.trim());
  const cauCombo = ct0 ? `mua đủ ${ct0.minDistinct} sản phẩm khác nhau trong pool → ${giamTxt(ct0)} trên toàn bộ SP trong pool${f.poolComboTiers.length > 1 ? ' (đủ mức cao hơn thì theo mức cao hơn)' : ''}` : 'mua đủ X sản phẩm khác nhau trong pool → giảm trên toàn bộ SP trong pool';
  const cauSl = qt0 ? `từng mã mua từ ${qt0.minQty} → ${giamTxt(qt0)}` : 'áp mức giảm theo số lượng từng SP';
  const wayCols = <R extends PoolTier | PoolComboTier>(k: 'poolTiers' | 'poolComboTiers'): Col<R>[] => [
    { k: 'pct', h: '% giảm', w: 110, cell: (r, i) => inp(r.pct, (v) => upd(k, i, { pct: v }), { right: true, title: 'Nhập % HOẶC số tiền mỗi sản phẩm' }) },
    { k: 'amt', h: 'Giảm đ mỗi SP', w: 140, cell: (r, i) => inp(r.amount ?? '', (v) => upd(k, i, { amount: v }), { right: true, ph: 'VNĐ / đơn vị nhỏ nhất', title: 'Tính trên đơn vị nhỏ nhất: 5.000 đ / hộp × thùng 24 hộp = 120.000 đ' }) },
  ];

  const typeInfo = OLD_TYPE[f.type];
  const branchList = (branches.data ?? []).filter((b) => b.isActive !== false);
  const allBranches = allBr;

  // [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082 (C1): 4 bước (tên giữ nguyên) thành 4 phần dọc nối liền như MH29 — dựng sẵn cả 4 khối, ô giữ nguyên (đóng góp)
  const b0 = (<>
          <div style={{ display: 'grid', gridTemplateColumns: '170px minmax(0, 420px)', gap: 8, alignItems: 'center' }}>
            <b>Loại chương trình <span className="mh-bad">*</span></b>
            <select className="input" value={f.type} disabled={editing} title={editing ? 'Không đổi loại khi sửa — lập chương trình mới' : typeInfo.hint}
              onChange={(e) => { const t = e.target.value as OldType; setF({ ...emptyOld(t, f.effectiveFrom), ...pickInfo(f), type: t }); }}>
              {OLD_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <span style={{ marginTop: -6 }}><GoiY nhan="Loại này" text={`${typeInfo.hint}.`} /></span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 12 }}>
            <Panel title={t('ketoan:field.general_info')}>
              <Lbl label="Mã chương trình *">{inp(f.key, (v) => set({ key: v }), { ph: 'VD: TGS_1126_01' })}</Lbl>
              <Lbl label="Tên chương trình *">{inp(f.name, (v) => set({ name: v }), { ph: 'VD: Mua 2 lon Dielac tặng 1 lon' })}</Lbl>
              <Lbl label={t('ketoan:field.description')}><textarea className="input" rows={3} value={f.description} placeholder="Mô tả ngắn về chương trình" onChange={(e) => set({ description: e.target.value })} /></Lbl>
              <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
                <Check label="Tích lũy thống kê cuối kỳ" checked={false} disabled onChange={() => {}} title="Chưa có ở kế toán — báo cáo khuyến mại (thẻ Báo cáo khuyến mại) đã cộng theo kỳ" />
                <Check label="Áp dụng đồng thời cùng các Chương trình khác" checked={f.allowStack} onChange={(v) => set({ allowStack: v })} title="Bỏ tích = áp riêng: dòng đã được chương trình này giảm thì chương trình sau không áp" />
              </div>
              <div style={{ borderTop: '1px solid var(--line, #e3e8ee)', paddingTop: 8, display: 'grid', gap: 6 }}>
                <Lbl label="Cách cộng quyền lợi quà" hint="Chưa có ở kế toán — mỗi chương trình tính riêng">
                  <select className="input" disabled value="legacy" style={{ maxWidth: 320 }}><option value="legacy">Theo chương trình riêng</option></select>
                </Lbl>
                <input className="input" disabled placeholder="Mã nhóm quà (VD: POOL_XYZ)" style={{ maxWidth: 320 }} title="Chưa có ở kế toán" />
                <GoiY nhan="Lưu ý" text="Gộp quyền lợi quà giữa các chương trình (mã nhóm quà) chưa có ở kế toán — mỗi chương trình tính riêng." />
              </div>
            </Panel>
          </div>
  </>);

  const b1 = (<>
          <div style={{ display: 'grid', gap: 12 }}>
            {/* [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082 (C2): ba mục tuỳ chọn LUÔN HIỆN ô, xám tới khi tích; bấm chỗ chưa mở → ô tích nháy đỏ.
                Giá trị đã nhập mà bỏ tích thì không gửi (oldToParams vẫn xét dateOn / timeOn / weekdaysOn như cũ) (đóng góp) */}
            <Panel title="Chọn thời gian khuyến mãi">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <MucTuyChon label="Chỉ áp dụng trong khoảng thời gian" checked={f.dateOn} onChange={(v) => set({ dateOn: v })} hint={`Không giới hạn ngày — áp từ ngày duyệt (${f.effectiveFrom}).`}>
                  <Lbl label={t('period.from')}>{inp(f.validFrom, (v) => set({ validFrom: v }), { type: 'date' })}</Lbl>
                  <Lbl label={t('period.to')}>{inp(f.validTo, (v) => set({ validTo: v }), { type: 'date' })}</Lbl>
                </MucTuyChon>
                <MucTuyChon label="Chỉ áp dụng trong khung giờ" checked={f.timeOn} onChange={(v) => set({ timeOn: v })} hint="Cả ngày.">
                  <Lbl label="Từ giờ">{inp(f.timeFrom, (v) => set({ timeFrom: v }), { type: 'time' })}</Lbl>
                  <Lbl label="Đến giờ">{inp(f.timeTo, (v) => set({ timeTo: v }), { type: 'time' })}</Lbl>
                  {f.timeOn && f.timeFrom && f.timeTo && f.timeTo < f.timeFrom && <span className="badge badge-info" style={{ justifySelf: 'start' }} title="Giờ kết thúc trước giờ bắt đầu = qua nửa đêm">qua đêm</span>}
                </MucTuyChon>
              </div>
              <MucTuyChon label="Chỉ áp dụng cho ngày trong tuần" checked={f.weekdaysOn} onChange={(v) => set({ weekdaysOn: v })} hint="Mọi ngày trong tuần.">
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {THU.map((t, i) => {
                    const on = f.weekdays.includes(i + 1);
                    return <button key={t} type="button" className={`btn btn-sm ${on ? 'btn-primary' : ''}`} disabled={!f.weekdaysOn} aria-pressed={on}
                      onClick={() => set({ weekdays: on ? f.weekdays.filter((d) => d !== i + 1) : [...f.weekdays, i + 1] })}>{t}</button>;
                  })}
                </div>
              </MucTuyChon>
            </Panel>
          </div>

          <Panel title="Chỉ áp dụng cho những đơn hàng thỏa mãn điều kiện">
            {f.channelMode === 'pick' && (
              <div className="row" role="group" aria-label="Chọn kênh bán" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
                <span className="muted">Kênh được áp:</span>
                {(channelList.data?.items ?? []).filter((c) => c.active || f.channels.includes(c.code)).map((c) => (
                  <Check key={c.code} label={`${c.name} (${c.kind === 'online' ? 'online' : 'offline'})`} checked={f.channels.includes(c.code)}
                    onChange={(v) => set({ channels: v ? [...f.channels, c.code] : f.channels.filter((x) => x !== c.code) })} />
                ))}
                {channelList.isLoading && <span className="muted">Đang tải kênh bán…</span>}
              </div>
            )}
            <div className="row" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              <b>{t('ketoan:field.applies_to')}</b>
              <Check label="Hóa đơn bán lẻ" checked={f.retail} onChange={(v) => set({ retail: v })} title="Máy bán POS, phiếu bán lẻ" />
              <Check label="Hóa đơn bán buôn" checked={f.wholesale} onChange={(v) => set({ wholesale: v })} />
              <Check label="Đơn đặt hàng (SO)" checked={f.so} onChange={(v) => set({ so: v })} />
              <b title="Loại kênh theo màn Kênh bán hàng (online / offline); đơn không xác định được kênh thì chương trình có điều kiện kênh không áp">{t('ketoan:trade.channel')}</b>
              <select className="input" style={{ width: 170 }} aria-label={t('ketoan:trade.channel')} value={f.channelMode}
                onChange={(e) => set({ channelMode: e.target.value as OldForm['channelMode'] })}>
                <option value="all">Tất cả kênh</option>
                <option value="offline">Chỉ offline (tại cửa hàng)</option>
                <option value="online">Chỉ online</option>
                <option value="pick">Chọn kênh…</option>
              </select>
              <span>{f.type === 'order_gift' ? 'Tổng giá trị đơn hàng ≥ (ngưỡng tặng quà)' : 'Tổng giá trị đơn hàng ≥'}</span>{inp(f.minOrderTotal, (v) => set({ minOrderTotal: v }), { w: 150, right: true })}
              <span title="Mỗi cửa hàng tối đa bao nhiêu đơn được áp; 0 = không giới hạn">Số lượng đơn hàng được áp dụng</span>{inp(f.maxUsage, (v) => set({ maxUsage: v }), { w: 110, right: true, title: 'Mỗi cửa hàng; 0 = không giới hạn' })}
            </div>
          </Panel>
  </>);

  const b2 = (<>
          <Panel title="Đối tượng được áp dụng khuyến mãi">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <div style={{ display: 'grid', gap: 4, alignContent: 'start' }}>
                <b style={{ fontSize: 13 }}>Chỉ áp dụng cho các hạng thẻ</b>
                {tierList.length ? tierList.map((t) => {
                  const lv = f.memberLevels.split(/[\s,;]+/).filter(Boolean);
                  return <Check key={t.key} label={t.name || t.key} checked={lv.includes(t.key)} onChange={(v) => set({ memberLevels: (v ? [...lv, t.key] : lv.filter((x) => x !== t.key)).join(', ') })} />;
                }) : inp(f.memberLevels, (v) => set({ memberLevels: v }), { ph: 'Mã hạng: VANG, BAC (trống = mọi khách)' })}
                <span className="muted" style={{ fontSize: 12 }}>Không chọn = mọi khách.</span>
              </div>
              <div style={{ display: 'grid', gap: 4, alignContent: 'start' }}>
                <b style={{ fontSize: 13 }}>Chỉ áp dụng cho các nhóm khách hàng</b>
                <Check label="Khách mua lẻ" checked={false} disabled onChange={() => {}} title="Chưa dùng" />
              </div>
              <div style={{ display: 'grid', gap: 4, alignContent: 'start' }}>
                <b style={{ fontSize: 13 }}>Chỉ áp dụng cho</b>
                {([['', 'Không giới hạn'], ['day', 'Khách hàng có sinh nhật trong ngày'], ['week', 'Khách hàng có sinh nhật trong tuần'], ['month', 'Khách hàng có sinh nhật trong tháng']] as const).map(([v, l]) => (
                  <label key={v} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><input type="radio" name="km-sinh-nhat" checked={f.birthday === v} onChange={() => set({ birthday: v })} /> {l}</label>
                ))}
              </div>
              <div style={{ display: 'grid', gap: 4, alignContent: 'start' }}>
                <b style={{ fontSize: 13 }}>Chỉ áp dụng cho các chi nhánh</b>
                {/* [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082 (C3 / C4): "Tất cả cửa hàng" tích hết các cửa hàng con, vẫn bỏ được từng cái (ChonCuaHang dùng chung);
                    gửi như cũ: Tất cả = branchCodes rỗng, không tích = đúng các cửa hàng đang tích (đóng góp) */}
                <ChonCuaHang name="km" branches={branchList} loading={branches.isLoading} value={{ all: allBranches, codes: f.branchCodes }} maxHeight={200}
                  onChange={(v) => { setAllBr(v.all); set({ branchCodes: v.codes }); }} />
                {/* NT-BH-088 (D9): tick mọi cửa hàng đang có của chi nhánh (cơ cấu DM16), lưu đúng danh sách cửa hàng */}
                <ChonCaChiNhanh value={allBranches ? [] : f.branchCodes} onChange={(codes) => { setAllBr(false); set({ branchCodes: codes }); }} />
              </div>
            </div>
          </Panel>

          {/* [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: bắt buộc đơn áp chương trình có đủ thông tin khách — máy bán chặn thanh toán, máy chủ kiểm lại (đóng góp) */}
          <Panel title="Thông tin khách hàng">
            <MucTuyChon label="Bắt buộc nhập thông tin khách hàng" checked={f.khachOn} onChange={(v) => set({ khachOn: v, ...(v && !f.khachFields.length ? { khachFields: ['phone'] } : {}) })}
              hint="Không bắt buộc — Khách lẻ vẫn được áp chương trình.">
              <div className="row" role="group" aria-label="Trường khách bắt buộc" style={{ gap: 14, flexWrap: 'wrap' }}>
                {KHACH_FIELDS.map((k) => (
                  <Check key={k} label={KHACH_FIELD_LABEL[k]} checked={f.khachFields.includes(k)} disabled={!f.khachOn}
                    onChange={(v) => set({ khachFields: v ? [...f.khachFields, k] : f.khachFields.filter((x) => x !== k) })} />
                ))}
              </div>
              <span className="muted" style={{ fontSize: 12 }}>Đơn máy bán được áp chương trình này mà khách thiếu trường đã chọn (hoặc là Khách lẻ) thì không thanh toán được tới khi chọn / bổ sung khách.</span>
            </MucTuyChon>
          </Panel>

          {/* [2026-12-18 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: hạch toán thủ công của chương trình — TK giảm giá / TK giá vốn quà; bỏ tích = theo Quy tắc hạch toán (đóng góp) */}
          <Panel title="Hạch toán">
            <MucTuyChon label="Hạch toán thủ công" checked={f.tkOn} onChange={(v) => set({ tkOn: v })}>
              <datalist id="km-tk">{accList.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</datalist>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                <Lbl label="TK giảm giá (Nợ)" hint="Phần giảm của chương trình ghi Nợ TK này, doanh thu ghi theo giá trước giảm — vd 5211, 6418">
                  <input className="input" list="km-tk" disabled={!f.tkOn} value={f.tkDiscount} placeholder="vd 5211" onChange={(e) => set({ tkDiscount: e.target.value })} />
                  <span className="muted" style={{ fontSize: 12 }}>{f.tkDiscount.trim() ? (accName(f.tkDiscount) ?? (accounts.isSuccess ? 'Không phải TK chi tiết đang dùng' : '')) : 'Trống = trừ thẳng vào doanh thu'}</span>
                </Lbl>
                <Lbl label="TK giá vốn quà (Nợ)" hint="Giá vốn quà của chương trình (phiếu giá vốn cuối tháng) ghi Nợ TK này / Có kho — vd 6418, 6421">
                  <input className="input" list="km-tk" disabled={!f.tkOn} value={f.tkGiftCogs} placeholder="vd 6418" onChange={(e) => set({ tkGiftCogs: e.target.value })} />
                  <span className="muted" style={{ fontSize: 12 }}>{f.tkGiftCogs.trim() ? (accName(f.tkGiftCogs) ?? (accounts.isSuccess ? 'Không phải TK chi tiết đang dùng' : '')) : 'Trống = TK giá vốn hàng tặng của Quy tắc hạch toán'}</span>
                </Lbl>
              </div>
            </MucTuyChon>
            <GoiY nhan="Lưu ý" text={TIP_HACH_TOAN_MAC_DINH} />
          </Panel>

          <details>
            <summary className="muted" style={{ cursor: 'pointer' }}>Thêm: ưu tiên, trần khuyến mại, tối đa mỗi khách</summary>
            <div className="row" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
              <span>Ưu tiên</span><input className="input" type="number" style={{ width: 90 }} value={f.priority} onChange={(e) => set({ priority: Math.round(Number(e.target.value) || 0) })} title="Số lớn tính trước" />
              {/* [2026-12-25 10:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 (chốt 25/12): một ô trần, trống = không giới hạn; bỏ ô "Miễn trần" (đóng góp) */}
              <span>Trần khuyến mại (%)</span>{inp(f.legalCapPct, (v) => set({ legalCapPct: v }), { w: 70, ph: 'trống' })}<span className="muted">để trống = không giới hạn</span>
              {f.type !== 'voucher' && <><span>Tối đa mỗi khách</span>{inp(f.perCustomer, (v) => set({ perCustomer: v }), { w: 90, ph: 'không giới hạn' })}<span>lần</span></>}
            </div>
          </details>

          {/* NT-BH-088 (D4, D7): tối đa SL quà / SL hàng được giảm (tổng + mỗi cửa hàng + riêng), ngân sách — lưu riêng bằng nút của khung, áp ngay */}
          <Panel title="Hạn mức số lượng / ngân sách (không bắt buộc)">
            <HanMucSoLuong policyKey={/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(f.key.trim()) ? f.key : ''} />
          </Panel>
  </>);

  const b3 = (<>
          {under24.length > 0 && (
            <div className="alert alert-warn">⚠ NĐ100/2014: không khuyến mại sản phẩm dinh dưỡng cho trẻ dưới 24 tháng — kiểm lại: {under24.map((x) => `${x.sku} ${x.name}`).join('; ')}</div>
          )}
          {(f.type === 'ck' || f.type === 'fixed' || f.type === 'batch' || f.type === 'bxgy' || f.type === 'order_gift') && (
            <Panel title="Phạm vi Nhóm hàng (HCL)">
              <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
                <Lbl label="Kiểu phạm vi">
                  <select className="input" style={{ width: 260 }} value={f.scopeMode} onChange={(e) => set({ scopeMode: e.target.value as OldForm['scopeMode'] })}>
                    <option value="all">Toàn bộ sản phẩm</option><option value="group">Theo Nhóm hàng (HCL)</option>
                  </select>
                </Lbl>
                {f.scopeMode === 'group' && (
                  <Lbl label={t('ketoan:item.group')}>
                    <select className="input" style={{ width: 300 }} value={f.groupCodes[0] ?? ''} onChange={(e) => set({ groupCodes: e.target.value ? [e.target.value] : [] })}>
                      <option value="">Chọn nhóm hàng…</option>
                      {(groups.data ?? []).filter((g) => g.isActive || f.groupCodes.includes(g.code)).map((g) => <option key={g.code} value={g.code}>{g.code} · {g.name}</option>)}
                    </select>
                  </Lbl>
                )}
              </div>
              <GoiY nhan="Lưu ý" text="Nhóm hàng đã chọn tự động bao gồm toàn bộ nhóm con." />
            </Panel>
          )}
          <Panel title="Cách tính chương trình">
            <div className="row" style={{ justifyContent: 'flex-end', position: 'relative', marginTop: -30 }}>
              <button type="button" className="btn btn-sm" onClick={() => setColMenu((x) => !x)} title="Ẩn / hiện cột phụ của bảng">Chọn cột</button>
              {colMenu && (
                <div className="card card-body" style={{ position: 'absolute', right: 0, top: 32, zIndex: 5, display: 'grid', gap: 4, minWidth: 180 }}>
                  {[['name', 'Tên sản phẩm'], ['unit', 'Đơn vị'], ['max', 'Tối đa (đ)'], ['hsd', 'Lọc HSD / lô']].map(([k, l]) => <Check key={k} label={l!} checked={showCol(k!)} onChange={() => toggleCol(k!)} />)}
                </div>
              )}
            </div>
            {f.type === 'ck' && (
              <BangDong<CkRow> an={hidden} pasteCols={PASTE_COLS[f.type]} onPaste={moPaste} rows={f.ckRows} pasteTarget="ckRows" onAdd={() => add('ckRows', emptyCk)} onDel={(i) => del('ckRows', i)} cols={[
                skuCol('ckRows'), nameCol(),
                { k: 'from', h: 'Từ SL', w: 90, cell: (r, i) => inp(r.fromQty, (v) => upd('ckRows', i, { fromQty: v }), { right: true }) },
                unitCol('ckRows'),
                { k: 'pct', h: 'Chiết khấu %', w: 110, cell: (r, i) => inp(r.pct, (v) => upd('ckRows', i, { pct: v }), { right: true }) },
                { k: 'amt', h: 'Chiết khấu đ', w: 120, cell: (r, i) => inp(r.amount, (v) => upd('ckRows', i, { amount: v }), { right: true, ph: 'VNĐ / đơn vị' }) },
                { k: 'max', h: 'Tối đa (đ)', w: 120, opt: true, cell: (r, i) => inp(r.maxDiscount, (v) => upd('ckRows', i, { maxDiscount: v }), { right: true, title: 'Trần tiền giảm của cả mã trên một đơn' }) },
                hsdCol<CkRow>('ckRows'),
                vatCol<CkRow>((i, v) => upd('ckRows', i, { xuatVat: v })),
              ]} />
            )}
            {(f.type === 'fixed' || f.type === 'batch') && (
              <BangDong<FixedRow> an={hidden} pasteCols={PASTE_COLS[f.type]} onPaste={moPaste} rows={f.fixedRows} pasteTarget="fixedRows" onAdd={() => add('fixedRows', f.type === 'batch' ? () => ({ ...emptyFixed(), hsdMode: 'lot' as const }) : emptyFixed)} onDel={(i) => del('fixedRows', i)} cols={[
                skuCol('fixedRows'), nameCol(), unitCol('fixedRows'),
                { k: 'from', h: 'Từ SL', w: 90, cell: (r, i) => inp(r.fromQty, (v) => upd('fixedRows', i, { fromQty: v }), { right: true }) },
                { k: 'price', h: 'Giá mới', w: 140, cell: (r, i) => inp(r.price, (v) => upd('fixedRows', i, { price: v }), { right: true, ph: 'VNĐ / đơn vị' }) },
                ...(f.type === 'batch' ? [lotCol] : [hsdCol<FixedRow>('fixedRows')]),
                vatCol<FixedRow>((i, v) => upd('fixedRows', i, { xuatVat: v })),
              ]} />
            )}
            {/* [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: câu nhắc lọc lô cho Mua X tặng Y / quà theo tổng đơn (đóng góp) */}
            {(f.type === 'bxgy' || f.type === 'order_gift') && (
              <GoiY nhan="Lưu ý" text={`Lọc HSD / lô: máy chủ tự chọn lô xuất theo hạn gần trước; chỉ hàng thuộc lô khớp được tính vào ${f.type === 'bxgy' ? 'điều kiện mua' : 'tổng đơn xét quà'}; quà không lọc lô. Máy bán mất mạng không áp chương trình có lọc lô.`} />
            )}
            {(f.type === 'ck' || f.type === 'fixed' || f.type === 'batch') && (
              <GoiY nhan="Lưu ý" text="Lọc HSD / lô: máy chủ tự chọn lô xuất theo hạn gần trước và chỉ giảm phần hàng thuộc lô khớp; phiếu bán ghi lô đó. Máy bán mất mạng không áp chương trình có lọc lô." />
            )}
            {f.type === 'bxgy' && (
              <div style={{ display: 'grid', gap: 10 }}>
                {/* [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-063: nhiều combo mua – tặng như plugin cũ; mỗi combo tính riêng (đóng góp) */}
                {f.moreCombos.length > 0 && <b style={{ fontSize: 14 }}>Combo 1</b>}
                <b style={{ fontSize: 13 }}>Hàng mua — mỗi dòng: mua đủ số lượng của mã đó thì được một lần quà (mua gấp đôi được gấp đôi)</b>
                {qtyRows('buyRows', 'SL mua', 'Thêm dòng mua')}
                <b style={{ fontSize: 13 }}>Quà tặng mỗi lần — một quà thì tặng luôn, nhiều quà thì khách chọn 1 ở máy bán</b>
                {qtyRows('giftRows', 'SL tặng', 'Thêm quà')}
                {f.moreCombos.map((c, ci) => {
                  const setC = (patch: Partial<typeof c>) => set({ moreCombos: f.moreCombos.map((x, j) => (j === ci ? { ...x, ...patch } : x)) });
                  const rowsOf = (k: 'buyRows' | 'giftRows', qtyLabel: string, addLabel: string) => (
                    <BangDong<QtyRow> an={hidden} pasteCols={PASTE_COLS[f.type]} onPaste={moPaste} rows={c[k]} addLabel={addLabel} onAdd={() => setC({ [k]: [...c[k], emptyQty()] })} onDel={(i) => setC({ [k]: c[k].filter((_, j) => j !== i) })}
                      cols={[
                        { k: 'sku', h: 'Mã SKU', w: 220, cell: (r, i) => <ItemPicker value={r.sku} onChange={(v) => setC({ [k]: c[k].map((x, j) => (j === i ? { ...x, sku: v } : x)) })} placeholder="Mã / tên hàng…" /> },
                        nameCol(),
                        { k: 'qty', h: qtyLabel, w: 100, cell: (r, i) => inp(r.qty, (v) => setC({ [k]: c[k].map((x, j) => (j === i ? { ...x, qty: v } : x)) }), { right: true }) },
                        { k: 'unit', h: 'Đơn vị', w: 150, opt: true, cell: (r, i) => unitSel(r, (pp) => setC({ [k]: c[k].map((x, j) => (j === i ? { ...x, ...pp } : x)) })) },
                        ...(k === 'buyRows' ? [{ k: 'hsd', h: 'Lọc HSD / lô', w: 260, opt: true, cell: (r: QtyRow, i: number) => hsdPick(r, (pp) => setC({ [k]: c[k].map((x, j) => (j === i ? { ...x, ...pp } : x)) }), buyHsdTitle) } as Col<QtyRow>] : []),
                        vatCol<QtyRow>((i, v) => setC({ [k]: c[k].map((x, j) => (j === i ? { ...x, xuatVat: v } : x)) }), k === 'giftRows'),
                      ]} />
                  );
                  return (
                    <div key={ci} style={{ display: 'grid', gap: 10, borderTop: '1px dashed var(--line, #dde3ea)', paddingTop: 10 }}>
                      <div className="row" style={{ alignItems: 'center', gap: 8 }}>
                        <b style={{ fontSize: 14, flex: 1 }}>Combo {ci + 2}</b>
                        <button type="button" className="btn btn-sm" onClick={() => set({ moreCombos: f.moreCombos.filter((_, j) => j !== ci) })}>Xoá combo</button>
                      </div>
                      <b style={{ fontSize: 13 }}>Hàng mua</b>
                      {rowsOf('buyRows', 'SL mua', 'Thêm dòng mua')}
                      <b style={{ fontSize: 13 }}>Quà tặng mỗi lần</b>
                      {rowsOf('giftRows', 'SL tặng', 'Thêm quà')}
                    </div>
                  );
                })}
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <button type="button" className="btn btn-sm" disabled={f.moreCombos.length >= 19} onClick={() => set({ moreCombos: [...f.moreCombos, { buyRows: [emptyQty()], giftRows: [emptyQty()] }] })}>+ Thêm combo mua – tặng</button>
                  <GoiY nhan="Lưu ý" text="Mỗi combo một bộ hàng mua và quà riêng; khách mua đủ combo nào được quà combo đó (cộng dồn)." />
                </div>
              </div>
            )}
            {f.type === 'order_gift' && (
              <div style={{ display: 'grid', gap: 8 }}>
                <div className="alert alert-info" style={{ margin: 0 }}>Quà được áp dụng khi đơn đạt mức <b>Tổng giá trị đơn hàng</b> ở bước Thời gian & điều kiện ({f.minOrderTotal || '0'} đ); đủ mấy lần ngưỡng tặng mấy lần.</div>
                {qtyRows('giftRows', 'Số lượng tặng', 'Thêm quà')}
                {/* NT-BH-067 (F1): chỉ tiền hàng thuộc lô khớp được cộng vào tổng đơn xét quà. */}
                <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <b style={{ fontSize: 13 }} title="Chỉ tiền phần hàng xuất từ lô khớp được cộng vào tổng đơn xét quà (máy chủ tự chọn lô hạn gần trước); quà không lọc lô">Lọc HSD / lô hàng tính tổng đơn</b>
                  <div style={{ width: 300 }}>{hsdPick(f.orderHsd, (pp) => set({ orderHsd: { hsdMode: pp.hsdMode as OldForm['orderHsd']['hsdMode'], hsdValue: pp.hsdValue ?? f.orderHsd.hsdValue } }), 'Mọi HSD = cộng mọi hàng trong phạm vi')}</div>
                </div>
              </div>
            )}
            {f.type === 'voucher' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                  <Lbl label="Mã giảm giá (khách đọc một mã)" hint="Nhiều mã cách nhau dấu phẩy">{inp(f.vcCodes, (v) => set({ vcCodes: v }), { ph: 'KM50K, TET26' })}</Lbl>
                  <Lbl label="Tối đa / KH (lần)">{inp(f.vcPerCustomer, (v) => set({ vcPerCustomer: v }), { right: true })}</Lbl>
                  <Lbl label="Loại giảm"><select className="input" value={f.vcType} onChange={(e) => set({ vcType: e.target.value as OldForm['vcType'] })}><option value="percent">%</option><option value="fixed">Cố định</option></select></Lbl>
                  <Lbl label={t('ketoan:field.value')}>{inp(f.vcValue, (v) => set({ vcValue: v }), { right: true })}</Lbl>
                  <Lbl label="Tối đa (đ)">{inp(f.vcMax, (v) => set({ vcMax: v }), { right: true, ph: 'không trần' })}</Lbl>
                  <Lbl label="Đơn tối thiểu">{inp(f.vcMinOrder, (v) => set({ vcMinOrder: v }), { right: true, ph: '0' })}</Lbl>
                </div>
                <GoiY nhan="Lưu ý" text="Mã chung cho mọi khách khai ở đây. Lô mã riêng từng khách / lô mã không gắn SĐT (tiền tố + số lượng) khai ở màn Voucher (BH21)." />
              </div>
            )}
            {f.type === 'pool' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <GoiY nhan="Cách tính" text={f.poolOnly === 'qty' ? `Chỉ theo số lượng: ${cauSl}; không xét combo.`
                  : f.poolOnly === 'combo' ? `Chỉ theo combo: ${cauCombo}; chưa đủ combo thì không giảm.`
                  : `Giảm giá theo combo: ${cauCombo}. Nếu chưa đủ combo, ${cauSl}.`} />
                <b style={{ fontSize: 13 }}>Pool sản phẩm</b>
                <BangDong<UnitRow> an={hidden} pasteCols={PASTE_COLS[f.type]} onPaste={moPaste} rows={f.poolRows} pasteTarget="poolRows" addLabel="Thêm SKU vào pool" onAdd={() => add('poolRows', emptyUnit)} onDel={(i) => del('poolRows', i)} cols={[skuCol('poolRows'), nameCol()]} />
                {/* [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: ô tích chỉ áp MỘT trong hai cách tính — mục không chọn xám, không gửi (đóng góp) */}
                <div className="row" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Check label="Chỉ áp một cách tính" checked={f.poolOnly !== ''} onChange={(v) => set({ poolOnly: v ? 'qty' : '' })}
                    title="Bỏ tích = như cũ: đủ combo thì giảm combo, chưa đủ thì giảm theo số lượng. Tích = chỉ chạy cách đã chọn" />
                  {(['qty', 'combo'] as const).map((v) => (
                    <label key={v} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', opacity: f.poolOnly ? 1 : 0.6 }}>
                      <input type="radio" name="km-pool-only" disabled={!f.poolOnly} checked={f.poolOnly === v} onChange={() => set({ poolOnly: v })} />
                      {v === 'qty' ? 'Theo số lượng (mua cùng SKU)' : 'Theo combo (mua khác nhau)'}
                    </label>
                  ))}
                </div>
                {/* [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: mỗi bảng nhiều mức, mỗi mức % HOẶC tiền mỗi sản phẩm (đơn vị nhỏ nhất) — BangDong + Import Excel (đóng góp) */}
                <div style={{ display: 'grid', gap: 10, ...(f.poolOnly === 'qty' ? { opacity: 0.5, pointerEvents: 'none' } : {}) }} aria-disabled={f.poolOnly === 'qty'}>
                <b style={{ fontSize: 13 }}>Quy tắc combo (mua khác nhau){f.poolOnly === 'qty' ? ' — không áp' : ''}</b>
                <BangDong<PoolComboTier> an={hidden} pasteCols={PASTE_COLS_POOL_COMBO} onPaste={moPaste} rows={f.poolComboTiers} pasteTarget="poolComboTiers" addLabel="Thêm mức combo" nhanDem="mức"
                  dem={(r) => Boolean(r.minDistinct.trim())} onAdd={() => add('poolComboTiers', () => ({ minDistinct: '', pct: '', amount: '' }))} onDel={(i) => del('poolComboTiers', i)} cols={[
                    { k: 'min', h: 'Từ số SP khác nhau', w: 150, cell: (r, i) => inp(r.minDistinct, (v) => upd('poolComboTiers', i, { minDistinct: v }), { right: true }) },
                    ...wayCols<PoolComboTier>('poolComboTiers')]} />
                </div>
                <div style={{ display: 'grid', gap: 10, ...(f.poolOnly === 'combo' ? { opacity: 0.5, pointerEvents: 'none' } : {}) }} aria-disabled={f.poolOnly === 'combo'}>
                <b style={{ fontSize: 13 }}>Mức giảm theo số lượng (mua cùng SKU){f.poolOnly === 'combo' ? ' — không áp' : ''}</b>
                <BangDong<PoolTier> an={hidden} pasteCols={PASTE_COLS_POOL_TIERS} onPaste={moPaste} rows={f.poolTiers} pasteTarget="poolTiers" addLabel="Thêm mức" nhanDem="mức"
                  dem={(r) => Boolean(r.minQty.trim())} onAdd={() => add('poolTiers', () => ({ minQty: '', pct: '', amount: '' }))} onDel={(i) => del('poolTiers', i)} cols={[
                    { k: 'min', h: 'Từ SL', w: 110, cell: (r, i) => inp(r.minQty, (v) => upd('poolTiers', i, { minQty: v }), { right: true, title: 'Hàng cân gõ số lẻ bằng dấu phẩy (vd 1,5); phải đủ đúng mức, không làm tròn' }) },
                    ...wayCols<PoolTier>('poolTiers')]} />
                </div>
                <GoiY nhan="Lưu ý" text="Mỗi mức nhập % giảm HOẶC số tiền giảm mỗi sản phẩm (tính trên đơn vị nhỏ nhất — bán theo thùng 24 hộp, mức 5.000 đ thì giảm 120.000 đ / thùng). Hàng cân phải đủ đúng số lượng tối thiểu." />
              </div>
            )}
            {f.type === 'combo_fixed' && (
              <div style={{ display: 'grid', gap: 10 }}>
                {/* [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-144: nhiều bộ trong một chương trình, mỗi bộ một giá; Import Excel cả chương trình hoặc từng bộ (đóng góp) */}
                <GoiY nhan="Cách tính" text="Giỏ có đủ hàng của bộ thì tính giá bộ; tiền chênh với giá lẻ chia vào từng dòng theo tỉ lệ tiền hàng (combo không phải mặt hàng). Bộ xét theo thứ tự từ trên xuống — hàng đã vào bộ trước không tính cho bộ sau." />
                <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm" title={`Dán từ Excel hoặc mở tệp CSV: ${PASTE_COLS.combo_fixed}`} onClick={() => moPaste('bundles')}>Import Excel cả chương trình</button>
                  <span className="muted">{f.bundles.filter((b) => b.code.trim()).length} bộ</span>
                </div>
                {f.bundles.map((b, bi) => (
                  <div key={bi} style={{ display: 'grid', gap: 8, borderTop: bi ? '1px dashed var(--line, #dde3ea)' : undefined, paddingTop: bi ? 10 : 0 }}>
                    <div className="row" style={{ gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
                      <b style={{ fontSize: 14, alignSelf: 'center' }}>Bộ {bi + 1}</b>
                      <Lbl label="Mã bộ *">{inp(b.code, (v) => setB(bi, { code: v }), { w: 120, ph: 'BO1' })}</Lbl>
                      <Lbl label="Tên bộ (in trên bill) *">{inp(b.name, (v) => setB(bi, { name: v }), { w: 260, ph: 'VD: Bí đỏ + thịt 500 g' })}</Lbl>
                      <Lbl label="Giá bộ (đ) *">{inp(b.price, (v) => setB(bi, { price: v }), { w: 130, right: true, title: 'Giá trọn bộ, đã gồm thuế' })}</Lbl>
                      <Lbl label="Tối đa bộ / đơn">{inp(b.maxTimes, (v) => setB(bi, { maxTimes: v }), { w: 110, right: true, ph: 'không giới hạn' })}</Lbl>
                      <span style={{ flex: 1 }} />
                      <button type="button" className="btn btn-sm" disabled={bi === 0} title="Đưa bộ lên trên (xét trước)" aria-label="Đưa bộ lên" onClick={() => moveB(bi, -1)}>↑</button>
                      <button type="button" className="btn btn-sm" disabled={bi === f.bundles.length - 1} title="Đưa bộ xuống dưới (xét sau)" aria-label="Đưa bộ xuống" onClick={() => moveB(bi, 1)}>↓</button>
                      {f.bundles.length > 1 && <button type="button" className="btn btn-sm" onClick={() => set({ bundles: f.bundles.filter((_, j) => j !== bi) })}>Xoá bộ</button>}
                    </div>
                    <BangDong<QtyRow> an={hidden} pasteCols={PASTE_COLS_BUNDLE} onPaste={moPaste} rows={b.rows} pasteTarget={`bundle:${bi}`} addLabel="Thêm mã vào bộ"
                      onAdd={() => setB(bi, { rows: [...b.rows, emptyQty()] })} onDel={(i) => setB(bi, { rows: b.rows.filter((_, j) => j !== i) })} cols={[
                        { k: 'sku', h: 'Mã SKU', w: 220, cell: (r, i) => <ItemPicker value={r.sku} onChange={(v) => setBR(bi, i, { sku: v })} placeholder="Mã / tên hàng…" /> },
                        nameCol(),
                        { k: 'qty', h: 'Số lượng', w: 100, cell: (r, i) => inp(r.qty, (v) => setBR(bi, i, { qty: v }), { right: true, title: 'Hàng cân gõ số lẻ bằng dấu phẩy (vd 0,5)' }) },
                        { k: 'unit', h: 'Đơn vị', w: 150, opt: true, cell: (r, i) => unitSel(r, (pp) => setBR(bi, i, pp)) },
                        vatCol<QtyRow>((i, v) => setBR(bi, i, { xuatVat: v })),
                      ]} />
                  </div>
                ))}
                <div><button type="button" className="btn btn-sm" disabled={f.bundles.length >= 50} onClick={() => set({ bundles: [...f.bundles, emptyBundle(f.bundles.length + 1)] })}>+ Thêm bộ</button></div>
              </div>
            )}
            {f.type === 'lowest' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="alert alert-info" style={{ margin: 0 }}>Mua đủ số lượng sản phẩm bất kỳ trong danh sách, quà được chọn là sản phẩm có giá bán thấp nhất.</div>
                <div className="row" style={{ gap: 12 }}>
                  <Lbl label="Số lượng cần mua">{inp(f.lowRequired, (v) => set({ lowRequired: v }), { w: 120, right: true })}</Lbl>
                  <Lbl label="Số lượng quà mỗi lượt">{inp(f.lowGift, (v) => set({ lowGift: v }), { w: 120, right: true })}</Lbl>
                </div>
                <b style={{ fontSize: 13 }}>Danh sách SKU đủ điều kiện</b>
                <BangDong<UnitRow> an={hidden} pasteCols={PASTE_COLS[f.type]} onPaste={moPaste} rows={f.lowRows} pasteTarget="lowRows" addLabel="Thêm SKU" onAdd={() => add('lowRows', emptyUnit)} onDel={(i) => del('lowRows', i)} cols={[skuCol('lowRows'), nameCol()]} />
              </div>
            )}
          </Panel>

        {paste && (
          <div className="card card-body" style={{ display: 'grid', gap: 6 }}>
            <b>Import Excel</b>
            <span className="muted" title="Chép các cột từ Excel rồi dán (hoặc mở tệp CSV) — mỗi dòng một mã, dòng tiêu đề tự bỏ; dòng dán thêm vào sau các dòng đã có">Cột: <b>{pasteCols(paste.target)}</b></span>
            <input type="file" accept=".csv,.txt,.tsv" onChange={(e) => { const file = e.target.files?.[0]; if (file) void file.text().then((t) => setPaste({ ...paste, text: t })); }} />
            <textarea className="input" rows={6} value={paste.text} onChange={(e) => setPaste({ ...paste, text: e.target.value })} placeholder={'A001\t1\t10\nA002\t2\t5'} />
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="btn btn-sm btn-primary" disabled={!pasteCount(paste)} onClick={applyPaste}>Thêm {pasteCount(paste)} {paste.target === 'bundles' ? 'bộ' : 'dòng'}</button>
              <button type="button" className="btn btn-sm" onClick={() => setPaste(null)}>{t('ketoan:action.remove')}</button>
            </div>
          </div>
        )}
  </>);

  // Phần còn ô sai / thiếu: dòng nhỏ dưới tên bước ở menu (như dấu ⚠ của thanh bước cũ).
  const phan = (id: string, ten: string, warn: boolean, noiDung: ReactNode) => ({ id, ten, noiDung: <div style={{ display: 'grid', gap: 12 }}>{noiDung}</div>, ...(warn ? { moTa: '⚠ Còn ô chưa đúng', ghiChu: 'Còn ô chưa đúng' } : {}) });
  return (
    // [2026-11-29 04:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-066: form trong trang (FormPage dùng chung — như MH29), bỏ hộp thoại; nút ở đầu trang, câu báo dưới đầu trang (đóng góp)
    // [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082 (C1): cột trái các bước, cột phải các phần nối liền (khung MH29 qua FormPage sections) (đóng góp)
    <FormPage title={<span>{editing ? 'Sửa chương trình' : 'Tạo chương trình mới'}{f.key.trim() ? ` ${f.key.trim()}` : ''} <span className="badge badge-info">{typeInfo.label}</span></span>} onBack={close}
      actions={<><button type="button" className="btn" disabled={out.problems.length > 0 || save.isPending} title={out.problems.join('; ') || 'Ghi bản nháp — chưa áp ở máy bán'} onClick={() => save.mutate('draft')}>{t('ketoan:action.save')}</button>
        <button type="button" className="btn" disabled={out.problems.length > 0 || save.isPending} title={out.problems.join('; ') || 'Ghi và gửi người có quyền Duyệt khuyến mại'} onClick={() => save.mutate('submit')}>Gửi duyệt</button>
        {approver && <button type="button" className="btn btn-primary" disabled={out.problems.length > 0 || save.isPending} title={out.problems.join('; ') || 'Ghi, duyệt và phát hành ngay — máy bán áp từ ngày áp dụng'}
          onClick={() => save.mutate('approve')}>Duyệt (phát hành)</button>}
        {/* NT-BH-099 B8 (6): Dừng thay ô tích "Hủy/dừng chương trình" — kết thúc hôm qua; người duyệt dừng ngay, người khác gửi duyệt bản dừng */}
        {coTheDung(initial, editing, today()) && <button type="button" className="btn btn-danger" style={KIEU_NUT_DUNG} disabled={save.isPending} title={approver ? 'Dừng chương trình: kết thúc hôm qua, phát hành ngay' : 'Dừng chương trình: gửi duyệt bản kết thúc hôm qua'}
          onClick={() => { if (window.confirm(`Dừng chương trình ${f.key.trim()}? Chương trình kết thúc ${yesterday()}${approver ? ' — máy bán thôi áp ngay' : ' sau khi được duyệt'}.`)) save.mutate({ act: approver ? 'approve' : 'submit', dung: true }); }}>Dừng</button>}
        <button type="button" className="btn" onClick={close}>{t('modal.exit')}</button></>}
      note={<span className="muted" style={{ fontSize: 12.5 }}>{save.error ? <span className="mh-bad">{errorText(save.error)}</span> : out.problems.length ? `Chưa lưu được: ${out.problems.slice(0, 3).join(' · ')}${out.problems.length > 3 ? ` (+${out.problems.length - 3})` : ''}` : (approver ? 'Ghi = nháp · Gửi duyệt = chờ người duyệt · Duyệt = phát hành ngay.' : 'Ghi = nháp · Gửi duyệt = chờ người có quyền Duyệt khuyến mại.')}</span>}
      sectionTitle="Các bước" sections={[{ ten: 'Khai báo chương trình', khaiBao: true, phan: [
        phan('thong-tin', 'Thông tin chung', out.problems.some((x) => /Mã chương trình|tên chương trình/i.test(x)), b0),
        phan('thoi-gian', 'Thời gian & điều kiện', out.problems.some((x) => /ngày|giờ|Tổng giá trị|đơn hàng được áp|kênh/i.test(x)), b1), // NT-BH-065: ô Kênh bán ở bước 2
        phan('doi-tuong', 'Đối tượng áp dụng', out.problems.some((x) => /cửa hàng|mỗi khách|hạng|thông tin khách|Hạch toán|TK /i.test(x)), b2),
        phan('hang-qua', 'Hàng & quà', out.problems.some((x) => /SKU|mã|quà|Pool|giá|chiết khấu|Hàng mua|Combo|Bộ|Mức/i.test(x)), b3),
      ] }]} />
  );
}

/** Đổi loại giữ lại phần "Thông tin chương trình" đã nhập. */
function pickInfo(f: OldForm): Partial<OldForm> {
  const { key, name, description, allowStack, dateOn, validFrom, validTo, timeOn, timeFrom, timeTo, weekdaysOn, weekdays, retail, wholesale, so, minOrderTotal, maxUsage,
    memberLevels, birthday, branchCodes, effectiveFrom, priority, legalCapPct, perCustomer, channelMode, channels, khachOn, khachFields, tkOn, tkDiscount, tkGiftCogs } = f;
  return { key, name, description, allowStack, dateOn, validFrom, validTo, timeOn, timeFrom, timeTo, weekdaysOn, weekdays, retail, wholesale, so, minOrderTotal, maxUsage,
    memberLevels, birthday, branchCodes, effectiveFrom, priority, legalCapPct, perCustomer, channelMode, channels, khachOn, khachFields, tkOn, tkDiscount, tkGiftCogs };
}
