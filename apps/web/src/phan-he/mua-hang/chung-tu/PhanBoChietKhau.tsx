// [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — phân bổ chiết khấu / giảm giá cấp tổng hoá đơn vào từng dòng phiếu nhập (theo giá trị hoặc số lượng), không phải chia tay (đóng góp)
// [2026-12-13 Nguyễn Văn Thủy] UXMH — thành ngăn trượt bên phải (như mẫu): Số tiền · Phương pháp phân bổ (Số lượng / Giá trị / Tự nhập) · Phân bổ
//   → bảng Tỷ lệ phân bổ (%), Số phân bổ (tự nhập sửa được từng dòng) → Thực hiện. Dùng chung cho chiết khấu và chi phí mua hàng (đóng góp)
/**
 * PHÂN BỔ MỘT KHOẢN TIỀN VÀO CÁC DÒNG HÀNG:
 *   theo giá trị  phần dòng = tổng × thành tiền dòng / tổng thành tiền
 *   theo số lượng phần dòng = tổng × SL quy ĐVT nhỏ nhất / tổng SL
 *   tự nhập       gõ số từng dòng, cộng phải đúng bằng tổng
 * Làm tròn đồng; phần lẻ dồn vào dòng lớn nhất để cộng đúng bằng tổng.
 */
import { useEffect, useMemo, useState } from 'react';
import { NumInput } from '@/components/ui';
import { NganTruot } from '@/components/NganTruot';
import { vnd } from '../du-lieu';

export interface DongPhanBo { lineKey: string; sku: string; name: string; unit: string; qty: number; qtyGoc: number; gross: number }
export type CachPhanBo = 'gia_tri' | 'so_luong' | 'tu_nhap';
export const CACH_PHAN_BO: [CachPhanBo, string][] = [['so_luong', 'Số lượng'], ['gia_tri', 'Giá trị'], ['tu_nhap', 'Tự nhập']];

export function chiaPhanBo(tong: number, ds: DongPhanBo[], cach: 'gia_tri' | 'so_luong'): Map<string, number> {
  const w = ds.map((d) => Math.max(0, cach === 'gia_tri' ? d.gross : d.qtyGoc));
  const W = w.reduce((a, b) => a + b, 0);
  const ra = new Map<string, number>();
  if (!W || !tong) return ra;
  let da = 0;
  ds.forEach((d, i) => { const x = Math.floor((tong * w[i]!) / W); ra.set(d.lineKey, x); da += x; });
  // Phần lẻ do làm tròn dồn vào dòng có trọng số lớn nhất.
  const lon = ds[w.indexOf(Math.max(...w))]!;
  ra.set(lon.lineKey, (ra.get(lon.lineKey) ?? 0) + (Math.round(tong) - da));
  return ra;
}

