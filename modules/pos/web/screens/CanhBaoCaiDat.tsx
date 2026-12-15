/**
 * BH17 — khối ⑥ Ngưỡng cảnh báo cửa hàng (phiếu NT-BH-076 CB2): một bộ ngưỡng CHUNG + sửa RIÊNG từng cửa hàng (ô để trống = theo chung),
 * đầu số TK chi phí của ô Chi phí cao. Ghi qua đường cấu hình chung PUT /api/v1/settings/values/:key (quyền settings:write, có lịch sử):
 *   - bizcity.pos.alert_thresholds: mảng "<chỉ tiêu>=<số>" (chung, chỉ ghi chỉ tiêu khác mặc định) và "<cửa hàng>:<chỉ tiêu>=<số>" (riêng);
 *   - bizcity.pos.alert_cost_accounts: đầu số TK chi phí (mặc định 641, 642 — giá trị mặc định của registry, không viết trong mã).
 */
// [2026-11-30 03:39 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: BH17 khai ngưỡng cảnh báo cửa hàng chung + riêng (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { DataGrid, ErrorBox, Field, Loading, errorText, useApi, useCan, useMutation, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';

const K = { t: 'bizcity.pos.alert_thresholds', acc: 'bizcity.pos.alert_cost_accounts' } as const;
/** Mặc định của module (trùng THRESHOLD_DEFAULTS ở api/domain/store-alerts.ts). */
const DEF: Record<string, number> = {
  revenue_drop_yellow: 15, revenue_drop_red: 30, negative_stock_yellow: 0, negative_stock_red: 1, high_stock_days_yellow: 60, high_stock_days_red: 120,
  slow_days_yellow: 30, slow_days_red: 60, expiry_days_yellow: 60, expiry_days_red: 30, cost_ratio_yellow: 10, cost_ratio_red: 15,
  cost_growth_yellow: 30, cost_growth_red: 50, return_ratio_yellow: 5, return_ratio_red: 10, cash_diff_yellow: 1, cash_diff_red: 500_000,
  qr_pending_yellow: 1, qr_pending_red: 3, open_shift_yellow: 0, open_shift_red: 1, over_max_pct_yellow: 0, over_max_pct_red: 100,
};
const ROWS: [string, string, string][] = [
  ['revenue_drop', 'Doanh thu giảm (%)', 'Giảm so cùng kỳ tháng trước ≥ ngưỡng'],
  ['negative_stock', 'Tồn âm (số mã)', 'Số mã tồn < 0 ≥ ngưỡng'],
  ['high_stock_days', 'Tồn cao (ngày bán đủ)', 'Mã CHƯA có tồn max: đủ bán LỚN HƠN số ngày'],
  ['over_max_pct', 'Vượt tồn max (%)', 'Mã có tồn max (MH16 / MH17): (tồn − max) ÷ max LỚN HƠN ngưỡng; vàng 0 = mọi mã vượt max'],
  ['slow_days', 'Chậm bán (ngày không bán)', 'Mã còn tồn không bán ≥ số ngày'],
  ['expiry_days', 'Cận date (ngày còn hạn)', 'Lô còn hạn ≤ số ngày (đỏ nhỏ hơn vàng); hết hạn luôn đỏ'],
  ['cost_ratio', 'Chi phí / doanh thu (%)', 'Chi phí có ghi chi nhánh ÷ doanh thu thuần ≥ ngưỡng'],
  ['cost_growth', 'Chi phí tăng (%)', 'Chi phí tăng so cùng kỳ tháng trước ≥ ngưỡng'],
  ['return_ratio', 'Trả hàng (%)', 'Tiền trả ÷ tiền bán ≥ ngưỡng'],
  ['cash_diff', 'Lệch két (đồng)', 'Tổng chênh lệch các ca lệch vượt mức nhắc của Sổ ca ≥ ngưỡng'],
  ['qr_pending', 'Đơn QR chờ tiền (đơn)', 'Số đơn còn chờ tiền QR ≥ ngưỡng'],
  ['open_shift', 'Ca chưa chốt (ca)', 'Số ca mở từ hôm trước ≥ ngưỡng'],
];
type Map2 = Record<string, string>;

