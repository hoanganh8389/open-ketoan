// [2026-12-12 12:30 AM Nguyễn Văn Thủy] SSCS — MH39 SO SÁNH CHÍNH SÁCH GIỮA CÁC CHI NHÁNH (yêu cầu mục 9):
//   một hàng thanh lọc: Mua hàng / Bán hàng · nhãn hàng · ngày · chi nhánh · "Chỉ dòng khác nhau" (mặc định bật);
//   bảng: mỗi chính sách một dòng, mỗi chi nhánh một cột — ✓ được áp, — không áp, số riêng (hạn mức, chỉ tiêu) ghi số; dòng khác nhau tô nền (đóng góp)
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { POLICY_LABEL, type Policy } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { ListPicker } from '@/components/pickers';
import { NgayInput } from '@/components/NgayInput';
import { api, errorText } from '@/lib/api';
import { ruleText } from './quyTac';
import { dmy } from '../chung';
import '../mua-hang.css';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: bố cục chung như MH11 (ThanhDanhSach): thẻ Mua hàng · Bán hàng, ô Chi nhánh dạng cây, Ngày · Chỉ dòng khác nhau bên trái, nhãn hàng vào ngăn Bộ lọc (đóng góp)
import { TheDanhSach, ThanhDanhSach, useBoLoc } from '@/components/khung';