export function PhanBoChietKhau({ dong, goiY, tieuDe = 'Phân bổ chiết khấu theo tổng giá trị hóa đơn', cachBanDau = 'so_luong', dangCo, onApply, onClose }: {
  dong: DongPhanBo[];
  goiY?: { soTien: number; nguon?: string };
  tieuDe?: string;
  cachBanDau?: CachPhanBo;
  /** Số đang phân bổ của từng dòng (mở lại để sửa / tự nhập). */
  dangCo?: Map<string, number>;
  onApply: (m: Map<string, number>, tong: number, cach: CachPhanBo) => void;
  onClose: () => void;
}) {
  const [tong, setTong] = useState<number | null>(goiY?.soTien ?? null);
  const [cach, setCach] = useState<CachPhanBo>(cachBanDau);
  const [kq, setKq] = useState<Map<string, number>>(() => new Map(dangCo ?? []));
  const phanBo = () => { if (cach !== 'tu_nhap') setKq(chiaPhanBo(tong ?? 0, dong, cach)); };
  // mở lần đầu chưa có số → tự chia sẵn theo phương pháp đang chọn
  useEffect(() => { if (!dangCo?.size && tong) phanBo(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const datTyLe = (k: string, pct: number) => setKq((m) => {
    const t = Math.round(tong ?? 0); const n = new Map(m).set(k, Math.max(0, Math.round((t * Math.min(100, Math.max(0, pct))) / 100)));
    const tongPct = [...n.values()].reduce((a, b) => a + b, 0) * 100 / (t || 1);
    if (t && Math.abs(tongPct - 100) < 0.05) n.set(k, Math.max(0, (n.get(k) ?? 0) + t - [...n.values()].reduce((a, b) => a + b, 0)));
    return n;
  });
  const cong = useMemo(() => [...kq.values()].reduce((a, b) => a + b, 0), [kq]);
  const tongTien = dong.reduce((a, d) => a + d.gross, 0);
  const vuot = dong.some((d) => (kq.get(d.lineKey) ?? 0) > d.gross);
  const lech = Math.round(tong ?? 0) !== Math.round(cong);
  const ly = !dong.length ? 'Phiếu chưa có dòng hàng mua để phân bổ' : !tong ? 'Nhập số tiền' : vuot ? 'Có dòng phân bổ lớn hơn thành tiền của dòng' : lech ? `Cộng phân bổ ${vnd(cong)} chưa bằng số tiền ${vnd(tong ?? 0)} — bấm Phân bổ hoặc sửa số từng dòng` : '';
  return (
    <NganTruot title={tieuDe} onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>Hủy</button>
        <button type="button" className="btn btn-primary" disabled={Boolean(ly)} title={ly || 'Ghi số phân bổ vào từng dòng hàng'} onClick={() => { onApply(kq, Math.round(tong ?? 0), cach); onClose(); }}>Thực hiện</button>
      </>}>
      <div className="uxc">
        <div className="pb-dau">
          <label className="field"><span className="nhan">Số tiền</span><NumInput style={{ width: 240 }} decimals={0} value={tong} onChange={setTong} /></label>
          <label className="field"><span className="nhan">Phương pháp phân bổ</span>
            <select className="select input" style={{ width: 240 }} value={cach} onChange={(e) => setCach(e.target.value as CachPhanBo)}>
              {CACH_PHAN_BO.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select></label>
          <button type="button" className="btn" disabled={cach === 'tu_nhap' || !tong} title={cach === 'tu_nhap' ? 'Tự nhập: gõ số phân bổ ở từng dòng' : 'Chia số tiền vào các dòng theo phương pháp đã chọn'} onClick={phanBo}>Phân bổ</button>
        </div>
        {goiY?.nguon && <div className="muted" style={{ fontSize: 12, margin: '-4px 0 8px' }}>Điền sẵn theo {goiY.nguon}. Sửa được.</div>}
        <table className="mh-mini" style={{ width: '100%' }}>
          <thead><tr><th>Mã hàng</th><th>Tên hàng</th><th className="num">Số lượng</th><th className="num">Thành tiền</th><th className="num">Tỷ lệ phân bổ (%)</th><th className="num" style={{ width: 170 }}>Số phân bổ</th></tr></thead>
          <tbody>{dong.map((d) => { const x = kq.get(d.lineKey) ?? 0; return (
            <tr key={d.lineKey}><td className="mono">{d.sku}</td><td>{d.name}</td><td className="num">{d.qty.toLocaleString('vi-VN', { minimumFractionDigits: 2 })}</td><td className="num">{vnd(d.gross)}</td>
              {/* [2026-12-13 Nguyễn Văn Thủy] UXMH — tự nhập như mẫu: sửa được cả tỷ lệ (%) — số phân bổ = số tiền × %; cộng đủ 100% thì phần lẻ làm tròn dồn vào dòng vừa sửa (đóng góp) */}
              <td className="num">{cach === 'tu_nhap'
                ? <NumInput style={{ width: 90 }} decimals={2} value={tong && x ? Math.round((x / tong) * 10000) / 100 : null} disabled={!tong} title={tong ? 'Tỷ lệ phân bổ của dòng — số phân bổ = số tiền × tỷ lệ' : 'Nhập số tiền trước'} onChange={(n) => datTyLe(d.lineKey, n ?? 0)} />
                : (tong ? (Math.round((x / tong) * 10000) / 100).toLocaleString('vi-VN') : 0)}</td>
              <td className={`num${x > d.gross ? ' mh-bad' : ''}`}>{cach === 'tu_nhap'
                ? <NumInput style={{ width: 150 }} decimals={0} value={x || null} onChange={(n) => setKq((m) => new Map(m).set(d.lineKey, Math.max(0, n ?? 0)))} />
                : <b>{x ? vnd(x) : 0}</b>}</td></tr>); })}
            {!dong.length && <tr><td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 24 }}>Không có dữ liệu</td></tr>}</tbody>
          <tfoot><tr><td colSpan={3}><b>Tổng</b></td><td className="num">{vnd(tongTien)}</td><td className={`num${tong && Math.round(cong) !== Math.round(tong) ? ' mh-bad' : ''}`}>{tong ? (Math.round((cong / tong) * 10000) / 100).toLocaleString('vi-VN') : 0}</td><td className="num"><b>{vnd(cong)}</b></td></tr></tfoot>
        </table>
      </div>
    </NganTruot>
  );
}
