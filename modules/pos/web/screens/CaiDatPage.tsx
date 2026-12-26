/**
 * BH17 Cài đặt bán hàng — một màn cho bán lẻ (NT-BH-008 §7, NT-BH-014; chữ chốt nghiep-vu/20):
 *   ① Máy bán tại quầy: hạn trả, bắt buộc mở ca, ca theo chi nhánh / máy, ngưỡng chênh lệch két (khoá bizcity.pos.*);
 *      NT-BH-070: công tắc trả / đổi hàng khác shop + danh sách shop không nhận.
 *   ② Ghi sổ chứng từ bán: sale / sale_return ghi ngay hay chờ duyệt — GET / PUT /api/v1/settings/posting-modes của Core
 *      (PUT thay cả bảng → gộp với chế độ hiện có của loại chứng từ khác rồi mới gửi).
 *   ③ Chênh lệch két: bật lập phiếu kế toán khi chốt ca lệch; hai lý do loại journal CHỈ XEM (đọc GET /api/v1/posting/scheme) —
 *      cặp Nợ / Có khai ở Quy tắc hạch toán ACC41 (NT-BH-042). Module không ghi lý do, không giữ số tài khoản nào.
 *   ④ Tài khoản hạch toán bán hàng: loại nhóm "Bán hàng" của ACC41 (chỉ đọc), nút Sửa ở ACC41.
 *   ⑤ Giao hàng đơn đặt hàng (NT-BH-032): kho KHG, mã phí ship, COD theo hãng — khoá của module phieu-ban (GiaoHangCaiDat).
 *   ⑥ Ngưỡng cảnh báo cửa hàng (NT-BH-076): chung + riêng từng cửa hàng, TK chi phí — màn BH26 (CanhBaoCaiDat).
 * Khoá của module ghi qua đường chung PUT /api/v1/settings/values/:key (quyền settings:write; có phiên bản, ai đổi, lúc nào).
 */
// [2026-11-13 08:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-014: BH17 gom 4 khối cài đặt bán hàng (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-024 Q3: chọn kho KTL nhận hàng trả lỗi / hết hạn của từng cửa hàng (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027 số bill dạng shop (số kế thừa), NT-BH-028 kho quà KKM của từng cửa hàng (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030 Q3: hạn trả riêng từng cửa hàng; quá hạn → yêu cầu trả quá hạn duyệt ở BH14 (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027 (18/11 anh chốt): bỏ mục "Số bill theo dạng shop" — dạng shop mặc định, website tự báo số cuối (đóng góp)
// [2026-11-25 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-042: khối ③ bỏ ô Nợ / Có + gọi ghi lý do; dòng chỉ đọc + nút "Khai ở Quy tắc hạch toán" (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useT, DataGrid, ErrorBox, Field, Loading, PageHeader, errorText, useApi, useCan, useMutation, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M } from '../lib';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: khối ⑤ Giao hàng đơn đặt hàng (đóng góp)
import { GiaoHangCaiDat } from './GiaoHangCaiDat';
// [2026-11-30 03:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: khối ⑥ ngưỡng cảnh báo cửa hàng (đóng góp)
import { CanhBaoCaiDat } from './CanhBaoCaiDat';
import { BillCaiDat } from './BillCaiDat';
// [2026-12-16 12:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-126: khối Kết nối bot dưới công tắc Đơn online (đóng góp)
import { KetNoiBot } from './KetNoiBot';