function parse(v: unknown): { common: Map2; shops: Record<string, Map2> } {
  const common: Map2 = {};
  const shops: Record<string, Map2> = {};
  for (const raw of Array.isArray(v) ? v : []) {
    const m = typeof raw === 'string' ? /^\s*(?:([^:=\s]+)\s*:\s*)?([a-z_]+)\s*=\s*(\d+(?:[.,]\d+)?)\s*$/.exec(raw) : null;
    if (!m || !(m[2]! in DEF)) continue;
    if (m[1]) shops[m[1]] = { ...shops[m[1]], [m[2]!]: m[3]!.replace(',', '.') };
    else common[m[2]!] = m[3]!.replace(',', '.');
  }
  return { common, shops };
}
const num = (s: string | undefined) => (s === undefined || s.trim() === '' ? undefined : Number(s.replace(',', '.')));

export function CanhBaoCaiDat() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const get = (key: string) => api.get<{ value: unknown }>(`/api/v1/settings/values/${key}`).then((r) => r.value).catch(() => null); // nuot-loi: khoá chưa đọc được (chưa đồng bộ registry / thiếu quyền) → ô trống, dùng mặc định
  const cur = useQuery({ queryKey: ['setting', 'pos-alerts'], queryFn: async () => ({ t: parse(await get(K.t)), acc: (await get(K.acc)) as unknown }) });
  const brQ = useQuery({ queryKey: ['pos-admin', 'branches'], queryFn: () => api.get<{ code: string; name: string; isActive?: boolean }[]>('/api/v1/branches') });
  const [common, setCommon] = useState<Map2>({});
  const [shops, setShops] = useState<Record<string, Map2>>({});
  const [shop, setShop] = useState('');
  const [acc, setAcc] = useState('');
  useEffect(() => {
    if (!cur.data) return;
    setCommon(cur.data.t.common);
    setShops(cur.data.t.shops);
    setAcc(Array.isArray(cur.data.acc) ? (cur.data.acc as unknown[]).join(', ') : '');
  }, [cur.data]);
  const writable = can('settings:write');
  const commonOf = (k: string) => num(common[k]) ?? DEF[k]!;
  const list = useMemo(() => (brQ.data ?? []).filter((b) => b.isActive !== false || shops[b.code]).sort((a, b) => a.code.localeCompare(b.code)), [brQ.data, shops]);
  const save = useMutation({
    mutationFn: async () => {
      const out: string[] = [];
      for (const k of Object.keys(DEF)) {
        const v = num(common[k]);
        if (v === undefined) continue;
        if (!Number.isFinite(v) || v < 0) throw new Error(`Ngưỡng chung ${k} phải là số không âm`);
        if (v !== DEF[k]) out.push(`${k}=${v}`);
      }
      for (const s of Object.keys(shops).sort()) {
        for (const k of Object.keys(DEF)) {
          const v = num(shops[s]![k]);
          if (v === undefined) continue;
          if (!Number.isFinite(v) || v < 0) throw new Error(`Ngưỡng riêng ${s} — ${k} phải là số không âm`);
          if (v !== commonOf(k)) out.push(`${s}:${k}=${v}`);
        }
      }
      const accounts = [...new Set(acc.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean))];
      for (const a of accounts) if (!/^\d{1,10}$/.test(a)) throw new Error(`Tài khoản "${a}" không hợp lệ — gõ đầu số tài khoản (chữ số)`);
      await api.put(`/api/v1/settings/values/${K.t}`, { key: K.t, value: out });
      if (JSON.stringify(accounts) !== JSON.stringify(cur.data?.acc ?? null)) await api.put(`/api/v1/settings/values/${K.acc}`, { key: K.acc, value: accounts });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['setting', 'pos-alerts'] }),
  });
  if (cur.isLoading) return <Loading />;
  if (cur.error) return <ErrorBox error={errorText(cur.error)} />;
  const input = (value: string | undefined, placeholder: string, onChange: (v: string) => void, title: string) => (
    <input className="input" inputMode="decimal" style={{ width: 90 }} value={value ?? ''} placeholder={placeholder} disabled={!writable}
      title={writable ? title : 'Cần quyền settings:write'} onChange={(e) => onChange(e.target.value)} />
  );
  const overridden = Object.keys(shops).filter((s) => Object.values(shops[s]!).some((v) => v.trim() !== ''));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Field label="Ngưỡng chung (mọi cửa hàng)" hint="Ô trống = mặc định của phần mềm (số mờ). 0 = tắt mức đó. Ô đỏ nặng hơn ô vàng; điểm rủi ro = ô đỏ × 2 + ô vàng.">
        {/* // [2026-12-14 06:10 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <DataGrid rows={[...ROWS]} rowKey={([k]) => k} footerLabel={false} columns={[
          { key: 'label', header: 'Chỉ tiêu', value: ([, label]) => label, render: ([, label, hint]) => <span title={hint}>{label}</span> },
          { key: 'yellow', header: 'Vàng', title: 'Mức vàng', noFilter: true, noSort: true, render: ([k, , hint]) => input(common[`${k}_yellow`], String(DEF[`${k}_yellow`]), (v) => setCommon({ ...common, [`${k}_yellow`]: v }), hint) },
          { key: 'red', header: 'Đỏ', title: 'Mức đỏ', noFilter: true, noSort: true, render: ([k, , hint]) => input(common[`${k}_red`], String(DEF[`${k}_red`]), (v) => setCommon({ ...common, [`${k}_red`]: v }), hint) },
        ] satisfies GridColumn<(typeof ROWS)[number]>[]} />
      </Field>
      <Field label="Ngưỡng riêng một cửa hàng" hint={`Chọn cửa hàng rồi điền ô cần khác bộ chung; ô trống = theo chung (số mờ). ${overridden.length ? `Đang có ngưỡng riêng: ${overridden.join(', ')}.` : 'Chưa cửa hàng nào có ngưỡng riêng.'}`}>
        <select className="input" style={{ maxWidth: 320 }} value={shop} onChange={(e) => setShop(e.target.value)}>
          <option value="">— chọn cửa hàng —</option>
          {list.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}{overridden.includes(b.code) ? ' (có ngưỡng riêng)' : ''}</option>)}
        </select>
        {shop && (
          <>
          {/* // [2026-12-14 06:10 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <DataGrid rows={[...ROWS]} rowKey={([k]) => k} footerLabel={false} columns={[
            { key: 'label', header: `Chỉ tiêu (${shop})`, value: ([, label]) => label, render: ([, label, hint]) => <span title={hint}>{label}</span> },
            ...(['yellow', 'red'] as const).map((lv) => ({ key: lv, header: lv === 'yellow' ? 'Vàng' : 'Đỏ', noFilter: true, noSort: true,
              render: ([k, , hint]: (typeof ROWS)[number]) => input(shops[shop]?.[`${k}_${lv}`], String(commonOf(`${k}_${lv}`)), (v) => setShops({ ...shops, [shop]: { ...shops[shop], [`${k}_${lv}`]: v } }), hint) })),
          ] satisfies GridColumn<(typeof ROWS)[number]>[]} />
          </>
        )}
      </Field>
      <Field label="Tài khoản chi phí (đầu số)" hint="Ô Chi phí cao cộng phát sinh Nợ − Có của các tài khoản này CÓ GHI CHI NHÁNH (chi phí chung công ty không phân bổ). Cách nhau dấu phẩy; trống = không xét chi phí.">
        <input className="input" style={{ maxWidth: 240 }} value={acc} disabled={!writable} onChange={(e) => setAcc(e.target.value)} />
      </Field>
      {save.error && <ErrorBox error={errorText(save.error)} />}
      {writable && <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Ghi ngưỡng cảnh báo</button>
        {save.isSuccess && <span className="muted">Đã ghi.</span>}
      </div>}
    </div>
  );
}
