// [2026-12-30 12:40 PM Nguyễn Văn Thủy] VONG-DOI — HT12 · Vòng đời chứng từ: mỗi loại chứng từ một danh sách khâu (tên tự đặt, mã quyền chọn trong quyền đã khai,
//   bật / tắt, ngưỡng tiền, chi nhánh), bản chung + bản riêng chi nhánh, Nhập / Xuất Excel. Ai làm khâu = vai trò được tích mã quyền đó (đóng góp)
/**
 * Vòng đời chứng từ. Đọc: GET /api/v1/vong-doi. Lưu: PUT /api/v1/vong-doi/:type (phát hành bản mới của chính sách VONGDOI.<LOẠI>[.<CN>], có hiệu lực, lý do).
 * Bật / tắt quy trình = bật / tắt dòng. Khâu đầu (Ghi nháp & trình duyệt) và khâu cuối (Duyệt cuối) luôn có; tắt hết khâu giữa thì Trình duyệt → Duyệt cuối.
 * Khâu có sẵn của phân hệ (khoá mã quyền) chỉ đổi tên / bật / ngưỡng; khâu tự thêm chọn mã quyền nào cũng được trong quyền đã khai.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { DataGrid, ErrorBox, Loading, Modal, NgayInput, docExcel, errorText, luuExcel, useApi, useKhoaQuyen, useQuery, useQueryClient } from '@ketoan/ui-kit';
import type { ExcelO } from '@ketoan/ui-kit';
import type { MatrixData } from '../lib/matrix';
import type { DonVi } from '../lib/cay-phan-cong';
import { VaiCoQuyen } from './TrinhDuyetChung';

interface Khau { key: string; label: string; permission: string; enabled: boolean; minAmount?: number; branchCodes?: string[]; coDinh?: boolean; ghiChu?: string }
interface Cuoi { label: string; permission: string; ghiSo: boolean }
interface Ban { branchCode: string | null; khau: Khau[]; cuoi: Cuoi; nguon: { policyKey: string; version: number; effectiveFrom: string | null } | null }
interface Loai { type: string; label: string; module: string; moduleLabel: string; themKhau: boolean; ghiChu?: string; lap: { label: string; permission: string }; cuoi: Cuoi; ban: Ban[] }

const tien = (n: number) => n.toLocaleString('vi-VN');
const homNay = () => new Date().toLocaleDateString('sv-SE');
const Hoi = ({ text }: { text: string }) => <span className="hoi-nho" title={text} aria-label={text}>?</span>;
/** Mã khâu tự thêm: chữ thường không dấu từ tên, không trùng. */
/** Phần so sánh / lưu của khâu (bỏ ghi chú hiển thị). */
const lot = (ks: Khau[]) => ks.map(({ ghiChu: _g, coDinh: _c, ...k }) => k);
const maMoi = (ten: string, co: string[]) => {
  const goc = ten.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'khau';
  let k = goc; let i = 2;
  while (co.includes(k)) k = `${goc}-${i++}`;
  return k;
};

type Dong = { kieu: 'dau' | 'giua' | 'cuoi'; i: number; k?: Khau };