type Values = {
  returnDays: number; requireOpenShift: boolean; shiftScope: 'branch' | 'device'; cashDiffAlert: number;
  cashDiffJournal: boolean; cashShortReason: string; cashOverReason: string;
  /** NT-BH-024: "<mã cửa hàng>=<mã kho KTL>" (khoá bizcity.pos.return_bad_warehouses). */
  returnBadWarehouses: string[];
  /** NT-BH-028: "<mã cửa hàng>=<mã kho KKM>" (khoá bizcity.pos.gift_warehouses). */
  giftWarehouses: string[];
  /** NT-BH-030 Q3: "<mã cửa hàng>=<số ngày>" hạn trả riêng (khoá bizcity.pos.return_days_by_shop). */
  returnDaysByShop: string[];
  /** NT-BH-070: cho trả / đổi hàng khác shop cùng MST (khoá bizcity.pos.return_cross_shop, mặc định bật). */
  returnCrossShop: boolean;
  /** NT-BH-070: mã cửa hàng không nhận trả / đổi hàng shop khác (khoá bizcity.pos.return_cross_shop_off_shops). */
  returnCrossShopOffShops: string[];
  /** NT-BH-106: tính năng máy bán (mặc định tắt) — sửa thông tin khách, xem tồn cửa hàng cùng chi nhánh / vùng. */
  featureCustomerEdit: boolean;
  featureStockOthers: boolean;
  featureManualPromoAll: boolean;
  featureSellOnCredit: boolean;
  // [2026-12-11 05:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-109 / 110 / 111: khoá công tắc khối ⑦ còn thiếu trong kiểu (lỗi kiểu có sẵn với featureOnlineOrders) (đóng góp)
  featureOnlineOrders: boolean; featureInvoiceHold: boolean; featureShipCollect: boolean;
  featureDecimalQty: boolean; // NT-DM-033
  // [2026-12-16 12:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-127 (chốt 16/12): bỏ công tắc "Tách quà Z theo chương trình" (NT-BH-121) — ô Xuất VAT ở BH18 quyết định ở mọi kênh (đóng góp)
  // [2026-12-11 02:11 PM Võ Hoàng] NGHIEM-THU — NT-BH-115 / NT-BH-116: số % thời hạn còn lại để đẩy bán (bizcity.pos.expiry_push_pct) + số ngày dự trữ khi điều chuyển (bizcity.pos.transfer_reserve_days) (đóng góp)
  expiryPushPct: number; transferReserveDays: number;
  /** TACHZ: bill Z nhận gì (bizcity.pos.bill_z_mode) — chỉ quà 0đ / cả dòng có tiền. */
  billZMode: 'gift_only' | 'any';
  // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — thời điểm ghi sổ máy bán + cửa hàng ghi ngay (đóng góp)
  postingMode: 'chot-ngay' | 'ngay'; postingNowShops: string[];
};
// [2026-12-08 09:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-106 T3: khối ⑦ Tính năng máy bán — mỗi công tắc ghi tên tính năng, mặc định tắt (đóng góp)
const FEATURES: { key: 'featureCustomerEdit' | 'featureStockOthers' | 'featureManualPromoAll' | 'featureSellOnCredit' | 'featureOnlineOrders' | 'featureInvoiceHold' | 'featureShipCollect' | 'featureDecimalQty'; label: string; on: string; off: string }[] = [
  { key: 'featureCustomerEdit', label: 'Sửa thông tin khách tại máy bán', on: 'Bật: thu ngân sửa được tên, email, địa chỉ, MST của khách (không đổi số điện thoại)', off: 'Tắt: máy bán chỉ xem và thêm khách mới' },
  { key: 'featureStockOthers', label: 'Xem tồn cửa hàng cùng chi nhánh / vùng', on: 'Bật: máy bán xem tồn các cửa hàng cùng cấp cha (chỉ số lượng)', off: 'Tắt: máy bán chỉ thấy tồn cửa hàng mình' },
  // [2026-12-09 Võ Hoàng] chốt 09/12 mục 8 (đóng góp)
  { key: 'featureManualPromoAll', label: 'Mọi nhân viên máy bán được tặng quà / giảm ngoài CTKM', on: 'Bật: mọi nhân viên máy bán tặng quà tay và giảm giá trên dòng được, vẫn bắt lý do và lên báo cáo kiểm soát (BH18 thẻ Kiểm soát)', off: 'Tắt: chỉ người có tên trong danh sách ở BH18 thẻ Kiểm soát' },
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: bán ghi nợ tại máy bán (đóng góp)
  { key: 'featureSellOnCredit', label: 'Bán ghi nợ tại máy bán', on: 'Bật: khách trả một phần, nợ phần còn lại (bắt tên + SĐT người nợ; công nợ 131 theo khách; thu nợ tại quầy hoặc ở kế toán; chốt ca tách Ghi nợ / Thu nợ)', off: 'Tắt: máy bán thu đủ tiền như cũ' },
  // [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: đơn online (đóng góp)
  { key: 'featureOnlineOrders', label: 'Đơn online (bot / lập tay) chờ ở máy bán', on: 'Bật: máy bán có tab Đơn online; bot chốt đơn bằng khoá API phạm vi pos:online; Xác nhận → Giao đi → Hoàn tất (lúc này mới ghi sổ) hoặc Huỷ (khách huỷ / khách bom / shop huỷ)', off: 'Tắt: không nhận đơn online, máy bán ẩn tab Đơn online' },
  // [2026-12-11 11:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-110 / NT-BH-111: hoá đơn chờ kế toán phát hành + tiền ship thu hộ (đóng góp)
  { key: 'featureInvoiceHold', label: 'Hoá đơn POS chờ kế toán phát hành', on: 'Bật: máy bán không phát hành hoá đơn; đơn vào màn BH27 Hoá đơn chờ phát hành, kế toán sửa (sổ sửa theo) rồi phát hành trong ngày bán', off: 'Tắt: máy bán phát hành hoá đơn ngay tại quầy' },
  { key: 'featureShipCollect', label: 'Tiền ship thu hộ', on: 'Bật: ô Tiền ship ở chân màn bán (khách trả ship) — tiền giữ hộ bên ship (Có 33888), không doanh thu, không lên hoá đơn; shop trả ship thì để 0', off: 'Tắt: đơn không nhận tiền ship thu hộ' },
  // [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: bán số lượng lẻ theo ĐVT (đóng góp)
  { key: 'featureDecimalQty', label: 'Bán số lượng lẻ (hàng cân, đong, đo)', on: "Bật: đơn vị tính có tích 'Cho bán số lẻ' ở DM15 được gõ tới 3 chữ số lẻ (0,001); ĐVT không tích vẫn chỉ số nguyên", off: 'Tắt: chỉ số nguyên' },
];
type Wh = { code: string; name: string; branchCode: string; branchName: string; isActive: boolean; isDefault?: boolean; typeCode: string };
/** So giá trị cài đặt (mảng so theo nội dung). */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const toMap = (list: readonly string[]) => Object.fromEntries(list.map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
const fromMap = (m: Record<string, string>) => Object.entries(m).filter(([, w]) => w).sort(([a], [b]) => a.localeCompare(b)).map(([b, w]) => `${b}=${w}`);
type Resp = { values: Values; keys: Record<keyof Values, string> };
type Mode = 'auto' | 'approve';
// [2026-11-15 Nguyễn Văn Thủy] tài khoản bán hàng đọc từ Quy tắc hạch toán (ACC41) — bỏ Tài khoản ngầm định theo loại (đóng góp)
type SchemeLine = { side: 'debit' | 'credit'; role: string; source: string; key?: string; when?: string };
/** Lý do phiếu kế toán trên ACC41 (NT-BH-042): cặp Nợ / Có đang lưu, trạng thái từng bên. */
type SchemeReason = { code: string; name: string; exists: boolean; isActive: boolean; debitAccount: string | null; debitStatus: string; creditAccount: string | null; creditStatus: string };
type Scheme = {
  businesses: { code: string; name: string; groups: { name: string; lines: SchemeLine[] }[] }[];
  keys: { key: string; accountCode: string | null; accountName: string | null }[];
  reasons?: SchemeReason[];
};
const SOURCE_LABEL: Record<string, string> = { payment: 'theo hình thức thanh toán', warehouse: 'theo loại kho', tax: 'theo loại thuế', purpose: 'theo mục đích xuất' };
/** Màn ACC41 mở thẳng nghiệp vụ Chênh lệch két máy bán. */
const ACC41_CASH_DIFF = '/cau-hinh/quy-tac-hach-toan?nghiep-vu=pos_cash_diff';

const SALE_TYPES: [string, string][] = [['sale', 'Phiếu bán hàng (đơn máy POS, BH10)'], ['sale_return', 'Phiếu trả hàng (BH11, BH14)']];
// [2026-11-16 06:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-021: công tắc chặn bán quá tồn của phiếu bán nhập tay (khoá của module phieu-ban, Q6) (đóng góp)
const PB_BLOCK = 'bizcity.phieu_ban.block_negative_stock';

function Block({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="card card-body" style={{ maxWidth: 760, display: 'grid', gap: 12 }}>
      <div><b>{title}</b><div className="muted">{hint}</div></div>
      {children}
    </section>
  );
}

export function CaiDatPage() {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['pos-admin', 'settings'], queryFn: () => api.get<Resp>(`${M}/admin/settings`) });
  const modesQ = useQuery({ queryKey: ['posting-modes'], queryFn: () => api.get<Record<string, Mode>>('/api/v1/settings/posting-modes') });
  const typesQ = useQuery({ queryKey: ['posting-scheme'], queryFn: () => api.get<Scheme>('/api/v1/posting/scheme') });
  const pbQ = useQuery({ queryKey: ['setting', PB_BLOCK], queryFn: () => api.get<{ value: unknown }>(`/api/v1/settings/values/${PB_BLOCK}`) });
  const whsQ = useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<Wh[]>('/api/v1/warehouses') });
  const branches = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of whsQ.data ?? []) m.set(w.branchCode, w.branchName);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [whsQ.data]);
  // NT-BH-070: bảng shop không nhận trả hàng shop khác lấy mọi cửa hàng đang dùng (danh mục chi nhánh), không chỉ cửa hàng đã có kho.
  const brQ = useQuery({ queryKey: ['pos-admin', 'branches'], queryFn: () => api.get<{ code: string; name: string; isActive?: boolean }[]>('/api/v1/branches') });
  const [pbBlock, setPbBlock] = useState(false);
  useEffect(() => { if (pbQ.data) setPbBlock(pbQ.data.value === true); }, [pbQ.data]);
  const [v, setV] = useState<Values | null>(null);
  const shops = useMemo(() => (brQ.data ?? []).filter((b) => b.isActive !== false || v?.returnCrossShopOffShops.includes(b.code))
    .map((b) => [b.code, b.name] as const).sort((a, b) => a[0].localeCompare(b[0])), [brQ.data, v]);
  const [modes, setModes] = useState<Record<string, Mode>>({});
  const [err, setErr] = useState<Partial<Record<keyof Values, string>>>({});
  useEffect(() => { if (q.data) setV(q.data.values); }, [q.data]);
  useEffect(() => { if (modesQ.data) setModes(modesQ.data); }, [modesQ.data]);

  const writable = can('settings:write');
  const save = useMutation({
    mutationFn: async () => {
      if (!q.data || !v) return;
      // Mã lý do (cash_short_reason / cash_over_reason) không sửa ở màn này (NT-BH-042 Q4) — giữ nguyên giá trị đang lưu.
      for (const k of Object.keys(v) as (keyof Values)[]) {
        if (!same(v[k], q.data.values[k])) await api.put(`/api/v1/settings/values/${encodeURIComponent(q.data.keys[k])}`, { key: q.data.keys[k], value: v[k] });
      }
      if (modesQ.data && SALE_TYPES.some(([t]) => modes[t] !== modesQ.data![t])) await api.put('/api/v1/settings/posting-modes', { ...modesQ.data, ...modes });
      if (pbQ.data && pbBlock !== (pbQ.data.value === true)) await api.put(`/api/v1/settings/values/${PB_BLOCK}`, { key: PB_BLOCK, value: pbBlock });
    },
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['pos-admin', 'settings'] }), qc.invalidateQueries({ queryKey: ['posting-modes'] }),
      // [2026-12-25 10:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: làm mới mọi khoá đệm ['setting', …] — menu / ô tìm màn đọc công tắc Đơn online ở đó (BH30 ẩn / hiện ngay) (đóng góp)
      qc.invalidateQueries({ queryKey: ['setting'] }),
    ]),
  });

  if (q.isLoading || !v) return q.error ? <ErrorBox error={errorText(q.error)} /> : <Loading />;
  const days = (s: string) => {
    const n = Number(s);
    setErr((e) => ({ ...e, returnDays: Number.isInteger(n) && n >= 0 && n <= 60 ? undefined : 'Từ 0 đến 60 ngày' }));
    setV({ ...v, returnDays: Number.isInteger(n) ? n : v.returnDays });
  };
  const changed = (q.data && (Object.keys(v) as (keyof Values)[]).some((k) => !same(v[k], q.data!.values[k])))
    || (modesQ.data && SALE_TYPES.some(([t]) => modes[t] !== modesQ.data![t]))
    || (pbQ.data && pbBlock !== (pbQ.data.value === true));
  const reset = () => { setV(q.data!.values); if (modesQ.data) setModes(modesQ.data); if (pbQ.data) setPbBlock(pbQ.data.value === true); setErr({}); };
  const saleBiz = (typesQ.data?.businesses ?? []).filter((b) => b.code === 'sale' || b.code === 'sale_return');
  const keyAcc = (k?: string) => typesQ.data?.keys.find((x) => x.key === k);
  const accText = (l: SchemeLine) => (l.source === 'rule' ? `${keyAcc(l.key)?.accountCode ?? '—'} ${keyAcc(l.key)?.accountName ?? ''}` : SOURCE_LABEL[l.source] ?? l.source);
  /** Dòng chỉ đọc của một hướng: mã lý do, "Nợ … / Có …" đang lưu trên lý do (ACC41), Đã khai / Chưa khai tài khoản. */
  const reasonRow = (label: string, code: string) => {
    const r = typesQ.data?.reasons?.find((x) => x.code === code);
    const ok = r?.exists && r.isActive && r.debitStatus === 'ok' && r.creditStatus === 'ok';
    return (
      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ minWidth: 150 }}>{label} <span className="muted mono">({code})</span></span>
        {!typesQ.data ? <Loading /> : !r ? <span className="muted">Lý do {code} không có trên Quy tắc hạch toán — tài khoản xem ở API lý do</span> : (
          <>
            <span className="mono">{r.exists ? `Nợ ${r.debitAccount ?? '—'} / Có ${r.creditAccount ?? '—'}` : '—'}</span>
            {ok ? <span className="badge badge-ok">Đã khai</span> : <span className="badge badge-warn">Chưa khai tài khoản</span>}
          </>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <PageHeader helpKey="pos-cai-dat" title="Cài đặt bán hàng" code="BH17" subtitle="Một chỗ cho cài đặt bán lẻ: máy bán tại quầy, cách ghi sổ chứng từ bán, chênh lệch két, tài khoản hạch toán. Đổi có hiệu lực từ hôm nay, lưu lịch sử ai đổi lúc nào." />

      <Block title="① Máy bán tại quầy" hint="Áp cho mọi cửa hàng của đơn vị.">
        <Field label="Hạn trả hàng không cần duyệt (ngày, tính từ ngày bán)" hint={err.returnDays ?? 'Áp cho cả công ty; cửa hàng nào khác thì khai riêng ở bảng dưới. Quá hạn: máy bán gửi yêu cầu trả quá hạn, người có quyền "Duyệt trả quá hạn" (kế toán trưởng) duyệt ở BH14. Mặc định 3 ngày.'}>
          <input className={`input${err.returnDays ? ' input-error' : ''}`} type="number" min={0} max={60} value={v.returnDays} disabled={!writable} onChange={(e) => days(e.target.value)} />
        </Field>
        <Field label="Hạn trả riêng của cửa hàng" hint="Để trống = theo hạn công ty. Hạn tính theo cửa hàng nhận trả (trả được ở cửa hàng khác cùng MST chi nhánh).">
          {whsQ.error ? <ErrorBox error={errorText(whsQ.error)} /> : !whsQ.data ? <Loading /> : (
            <DataGrid<[string, string]> gon footerLabel={false} maxHeight="none" rows={branches} rowKey={([code]) => code} exportName="han-tra-rieng-cua-hang" columns={[
              { key: 'cua', header: 'Cửa hàng', value: ([code, name]) => `${code} — ${name}` },
              { key: 'ngay', header: 'Số ngày (0–60)', noFilter: true, noSort: true, value: ([code]) => toMap(v.returnDaysByShop)[code] ?? '', render: ([code]) => {
                const map = toMap(v.returnDaysByShop);
                return (
                  <input className="input" type="number" min={0} max={60} style={{ width: 90 }} value={map[code] ?? ''} placeholder={String(v.returnDays)} disabled={!writable} aria-label={`Hạn trả ${code}`}
                    onChange={(e) => {
                      const n = e.target.value.trim();
                      const ok = n === '' || (Number.isInteger(Number(n)) && Number(n) >= 0 && Number(n) <= 60);
                      if (ok) setV({ ...v, returnDaysByShop: fromMap({ ...map, [code]: n === '' ? '' : String(Number(n)) }) });
                    }} />
                );
              } },
            ]} />
          )}
        </Field>
        {/* [2026-11-29 03:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-070: công tắc trả / đổi hàng khác shop + danh sách shop không nhận (đóng góp) */}
        <Field label="Cho trả / đổi hàng khác shop (cùng MST)" hint={'Bật (mặc định): khách mua ở shop này mang ra shop khác cùng MST chi nhánh trả / đổi được; phiếu trả ghi ở shop nhận (kho, tiền, giảm doanh thu). Tắt: không shop nào nhận — máy bán báo "Đơn mua ở <shop> — … mời khách ra <shop>". Khác MST luôn chặn. Shop bị chặn: thu ngân gửi yêu cầu trả / đổi khác shop, kế toán trưởng duyệt ở BH14 thì trả / đổi được đúng đơn đó, một lần.'}>
          <label className="row" style={{ gap: 6, alignItems: 'center' }} title="Một công tắc cho cả trả hàng và đổi hàng">
            <input type="checkbox" checked={v.returnCrossShop} disabled={!writable} onChange={(e) => setV({ ...v, returnCrossShop: e.target.checked })} />
            <span>{v.returnCrossShop ? 'Bật — shop cùng MST nhận trả / đổi hàng của nhau' : 'Tắt — chỉ trả / đổi ở shop đã bán'}</span>
          </label>
        </Field>
        <Field label="Shop không nhận trả / đổi hàng của shop khác" hint={v.returnCrossShop ? 'Đánh dấu cửa hàng không nhận (vd shop nhỏ ít tiền két); cửa hàng khác vẫn nhận. Đơn bán ở chính cửa hàng đó vẫn trả bình thường.' : 'Công tắc đang Tắt: mọi cửa hàng đều không nhận — danh sách này chỉ có tác dụng khi bật lại.'}>
          {brQ.error ? <ErrorBox error={errorText(brQ.error)} /> : !brQ.data ? <Loading /> : (
            <DataGrid<[string, string]> gon footerLabel={false} maxHeight="none" rows={shops} rowKey={([code]) => code} exportName="shop-khong-nhan-tra-khac-shop" columns={[
              { key: 'cua', header: 'Cửa hàng', title: 'Cửa hàng nhận trả', value: ([code, name]) => `${code} — ${name}` },
              { key: 'off', header: 'Không nhận hàng shop khác', title: 'Đánh dấu = cửa hàng không nhận trả / đổi hàng mua ở cửa hàng khác', noSort: true,
                value: ([code]) => (!v.returnCrossShop || v.returnCrossShopOffShops.includes(code) ? 'Không nhận' : 'Nhận'), render: ([code]) => {
                const off = v.returnCrossShopOffShops.includes(code);
                return (
                  <label className="row" style={{ gap: 6, alignItems: 'center' }}>
                    <input type="checkbox" aria-label={`${code} không nhận trả hàng shop khác`} checked={off || !v.returnCrossShop} disabled={!writable || !v.returnCrossShop}
                      onChange={(e) => setV({ ...v, returnCrossShopOffShops: (e.target.checked ? [...v.returnCrossShopOffShops, code] : v.returnCrossShopOffShops.filter((x) => x !== code)).sort((a, b) => a.localeCompare(b)) })} />
                    <span className="muted">{!v.returnCrossShop || off ? 'Không nhận' : 'Nhận'}</span>
                  </label>
                );
              } },
            ]} />
          )}
        </Field>
        <Field label="Bán quá tồn" hint="Máy bán luôn chặn: dòng hàng thiếu tồn báo đỏ, không thanh toán được. Đơn bán lúc mất mạng gửi bù vẫn nhận, lọc ở Đơn bán máy POS.">
          <span>Luôn chặn</span>
        </Field>
        <Field label="Bắt buộc mở ca trước khi bán" hint="Chưa bật: máy bán vẫn nhận đơn khi chưa mở ca (ca theo ngày).">
          <input type="checkbox" checked={v.requireOpenShift} disabled={!writable} onChange={(e) => setV({ ...v, requireOpenShift: e.target.checked })} />
        </Field>
        <Field label="Ca bán" hint="Đợt này chỉ áp dụng một ca chung cho mỗi chi nhánh.">
          <select className="input" value={v.shiftScope} disabled={!writable} onChange={(e) => setV({ ...v, shiftScope: e.target.value as Values['shiftScope'] })}>
            <option value="branch">Một ca chung cho cả chi nhánh</option>
            <option value="device">Mỗi máy bán một ca</option>
          </select>
        </Field>
        <Field label="Ngưỡng chênh lệch két cần chú ý (đồng)" hint="Sổ ca bán tô đỏ ca có chênh lệch từ ngưỡng này trở lên; 0 = mọi chênh lệch.">
          <input className="input" type="number" min={0} value={v.cashDiffAlert} disabled={!writable} onChange={(e) => setV({ ...v, cashDiffAlert: Math.max(0, Math.round(Number(e.target.value) || 0)) })} />
        </Field>
        <Field label="Kho nhận hàng khách trả bị lỗi / hết hạn" hint={'Thu ngân chọn "Lỗi – hết hạn" ở hộp hoàn / đổi hàng thì hàng vào kho loại KTL "Kho hàng trả lại" của cửa hàng; "Nguyên vẹn" về kho bán. Cửa hàng chưa chọn kho thì máy bán không nhận trả hàng lỗi. Chưa có kho KTL: khai ở Danh mục kho (DM18).'}>
          {whsQ.error ? <ErrorBox error={errorText(whsQ.error)} /> : !whsQ.data ? <Loading /> : (
            <DataGrid<[string, string]> gon footerLabel={false} maxHeight="none" rows={branches} rowKey={([code]) => code} exportName="kho-nhan-hang-loi" columns={[
              { key: 'cua', header: 'Cửa hàng', value: ([code, name]) => `${code} — ${name}` },
              { key: 'kho', header: 'Kho KTL nhận hàng lỗi', noSort: true, value: ([code]) => toMap(v.returnBadWarehouses)[code] ?? '', render: ([code]) => {
                const map = toMap(v.returnBadWarehouses);
                const opts = (whsQ.data ?? []).filter((w) => w.branchCode === code && w.isActive && (w.typeCode === 'KTL' || w.code === map[code]));
                return (
                  <select className="input" value={map[code] ?? ''} disabled={!writable} title={writable ? '' : 'Cần quyền settings:write'} aria-label={`Kho KTL nhận hàng lỗi ${code}`}
                    onChange={(e) => setV({ ...v, returnBadWarehouses: fromMap({ ...map, [code]: e.target.value }) })}>
                    <option value="">{opts.length ? '— chưa chọn —' : '— cửa hàng chưa có kho loại KTL —'}</option>
                    {opts.map((w) => <option key={w.code} value={w.code}>{w.code} — {w.name}{w.typeCode !== 'KTL' ? ` (loại ${w.typeCode})` : ''}</option>)}
                  </select>
                );
              } },
            ]} />
          )}
        </Field>
        <Field label="Kho quà (hàng khuyến mại cùng mã hàng bán)" hint={'Dòng quà của máy bán và phiếu bán BH10 trừ tồn ở kho loại KKM "Kho hàng khuyến mại" của cửa hàng; hàng bán trừ kho bán; tồn hai kho không cộng chung (hết quà thì không tặng). Chưa chọn: quà trừ kho bán. Thuế / bill Z không đổi. Chưa có kho KKM: khai ở Danh mục kho (DM18).'}>
          {whsQ.error ? <ErrorBox error={errorText(whsQ.error)} /> : !whsQ.data ? <Loading /> : (
            <DataGrid<[string, string]> gon footerLabel={false} maxHeight="none" rows={branches} rowKey={([code]) => code} exportName="kho-qua" columns={[
              { key: 'cua', header: 'Cửa hàng', value: ([code, name]) => `${code} — ${name}` },
              { key: 'kho', header: 'Kho quà (KKM)', noSort: true, value: ([code]) => toMap(v.giftWarehouses)[code] ?? '', render: ([code]) => {
                const map = toMap(v.giftWarehouses);
                const opts = (whsQ.data ?? []).filter((w) => w.branchCode === code && w.isActive && (w.typeCode === 'KKM' || w.code === map[code]));
                return (
                  <select className="input" value={map[code] ?? ''} disabled={!writable} title={writable ? '' : 'Cần quyền settings:write'} aria-label={`Kho quà (KKM) ${code}`}
                    onChange={(e) => setV({ ...v, giftWarehouses: fromMap({ ...map, [code]: e.target.value }) })}>
                    <option value="">{opts.length ? '— chưa chọn (quà trừ kho bán) —' : '— cửa hàng chưa có kho loại KKM —'}</option>
                    {opts.map((w) => <option key={w.code} value={w.code}>{w.code} — {w.name}{w.typeCode !== 'KKM' ? ` (loại ${w.typeCode})` : ''}</option>)}
                  </select>
                );
              } },
            ]} />
          )}
        </Field>
      </Block>

      <Block title="② Ghi sổ chứng từ bán" hint="Máy bán ghi sổ khi nào, rồi lên sổ thẳng hay chờ kế toán duyệt.">
        <Field label="Máy bán POS ghi sổ" hint="Đơn ghi nợ và thu nợ tại quầy luôn ghi ngay để công nợ đúng. Tồn bán hàng luôn trừ ngay.">
          <div style={{ display: 'grid', gap: 4 }}>
            <label className="row" style={{ gap: 6, alignItems: 'center' }}>
              <input type="radio" name="postingMode" checked={v.postingMode !== 'ngay'} disabled={!writable} onChange={() => setV({ ...v, postingMode: 'chot-ngay' })} />
              Sau khi chốt ngày <span className="muted">— cửa hàng chốt ở BH31, kiểm lỗi rồi mới lên sổ</span>
            </label>
            <label className="row" style={{ gap: 6, alignItems: 'center' }}>
              <input type="radio" name="postingMode" checked={v.postingMode === 'ngay'} disabled={!writable} onChange={() => setV({ ...v, postingMode: 'ngay' })} />
              Ngay khi bán
            </label>
          </div>
        </Field>
        {v.postingMode !== 'ngay' && (
          <Field label="Cửa hàng vẫn ghi ngay" hint="Chạy thử từng cửa hàng: cửa hàng tích ở đây ghi sổ ngay khi bán.">
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {v.postingNowShops.map((code) => (
                <span key={code} className="badge badge-info" title={shops.find(([c]) => c === code)?.[1]}>
                  {code}
                  {writable && <button type="button" className="link" aria-label={`Bỏ ${code}`} onClick={() => setV({ ...v, postingNowShops: v.postingNowShops.filter((x) => x !== code) })}> ×</button>}
                </span>
              ))}
              {writable && (
                <input className="input" list="pos-ghi-ngay-shops" placeholder="+ Thêm cửa hàng" style={{ width: 220 }}
                  onChange={(e) => {
                    const code = (e.target.value.split(' — ')[0] ?? '').trim();
                    if (shops.some(([c]) => c === code) && !v.postingNowShops.includes(code)) {
                      setV({ ...v, postingNowShops: [...v.postingNowShops, code].sort() }); e.target.value = '';
                    }
                  }} />
              )}
              <datalist id="pos-ghi-ngay-shops">
                {shops.filter(([c]) => !v.postingNowShops.includes(c)).map(([c, n]) => <option key={c} value={`${c} — ${n}`} />)}
              </datalist>
              {!v.postingNowShops.length && !writable && <span className="muted">Không có</span>}
            </div>
          </Field>
        )}
        {modesQ.error ? <ErrorBox error={errorText(modesQ.error)} /> : SALE_TYPES.map(([t, label]) => (
          <Field key={t} label={`Lên sổ — ${label}`}>
            <select className="input" value={modes[t] ?? 'approve'} disabled={!writable || !modesQ.data} onChange={(e) => setModes({ ...modes, [t]: e.target.value as Mode })}>
              <option value="auto">Ghi ngay</option>
              <option value="approve">Chờ duyệt</option>
            </select>
          </Field>
        ))}
      </Block>

      <Block title="③ Chênh lệch két khi chốt ca" hint="Ca chốt có tiền thiếu / thừa thì lập một phiếu kế toán (tài sản thiếu / thừa chờ xử lý), đối tượng là chi nhánh. Tài khoản nằm trên lý do, khai ở Quy tắc hạch toán (ACC41).">
        <Field label="Lập phiếu kế toán khi chốt ca lệch két" hint={'Tắt: chỉ lưu biên bản ca, kế toán xử lý tay. Lý do chưa khai tài khoản lúc chốt: ca vẫn chốt, biên bản ghi "chưa lập" — khai ở ACC41 rồi "Lập lại phiếu" ở Sổ ca.'}>
          <input type="checkbox" checked={v.cashDiffJournal} disabled={!writable} onChange={(e) => setV({ ...v, cashDiffJournal: e.target.checked })} />
        </Field>
        {typesQ.error ? <ErrorBox error={errorText(typesQ.error)} /> : (
          <>
            {reasonRow('Thiếu tiền', v.cashShortReason)}
            {reasonRow('Thừa tiền', v.cashOverReason)}
          </>
        )}
        <div><a className="btn" href={ACC41_CASH_DIFF}>Khai ở Quy tắc hạch toán</a></div>
        {modesQ.data && (
          <p className="muted" style={{ margin: 0 }}>
            Phiếu lập xong: {modesQ.data.manual_journal === 'auto' ? 'ghi sổ ngay' : 'chờ kế toán duyệt ở Trạm chứng từ ACC14'} — theo chế độ của loại "phiếu kế toán" (dùng chung cho mọi phiếu kế toán phân hệ lập, vd kiểm kê kho), đổi ở ACC14.
          </p>
        )}
      </Block>

      <Block title="④ Tài khoản hạch toán bán hàng" hint="Theo Quy tắc hạch toán (ACC41): khung Nợ / Có của bán hàng và hàng bán trả lại, tài khoản đang dùng.">
        {typesQ.error ? <ErrorBox error={errorText(typesQ.error)} /> : !typesQ.data ? <Loading /> : (
          <DataGrid gon footerLabel={false} maxHeight="none" exportName="tai-khoan-hach-toan-ban-hang" rows={saleBiz.flatMap((b) => b.groups.flatMap((g) => g.lines.map((l, i) => ({ b, g, l, i }))))} rowKey={(r) => `${r.b.code}-${r.g.name}-${r.i}`} columns={[
            { key: 'nv', header: 'Nghiệp vụ', value: (r) => r.b.name },
            { key: 'dong', header: 'Dòng sổ', value: (r) => r.l.role, render: (r) => <span title={r.l.when ?? r.l.role}>{r.l.role}</span> },
            { key: 'ben', header: 'Bên', title: 'Nợ / Có', value: (r) => (r.l.side === 'debit' ? 'Nợ' : 'Có') },
            { key: 'tk', header: 'Tài khoản', value: (r) => accText(r.l) },
          ]} />
        )}
        <div><a className="btn" href="/cau-hinh/quy-tac-hach-toan">Sửa ở Quy tắc hạch toán (ACC41)</a></div>
      </Block>

      <Block title="⑤ Giao hàng đơn đặt hàng" hint="Chuyến giao của đơn đặt hàng (BH20) ghi sổ hai bước qua kho KHG: Đang giao chuyển kho, Đã giao sinh phiếu bán có phí ship + thanh toán COD. Ghi riêng bằng nút của khối này.">
        <GiaoHangCaiDat />
      </Block>

      <Block title="⑥ Ngưỡng cảnh báo cửa hàng" hint="Ngưỡng đỏ / vàng của màn Cảnh báo cửa hàng (BH26): một bộ chung, sửa riêng được từng cửa hàng. Ghi riêng bằng nút của khối này.">
        <CanhBaoCaiDat />
      </Block>

      <Block title="⑦ Tính năng máy bán" hint="Bật / tắt từng tính năng cho mọi cửa hàng của đơn vị. Mặc định tắt: máy bán chạy như cũ.">
        {FEATURES.map((f) => (
          <Field key={f.key} label={f.label}>
            <label className="row" style={{ gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={v[f.key]} disabled={!writable} onChange={(e) => setV({ ...v, [f.key]: e.target.checked })} />
              <span>{v[f.key] ? f.on : f.off}</span>
            </label>
            {/* [2026-12-11 02:11 PM Võ Hoàng] NGHIEM-THU — NT-BH-115 / NT-BH-116: hai ô số đi kèm công tắc Đơn online (đóng góp) */}
            {f.key === 'featureOnlineOrders' && (
              <div className="row" style={{ gap: 16, flexWrap: 'wrap', marginTop: 6 }}>
                <label className="row" style={{ gap: 6, alignItems: 'center' }} title="Lô còn dưới số % này của thời hạn sử dụng mặt hàng → bot thấy &quot;cần đẩy bán&quot;. Ví dụ 30: dâu hạn 4 ngày còn 1 ngày (25%) cần đẩy; kẹo hạn 12 tháng còn 6 tháng (50%) còn tốt">
                  <span>% thời hạn còn lại để đẩy bán</span>
                  <input className="input" type="number" min={1} max={99} style={{ width: 80 }} value={v.expiryPushPct} disabled={!writable}
                    onChange={(e) => setV({ ...v, expiryPushPct: Math.min(99, Math.max(1, Math.trunc(Number(e.target.value)) || 1)) })} />
                </label>
                <label className="row" style={{ gap: 6, alignItems: 'center' }} title="Màn Điều chuyển cho đơn tạm (BH28) giữ dự trữ = bán bình quân 1 ngày (7 ngày gần nhất) × số ngày này, cho cả cửa hàng nhận và nơi xuất; 0 = chỉ tính đơn tạm">
                  <span>Số ngày dự trữ khi điều chuyển</span>
                  <input className="input" type="number" min={0} max={30} style={{ width: 80 }} value={v.transferReserveDays} disabled={!writable}
                    onChange={(e) => setV({ ...v, transferReserveDays: Math.min(30, Math.max(0, Math.trunc(Number(e.target.value)) || 0)) })} />
                </label>
              </div>
            )}
          </Field>
        ))}
        {v.featureOnlineOrders && <KetNoiBot saved={q.data?.values.featureOnlineOrders === true} />}
      </Block>

      {/* [2026-12-12 Nguyễn Văn Thủy] TACHZ — bill Z nhận gì, áp cả máy bán và phiếu bán BH10 (đóng góp) */}
      <Block title="Bill Z (không xuất hoá đơn)" hint="Dòng tích Z tách sang bill Z cùng số + &quot;Z&quot;, cùng khách, không lên hoá đơn. Áp cho máy bán và phiếu bán.">
        <Field label="Bill Z nhận">
          <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
            <label className="row" style={{ gap: 6, alignItems: 'center' }}>
              <input type="radio" name="billZMode" checked={v.billZMode !== 'any'} disabled={!writable} onChange={() => setV({ ...v, billZMode: 'gift_only' })} />
              <span>Chỉ quà 0đ</span>
            </label>
            <label className="row" style={{ gap: 6, alignItems: 'center' }}>
              <input type="radio" name="billZMode" checked={v.billZMode === 'any'} disabled={!writable} onChange={() => setV({ ...v, billZMode: 'any' })} />
              <span>Cả dòng có tiền</span>
            </label>
          </div>
        </Field>
      </Block>

      <Block title="⑧ Bill máy bán" hint="Logo + website / Facebook in trên bill của mọi cửa hàng. Tên shop + số điện thoại do từng shop khai ở màn Cài đặt trên máy bán. Ghi riêng bằng nút của khối này.">
        <BillCaiDat />
      </Block>

      {save.error && <ErrorBox error={errorText(save.error)} />}
      {writable ? (
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-primary" disabled={!changed || !!err.returnDays || save.isPending} onClick={() => save.mutate()}>{t('ketoan:action.save')}</button>
          <button type="button" className="btn" disabled={!changed} onClick={reset}>Bỏ sửa</button>
          {save.isSuccess && !changed && <span className="muted">Đã ghi.</span>}
        </div>
      ) : <p className="muted">Chỉ người có quyền ghi cấu hình (kế toán trưởng / quản trị) đổi được.</p>}
    </div>
  );
}
