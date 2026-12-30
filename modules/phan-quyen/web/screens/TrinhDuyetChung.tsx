// [2026-12-29 09:01 PM Nguyễn Văn Thủy] TRINH-DUYET — khung trình duyệt chung cho mọi chứng từ: mỗi loại có vòng đời thì liệt kê khâu Gửi duyệt,
//   các cấp duyệt (quyền → vai trò đang có) và cấp theo số tiền (chính sách DUYET.<LOẠI>[.<CN>], GET /api/v1/trinh-duyet) (đóng góp)
/**
 * Trình duyệt chung: ai có quyền của cấp = người duyệt cấp đó (giao bằng vai trò, không ô "ký duyệt" riêng).
 * Cấp phải duyệt: dải số tiền [từ, đến) → số cấp (cấp 1..N theo thứ tự của vòng đời); "Nâng cấp khi" số lượng ≥ N hoặc người lập là vị trí X. Phát hành có bản + ngày hiệu lực + lý do
 * qua POST /api/v1/policies (settings:write); chung toàn đơn vị hoặc riêng một chi nhánh (riêng thắng chung).
 */
import { useState, type ReactNode } from 'react';
import { DataGrid, ErrorBox, Loading, Modal, NgayInput, errorText, useApi, useKhoaQuyen, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { laVaiTroNen, roleLabel, type MatrixData } from '../lib/matrix';
import type { DonVi } from '../lib/cay-phan-cong';

interface Dai { from: number; to?: number; levels: { permission: string }[] }
// [2026-12-30 01:16 AM Nguyễn Văn Thủy] VFER-D8 — luật nâng cấp (PD-002 vị trí người lập, PD-004 số lượng) khai cùng hộp cấp duyệt (đóng góp)
interface Nang { minQuantity?: number; creatorRoles?: string[]; levels: { permission: string }[] }
interface ChinhSach { policyKey: string; branchCode: string | null; version: number; effectiveFrom: string | null; params: { bands: Dai[]; raise?: Nang[] } | null }
export interface LoaiTrinhDuyet {
  type: string; label: string; module: string;
  guiDuyet: { title: string; permissions: string[] } | null;
  duyet: { key: string; title: string; levels: string[] } | null;
  /** Vòng đời không chia cấp: các khâu duyệt / kiểm theo thứ tự. */
  khau: { title: string; permissions: string[] }[];
  chinhSach: ChinhSach[];
}
const tien = (n: number) => n.toLocaleString('vi-VN');
const homNay = () => new Date().toLocaleDateString('sv-SE');
const maChinhSach = (type: string, cn: string) => `DUYET.${type}${cn ? `.${cn}` : ''}`.toUpperCase();
/** Ô chữ xuống dòng trong bề rộng cố định (bảng tự giãn theo nội dung — không để cuộn ngang). */
const O = (w: number) => ({ whiteSpace: 'normal' as const, maxWidth: w, minWidth: Math.min(w, 160) });

/** Vai trò (không tính Chủ đơn vị, quyền riêng) đang có quyền `k` — nền trước, biến thể sau. */
export function VaiCoQuyen({ k, matrix }: { k: string | null; matrix?: MatrixData }): ReactNode {
  if (!k || !matrix) return null;
  const ds = matrix.roles.filter((r) => !r.system && r.isActive && !r.code.startsWith('r-rieng') && matrix.cells[r.id]?.allow.includes(k));
  if (!ds.length) return <span style={{ color: '#b45309' }}>Chưa vai trò nào có — vào Danh sách vai trò tích quyền</span>;
  return ds.sort((a, b) => Number(laVaiTroNen(b.code)) - Number(laVaiTroNen(a.code))).map((r) => (
    <span key={r.id} className="badge" style={{ marginRight: 4, background: laVaiTroNen(r.code) ? '#e0f2fe' : '#f1f5f9', color: laVaiTroNen(r.code) ? '#075985' : '#334155' }}>{roleLabel(r)}</span>
  ));
}

/** Tóm tắt một chính sách: "< 1.000.000 đ: 1 cấp · từ 1.000.000 đ: 2 cấp". */
const tomTat = (p: ChinhSach['params'], tenVai: (ma: string) => string = (m) => m) => [
  ...(p?.bands ?? []).map((b) => `${b.to === undefined ? `từ ${tien(b.from)} đ` : b.from === 0 ? `dưới ${tien(b.to)} đ` : `${tien(b.from)}–${tien(b.to)} đ`}: ${b.levels.length} cấp`),
  ...(p?.raise ?? []).map((r) => `${r.minQuantity !== undefined ? `số lượng ≥ ${tien(r.minQuantity)}` : `người lập là ${(r.creatorRoles ?? []).map(tenVai).join(', ')}`}: ít nhất ${r.levels.length} cấp`),
].join(' · ');

export function TrinhDuyetChung({ matrix }: { matrix?: MatrixData }) {
  const api = useApi();
  const khoa = useKhoaQuyen();
  const ds = useQuery({ queryKey: ['phan-quyen', 'trinh-duyet-chung'], queryFn: () => api.get<{ items: LoaiTrinhDuyet[] }>('/api/v1/trinh-duyet') });
  const [sua, setSua] = useState<LoaiTrinhDuyet | null>(null);
  const tenVai = (ma: string) => { const r = matrix?.roles.find((x) => x.code === ma); return r ? roleLabel(r) : ma; };
  if (ds.isLoading) return <Loading />;
  if (ds.error) return <ErrorBox error={errorText(ds.error)} />;
  const tenQuyen = (k: string) => matrix?.permissions.find((p) => p.key === k)?.label ?? k;
  const khoaGhi = khoa('settings:write');
  // [2026-12-30 12:40 PM Nguyễn Văn Thủy] VONG-DOI — chỉ loại duyệt nhiều cấp theo số tiền; khâu của loại khác đặt ở bảng Vòng đời chứng từ phía trên (đóng góp)
  const rows = (ds.data?.items ?? []).filter((r) => r.duyet).sort((a, b) => a.module.localeCompare(b.module) || a.label.localeCompare(b.label));
  return (
    <div className="card card-body" style={{ marginBottom: 12 }}>
      <h3 style={{ margin: '0 0 4px' }}>Cấp duyệt theo số tiền</h3>
      <div className="muted" style={{ marginBottom: 8 }}>Chứng từ duyệt nhiều cấp: Trình duyệt → duyệt từng cấp theo thứ tự → Duyệt cuối. Số cấp phải duyệt đặt ở cột cuối: theo số tiền, nâng thêm khi số lượng lớn hoặc theo vị trí người lập.</div>
      <DataGrid<LoaiTrinhDuyet> rows={rows} rowKey={(r) => r.type} footerLabel={false} maxHeight="none" storageKey="ht12-trinh-duyet-chung" columns={[
        { key: 'label', header: 'Chứng từ', width: 180, value: (r) => r.label, render: (r) => <div style={O(170)}><b>{r.label}</b><div className="muted" style={{ fontSize: 12 }}>{r.module}</div></div> },
        { key: 'gui', header: 'Gửi duyệt', width: 200, value: (r) => r.guiDuyet?.permissions.map(tenQuyen).join(', ') ?? '',
          render: (r) => <div style={O(200)}>{r.guiDuyet ? r.guiDuyet.permissions.map((k) => <div key={k}>{tenQuyen(k)}</div>) : <span className="muted">Lập là chờ duyệt</span>}</div> },
        { key: 'cap', header: 'Các cấp duyệt — vai trò đang có quyền', width: 520, value: (r) => (r.duyet?.levels ?? r.khau.map((k) => k.permissions[0] ?? '')).map(tenQuyen).join(' → '),
          render: (r) => <div style={O(460)}>{r.duyet ? r.duyet.levels.map((k, i) => (
            <div key={k} style={{ marginBottom: 4, whiteSpace: 'normal' }}><b>Cấp {i + 1}</b> {tenQuyen(k)}<div><VaiCoQuyen k={k} matrix={matrix} /></div></div>
          )) : r.khau.length ? r.khau.map((k, i) => (
            <div key={k.title} style={{ marginBottom: 4 }}><b>Khâu {i + 1}</b> {k.title}<div>{k.permissions.map((p) => <VaiCoQuyen key={p} k={p} matrix={matrix} />)}</div></div>
          )) : <span className="muted">Một cấp (theo quyền Duyệt của chứng từ)</span>}</div> },
        // [2026-12-29 10:29 PM Nguyễn Văn Thủy] Đ8 — ô trống nói rõ: loại có khâu cố định không đặt theo số tiền (đóng góp)
        { key: 'tien', header: 'Cấp phải duyệt', width: 250, value: (r) => r.chinhSach.map((c) => tomTat(c.params, tenVai)).join(' | '),
          render: (r) => (r.duyet ? <div style={O(240)}>
            {r.chinhSach.length ? r.chinhSach.map((c) => <div key={c.policyKey} style={{ fontSize: 12.5 }}><b>{c.branchCode ?? 'Chung'}</b> {tomTat(c.params, tenVai)} <span className="muted">(bản {c.version}, từ {c.effectiveFrom ?? '—'})</span></div>)
              : <span className="muted">Mặc định của phân hệ</span>}
            <div><button type="button" className="btn btn-xs" disabled={!!khoaGhi} title={khoaGhi ?? 'Đặt số cấp phải duyệt theo số tiền, số lượng, vị trí người lập (chung hoặc riêng chi nhánh)'} onClick={() => setSua(r)}>Đặt cấp duyệt</button></div>
          </div> : <span className="muted" style={O(240)}>{r.khau.length ? 'Khâu cố định, không theo số tiền — bật / tắt khâu ở mục dưới' : 'Một cấp'}</span>) },
      ]} />
      {sua ? <SuaCapTheoTien loai={sua} tenQuyen={tenQuyen} vaiTro={(matrix?.roles ?? []).filter((r) => r.isActive && r.kind === 'job').map((r) => ({ ma: r.code, ten: roleLabel(r) }))} onClose={() => setSua(null)} /> : null}
    </div>
  );
}

/** Hộp đặt dải tiền → số cấp. Dải liền nhau, dải đầu từ 0, dải cuối mở (máy chủ kiểm lại khi phát hành). */
function SuaCapTheoTien({ loai, tenQuyen, vaiTro, onClose }: { loai: LoaiTrinhDuyet; tenQuyen: (k: string) => string; vaiTro: { ma: string; ten: string }[]; onClose: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const branches = useQuery({ queryKey: ['phan-quyen', 'branches'], queryFn: () => api.get<DonVi[]>('/api/v1/branches') });
  const capMax = loai.duyet?.levels.length ?? 1;
  const tuChinhSach = (cn: string) => {
    const c = loai.chinhSach.find((x) => (x.branchCode ?? '') === cn)?.params?.bands;
    return c?.length ? c.map((b) => ({ den: b.to ?? 0, cap: b.levels.length })) : [{ den: 0, cap: 1 }];
  };
  type DongNang = { kieu: 'sl' | 'vai'; soLuong: number; vai: string; cap: number };
  const nangTu = (cn: string): DongNang[] => (loai.chinhSach.find((x) => (x.branchCode ?? '') === cn)?.params?.raise ?? [])
    .map((r) => ({ kieu: r.minQuantity !== undefined ? 'sl' as const : 'vai' as const, soLuong: r.minQuantity ?? 0, vai: r.creatorRoles?.[0] ?? '', cap: r.levels.length }));
  const [cn, setCn] = useState('');
  type DongDai = { den: number; cap: number };
  const [dai, setDai] = useState<DongDai[]>(() => tuChinhSach(''));
  const [nang, setNang] = useState<DongNang[]>(() => nangTu(''));
  const suaNang = (i: number, f: (d: DongNang) => void) => setNang((x) => x.map((d, j) => { const n = { ...d }; if (j === i) f(n); return n; }));
  const [ngay, setNgay] = useState(homNay());
  const [lyDo, setLyDo] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const [ban, setBan] = useState(false);
  const doiCn = (v: string) => { setCn(v); setDai(tuChinhSach(v)); setNang(nangTu(v)); };
  const suaDai = (i: number, f: (d: { den: number; cap: number }) => void) => setDai((x) => x.map((d, j) => { const n = { ...d }; if (j === i) f(n); return n; }));
  const ghi = async () => {
    setLoi(null); setBan(true);
    try {
      const bands: Dai[] = dai.map((d, i) => ({ from: i === 0 ? 0 : dai[i - 1]!.den, ...(i < dai.length - 1 ? { to: d.den } : {}), levels: loai.duyet!.levels.slice(0, d.cap).map((permission) => ({ permission })) }));
      const capCua = (n: number) => loai.duyet!.levels.slice(0, n).map((permission) => ({ permission }));
      const raise = nang.filter((d) => (d.kieu === 'sl' ? d.soLuong > 0 : !!d.vai)).map((d) => (d.kieu === 'sl' ? { minQuantity: d.soLuong, levels: capCua(d.cap) } : { creatorRoles: [d.vai], levels: capCua(d.cap) }));
      await api.post('/api/v1/policies', { key: maChinhSach(loai.type, cn), ruleContract: 'approval.levels@1', params: { bands, ...(raise.length ? { raise } : {}) }, effectiveFrom: ngay, reason: lyDo.trim() || undefined, ...(cn ? { scope: { branchCodes: [cn] } } : {}) });
      await qc.invalidateQueries({ queryKey: ['phan-quyen', 'trinh-duyet-chung'] });
      onClose();
    } catch (e) { setLoi(errorText(e)); } finally { setBan(false); }
  };
  return (
    <Modal wide title={`Cấp duyệt — ${loai.label}`} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Đóng</button>
      <button type="button" className="btn btn-primary" disabled={ban} onClick={() => void ghi()}>Ghi</button>
    </>}>
      {/* [2026-12-30 01:22 AM Nguyễn Văn Thủy] VFER-D8 — một khối xếp dọc: thân hộp của khung chia con thành cột ngang, hộp tràn màn, nút Ghi ra ngoài (đóng góp) */}
      <div style={{ display: 'block', width: '100%', maxWidth: 880 }}>
      {loi ? <ErrorBox error={loi} /> : null}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <label>Áp cho <select className="input" value={cn} onChange={(e) => doiCn(e.target.value)} style={{ width: 260 }}>
          <option value="">Chung toàn đơn vị</option>
          {(branches.data ?? []).filter((b) => b.isActive).map((b) => <option key={b.code} value={b.code}>{b.code} · {b.name}</option>)}
        </select></label>
        <label>Hiệu lực từ <NgayInput className="input" value={ngay} onValueChange={setNgay} /></label>
        <label style={{ flex: 1, minWidth: 220 }}>Lý do <input className="input" style={{ width: '100%' }} value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Bắt buộc khi áp lùi ngày" /></label>
      </div>
      {/* [2026-12-30 09:18 AM Nguyễn Văn Thủy] VFER-D1 — dải tiền / nâng cấp dùng bảng chung DataGrid (ô sửa trong cột), không tự dựng bảng HTML (SC-UI-4) (đóng góp) */}
      <DataGrid<DongDai & { i: number }> rows={dai.map((d, i) => ({ ...d, i }))} rowKey={(r) => String(r.i)} footerLabel={false} maxHeight="none" storageKey="ht12-trinh-duyet-dai" columns={[
        { key: 'tu', header: 'Từ (đ)', width: 160, type: 'money', value: (r) => (r.i === 0 ? 0 : dai[r.i - 1]!.den), render: (r) => tien(r.i === 0 ? 0 : dai[r.i - 1]!.den) },
        { key: 'den', header: 'Đến dưới (đ)', width: 180, value: (r) => r.den, render: (r) => (r.i === dai.length - 1 ? <span className="muted">trở lên</span> : <input className="input" style={{ width: 160, textAlign: 'right' }} inputMode="numeric" value={r.den ? tien(r.den) : ''}
          onChange={(e) => suaDai(r.i, (x) => { x.den = Number(e.target.value.replace(/\D/g, '')) || 0; })} />) },
        { key: 'cap', header: 'Số cấp phải duyệt', value: (r) => r.cap, render: (r) => <select className="input" value={r.cap} onChange={(e) => suaDai(r.i, (x) => { x.cap = Number(e.target.value); })}>
          {loai.duyet!.levels.map((k, j) => <option key={k} value={j + 1}>{j + 1} cấp — đến {tenQuyen(k)}</option>)}
        </select> },
        { key: 'bo', header: '', width: 60, render: (r) => (dai.length > 1 ? <button type="button" className="btn btn-xs" onClick={() => setDai((x) => x.filter((_, j) => j !== r.i))}>Bỏ</button> : null) },
      ]} />
      <button type="button" className="btn btn-xs" style={{ marginTop: 6 }} onClick={() => setDai((x) => [...x.slice(0, -1), { ...x[x.length - 1]!, den: x[x.length - 1]!.den || ((x[x.length - 2]?.den ?? 0) + 1_000_000) }, { den: 0, cap: Math.min(capMax, x[x.length - 1]!.cap + 1) }])}>+ Thêm dải</button>
      <h4 style={{ margin: '14px 0 4px' }}>Nâng cấp khi <span className="muted" style={{ fontWeight: 400, fontSize: 12.5 }}>— phiếu khớp thì phải duyệt ít nhất số cấp này, dù số tiền nhỏ</span></h4>
      {nang.length ? <DataGrid<DongNang & { i: number }> rows={nang.map((d, i) => ({ ...d, i }))} rowKey={(r) => String(r.i)} footerLabel={false} maxHeight="none" storageKey="ht12-trinh-duyet-nang" columns={[
        { key: 'kieu', header: 'Điều kiện', width: 190, value: (r) => r.kieu, render: (r) => <select className="input" value={r.kieu} onChange={(e) => suaNang(r.i, (x) => { x.kieu = e.target.value as DongNang['kieu']; })}>
          <option value="sl">Số lượng trên phiếu ≥</option><option value="vai">Người lập là vị trí</option>
        </select> },
        { key: 'gt', header: 'Giá trị', width: 260, value: (r) => (r.kieu === 'sl' ? r.soLuong : r.vai), render: (r) => (r.kieu === 'sl'
          ? <input className="input" style={{ width: 160, textAlign: 'right' }} inputMode="numeric" value={r.soLuong ? tien(r.soLuong) : ''} onChange={(e) => suaNang(r.i, (x) => { x.soLuong = Number(e.target.value.replace(/\D/g, '')) || 0; })} />
          : <select className="input" style={{ width: 240 }} value={r.vai} onChange={(e) => suaNang(r.i, (x) => { x.vai = e.target.value; })}>
            <option value="">— chọn vị trí —</option>{vaiTro.map((v) => <option key={v.ma} value={v.ma}>{v.ten}</option>)}
          </select>) },
        { key: 'cap', header: 'Số cấp phải duyệt', value: (r) => r.cap, render: (r) => <select className="input" value={r.cap} onChange={(e) => suaNang(r.i, (x) => { x.cap = Number(e.target.value); })}>
          {loai.duyet!.levels.map((k, j) => <option key={k} value={j + 1}>{j + 1} cấp — đến {tenQuyen(k)}</option>)}
        </select> },
        { key: 'bo', header: '', width: 60, render: (r) => <button type="button" className="btn btn-xs" onClick={() => setNang((x) => x.filter((_, j) => j !== r.i))}>Bỏ</button> },
      ]} /> : <div className="muted" style={{ fontSize: 12.5 }}>Chưa có — mọi phiếu theo dải số tiền ở trên.</div>}
      <button type="button" className="btn btn-xs" style={{ marginTop: 6 }} onClick={() => setNang((x) => [...x, { kieu: 'sl', soLuong: 0, vai: '', cap: capMax }])}>+ Thêm điều kiện</button>
      </div>
    </Modal>
  );
}
