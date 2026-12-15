// [2026-12-11 06:00 PM Nguyễn Văn Thủy] GIABAN — #20b GIÁ BÁN THEO TỶ LỆ LÃI (DM14):
//   TyLeLaiNhom    khai % lãi trên cây ngành → nhãn → nhóm; cấp không khai lấy % cấp trên (hiện mờ "theo …").
//   TinhGiaTheoLai xem trước giá đề xuất của một bảng giá (giá vốn bình quân × quy đổi × (1 + % lãi), × (1 + thuế bán ra), làm tròn gần nhất 500 đ — NT-DM-025); chọn dòng → Áp dụng
//                  ghi bằng lệnh ghi giá của bảng giá. Ô đã có giá cố định / đang lấy giá công ty không chọn sẵn (thứ tự ưu tiên) (đóng góp)
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Loading, Modal, NumInput } from '@/components/ui';
import { BarChart3 } from 'lucide-react';
import { BieuDoLaiThuc } from './BieuDoLaiThuc';
import { ExternalLink } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { money } from '@/lib/format';

// [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 (kế toán 15/12): giá làm gốc của giá bán cố định = giá mua NCC cao nhất (mọi NCC, mọi chi nhánh),
// chưa có thì giá vốn bình quân. Nguồn đi kèm để ghi rõ "lấy từ đâu" và bấm mở màn gốc: giá mua → MH38 lọc sẵn mã + NCC; giá vốn → ACC49 (đóng góp)
/** Nguồn giá làm gốc (cùng kiểu máy chủ gia-ty-le-lai.ts NguonGia). */
export type NguonGia =
  | { kind: 'ncc'; partnerCode: string | null; partnerName: string; branchCode: string; unit: string; price: number; incVat: boolean; rows: number }
  | { kind: 'von'; period: string };
/** Đường dẫn màn gốc của nguồn giá: MH38 Bảng giá mua (lọc mã, NCC) hoặc ACC49 Tính giá vốn. */
export function duongNguon(sku: string, s: NguonGia): string {
  if (s.kind === 'von') return '/nghiep-vu/tinh-gia-von';
  const q = new URLSearchParams({ sku });
  if (s.partnerCode) q.set('ncc', s.partnerCode);
  if (s.branchCode) q.set('cn', s.branchCode);
  return `/mua-hang/bang-gia-mua?${q.toString()}`;
}
/** Câu nguồn + link "Xem" mở màn gốc ở thẻ mới. */
export function NguonGiaLink({ sku, source, compact }: { sku: string; source: NguonGia; compact?: boolean }) {
  const { t } = useT();
  const cau = source.kind === 'von' ? t('ketoan:price.src_avg_cost', { period: source.period })
    : t(source.branchCode ? 'ketoan:price.src_supplier' : 'ketoan:price.src_supplier_all', {
      supplier: source.partnerCode ? `${source.partnerCode}${source.partnerName ? ` ${source.partnerName}` : ''}` : t('ketoan:price.src_general'),
      branch: source.branchCode, price: money(source.price), unit: source.unit,
    }) + (source.incVat ? ` ${t('ketoan:price.src_inc_vat')}` : '') + (source.rows > 1 ? ` — ${t('ketoan:price.src_highest_of', { n: source.rows })}` : '');
  const link = sku ? <a className="lk" data-view-ok href={duongNguon(sku, source)} target="_blank" rel="noreferrer"
    title={source.kind === 'ncc' ? t('ketoan:price.src_open_mh38') : t('ketoan:price.src_open_acc49')}>
    <ExternalLink size={12} /> {compact ? '' : t('ketoan:action.view')}</a> : null;
  return <span>{compact ? null : cau} {link}</span>;
}

interface Markup { kind: 'industry' | 'brand' | 'group'; code: string; name: string; parentCode: string | null; isActive: boolean; pct: number | null }
interface DongDeXuat { sku: string; name: string; unit: string; ratio: number; isDefault: boolean; cost: number | null; costPeriod: string; costFrom?: string; costSource?: NguonGia | null; pct: number | null; pctFrom: string; taxRate: number;
  suggested: number | null; price: number | null; companyPrice: number | null; preselect: boolean; reason: string }
const vnd = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toLocaleString('vi-VN'));
const key = (m: { kind: string; code: string }) => `${m.kind}|${m.code}`;

