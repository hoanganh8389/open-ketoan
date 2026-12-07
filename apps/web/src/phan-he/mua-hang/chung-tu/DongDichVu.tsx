// [2026-12-07 Nguyễn Văn Thủy] VD — lưới dòng của chứng từ Mua dịch vụ (theo mẫu): tên dịch vụ, TK chi phí, thuế suất (docs/nghiep-vu/42 mục 6) (đóng góp)
// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước A — logic theo mẫu (hoá đơn theo từng dòng, lên bảng kê), giao diện giản lược: MỘT bảng, không thẻ con;
//   mỗi dòng: Tên · TK · Tiền chưa thuế · Thuế suất · Tiền thuế · Hoá đơn (ký hiệu, số, ngày). Tích Là chi phí mua hàng thì cột TK thành TK kho (đóng góp)
/**
 * DÒNG DỊCH VỤ: mỗi dòng một khoản (tiền điện, internet, cước vận chuyển…). Dịch vụ thường chỉ có một số tiền nên không bày ĐVT / SL / đơn giá:
 * gõ Tiền chưa thuế là đủ (dòng lập từ hoá đơn vẫn giữ SL × đơn giá của hoá đơn). TK chi phí trống = chi phí dịch vụ mua ngoài mặc định.
 * Số hoá đơn trống = dòng không có hoá đơn (không lên bảng kê thuế mua vào).
 */
import type { LineCalc, PLine } from '@bizcity/mua-hang-domain';
import { NumInput } from '@/components/ui';
import { useAccountList } from '@/components/pickers';
import { TAX_LABEL, vnd } from '../du-lieu';

const THUE = ['V10', 'V08', 'V05', 'V00', 'KCT', 'KKKN'];
/** TK ghi Nợ của dịch vụ: chi phí (6, 8), chi phí SXKD dở dang 154, chi phí trả trước 242. */
const TK_CHI_PHI = /^(6|8|154|242)/;
export const dongDichVuMoi = (key: string): PLine => ({ lineKey: key, sku: '', name: '', unit: '', qty: 1, price: 0, taxCode: 'V08', lineType: 'buy' });