interface Dong {
  key: string; name: string; kind: string; kindTitle?: string; partnerCode?: string; contractCode?: string; brandCode?: string; skuCount: number;
  branches: string[]; values?: Record<string, number>; validFrom?: string | null; validTo?: string | null; rule?: Record<string, unknown>; scope?: Record<string, unknown>;
}
interface KetQua { at: string; side: 'purchase' | 'sale'; branches: { code: string; name: string }[]; rows: Dong[] }
const SIDE_DS = [['purchase', 'Mua hàng'], ['sale', 'Bán hàng']] as const;
const homNay = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const trieu = (n: number) => `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;

/** Ô của một chi nhánh: '' = không áp; '✓' = áp; số = số riêng của chi nhánh. */
const oCua = (r: Dong, cn: string) => {
  if (r.values) { const v = r.values[cn]; return v === undefined ? '' : trieu(Number(v)); }
  return !r.branches.length || r.branches.includes(cn) ? '✓' : '';
};

export function SoSanhChinhSachPage() {
  const [side, setSide] = useState<'purchase' | 'sale'>('purchase');
  const [brand, setBrand] = useState('');
  const [at, setAt] = useState(homNay());
  const [cn, setCn] = useState('');
  const [chiKhac, setChiKhac] = useState(true);
  // [2026-12-15 11:03 AM Võ Hoàng] PHASE-047 — S047-40: §3g — Ngày · Chỉ dòng khác nhau từ `trai` vào ngăn Bộ lọc (ngày giữ mặc định hôm nay: ngày xét hiệu lực, không phải kỳ); dòng đếm xuống trên bảng (đóng góp)
  const bl = useBoLoc({ brand, at, chiKhac }, (v) => { setBrand(v.brand); setAt(v.at || homNay()); setChiKhac(v.chiKhac); }, { brand: '', at: homNay(), chiKhac: true });
  const brands = useQuery({ queryKey: ['item-classes', 'brand'], queryFn: () => api.get<{ code: string; name: string; isActive: boolean }[]>('/api/v1/item-classes/brand'), staleTime: 300_000 });
  const q = useQuery({ queryKey: ['mua-hang', 'policy-compare', side, brand, at], queryFn: () => api.get<KetQua>('/api/v1/purchase/reports/policy-compare', { side, brand: brand || undefined, at }) });
  const d = q.data;
  // Chi nhánh: danh mục + mã có ghi trong chính sách mà danh mục không có (không để mất thông tin).
  const tatCaCn = useMemo(() => {
    const ds = [...(d?.branches ?? [])]; const co = new Set(ds.map((b) => b.code));
    for (const r of d?.rows ?? []) for (const c of [...r.branches, ...Object.keys(r.values ?? {})]) if (!co.has(c)) { co.add(c); ds.push({ code: c, name: `${c} (không có trong danh mục chi nhánh)` }); }
    return ds;
  }, [d]);
  const chon = cn ? cn.split(',') : [];
  const cnXet = tatCaCn.filter((b) => !chon.length || chon.includes(b.code));
  // Nhiều chi nhánh: gộp chi nhánh áp giống hệt nhau thành một cột (cột nhỏ trước, nhóm đông nhất cuối "Còn lại") — chọn ≤ 12 chi nhánh thì hiện từng cái.
  const cot = useMemo(() => {
    const rows = d?.rows ?? [];
    if (cnXet.length <= 12) return cnXet.map((b) => ({ key: b.code, nhan: b.code, ten: b.name, ma: [b.code] }));
    const nhom = new Map<string, { code: string; name: string }[]>();
    for (const b of cnXet) { const k = rows.map((r) => oCua(r, b.code)).join('|'); nhom.set(k, [...(nhom.get(k) ?? []), b]); }
    const ds = [...nhom.values()].sort((a, b) => a.length - b.length);
    return ds.map((g, i) => ({ key: g[0]!.code, ma: g.map((x) => x.code), ten: g.map((x) => x.name).slice(0, 30).join(', ') + (g.length > 30 ? ` … (${g.length})` : ''),
      nhan: g.length <= 3 ? g.map((x) => x.code).join(', ') : i === ds.length - 1 ? `Còn lại (${g.length} CN)` : `${g.length} chi nhánh` }));
  }, [d, cnXet.map((b) => b.code).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const dong = useMemo(() => (d?.rows ?? []).map((r) => {
    const o = cot.map((c) => oCua(r, c.ma[0]!));
    return { r, o, khac: new Set(o).size > 1 };
  }), [d, cot]);
  const hien = dong.filter((x) => !chiKhac || x.khac);
  const soKhac = dong.filter((x) => x.khac).length;
  const noiDung = (r: Dong) => (side === 'purchase' && r.rule ? ruleText({ kind: r.kind as Policy['kind'], rule: r.rule, scope: (r.scope ?? {}) as Policy['scope'] }) : r.kindTitle ?? r.kind);
  const loai = (r: Dong) => (side === 'purchase' ? POLICY_LABEL[r.kind as Policy['kind']] ?? r.kind : r.kindTitle ?? r.kind);
  const hieuLuc = (r: Dong) => (r.validFrom || r.validTo ? `${r.validFrom ? dmy(r.validFrom) : '…'} – ${r.validTo ? dmy(r.validTo) : '…'}` : '');

  return (
    <div className="page">
      <PageHeader title="So sánh chính sách giữa các chi nhánh" code="MH39" />
      {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: thẻ + thanh nút chung thay hàng nút đoạn / ô lọc (đóng góp) */}
      <div className="card">
        <TheDanhSach ds={SIDE_DS} chon={side} onChon={setSide} />
        <ThanhDanhSach inDs={false} lamMoi={() => void q.refetch()}
          chiNhanh={{ value: cn, onChange: setCn }}
          boLoc={bl.boLoc(<>
            <label className="row" style={{ gap: 6, alignItems: 'center' }} title="Chính sách đang hiệu lực tại ngày này"><span className="muted">Ngày</span><NgayInput className="input" style={{ width: 140 }} value={bl.nhap.at} onChange={(e) => bl.dat('at', e.target.value || homNay())} /></label>
            <label className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={bl.nhap.chiKhac} onChange={(e) => bl.dat('chiKhac', e.target.checked)} />Chỉ dòng khác nhau</label>
            <ListPicker value={bl.nhap.brand} onChange={(v) => bl.dat('brand', v)} placeholder="Mọi nhãn hàng" items={(brands.data ?? []).filter((b) => b.isActive).map((b) => ({ code: b.code, name: b.name }))} />
          </>)} />
        {d && <div style={{ margin: '0 12px 6px' }}><span className="muted" style={{ fontSize: 12.5 }}>{d.rows.length} chính sách · <b className={soKhac ? 'mh-warn' : 'mh-ok'}>{soKhac} khác nhau</b> · {cnXet.length} chi nhánh{cot.length < cnXet.length ? `, gộp ${cot.length} nhóm áp giống nhau` : ''}</span></div>}
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : d && (
        <div style={{ overflow: 'auto', maxHeight: 'calc(100vh - 230px)', margin: '0 12px' }}>
          {/* vf-ngoai-le: ma trận so sánh chính sách theo chi nhánh: cột sinh theo chi nhánh, tô nền dòng lệch — bảng chung chưa có tô nền dòng theo điều kiện — [2026-12-14 08:30 PM Võ Hoàng] PHASE-047 S047-16 (đóng góp) */}
          <table className="mh-mini sscs" style={{ width: '100%' }}>
            <thead><tr>
              <th style={{ minWidth: 220 }}>Chính sách</th><th style={{ minWidth: 140 }}>Loại</th><th style={{ minWidth: 260 }}>Nội dung</th><th>Hiệu lực</th>
              {cot.map((c) => <th key={c.key} className="c" title={c.ten} style={{ minWidth: 80 }}>{c.nhan}</th>)}
            </tr></thead>
            <tbody>
              {hien.map(({ r, o, khac }) => (
                <tr key={r.key} style={khac ? { background: '#fff7e6' } : undefined}>
                  <td>{r.name}<div className="muted mono" style={{ fontSize: 11 }}>{r.key}{r.partnerCode ? ` · NCC ${r.partnerCode}` : ''}{r.contractCode ? ` · HĐ ${r.contractCode}` : ''}</div></td>
                  <td>{loai(r)}</td>
                  <td style={{ fontSize: 12.5 }}>{noiDung(r)}</td>
                  <td className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{hieuLuc(r)}</td>
                  {o.map((v, i) => <td key={cot[i]!.key} className="c" title={`${cot[i]!.nhan}: ${v ? (v === '✓' ? 'được áp' : v) : 'không áp'}`}>{v ? (v === '✓' ? <b className="mh-ok">✓</b> : <b>{v}</b>) : <span className="muted">—</span>}</td>)}
                </tr>))}
              {!hien.length && <tr><td colSpan={4 + cot.length} className="muted" style={{ padding: 12 }}>{d.rows.length ? 'Các chi nhánh đang áp chính sách giống nhau.' : 'Không có chính sách nào đang hiệu lực.'}</td></tr>}
            </tbody>
          </table>
        </div>)}
    </div>
  );
}