/** Gợi ý giá bán theo tỷ lệ lãi cho form khai mặt hàng (bước Bán hàng & giá). cost = giá vốn ĐVT gốc, chưa thuế. */
export type GoiYLai = ({ ok: true; pct: number; from: string; tax: number; cost: number; costFrom: string; costSource: NguonGia } | { ok: false; why: string }) & { node?: { kind: string; code: string } };
// [2026-12-14 07:10 PM Võ Hoàng] NGHIEM-THU — NT-DM-025: cùng công thức máy chủ (gia-ty-le-lai.ts giaCoDinh) — gần nhất 500 đ, điểm giữa lên (đóng góp)
// [2026-12-14 10:32 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 chốt Q1: × (1 + thuế bán ra) — bảng giá là giá đã gồm thuế (đóng góp)
/** Làm tròn gần nhất bội 500 đ, điểm giữa làm tròn lên (cùng công thức với máy chủ). */
export const tron500 = (v: number) => Math.floor(Math.round(v * 100) / 50000 + 0.5) * 500;
export const giaTheoLai = (g: Extract<GoiYLai, { ok: true }>, ratio: number) => tron500((g.cost * ratio * (100 + g.pct) * (100 + g.tax)) / 10000);

// [2026-12-11 08:30 PM Nguyễn Văn Thủy] GIABAN — form khai mặt hàng: % lãi theo nhóm → nhãn → ngành của mã; giá vốn bình quân nếu mã đã có,
// mặt hàng mới chưa có giá vốn thì lấy giá mua NCC khai ở bước Khai báo giá mua (quy chưa thuế, về ĐVT gốc) (đóng góp)
export function useGoiYLai(o: { sku: string; isNew: boolean; ownPct?: number | null; groupCode: string | null; brandCode: string | null; industryCode: string | null; taxRate: number;
  units: { unit: string; ratio: number }[]; ncc: { partnerCode: string; unit: string; price: number | null; incVat: boolean; taxCode?: string }[]; rateOf: (code: string) => number }): GoiYLai {
  const m = useQuery({ queryKey: ['sale-markups'], queryFn: () => api.get<Markup[]>('/api/v1/catalog/sale-markups'), staleTime: 60_000 });
  const c = useQuery({ queryKey: ['sale-markup-cost', o.sku], enabled: !o.isNew && Boolean(o.sku), queryFn: () => api.get<{ cost: number; period: string; from: string; source: NguonGia } | null>('/api/v1/catalog/sale-markups/cost', { sku: o.sku }) });
  const ds = m.data ?? [];
  let lay: { pct: number; from: string; node?: { kind: Markup['kind']; code: string } } | undefined = ([['group', o.groupCode, 'nhóm'], ['brand', o.brandCode, 'nhãn'], ['industry', o.industryCode, 'ngành']] as const)
    .map(([k, code, ten]) => { const x = code ? ds.find((y) => y.kind === k && y.code === code) : undefined; return x && x.pct !== null ? { pct: x.pct, from: `${ten} ${x.name}`, node: { kind: x.kind, code: x.code } } : null; }).find(Boolean) ?? undefined;
  const nhom = o.groupCode ? { kind: 'group', code: o.groupCode } : undefined;
  // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — % khai trên mặt hàng thắng % nhóm / nhãn / ngành (0242) (đóng góp)
  if (o.ownPct !== null && o.ownPct !== undefined) lay = { pct: o.ownPct, from: 'khai trên mặt hàng', node: lay?.node ?? (o.groupCode ? { kind: 'group', code: o.groupCode } : undefined) };
  if (!lay) return { ok: false, node: nhom, why: m.isLoading ? '' : 'Chưa có tỷ lệ lãi: khai ở ô Tỷ lệ lãi yêu cầu, hoặc theo nhóm hàng (Bảng giá bán › Tỷ lệ lãi theo nhóm hàng).' };
  // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027: mã đã lưu → máy chủ (giá mua NCC cao nhất, chưa có thì giá vốn bình quân); mã đang khai mới →
  //   giá NCC cao nhất trong các dòng Giá mua đang gõ trên form (quy chưa thuế, về ĐVT gốc) — lưu xong máy chủ tính lại theo mọi chi nhánh (đóng góp)
  if (c.data) return { ok: true, ...lay, tax: o.taxRate, cost: c.data.cost, costFrom: c.data.from, costSource: c.data.source };
  if (o.isNew) {
    let best: { cost: number; source: Extract<NguonGia, { kind: 'ncc' }> } | undefined; let n = 0;
    for (const r of o.ncc) {
      const ratio = o.units.find((u) => u.unit === r.unit)?.ratio || 1;
      if (!(r.price && r.price > 0)) continue;
      n++;
      const thue = r.taxCode ? o.rateOf(r.taxCode) : o.taxRate;
      const cost = (r.incVat ? r.price / (1 + thue / 100) : r.price) / ratio;
      if (!best || cost > best.cost) best = { cost, source: { kind: 'ncc', partnerCode: r.partnerCode || null, partnerName: '', branchCode: '', unit: r.unit, price: r.price, incVat: r.incVat, rows: 0 } };
    }
    if (best) { best.source.rows = n; return { ok: true, ...lay, tax: o.taxRate, cost: best.cost, costFrom: '', costSource: best.source }; }
  }
  return { ok: false, node: lay.node, why: c.isLoading ? '' : 'Chưa khai giá mua NCC và chưa có giá vốn bình quân — chưa có giá bán cố định' };
}