export function VongDoiTab({ matrix }: { matrix?: MatrixData }) {
  const api = useApi();
  const qc = useQueryClient();
  const khoaGhi = useKhoaQuyen()('settings:write');
  const ds = useQuery({ queryKey: ['phan-quyen', 'vong-doi'], queryFn: () => api.get<{ items: Loai[] }>('/api/v1/vong-doi') });
  const branches = useQuery({ queryKey: ['phan-quyen', 'branches'], queryFn: () => api.get<DonVi[]>('/api/v1/branches') });
  const [chon, setChon] = useState<string>('');
  const [cn, setCn] = useState<string>('');
  const [khau, setKhau] = useState<Khau[]>([]);
  const [cuoiTen, setCuoiTen] = useState('');
  const [goc, setGoc] = useState('');
  const [ngay, setNgay] = useState(homNay());
  const [lyDo, setLyDo] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const [bao, setBao] = useState<string | null>(null);
  const [ban, setBan] = useState(false);
  const [nhap, setNhap] = useState<{ type: string; branchCode: string | null; label: string; khau: Khau[]; finalLabel?: string }[] | null>(null);
  const tep = useRef<HTMLInputElement>(null);

  const items = ds.data?.items ?? [];
  const loai = items.find((l) => l.type === chon) ?? items[0];
  const banDangCo = loai?.ban.find((b) => (b.branchCode ?? '') === cn);
  useEffect(() => {
    if (!loai) return;
    const b = loai.ban.find((x) => (x.branchCode ?? '') === cn) ?? loai.ban[0]!;
    setKhau(b.khau.map((k) => ({ ...k }))); setCuoiTen(b.cuoi.label);
    setGoc(JSON.stringify([lot(b.khau), b.cuoi.label])); setLoi(null);
  }, [loai?.type, cn, ds.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const nhomQuyen = useMemo(() => {
    const m = new Map<string, { key: string; label: string }[]>();
    for (const p of matrix?.permissions ?? []) { const a = m.get(p.module) ?? []; a.push({ key: p.key, label: p.label }); m.set(p.module, a); }
    return [...m.entries()].sort(([a], [b]) => Number(b === loai?.module) - Number(a === loai?.module) || a.localeCompare(b));
  }, [matrix, loai?.module]);
  const tenQuyen = (k: string) => matrix?.permissions.find((p) => p.key === k)?.label ?? k;

  if (ds.isLoading) return <Loading />;
  if (ds.error) return <ErrorBox error={errorText(ds.error)} />;
  if (!loai) return <div className="card card-body muted">Chưa có loại chứng từ nào đăng ký vòng đời.</div>;

  const doi = JSON.stringify([lot(khau), cuoiTen]) !== goc;
  const hoanTac = () => { const b = loai.ban.find((x) => (x.branchCode ?? '') === cn) ?? loai.ban[0]!; setKhau(b.khau.map((k) => ({ ...k }))); setCuoiTen(b.cuoi.label); };
  const sua = (i: number, f: (k: Khau) => void) => { setBao(null); setKhau((x) => x.map((k, j) => { const n = { ...k }; if (j === i) f(n); return n; })); };
  const doiCho = (i: number, d: -1 | 1) => setKhau((x) => { const n = [...x]; const j = i + d; if (j < 0 || j >= n.length) return x; [n[i], n[j]] = [n[j]!, n[i]!]; return n; });
  const them = () => { const label = 'Khâu mới'; setKhau((x) => [...x, { key: maMoi(label, x.map((k) => k.key)), label, permission: loai.cuoi.permission, enabled: true }]); };

  const ghi = async (type: string, branchCode: string | null, ks: Khau[], finalLabel?: string) => api.put(`/api/v1/vong-doi/${encodeURIComponent(type)}`, {
    type, ...(branchCode ? { branchCode } : {}), finalLabel,
    khau: ks.map((k) => ({ key: k.key, label: k.label.trim(), permission: k.permission, enabled: k.enabled, ...(k.minAmount ? { minAmount: k.minAmount } : {}), ...(k.branchCodes?.length ? { branchCodes: k.branchCodes } : {}) })),
    effectiveFrom: ngay, ...(lyDo.trim() ? { reason: lyDo.trim() } : {}),
  });
  const luu = async () => {
    setLoi(null); setBan(true);
    try {
      await ghi(loai.type, cn || null, khau, cuoiTen.trim() || undefined);
      await qc.invalidateQueries({ queryKey: ['phan-quyen', 'vong-doi'] });
      setBao(`Đã lưu vòng đời ${loai.label}${cn ? ` — riêng ${cn}` : ''}.`); setLyDo('');
    } catch (e) { setLoi(errorText(e)); } finally { setBan(false); }
  };

  // ── Excel ────────────────────────────────────────────────────────────────────────────────────────────────────────
  const COT = ['Mã loại', 'Loại chứng từ', 'Áp cho', 'Thứ tự', 'Mã khâu', 'Tên khâu', 'Mã quyền', 'Bật', 'Từ số tiền', 'Chi nhánh áp dụng', 'Khâu có sẵn'];
  const xuat = async () => {
    const rows: ExcelO[][] = [COT];
    for (const l of items) for (const b of l.ban) {
      const ap = b.branchCode ?? 'Chung';
      b.khau.forEach((k, i) => rows.push([l.type, l.label, ap, i + 1, k.key, k.label, k.permission, k.enabled ? 'Có' : 'Không', k.minAmount ?? null, (k.branchCodes ?? []).join(', '), k.coDinh ? 'Có' : '']));
      rows.push([l.type, l.label, ap, 'Cuối', 'cuoi', b.cuoi.label, b.cuoi.permission, 'Có', null, '', 'Có']);
    }
    await luuExcel(`Vong-doi-chung-tu-${homNay()}.xlsx`, [{ name: 'Vòng đời', rows, widths: [20, 30, 10, 8, 14, 30, 32, 6, 14, 20, 10], headerRows: [0] }]);
  };
  const chonTep = async (f: File | undefined) => {
    if (!f) return;
    setLoi(null); setBao(null);
    try {
      const rows = (await docExcel(f))[0]?.rows ?? [];
      const dau = rows.findIndex((r) => String(r[0] ?? '').trim() === 'Mã loại');
      if (dau < 0) throw new Error('Tệp không có dòng tiêu đề "Mã loại" — dùng tệp Xuất Excel của màn này làm mẫu');
      const nhom = new Map<string, { type: string; branchCode: string | null; label: string; khau: Khau[]; finalLabel?: string }>();
      for (const r of rows.slice(dau + 1)) {
        const type = String(r[0] ?? '').trim(); if (!type) continue;
        const l = items.find((x) => x.type === type);
        if (!l) throw new Error(`Mã loại "${type}" không có trong hệ thống`);
        const ap = String(r[2] ?? '').trim(); const branchCode = !ap || ap === 'Chung' ? null : ap;
        const g = nhom.get(`${type}|${branchCode ?? ''}`) ?? { type, branchCode, label: l.label, khau: [] };
        nhom.set(`${type}|${branchCode ?? ''}`, g);
        const ma = String(r[4] ?? '').trim(); const ten = String(r[5] ?? '').trim();
        if (ma === 'cuoi') { g.finalLabel = ten || undefined; continue; }
        const tu = Number(String(r[8] ?? '').replace(/\D/g, '')) || 0;
        const cns = String(r[9] ?? '').split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
        g.khau.push({ key: ma || maMoi(ten, g.khau.map((k) => k.key)), label: ten, permission: String(r[6] ?? '').trim(), enabled: /^(có|co|x|1|true|bật)$/i.test(String(r[7] ?? '').trim()), ...(tu ? { minAmount: tu } : {}), ...(cns.length ? { branchCodes: cns } : {}) });
      }
      setNhap([...nhom.values()]);
    } catch (e) { setLoi(errorText(e)); } finally { if (tep.current) tep.current.value = ''; }
  };
  const apNhap = async () => {
    if (!nhap) return;
    setBan(true); setLoi(null);
    let so = 0;
    try {
      for (const g of nhap) { await ghi(g.type, g.branchCode, g.khau, g.finalLabel); so++; }
      await qc.invalidateQueries({ queryKey: ['phan-quyen', 'vong-doi'] });
      setBao(`Đã nhập ${so} vòng đời từ Excel.`); setNhap(null);
    } catch (e) { setLoi(`Đã ghi ${so} / ${nhap.length}. ${errorText(e)}`); } finally { setBan(false); }
  };

  const nhomLoai = [...new Set(items.map((l) => l.moduleLabel))];
  const soBat = (l: Loai) => l.ban[0]!.khau.filter((k) => k.enabled).length;
  const dong: Dong[] = [{ kieu: 'dau', i: -1 }, ...khau.map((k, i) => ({ kieu: 'giua' as const, i, k })), { kieu: 'cuoi', i: khau.length }];
  const cnRieng = loai.ban.filter((b) => b.branchCode).map((b) => b.branchCode!);

  return (
    <div className="card card-body" style={{ marginBottom: 12 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <h3 style={{ margin: 0, flex: 1 }}>Vòng đời chứng từ <Hoi text={'Mọi chứng từ: Ghi nháp → Trình duyệt → các khâu đang bật (theo thứ tự) → Duyệt cuối (có hạch toán thì đồng thời ghi sổ).\nAi làm một khâu = người có vai trò được tích mã quyền của khâu, tại chi nhánh của phiếu.\nTắt khâu = bỏ khâu khỏi quy trình. Từ số tiền: khâu chỉ áp khi tổng tiền phiếu đạt ngưỡng.\nSửa phiếu chưa Duyệt cuối thì quy trình chạy lại từ đầu.'} /></h3>
        <button type="button" className="btn btn-sm" onClick={() => void xuat()}>Xuất Excel</button>
        <button type="button" className="btn btn-sm" disabled={!!khoaGhi} title={khoaGhi ?? 'Nhập lại tệp đã xuất (sửa tên, bật, mã quyền, ngưỡng) — xem trước rồi mới ghi'} onClick={() => tep.current?.click()}>Nhập Excel</button>
        <input ref={tep} type="file" accept=".xlsx,.xls" hidden onChange={(e) => void chonTep(e.target.files?.[0])} />
      </div>
      {loi ? <ErrorBox error={loi} /> : null}
      {bao ? <div style={{ color: '#15803d', marginBottom: 6 }}>{bao}</div> : null}
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ width: 230, flex: '0 0 230px', border: '1px solid var(--border, #e5e7eb)', borderRadius: 6, maxHeight: 560, overflow: 'auto' }}>
          {nhomLoai.map((m) => (
            <div key={m}>
              <div className="muted" style={{ padding: '6px 10px', fontSize: 12, fontWeight: 600, background: 'var(--bg-soft, #f8fafc)' }}>{m}</div>
              {items.filter((l) => l.moduleLabel === m).map((l) => (
                <button key={l.type} type="button" onClick={() => { setChon(l.type); setCn(''); setBao(null); }}
                  style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 6, padding: '6px 10px', border: 0, textAlign: 'left', cursor: 'pointer',
                    background: l.type === loai.type ? 'var(--base-soft, #e0f2fe)' : 'transparent', fontWeight: l.type === loai.type ? 600 : 400 }}>
                  <span>{l.label}</span>
                  <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }} title="Số khâu giữa đang bật (bản chung)">{soBat(l)} khâu</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
            <b style={{ fontSize: 15 }}>{loai.label}</b>
            <select className="input" value={cn} onChange={(e) => { setCn(e.target.value); setBao(null); }} title="Bản chung áp mọi chi nhánh; bản riêng một chi nhánh thắng bản chung">
              <option value="">Chung toàn đơn vị</option>
              {cnRieng.map((c) => <option key={c} value={c}>Riêng {c}</option>)}
              {(branches.data ?? []).filter((b) => b.isActive && !cnRieng.includes(b.code)).map((b) => <option key={b.code} value={b.code}>+ Riêng {b.code} · {b.name}</option>)}
            </select>
            <span className="muted" style={{ fontSize: 12.5 }}>{banDangCo?.nguon ? `Bản ${banDangCo.nguon.version}, hiệu lực từ ${banDangCo.nguon.effectiveFrom ?? '—'}` : cn && !banDangCo ? 'Chưa có bản riêng — đang chép từ bản chung' : 'Mặc định của phân hệ (chưa lưu bản nào)'}</span>
          </div>
          {loai.ghiChu ? <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>{loai.ghiChu}</div> : null}
          <DataGrid<Dong> rows={dong} rowKey={(r) => `${r.kieu}-${r.k?.key ?? r.i}`} footerLabel={false} maxHeight="none" storageKey="ht12-vong-doi"
            rowClassName={(r) => (r.kieu === 'giua' && !r.k!.enabled ? 'muted' : '')} columns={[
              { key: 'so', header: 'Thứ tự', width: 70, value: (r) => (r.kieu === 'dau' ? 0 : r.i + 1), render: (r) => (r.kieu === 'giua' ? (
                <span style={{ whiteSpace: 'nowrap' }}>{r.i + 1} <button type="button" className="btn btn-xs" disabled={r.i === 0} title="Lên trên" onClick={() => doiCho(r.i, -1)}>↑</button><button type="button" className="btn btn-xs" disabled={r.i === khau.length - 1} title="Xuống dưới" onClick={() => doiCho(r.i, 1)}>↓</button></span>
              ) : r.kieu === 'dau' ? 'Đầu' : 'Cuối') },
              { key: 'bat', header: 'Bật', width: 54, value: (r) => (r.kieu === 'giua' ? (r.k!.enabled ? 'Bật' : 'Tắt') : 'Luôn'),
                render: (r) => (r.kieu === 'giua' ? <input type="checkbox" checked={r.k!.enabled} title="Bật / tắt khâu" onChange={(e) => sua(r.i, (k) => { k.enabled = e.target.checked; })} /> : <span className="muted" title="Khâu luôn có">Luôn</span>) },
              { key: 'ten', header: 'Tên khâu', width: 210, value: (r) => (r.kieu === 'dau' ? loai.lap.label : r.kieu === 'cuoi' ? cuoiTen : r.k!.label),
                render: (r) => (r.kieu === 'dau' ? <b>{loai.lap.label}</b>
                  : r.kieu === 'cuoi' ? <><input className="input" style={{ width: 190 }} value={cuoiTen} onChange={(e) => setCuoiTen(e.target.value)} />{loai.cuoi.ghiSo ? <div className="muted" style={{ fontSize: 12 }}>Đồng thời ghi sổ</div> : <div className="muted" style={{ fontSize: 12 }}>Chỉ duyệt, không ghi sổ</div>}</>
                  : <><input className="input" style={{ width: 190 }} value={r.k!.label} onChange={(e) => sua(r.i, (k) => { k.label = e.target.value; })} />{r.k!.ghiChu ? <div className="muted" style={{ fontSize: 12 }}>{r.k!.ghiChu}</div> : null}</>) },
              { key: 'quyen', header: 'Mã quyền (ai có quyền thì làm)', width: 250, value: (r) => (r.kieu === 'dau' ? loai.lap.permission : r.kieu === 'cuoi' ? loai.cuoi.permission : r.k!.permission),
                render: (r) => {
                  const k = r.kieu === 'dau' ? loai.lap.permission : r.kieu === 'cuoi' ? loai.cuoi.permission : r.k!.permission;
                  if (r.kieu !== 'giua' || r.k!.coDinh) return <span title="Khâu có sẵn của phân hệ — mã quyền cố định">{tenQuyen(k)}<div className="muted" style={{ fontSize: 12 }}><code>{k}</code></div></span>;
                  return <select className="input" style={{ width: 230 }} value={k} onChange={(e) => sua(r.i, (x) => { x.permission = e.target.value; })}>
                    {nhomQuyen.map(([m, ps]) => <optgroup key={m} label={m}>{ps.map((p) => <option key={p.key} value={p.key}>{p.label} ({p.key})</option>)}</optgroup>)}
                  </select>;
                } },
              { key: 'tu', header: 'Từ số tiền (đ)', width: 120, type: 'money', value: (r) => r.k?.minAmount ?? 0,
                render: (r) => (r.kieu === 'giua' ? <input className="input" style={{ width: 104, textAlign: 'right' }} inputMode="numeric" placeholder="Mọi phiếu" title="Khâu chỉ áp khi tổng tiền phiếu (gồm thuế) từ ngưỡng này — vượt hạn mức mới phải duyệt"
                  value={r.k!.minAmount ? tien(r.k!.minAmount) : ''} onChange={(e) => sua(r.i, (k) => { const v = Number(e.target.value.replace(/\D/g, '')) || 0; if (v) k.minAmount = v; else delete k.minAmount; })} /> : null) },
              { key: 'cn', header: 'Chỉ chi nhánh', width: 110, value: (r) => (r.k?.branchCodes ?? []).join(', '),
                render: (r) => (r.kieu === 'giua' ? <input className="input" style={{ width: 94 }} placeholder="Mọi CN" title="Mã chi nhánh cách nhau dấu phẩy; trống = mọi chi nhánh"
                  value={(r.k!.branchCodes ?? []).join(', ')} onChange={(e) => sua(r.i, (k) => { const v = e.target.value.split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean); if (v.length) k.branchCodes = v; else delete k.branchCodes; })} /> : null) },
              { key: 'vai', header: 'Vai trò đang có quyền', value: () => '', render: (r) => <VaiCoQuyen k={r.kieu === 'dau' ? loai.lap.permission : r.kieu === 'cuoi' ? loai.cuoi.permission : r.k!.permission} matrix={matrix} /> },
              { key: 'bo', header: '', width: 54, render: (r) => (r.kieu === 'giua' && !r.k!.coDinh ? <button type="button" className="btn btn-xs" title="Bỏ khâu tự thêm" onClick={() => setKhau((x) => x.filter((_, j) => j !== r.i))}>Bỏ</button> : null) },
            ]} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" className="btn btn-sm" disabled={!loai.themKhau} title={loai.themKhau ? 'Thêm một khâu duyệt chạy trước Duyệt cuối' : 'Loại này chưa cho thêm khâu'} onClick={them}>+ Thêm khâu</button>
            <span style={{ flex: 1 }} />
            <label className="muted" style={{ fontSize: 12.5 }}>Hiệu lực từ <NgayInput className="input" value={ngay} onValueChange={setNgay} /></label>
            <input className="input" style={{ width: 220 }} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Lý do (bắt buộc khi áp lùi ngày)" />
            <button type="button" className="btn btn-sm" disabled={!doi} title={!doi ? 'Chưa đổi gì' : undefined} onClick={hoanTac}>Hoàn tác</button>
            <button type="button" className="btn btn-sm btn-primary" disabled={ban || (!doi && !(cn && !banDangCo)) || !!khoaGhi} title={khoaGhi ?? (ban ? 'Đang lưu…' : !doi ? 'Chưa đổi gì để lưu' : undefined)} onClick={() => void luu()}>Ghi</button>
          </div>
        </div>
      </div>
      {nhap ? (
        <Modal wide title="Nhập vòng đời từ Excel — xem trước" onClose={() => setNhap(null)} footer={<>
          <button type="button" className="btn" onClick={() => setNhap(null)}>Đóng</button>
          <button type="button" className="btn btn-primary" disabled={ban} onClick={() => void apNhap()}>Ghi {nhap.length} vòng đời</button>
        </>}>
          <div style={{ display: 'block', width: '100%', maxWidth: 880 }}>
            <DataGrid<{ type: string; branchCode: string | null; label: string; khau: Khau[]; finalLabel?: string }> rows={nhap} rowKey={(g) => `${g.type}|${g.branchCode ?? ''}`} footerLabel={false} maxHeight={420} storageKey="ht12-vong-doi-nhap" columns={[
              { key: 'loai', header: 'Loại chứng từ', width: 220, value: (g) => g.label },
              { key: 'ap', header: 'Áp cho', width: 90, value: (g) => g.branchCode ?? 'Chung' },
              { key: 'khau', header: 'Khâu (đang bật đậm)', value: (g) => g.khau.map((k) => k.label).join(' → '),
                render: (g) => <span style={{ whiteSpace: 'normal' }}>{g.khau.map((k, i) => <span key={k.key}>{i ? ' → ' : ''}<span style={{ fontWeight: k.enabled ? 600 : 400, opacity: k.enabled ? 1 : 0.55 }}>{k.label}{k.minAmount ? ` (≥ ${tien(k.minAmount)})` : ''}</span></span>)} → <b>{g.finalLabel ?? 'Duyệt cuối'}</b></span> },
            ]} />
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
