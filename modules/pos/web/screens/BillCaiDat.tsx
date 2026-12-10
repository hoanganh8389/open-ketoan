/**
 * BH17 — khối ⑦ Bill máy bán (phiếu NT-BH-113): logo + website / Facebook in trên bill, chung cả công ty. Hai khoá của module pos ghi qua
 * PUT /api/v1/settings/values/:key (quyền settings:write, có lịch sử). Tên shop + SĐT in trên bill: mỗi shop tự khai ở màn Cài đặt của máy bán.
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-113: BH17 khai logo + website / Facebook in trên bill máy bán (đóng góp)
import { useEffect, useState } from 'react';
import { ErrorBox, Field, Loading, errorText, useApi, useCan, useMutation, useQuery, useQueryClient } from '@bizcity/ui-kit';

const K = { logo: 'bizcity.pos.receipt_logo_url', web: 'bizcity.pos.receipt_website' } as const;
const LOGO_OK = /^(https?:\/\/|\/)\S+$/i;

export function BillCaiDat() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const get = (key: string) => api.get<{ value: unknown }>(`/api/v1/settings/values/${key}`).then((r) => r.value).catch(() => null); // nuot-loi: khoá chưa ghi lần nào → coi như trống
  const cur = useQuery({ queryKey: ['setting', 'pos-receipt'], queryFn: async () => ({ logo: String((await get(K.logo)) ?? ''), web: String((await get(K.web)) ?? '') }) });
  const [logo, setLogo] = useState('');
  const [web, setWeb] = useState('');
  useEffect(() => { if (cur.data) { setLogo(cur.data.logo); setWeb(cur.data.web); } }, [cur.data]);
  const writable = can('settings:write');
  const logoErr = logo.trim() && !LOGO_OK.test(logo.trim()) ? 'Logo phải là đường dẫn ảnh bắt đầu bằng http://, https:// hoặc /' : '';
  const save = useMutation({
    mutationFn: async () => {
      if (!cur.data) return;
      if (logoErr) throw new Error(logoErr);
      const put = (key: string, value: unknown) => api.put(`/api/v1/settings/values/${key}`, { key, value });
      if (logo.trim() !== cur.data.logo) await put(K.logo, logo.trim());
      if (web.trim() !== cur.data.web) await put(K.web, web.trim());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['setting', 'pos-receipt'] }),
  });
  if (cur.isLoading) return <Loading />;
  if (cur.error) return <ErrorBox error={errorText(cur.error)} />;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Field label="Logo in trên đầu bill" hint="Đường dẫn ảnh logo (PNG / JPG / WEBP, nên nền trắng, ngang ≤ 600px). Trống = bill không in logo.">
        <input className="input" style={{ width: '100%' }} maxLength={500} placeholder="https://…/logo.png" value={logo} disabled={!writable} title={writable ? '' : 'Cần quyền settings:write'} onChange={(e) => setLogo(e.target.value)} />
        {logoErr && <div className="alert alert-bad" role="alert">{logoErr}</div>}
        {logo.trim() && !logoErr && <img src={logo.trim()} alt="Logo trên bill" style={{ maxHeight: 60, maxWidth: 240, marginTop: 6, objectFit: 'contain' }} />}
      </Field>
      <Field label="Website / Facebook in trên bill" hint="Một dòng, vd: thegioisua.com hoặc fb.com/tenshop. Trống = không in. Tên shop + số điện thoại: mỗi shop tự khai ở màn Cài đặt trên máy bán.">
        <input className="input" style={{ width: '100%' }} maxLength={200} placeholder="vd: fb.com/tenshop" value={web} disabled={!writable} title={writable ? '' : 'Cần quyền settings:write'} onChange={(e) => setWeb(e.target.value)} />
      </Field>
      {save.error && <ErrorBox error={errorText(save.error)} />}
      {writable && <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn btn-primary" disabled={save.isPending || !!logoErr} onClick={() => save.mutate()}>Ghi cài đặt bill</button>
        {save.isSuccess && <span className="muted">Đã ghi.</span>}
      </div>}
    </div>
  );
}