export function TyLeLaiNhom({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['sale-markups'], queryFn: () => api.get<Markup[]>('/api/v1/catalog/sale-markups') });
  const [sua, setSua] = useState<Map<string, number | null>>(new Map());
  const [tim, setTim] = useState('');
  // [2026-12-11 10:00 PM Nguyễn Văn Thủy] GIABAN — bấm biểu đồ ở dòng: xem lãi thực tế của cấp đó, "Lấy trung vị" điền vào ô % (đóng góp)
  const [xem, setXem] = useState<Markup | null>(null);
  const datPct = (m: Markup, n: number | null) => setSua((x) => { const y = new Map(x); if (n === m.pct || (n === null && m.pct === null)) y.delete(key(m)); else y.set(key(m), n); return y; });
  const ghi = useMutation({
    mutationFn: () => api.put<{ changed: number }>('/api/v1/catalog/sale-markups', { rows: [...sua.entries()].map(([k, pct]) => { const [kind, ...c] = k.split('|'); return { kind, code: c.join('|'), pct }; }) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['sale-markups'] }); void qc.invalidateQueries({ queryKey: ['markup-preview'] }); onClose(); },
  });
  const ds = useMemo(() => (q.data ?? []).filter((m) => m.isActive), [q.data]);
  const pctOf = (m: Markup) => (sua.has(key(m)) ? sua.get(key(m))! : m.pct);
  const by = (kind: Markup['kind'], parent: string | null) => ds.filter((m) => m.kind === kind && (kind === 'industry' || m.parentCode === parent)).sort((a, b) => a.name.localeCompare(b.name));
  const k = tim.trim().toLowerCase();
  const khop = (m: Markup) => !k || `${m.code} ${m.name}`.toLowerCase().includes(k);
  const dong: { m: Markup; cap: number; theo: string | null }[] = [];
  for (const ng of by('industry', null)) {
    const nhanList = by('brand', ng.code);
    const conKhop = khop(ng) || nhanList.some((n) => khop(n) || by('group', n.code).some(khop));
    if (!conKhop) continue;
    dong.push({ m: ng, cap: 0, theo: null });
    for (const nh of nhanList) {
      const nhomList = by('group', nh.code);
      if (k && !khop(ng) && !khop(nh) && !nhomList.some(khop)) continue;
      dong.push({ m: nh, cap: 1, theo: pctOf(ng) !== null ? `ngành ${pctOf(ng)}%` : null });
      for (const g of nhomList) if (!k || khop(ng) || khop(nh) || khop(g)) dong.push({ m: g, cap: 2, theo: pctOf(nh) !== null ? `nhãn ${pctOf(nh)}%` : pctOf(ng) !== null ? `ngành ${pctOf(ng)}%` : null });
    }
  }
  return (
    <Modal title="Tỷ lệ lãi theo nhóm hàng" onClose={onClose} helpKey="bang-gia"
      footer={<><span className="muted" style={{ marginRight: 'auto', fontSize: 12 }}>Giá đề xuất = giá vốn × (1 + % lãi) × (1 + thuế bán ra), làm tròn gần nhất 500 đ. Cấp để trống lấy % của cấp trên.</span>
        <button className="btn btn-primary" disabled={!sua.size || ghi.isPending} title={!sua.size ? 'Chưa sửa ô nào' : undefined} onClick={() => ghi.mutate()}>Ghi{sua.size ? ` (${sua.size})` : ''}</button>
        <button className="btn" onClick={onClose}>Đóng</button></>}>
      <div className="full">
      <ErrorBox error={q.error ? errorText(q.error) : ghi.error ? errorText(ghi.error) : null} />
      <input className="input" style={{ width: 320, marginBottom: 8 }} placeholder="Tìm ngành, nhãn, nhóm…" value={tim} onChange={(e) => setTim(e.target.value)} />
      {q.isLoading ? <Loading /> : (
        <div style={{ maxHeight: '60vh', overflow: 'auto' }}>
          <table className="mh-mini tll-bang" style={{ width: '100%' }}>
            <thead><tr><th>Ngành / nhãn / nhóm hàng</th><th className="num" style={{ width: 140 }}>% lãi</th><th style={{ width: 150 }}>Đang áp</th><th style={{ width: 44 }} /></tr></thead>
            <tbody>{dong.map(({ m, cap, theo }) => {
              const v = pctOf(m);
              return (
                <tr key={key(m)} className={cap === 0 ? 'tll-nganh' : ''}>
                  <td style={{ paddingLeft: 8 + cap * 18 }}>{m.name} <span className="muted mono" style={{ fontSize: 11 }}>{m.code}</span></td>
                  <td className="num"><NumInput value={v} decimals={2} blankZero={false} onChange={(n) => datPct(m, n)} /></td>
                  <td className="muted" style={{ fontSize: 12 }}>{v !== null ? <b className="mh-ok">{v}%</b> : theo ? `theo ${theo}` : 'chưa khai'}</td>
                  <td><button type="button" className="btn btn-xs" title="Xem lãi thực tế các mã của cấp này (biểu đồ) trước khi khai %" onClick={() => setXem(m)}><BarChart3 size={14} /></button></td>
                </tr>);
            })}
              {!dong.length && <tr><td colSpan={4} className="muted">Không có nhóm hàng khớp.</td></tr>}</tbody>
          </table>
        </div>)}
      </div>
      {xem && <BieuDoLaiThuc kind={xem.kind} code={xem.code} onClose={() => setXem(null)} onPick={(n) => datPct(xem, n)} />}
    </Modal>
  );
}

