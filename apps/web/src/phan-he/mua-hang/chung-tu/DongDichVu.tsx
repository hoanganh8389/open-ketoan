// [2026-12-07 Nguyễn Văn Thủy] VD — lưới dòng của chứng từ Mua dịch vụ (theo mẫu): tên dịch vụ, TK chi phí, ĐVT, SL, đơn giá, thuế suất (docs/nghiep-vu/42 mục 6) (đóng góp)
// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước A — lưới hai thẻ như mẫu: 1. Hàng tiền · 2. Thuế (thuế suất, tiền thuế, ký hiệu / số / ngày hoá đơn của
//   từng dòng — một chứng từ nhiều hoá đơn); tích Là chi phí mua hàng thì cột TK thành TK kho (đóng góp)
/**
 * DÒNG DỊCH VỤ: mỗi dòng một khoản (tiền điện, internet, cước vận chuyển…). TK chi phí mặc định theo cài đặt (chi phí dịch vụ mua ngoài),
 * sửa được từng dòng. "Là chi phí mua hàng": tiền cộng vào giá kho từng mã của phiếu nhập được phân bổ → cột TK kho (theo mã hàng, không sửa).
 * Hoá đơn đi theo dòng (thẻ Thuế): dòng có số hoá đơn lên bảng kê thuế mua vào; trống = không có hoá đơn.
 */
import { useState } from 'react';
import type { LineCalc, PLine } from '@bizcity/mua-hang-domain';
import { NumInput } from '@/components/ui';
import { useAccountList } from '@/components/pickers';
import { TAX_LABEL, vnd } from '../du-lieu';

const THUE = ['V10', 'V08', 'V05', 'V00', 'KCT', 'KKKN'];
export const dongDichVuMoi = (key: string): PLine => ({ lineKey: key, sku: '', name: '', unit: '', qty: 1, price: 0, taxCode: 'V08', lineType: 'buy' });