export function DongDichVu({ lines, calc, onChange, readOnly, chiPhiMua, ngayCt, newKey }: {
  lines: PLine[]; calc: LineCalc[]; onChange: (ls: PLine[]) => void; readOnly: boolean; chiPhiMua: boolean; ngayCt: string; newKey: () => string;
}) {
  const acc = useAccountList();
  const tk = (acc.data ?? []).filter((a) => a.isPosting && a.isActive !== false && TK_CHI_PHI.test(a.code));
  const sua = (k: string, p: Partial<PLine>) => onChange(lines.map((l) => (l.lineKey === k ? { ...l, ...p } : l)));
  const suaHd = (l: PLine, p: Partial<NonNullable<PLine['invoice']>>) => {
    const hd = { no: '', ...l.invoice, ...p };
    sua(l.lineKey, { invoice: hd.no || hd.serial ? { ...hd, date: hd.date || (hd.no ? ngayCt : undefined) } : undefined });
  };
  const cOf = (k: string) => calc.find((c) => c.lineKey === k);
  const khoa = readOnly ? 'Phiếu đã ghi sổ: muốn sửa thì Lập điều chỉnh' : undefined;
  return (
    <div className="mh-panel" style={{ padding: 0 }}>
      <table className="mh-lines" style={{ minWidth: 0 }}>
        <thead><tr>
          <th style={{ width: 36 }}>#</th><th>Tên dịch vụ</th>
          <th style={{ width: 120 }} title={chiPhiMua ? 'Chi phí mua hàng cộng vào giá kho từng mã của phiếu nhập được phân bổ — TK kho theo mã hàng' : 'Tài khoản ghi Nợ — trống = chi phí dịch vụ mua ngoài mặc định'}>{chiPhiMua ? 'TK kho' : 'TK chi phí'}</th>
          <th className="num" style={{ width: 130 }}>Tiền chưa thuế</th><th style={{ width: 100 }}>Thuế suất</th><th className="num" style={{ width: 100 }}>Tiền thuế</th>
          <th style={{ width: 330 }} title="Ký hiệu, số, ngày hoá đơn của dòng — để trống số nếu không có hoá đơn">Hoá đơn (ký hiệu · số · ngày)</th><th style={{ width: 32 }} />
        </tr></thead>
        <tbody>
          {lines.map((l, i) => {
            const c = cOf(l.lineKey);
            return (
              <tr key={l.lineKey}>
                <td>{i + 1}</td>
                <td><input className="input" style={{ width: '100%' }} value={l.name} disabled={readOnly} title={khoa} placeholder="vd Tiền điện tháng 10, cước vận chuyển…" onChange={(e) => sua(l.lineKey, { name: e.target.value })} /></td>
                <td>{chiPhiMua
                  ? <input className="input mono" style={{ width: '100%' }} value="156" disabled title="TK kho theo mã hàng của phiếu nhập được phân bổ" />
                  : <input className="input mono" style={{ width: '100%' }} list="dv-tk" value={l.account ?? ''} disabled={readOnly} title={khoa ?? 'Trống = TK chi phí mặc định'} placeholder="mặc định" onChange={(e) => sua(l.lineKey, { account: e.target.value.trim() || undefined })} />}</td>
                <td><NumInput style={{ width: '100%' }} value={(c?.gross ?? l.qty * l.price) || null} disabled={readOnly} title={khoa ?? (l.qty !== 1 ? `${l.qty} ${l.unit} × ${vnd(l.price)} — gõ số mới là thay bằng một khoản` : undefined)}
                  onChange={(n) => sua(l.lineKey, { qty: 1, price: n ?? 0 })} /></td>
                <td><select className="select input" value={l.taxCode} disabled={readOnly} title={khoa ?? 'Thuế suất GTGT đầu vào'} onChange={(e) => sua(l.lineKey, { taxCode: e.target.value })}>
                  {(THUE.includes(l.taxCode) ? THUE : [l.taxCode, ...THUE]).map((x) => <option key={x} value={x}>{TAX_LABEL[x] ?? x}</option>)}</select></td>
                <td className="num">{vnd(c?.tax ?? 0)}</td>
                <td><div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                  <input className="input mono" style={{ width: 90 }} value={l.invoice?.serial ?? ''} disabled={readOnly} title={khoa ?? 'Ký hiệu hoá đơn'} placeholder="Ký hiệu" onChange={(e) => suaHd(l, { serial: e.target.value.trim() || undefined })} />
                  <input className="input mono" style={{ width: 90 }} value={l.invoice?.no ?? ''} disabled={readOnly} title={khoa ?? 'Số hoá đơn — trống = không có hoá đơn'} placeholder="Số HĐ" onChange={(e) => suaHd(l, { no: e.target.value.trim() })} />
                  <input className="input" type="date" style={{ width: 135 }} value={l.invoice?.date ?? ''} disabled={readOnly || !l.invoice?.no} title={khoa ?? (l.invoice?.no ? 'Ngày hoá đơn' : 'Nhập số hoá đơn trước')} onChange={(e) => suaHd(l, { date: e.target.value || undefined })} />
                </div></td>
                <td>{!readOnly && lines.length > 1 && <button type="button" className="ct-link" title="Bỏ dòng này" aria-label="Bỏ dòng" onClick={() => onChange(lines.filter((x) => x.lineKey !== l.lineKey))}>×</button>}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr>
          <td colSpan={3}>{!readOnly && <button type="button" className="ct-link" onClick={() => onChange([...lines, dongDichVuMoi(newKey())])}>+ Thêm dòng</button>}</td>
          <td className="num"><b>{vnd(calc.reduce((t, c) => t + c.beforeTax, 0))}</b></td><td />
          <td className="num"><b>{vnd(calc.reduce((t, c) => t + c.tax, 0))}</b></td><td colSpan={2} />
        </tr></tfoot>
      </table>
      <datalist id="dv-tk">{tk.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</datalist>
    </div>
  );
}
