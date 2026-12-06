// [2026-12-07 Nguyễn Văn Thủy] VD — lưới dòng của chứng từ Mua dịch vụ (theo mẫu): tên dịch vụ, TK chi phí, ĐVT, SL, đơn giá, thuế suất (docs/nghiep-vu/42 mục 6) (đóng góp)
/**
 * DÒNG DỊCH VỤ: mỗi dòng một khoản (tiền điện, internet, cước vận chuyển…). TK chi phí mặc định theo cài đặt (chi phí dịch vụ mua ngoài),
 * sửa được từng dòng. "Là chi phí mua hàng" thì không dùng TK chi phí (tiền phân bổ vào giá phiếu nhập) nên ẩn cột.
 */
import type { LineCalc, PLine } from '@bizcity/mua-hang-domain';
import { NumInput } from '@/components/ui';
import { useAccountList } from '@/components/pickers';
import { TAX_LABEL, vnd } from '../du-lieu';

const THUE = ['V10', 'V08', 'V05', 'V00', 'KCT', 'KKKN'];
export const dongDichVuMoi = (key: string): PLine => ({ lineKey: key, sku: '', name: '', unit: '', qty: 1, price: 0, taxCode: 'V08', lineType: 'buy' });

export function DongDichVu({ lines, calc, onChange, readOnly, anTk, newKey }: {
  lines: PLine[]; calc: LineCalc[]; onChange: (ls: PLine[]) => void; readOnly: boolean; anTk: boolean; newKey: () => string;
}) {
  const acc = useAccountList();
  const tk = (acc.data ?? []).filter((a) => a.isPosting && a.isActive !== false && /^(6|8|2|1)/.test(a.code));
  const sua = (k: string, p: Partial<PLine>) => onChange(lines.map((l) => (l.lineKey === k ? { ...l, ...p } : l)));
  const cOf = (k: string) => calc.find((c) => c.lineKey === k);
  const khoa = readOnly ? 'Phiếu đã ghi sổ: muốn sửa thì Lập điều chỉnh' : undefined;
  return (
    <div className="mh-panel" style={{ padding: 0 }}>
      <table className="mh-lines" style={{ minWidth: 0 }}>
        <thead><tr>
          <th style={{ width: 36 }}>#</th><th>Tên dịch vụ</th>{!anTk && <th style={{ width: 150 }} title="Tài khoản ghi Nợ của dòng — mặc định chi phí dịch vụ mua ngoài">TK chi phí</th>}
          <th style={{ width: 90 }}>ĐVT</th><th className="num" style={{ width: 80 }}>SL</th><th className="num" style={{ width: 130 }}>Đơn giá chưa thuế</th>
          <th style={{ width: 120 }}>Thuế suất</th><th className="num" style={{ width: 130 }}>Thành tiền</th><th className="num" style={{ width: 110 }}>Tiền thuế</th><th style={{ width: 36 }} />
        </tr></thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.lineKey}>
              <td>{i + 1}</td>
              <td><input className="input" value={l.name} disabled={readOnly} title={khoa} placeholder="vd Tiền điện tháng 10, cước vận chuyển…" onChange={(e) => sua(l.lineKey, { name: e.target.value })} /></td>
              {!anTk && <td><input className="input mono" list="dv-tk" value={l.account ?? ''} disabled={readOnly} title={khoa ?? 'Trống = TK chi phí mặc định'} placeholder="mặc định" onChange={(e) => sua(l.lineKey, { account: e.target.value.trim() || undefined })} /></td>}
              <td><input className="input" value={l.unit} disabled={readOnly} title={khoa} placeholder="Tháng, Chuyến…" onChange={(e) => sua(l.lineKey, { unit: e.target.value })} /></td>
              <td><NumInput style={{ width: 70 }} value={l.qty} disabled={readOnly} title={khoa} onChange={(n) => sua(l.lineKey, { qty: n ?? 0 })} /></td>
              <td><NumInput style={{ width: 120 }} value={l.price || null} disabled={readOnly} title={khoa} onChange={(n) => sua(l.lineKey, { price: n ?? 0 })} /></td>
              <td><select className="select input" value={l.taxCode} disabled={readOnly} title={khoa ?? 'Thuế suất GTGT đầu vào của dòng'} onChange={(e) => sua(l.lineKey, { taxCode: e.target.value })}>
                {(THUE.includes(l.taxCode) ? THUE : [l.taxCode, ...THUE]).map((x) => <option key={x} value={x}>{TAX_LABEL[x] ?? x}</option>)}</select></td>
              <td className="num">{vnd(cOf(l.lineKey)?.beforeTax ?? l.qty * l.price)}</td>
              <td className="num">{vnd(cOf(l.lineKey)?.tax ?? 0)}</td>
              <td>{!readOnly && lines.length > 1 && <button type="button" className="ct-link" title="Bỏ dòng này" aria-label="Bỏ dòng" onClick={() => onChange(lines.filter((x) => x.lineKey !== l.lineKey))}>×</button>}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr>
          <td colSpan={anTk ? 6 : 7}>{!readOnly && <button type="button" className="ct-link" onClick={() => onChange([...lines, dongDichVuMoi(newKey())])}>+ Thêm dòng</button>}</td>
          <td className="num"><b>{vnd(calc.reduce((t, c) => t + c.beforeTax, 0))}</b></td><td className="num"><b>{vnd(calc.reduce((t, c) => t + c.tax, 0))}</b></td><td />
        </tr></tfoot>
      </table>
      <datalist id="dv-tk">{tk.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</datalist>
    </div>
  );
}
