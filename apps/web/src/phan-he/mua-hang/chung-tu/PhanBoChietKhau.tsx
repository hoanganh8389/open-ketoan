// [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — phân bổ chiết khấu / giảm giá cấp tổng hoá đơn vào từng dòng phiếu nhập (theo giá trị hoặc số lượng), không phải chia tay (đóng góp)
/**
 * PHÂN BỔ CHIẾT KHẤU: hoá đơn có một khoản chiết khấu thương mại / giảm giá cho cả hoá đơn → chia vào CK (đ) từng dòng hàng mua
 *   theo giá trị  CK dòng = tổng × tiền hàng dòng / tổng tiền hàng
 *   theo số lượng CK dòng = tổng × SL quy ĐVT nhỏ nhất / tổng SL
 * Làm tròn đồng; phần lẻ dồn vào dòng lớn nhất để cộng đúng bằng tổng. Xem trước rồi mới áp.
 */
import { useMemo, useState } from 'react';
import { Modal, NumInput } from '@/components/ui';
import { vnd } from '../du-lieu';

export interface DongPhanBo { lineKey: string; sku: string; name: string; unit: string; qty: number; qtyGoc: number; gross: number }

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

export function PhanBoChietKhau({ dong, goiY, onApply, onClose }: { dong: DongPhanBo[]; goiY?: { soTien: number; nguon: string }; onApply: (m: Map<string, number>) => void; onClose: () => void }) {
  const [tong, setTong] = useState<number | null>(goiY?.soTien || null);
  const [cach, setCach] = useState<'gia_tri' | 'so_luong'>('gia_tri');
  const kq = useMemo(() => chiaPhanBo(tong ?? 0, dong, cach), [tong, dong, cach]);
  const vuot = dong.some((d) => (kq.get(d.lineKey) ?? 0) > d.gross);
  return (
    <Modal wide title="Phân bổ chiết khấu / giảm giá vào từng dòng" onClose={onClose} footer={<>
      <button className="btn btn-primary" disabled={!tong || vuot || !dong.length} title={!dong.length ? 'Phiếu chưa có dòng hàng mua để phân bổ' : !tong ? 'Nhập số tiền chiết khấu / giảm giá cần phân bổ' : vuot ? 'Có dòng chiết khấu lớn hơn tiền hàng — giảm số tiền' : 'Ghi chiết khấu vào cột CK (đ) từng dòng'} onClick={() => { onApply(kq); onClose(); }}>Áp dụng vào {dong.length} dòng</button>
      <button className="btn" onClick={onClose}>Huỷ</button>
    </>}>
      <div className="full">
        <div className="row" style={{ gap: 14, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 }}>
          <label className="field" style={{ margin: 0 }}><span style={{ fontSize: 12.5 }}>Số tiền chiết khấu / giảm giá (chưa thuế)</span>
            <NumInput style={{ width: 180 }} decimals={0} value={tong} onChange={setTong} /></label>
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <label className="tc-radio"><input type="radio" checked={cach === 'gia_tri'} onChange={() => setCach('gia_tri')} /> Theo giá trị tiền hàng</label>
            <label className="tc-radio"><input type="radio" checked={cach === 'so_luong'} onChange={() => setCach('so_luong')} /> Theo số lượng</label>
          </div>
        </div>
        {goiY && <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Điền sẵn theo {goiY.nguon}: {vnd(goiY.soTien)}. Sửa được.</div>}
        {vuot && <div className="alert alert-bad">Có dòng chiết khấu lớn hơn tiền hàng của dòng — kiểm tra lại số tiền.</div>}
        <table className="mh-mini">
          <thead><tr><th>Mã</th><th>Tên hàng</th><th>ĐVT</th><th className="num">SL</th><th className="num">Tiền hàng</th><th className="num">CK phân bổ</th><th className="num">Còn lại</th></tr></thead>
          <tbody>{dong.map((d) => { const ck = kq.get(d.lineKey) ?? 0; return (
            <tr key={d.lineKey}><td className="mono">{d.sku}</td><td>{d.name}</td><td>{d.unit}</td><td className="num">{d.qty.toLocaleString('vi-VN')}</td><td className="num">{vnd(d.gross)}</td>
              <td className={`num${ck > d.gross ? ' mh-bad' : ''}`}><b>{ck ? vnd(ck) : ''}</b></td><td className="num">{vnd(d.gross - ck)}</td></tr>); })}</tbody>
          <tfoot><tr><td colSpan={4}><b>Cộng</b></td><td className="num">{vnd(dong.reduce((a, d) => a + d.gross, 0))}</td><td className="num"><b>{vnd([...kq.values()].reduce((a, b) => a + b, 0))}</b></td><td /></tr></tfoot>
        </table>
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Áp dụng ghi vào cột CK (đ) của từng dòng hàng mua (thay chiết khấu đang có của dòng). Phần lẻ do làm tròn dồn vào dòng lớn nhất.</div>
      </div>
    </Modal>
  );
}