export function TinhGiaTheoLai({ code, name, onClose }: { code: string; name: string; onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['markup-preview', code], queryFn: () => api.get<{ isCompany: boolean; rows: DongDeXuat[] }>(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/markup-preview`) });
  const [chon, setChon] = useState<Set<string> | null>(null);
  const [loc, setLoc] = useState<'tinh-duoc' | 'tat-ca' | 'khong-tinh'>('tinh-duoc');
  const [khai, setKhai] = useState(false);
  const [tim, setTim] = useState('');
  const rows = q.data?.rows ?? [];
  const sel = chon ?? new Set(rows.filter((r) => r.preselect).map((r) => `${r.sku}|${r.unit}`));
  const tk = tim.trim().toLowerCase();
  const hien = rows.filter((r) => (loc === 'tat-ca' ? true : loc === 'tinh-duoc' ? r.suggested !== null : r.suggested === null) && (!tk || `${r.sku} ${r.name}`.toLowerCase().includes(tk)));
  const ap = useMutation({
    mutationFn: () => api.put<{ saved: number }>(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/prices`, { rows: rows.filter((r) => sel.has(`${r.sku}|${r.unit}`) && r.suggested !== null).map((r) => ({ sku: r.sku, unit: r.unit, price: r.suggested })) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['price-rows', code] }); void qc.invalidateQueries({ queryKey: ['price-lists'] }); void qc.invalidateQueries({ queryKey: ['markup-preview', code] }); onClose(); },
  });
  const doi = (k: string) => { const s = new Set(sel); if (s.has(k)) s.delete(k); else s.add(k); setChon(s); };
  const tinhDuoc = rows.filter((r) => r.suggested !== null);
  const soChon = rows.filter((r) => sel.has(`${r.sku}|${r.unit}`) && r.suggested !== null).length;
  return (
    <Modal wide title={`Tính giá theo tỷ lệ lãi — ${name}`} onClose={onClose} helpKey="bang-gia"
      footer={<><span className="muted" style={{ marginRight: 'auto', fontSize: 12 }}>Ô đã có giá và ô đang lấy giá công ty không chọn sẵn — tích nếu muốn ghi đè.</span>
        <button className="btn btn-primary" disabled={!soChon || ap.isPending} title={!soChon ? 'Chưa chọn dòng nào có giá đề xuất' : undefined} onClick={() => ap.mutate()}>Áp dụng {soChon} dòng</button>
        <button className="btn" onClick={onClose}>Đóng</button></>}>
      <div className="full">
      <ErrorBox error={q.error ? errorText(q.error) : ap.error ? errorText(ap.error) : null} />
      {q.isLoading ? <Loading /> : <>
        <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
          <select className="select input" style={{ width: 'auto' }} value={loc} onChange={(e) => setLoc(e.target.value as typeof loc)}>
            <option value="tinh-duoc">Tính được ({tinhDuoc.length})</option><option value="khong-tinh">Chưa tính được ({rows.length - tinhDuoc.length})</option><option value="tat-ca">Tất cả ({rows.length})</option>
          </select>
          <button type="button" className="btn btn-sm" onClick={() => setChon(new Set(tinhDuoc.map((r) => `${r.sku}|${r.unit}`)))}>Chọn hết</button>
          <button type="button" className="btn btn-sm" onClick={() => setChon(new Set())}>Bỏ chọn</button>
          <input className="input" style={{ width: 240 }} placeholder="Tìm mã, tên hàng…" value={tim} onChange={(e) => setTim(e.target.value)} />
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-sm" onClick={() => setKhai(true)}>Tỷ lệ lãi theo nhóm hàng</button>
        </div>
        <div style={{ maxHeight: '58vh', overflow: 'auto' }}>
          <table className="mh-mini" style={{ width: '100%' }}>
            <thead><tr><th style={{ width: 28 }} /><th>Mã hàng</th><th>Tên hàng</th><th>ĐVT</th><th className="num" title={t('ketoan:price.base_col_tip')}>{t('ketoan:price.base_col')}</th><th className="num">% lãi</th><th className="num">Thuế</th><th className="num">Giá đề xuất</th><th className="num">Giá đang có</th>{!q.data?.isCompany && <th className="num">Giá công ty</th>}<th>Ghi chú</th></tr></thead>
            <tbody>{hien.slice(0, 2000).map((r) => {
              const k = `${r.sku}|${r.unit}`;
              return (
                <tr key={k} className={r.suggested === null ? 'muted' : ''}>
                  <td>{r.suggested !== null && <input type="checkbox" checked={sel.has(k)} onChange={() => doi(k)} />}</td>
                  <td className="mono">{r.sku}</td><td>{r.name}</td><td>{r.unit}</td>
                  <td className="num" title={r.costFrom || undefined}>{vnd(r.cost)}{r.costSource && <> <NguonGiaLink sku={r.sku} source={r.costSource} compact /></>}</td>
                  <td className="num" title={r.pctFrom ? `Theo ${r.pctFrom}` : undefined}>{r.pct === null ? '' : `${r.pct}%`}</td>
                  <td className="num">{r.cost === null ? '' : `${r.taxRate}%`}</td>
                  <td className="num"><b>{vnd(r.suggested)}</b></td>
                  <td className={`num ${r.price !== null && r.suggested !== null && r.price !== r.suggested ? 'mh-warn' : ''}`}>{vnd(r.price)}</td>
                  {!q.data?.isCompany && <td className="num muted">{vnd(r.companyPrice)}</td>}
                  <td className="muted" style={{ fontSize: 12 }}>{r.reason}</td>
                </tr>);
            })}
              {!hien.length && <tr><td colSpan={11} className="muted">{loc === 'tinh-duoc' ? 'Chưa dòng nào tính được — khai tỷ lệ lãi theo nhóm hàng và tính giá vốn kỳ trước.' : 'Không có dòng nào.'}</td></tr>}</tbody>
          </table>
          {hien.length > 2000 && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Đang hiện 2.000 / {hien.length.toLocaleString('vi-VN')} dòng — Áp dụng vẫn ghi đủ mọi dòng đã chọn.</div>}
        </div>
      </>}
      </div>
      {khai && <TyLeLaiNhom onClose={() => setKhai(false)} />}
    </Modal>
  );
}