export function DongDichVu({ lines, calc, onChange, readOnly, chiPhiMua, ngayCt, newKey }: {
  lines: PLine[]; calc: LineCalc[]; onChange: (ls: PLine[]) => void; readOnly: boolean; chiPhiMua: boolean; ngayCt: string; newKey: () => string;
}) {
  const [the, setThe] = useState<'tien' | 'thue'>('tien');
  const acc = useAccountList();
  const tk = (acc.data ?? []).filter((a) => a.isPosting && a.isActive !== false && /^(6|8|2|1)/.test(a.code));
  const sua = (k: string, p: Partial<PLine>) => onChange(lines.map((l) => (l.lineKey === k ? { ...l, ...p } : l)));
  const suaHd = (l: PLine, p: Partial<NonNullable<PLine['invoice']>>) => {
    const hd = { no: '', ...l.invoice, ...p };
    sua(l.lineKey, { invoice: hd.no || hd.serial ? { ...hd, date: hd.date || (hd.no ? ngayCt : undefined) } : undefined });
  };
  const cOf = (k: string) => calc.find((c) => c.lineKey === k);
  const khoa = readOnly ? 'Phiếu đã ghi sổ: muốn sửa thì Lập điều chỉnh' : undefined;
  const tienTruoc = calc.reduce((t, c) => t + c.beforeTax, 0), tienThue = calc.reduce((t, c) => t + c.tax, 0);
  const boDong = (l: PLine) => !readOnly && lines.length > 1 && <button type="button" className="ct-link" title="Bỏ dòng này" aria-label="Bỏ dòng" onClick={() => onChange(lines.filter((x) => x.lineKey !== l.lineKey))}>×</button>;
  const tenDong = (l: PLine) => <input className="input" style={{ width: '100%' }} value={l.name} disabled={readOnly} title={khoa} placeholder="vd Tiền điện tháng 10, cước vận chuyển…" onChange={(e) => sua(l.lineKey, { name: e.target.value })} />;
  return (
    <div className="mh-panel" style={{ padding: 0 }}>
      <div className="ct-the-nho" role="tablist">
        <button type="button" role="tab" className={the === 'tien' ? 'on' : ''} onClick={() => setThe('tien')}>1. Hàng tiền</button>
        <button type="button" role="tab" className={the === 'thue' ? 'on' : ''} onClick={() => setThe('thue')} title="Thuế suất, tiền thuế và hoá đơn của từng dòng">2. Thuế</button>
      </div>
      <table className="mh-lines" style={{ minWidth: 0 }}>
        {the === 'tien' ? <>
          <thead><tr>
            <th style={{ width: 36 }}>#</th><th>Tên dịch vụ</th>
            <th style={{ width: 150 }} title={chiPhiMua ? 'Chi phí mua hàng cộng vào giá kho từng mã của phiếu nhập được phân bổ — TK kho theo mã hàng' : 'Tài khoản ghi Nợ của dòng — trống = chi phí dịch vụ mua ngoài mặc định'}>{chiPhiMua ? 'TK kho' : 'TK chi phí'}</th>
            <th style={{ width: 90 }}>ĐVT</th><th className="num" style={{ width: 80 }}>SL</th><th className="num" style={{ width: 130 }}>Đơn giá chưa thuế</th>
            <th className="num" style={{ width: 130 }}>Thành tiền</th><th style={{ width: 36 }} />
          </tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.lineKey}>
                <td>{i + 1}</td>
                <td>{tenDong(l)}</td>
                <td>{chiPhiMua
                  ? <input className="input mono" value="156" disabled title="TK kho theo mã hàng của phiếu nhập được phân bổ" />
                  : <input className="input mono" list="dv-tk" value={l.account ?? ''} disabled={readOnly} title={khoa ?? 'Trống = TK chi phí mặc định'} placeholder="mặc định" onChange={(e) => sua(l.lineKey, { account: e.target.value.trim() || undefined })} />}</td>
                <td><input className="input" value={l.unit} disabled={readOnly} title={khoa} placeholder="Tháng, Chuyến…" onChange={(e) => sua(l.lineKey, { unit: e.target.value })} /></td>
                <td><NumInput style={{ width: 70 }} value={l.qty} disabled={readOnly} title={khoa} onChange={(n) => sua(l.lineKey, { qty: n ?? 0 })} /></td>
                <td><NumInput style={{ width: 120 }} value={l.price || null} disabled={readOnly} title={khoa} onChange={(n) => sua(l.lineKey, { price: n ?? 0 })} /></td>
                <td className="num">{vnd(cOf(l.lineKey)?.beforeTax ?? l.qty * l.price)}</td>
                <td>{boDong(l)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr>
            <td colSpan={6}>{!readOnly && <button type="button" className="ct-link" onClick={() => onChange([...lines, dongDichVuMoi(newKey())])}>+ Thêm dòng</button>}</td>
            <td className="num"><b>{vnd(tienTruoc)}</b></td><td />
          </tr></tfoot>
        </> : <>
          <thead><tr>
            <th style={{ width: 36 }}>#</th><th>Tên dịch vụ</th><th style={{ width: 120 }}>Thuế suất</th><th className="num" style={{ width: 110 }}>Tiền thuế</th>
            <th style={{ width: 110 }} title="Ký hiệu hoá đơn của dòng">Ký hiệu HĐ</th><th style={{ width: 120 }} title="Số hoá đơn của dòng — trống = dòng không có hoá đơn (không lên bảng kê)">Số HĐ</th><th style={{ width: 150 }}>Ngày HĐ</th>
          </tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.lineKey}>
                <td>{i + 1}</td>
                <td>{tenDong(l)}</td>
                <td><select className="select input" value={l.taxCode} disabled={readOnly} title={khoa ?? 'Thuế suất GTGT đầu vào của dòng'} onChange={(e) => sua(l.lineKey, { taxCode: e.target.value })}>
                  {(THUE.includes(l.taxCode) ? THUE : [l.taxCode, ...THUE]).map((x) => <option key={x} value={x}>{TAX_LABEL[x] ?? x}</option>)}</select></td>
                <td className="num">{vnd(cOf(l.lineKey)?.tax ?? 0)}</td>
                <td><input className="input mono" value={l.invoice?.serial ?? ''} disabled={readOnly} title={khoa} placeholder="1C26T…" onChange={(e) => suaHd(l, { serial: e.target.value.trim() || undefined })} /></td>
                <td><input className="input mono" value={l.invoice?.no ?? ''} disabled={readOnly} title={khoa} onChange={(e) => suaHd(l, { no: e.target.value.trim() })} /></td>
                <td><input className="input" type="date" value={l.invoice?.date ?? ''} disabled={readOnly || !l.invoice?.no} title={khoa ?? (l.invoice?.no ? undefined : 'Nhập số hoá đơn trước')} onChange={(e) => suaHd(l, { date: e.target.value || undefined })} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr>
            <td colSpan={3} />
            <td className="num"><b>{vnd(tienThue)}</b></td><td colSpan={3} />
          </tr></tfoot>
        </>}
      </table>
      <datalist id="dv-tk">{tk.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</datalist>
    </div>
  );
}
