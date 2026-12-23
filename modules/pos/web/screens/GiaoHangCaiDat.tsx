/**
 * BH17 — khối ⑤ Giao hàng đơn đặt hàng (phiếu NT-BH-032): ba khoá của module phieu-ban, ghi qua đường cấu hình chung
 * PUT /api/v1/settings/values/:key (quyền settings:write, có lịch sử ai đổi lúc nào):
 *   - bizcity.phieu_ban.ship_warehouses: kho loại KHG "Kho hàng gửi bán" của từng cửa hàng (hàng Đang giao nằm ở đây — tài khoản theo loại kho);
 *   - bizcity.phieu_ban.ship_fee_sku: mã dịch vụ của dòng "Phí ship thu khách" trên phiếu bán của chuyến giao;
 *   - bizcity.phieu_ban.cod_methods: hãng → hình thức thanh toán "COD — <hãng>" (phải thu hãng; tài khoản + đối tượng khai ở hình thức).
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: BH17 khai kho KHG, mã phí ship, COD theo hãng cho giao hàng đơn đặt hàng (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { useT, DataGrid, ErrorBox, Field, ItemPicker, Loading, errorText, useApi, useCan, useMutation, useQuery, useQueryClient } from '@ketoan/ui-kit';

const K = { wh: 'bizcity.phieu_ban.ship_warehouses', fee: 'bizcity.phieu_ban.ship_fee_sku', cod: 'bizcity.phieu_ban.cod_methods' } as const;
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: đơn giao máy bán — mã phí ship dùng chung (ghi thêm khoá của module pos), N ngày cảnh báo treo (đóng góp)
const P = { fee: 'bizcity.pos.delivery_fee_sku', stale: 'bizcity.pos.delivery_stale_days' } as const;
const staleOf = (v: unknown) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 60 ? (v as number) : 5);
type Wh = { code: string; name: string; branchCode: string; branchName: string; isActive: boolean; typeCode: string };
type Method = { code: string; name: string; isActive?: boolean };
const toMap = (v: unknown) => Object.fromEntries((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && x.includes('='))
  .map((x) => [x.slice(0, x.indexOf('=')).trim(), x.slice(x.indexOf('=') + 1).trim()]));
const fromMap = (m: Record<string, string>) => Object.entries(m).filter(([k, v]) => k.trim() && v.trim()).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k.trim()}=${v.trim()}`);

export function GiaoHangCaiDat() {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const get = (key: string) => api.get<{ value: unknown }>(`/api/v1/settings/values/${key}`).then((r) => r.value).catch(() => null);
  const cur = useQuery({ queryKey: ['setting', 'phieu-ban-ship'], queryFn: async () => ({
    wh: toMap(await get(K.wh)), fee: String((await get(K.fee)) ?? ''), cod: toMap(await get(K.cod)),
    posFee: String((await get(P.fee)) ?? ''), stale: staleOf(await get(P.stale)),
  }) });
  const whs = useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<Wh[]>('/api/v1/warehouses') });
  const methods = useQuery({ queryKey: ['payment-methods'], queryFn: () => api.get<Method[]>('/api/v1/posting/payment-methods') });
  // [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-035 §3.3: nhắc khi mã phí ship đã ghi chưa là mặt hàng dịch vụ (module phieu-ban kiểm) (đóng góp)
  const shipCheck = useQuery({
    queryKey: ['setting', 'phieu-ban-ship', 'check'],
    queryFn: () => api.get<{ ship?: { shipFeeWarning?: string | null } }>('/api/v1/m/phieu-ban/order-settings').then((r) => r.ship?.shipFeeWarning ?? null).catch(() => null),
  });
  const [wh, setWh] = useState<Record<string, string>>({});
  const [fee, setFee] = useState('');
  // [2026-11-30 11:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-073 (Hoàng chốt 30/11 câu 2): mã phí ship chưa khai ĐVT → cảnh báo đỏ (vẫn cho ghi) — chưa có ĐVT thì mã không về danh mục website, đơn giao máy bán không sang website (đóng góp)
  const feeSku = fee.trim();
  const feeUnits = useQuery({
    queryKey: ['catalog-product-units', feeSku], enabled: feeSku !== '',
    queryFn: () => api.get<{ units?: unknown[] }>(`/api/v1/catalog/products/${encodeURIComponent(feeSku)}`).then((p) => (Array.isArray(p.units) ? p.units.length : 0)).catch(() => null), // nuot-loi: không đọc được mặt hàng (chưa có / thiếu quyền danh mục) thì chỉ không hiện cảnh báo ĐVT, ô mã vẫn dùng được
  });
  const [cod, setCod] = useState<[string, string][]>([]);
  const [stale, setStale] = useState('5');
  useEffect(() => { if (cur.data) { setWh(cur.data.wh); setFee(cur.data.fee); setCod(Object.entries(cur.data.cod)); setStale(String(cur.data.stale)); } }, [cur.data]);
  const branches = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of whs.data ?? []) m.set(w.branchCode, w.branchName);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [whs.data]);
  const writable = can('settings:write');
  const save = useMutation({
    mutationFn: async () => {
      if (!cur.data) return;
      const put = (key: string, value: unknown) => api.put(`/api/v1/settings/values/${key}`, { key, value });
      if (JSON.stringify(fromMap(wh)) !== JSON.stringify(fromMap(cur.data.wh))) await put(K.wh, fromMap(wh));
      if (fee.trim() !== cur.data.fee) await put(K.fee, fee.trim());
      // NT-BH-073: một ô mã phí ship cho cả đơn đặt hàng và đơn giao máy bán — module pos chỉ đọc khoá của mình nên ghi thêm khoá pos.
      if (fee.trim() !== cur.data.posFee) await put(P.fee, fee.trim());
      const n = Number(stale);
      if (!Number.isInteger(n) || n < 1 || n > 60) throw new Error('Số ngày cảnh báo đơn giao treo phải là số nguyên 1–60');
      if (n !== cur.data.stale) await put(P.stale, n);
      const c = fromMap(Object.fromEntries(cod.map(([k, v]) => [k.toUpperCase(), v])));
      if (JSON.stringify(c) !== JSON.stringify(fromMap(cur.data.cod))) await put(K.cod, c);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['setting', 'phieu-ban-ship'] }),
  });
  if (cur.isLoading || whs.isLoading) return <Loading />;
  if (cur.error || whs.error) return <ErrorBox error={errorText(cur.error ?? whs.error)} />;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Field label="Kho hàng đang giao (KHG) của cửa hàng" hint={'Chuyến giao "Đang giao": chuyển kho KCB → KHG "Kho hàng gửi bán" (chưa ghi doanh thu); "Đã giao": phiếu bán xuất từ KHG; "Hoàn": KHG → KCB. Chưa có kho KHG: khai ở Danh mục kho (DM18) và tick KHG vào nghiệp vụ "Xuất bán".'}>
        <DataGrid<[string, string]> gon footerLabel={false} maxHeight="none" rows={branches} rowKey={([code]) => code} exportName="kho-hang-dang-giao" columns={[
          { key: 'cua', header: 'Cửa hàng', value: ([code, name]) => `${code} — ${name}` },
          { key: 'kho', header: 'Kho KHG', noSort: true, value: ([code]) => wh[code] ?? '', render: ([code]) => {
            const opts = (whs.data ?? []).filter((w) => w.branchCode === code && w.isActive && (w.typeCode === 'KHG' || w.code === wh[code]));
            return (
              <select className="input" value={wh[code] ?? ''} disabled={!writable} title={writable ? '' : 'Cần quyền settings:write'} aria-label={`Kho KHG ${code}`} onChange={(e) => setWh({ ...wh, [code]: e.target.value })}>
                <option value="">{opts.length ? '— chưa chọn —' : '— cửa hàng chưa có kho loại KHG —'}</option>
                {opts.map((w) => <option key={w.code} value={w.code}>{w.code} — {w.name}{w.typeCode !== 'KHG' ? ` (loại ${w.typeCode})` : ''}</option>)}
              </select>
            );
          } },
        ]} />
      </Field>
      <Field label="Mã dịch vụ phí ship thu khách" hint="Mặt hàng dịch vụ (danh mục mặt hàng) thành dòng phí ship trên phiếu bán của chuyến giao (đơn đặt hàng) và trên đơn giao của máy bán (giá = phí ship thu ngân nhập). Chưa khai mà chuyến / đơn giao có phí ship thì không ghi được.">
        <ItemPicker value={fee} onChange={setFee} disabled={!writable} />
        {shipCheck.data && fee.trim() === cur.data?.fee && <div className="alert alert-warn" role="alert">{shipCheck.data}</div>}
        {feeSku && feeUnits.data === 0 && <div className="alert alert-bad" role="alert">Mã {feeSku} chưa khai đơn vị tính (ĐVT) ở danh mục mặt hàng — chưa có ĐVT thì mã không về danh mục website: đơn giao của máy bán có phí ship không sang được website (không hoá đơn điện tử, báo cáo website thiếu đơn). Khai ĐVT (vd Lần) cho mặt hàng này.</div>}
        {cur.data && cur.data.posFee !== cur.data.fee && <div className="alert alert-warn" role="alert">Máy bán đang dùng mã phí ship khác ({cur.data.posFee || 'chưa khai'}) — bấm Ghi cài đặt giao hàng để dùng chung một mã.</div>}
      </Field>
      <Field label="Cảnh báo đơn giao máy bán treo quá (ngày)" hint="Đơn giao của máy bán (khách trả trước) còn Chờ lấy hàng / Đang giao quá số ngày này: BH13 hiện ô cảnh báo + lọc Treo, màn Đơn giao trên máy bán tô đỏ. 1–60, mặc định 5.">
        <input className="input" type="number" min={1} max={60} step={1} style={{ width: 100 }} value={stale} disabled={!writable} title={writable ? 'Số ngày (1–60)' : 'Cần quyền settings:write'} onChange={(e) => setStale(e.target.value)} />
      </Field>
      <Field label='Hình thức thanh toán "COD — hãng"' hint="Tiền COD của chuyến thành dòng thanh toán theo hình thức của hãng (phải thu hãng — tài khoản, đối tượng khai ở hình thức thanh toán). Hãng tự giao: SELF.">
        <DataGrid<{ i: number; k: string; v: string }> gon footerLabel={false} maxHeight="none" rows={cod.map(([k, v], i) => ({ i, k, v }))} rowKey={(r) => String(r.i)} exportName="cod-hang" emptyText="Chưa khai hãng nào" columns={[
          { key: 'k', header: 'Mã hãng', noSort: true, render: (r) => <input className="input" style={{ width: 120 }} value={r.k} disabled={!writable} aria-label="Mã hãng" onChange={(e) => setCod(cod.map((x, j) => (j === r.i ? [e.target.value.toUpperCase(), x[1]] : x)))} /> },
          { key: 'v', header: 'Hình thức thanh toán', noSort: true, render: (r) => (
            <select className="input" value={r.v} disabled={!writable} aria-label={`Hình thức thanh toán ${r.k}`} onChange={(e) => setCod(cod.map((x, j) => (j === r.i ? [x[0], e.target.value] : x)))}>
              <option value="">— chọn —</option>
              {(methods.data ?? []).filter((m) => m.isActive !== false || m.code === r.v).map((m) => <option key={m.code} value={m.code}>{m.code} — {m.name}</option>)}
            </select>
          ) },
          { key: 'bo', header: '', noSort: true, noFilter: true, width: 60, render: (r) => <button className="btn btn-xs" disabled={!writable} onClick={() => setCod(cod.filter((_, j) => j !== r.i))}>{t('ketoan:action.remove')}</button> },
        ]} />
        <div><button className="btn btn-xs" disabled={!writable} onClick={() => setCod([...cod, ['', '']])}>+ Thêm hãng</button></div>
      </Field>
      {save.error && <ErrorBox error={errorText(save.error)} />}
      {writable && <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Ghi cài đặt giao hàng</button>
        {save.isSuccess && <span className="muted">Đã ghi.</span>}
      </div>}
    </div>
  );
}
