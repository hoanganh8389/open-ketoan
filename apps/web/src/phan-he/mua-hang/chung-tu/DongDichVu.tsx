// [2026-12-07 Nguyễn Văn Thủy] VD — lưới dòng của chứng từ Mua dịch vụ (theo mẫu): tên dịch vụ, TK chi phí, thuế suất (docs/nghiep-vu/42 mục 6) (đóng góp)
// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước H3 — MUA HÀNG KHÔNG QUA KHO dùng lưới giống phiếu nhập (như mẫu "Mua hàng trong nước không qua kho"):
//   Mã hàng · Tên hàng · TK chi phí · ĐVT · Số lượng · Đơn giá · Thành tiền · Thuế suất · Tiền thuế. Hoá đơn ghi ở thẻ Hoá đơn của chứng từ (như phiếu nhập),
//   không ở từng dòng; dòng cũ có hoá đơn riêng vẫn hiện số hoá đơn dưới tên (đóng góp)
/**
 * DÒNG MUA KHÔNG QUA KHO: mỗi dòng một khoản (tiền điện, internet, văn phòng phẩm dùng ngay…). Mã hàng không bắt buộc.
 * TK chi phí điền theo Mục đích của chứng từ, sửa được từng dòng. Chi phí mua hàng (cước vận chuyển…) thì cột này là TK kho (phân bổ vào giá hàng).
 */
import type { LineCalc, PLine } from '@bizcity/mua-hang-domain';
import { NumInput } from '@/components/ui';
import { useAccountList } from '@/components/pickers';
import { TAX_LABEL, purchaseApi, vnd } from '../du-lieu';

const THUE = ['V10', 'V08', 'V05', 'V00', 'KCT', 'KKKN'];
/** TK ghi Nợ của khoản mua không qua kho: chi phí (6, 8), SXKD dở dang 154, TSCĐ 211 / 213, XDCB 241, chi phí chờ phân bổ (CCDC) 242. */
const TK_CHI_PHI = /^(6|8|154|211|213|241|242)/;
export const dongDichVuMoi = (key: string): PLine => ({ lineKey: key, sku: '', name: '', unit: '', qty: 1, price: 0, taxCode: 'V08', lineType: 'buy' });

export function DongDichVu({ lines, calc, onChange, readOnly, chiPhiMua, newKey }: {
  lines: PLine[]; calc: LineCalc[]; onChange: (ls: PLine[]) => void; readOnly: boolean; chiPhiMua: boolean; ngayCt?: string; newKey: () => string;
}) {
  const acc = useAccountList();
  const tk = (acc.data ?? []).filter((a) => a.isPosting && a.isActive !== false && TK_CHI_PHI.test(a.code));
  const sua = (k: string, p: Partial<PLine>) => onChange(lines.map((l) => (l.lineKey === k ? { ...l, ...p } : l)));
  const cOf = (k: string) => calc.find((c) => c.lineKey === k);
  // Gõ Mã hàng có trong danh mục: điền tên, ĐVT, thuế suất đầu vào (ô đang trống mới điền) — không bắt nhập lại
  const theoMa = async (l: PLine) => {
    if (!l.sku) return;
    try {
      const p = (await purchaseApi.lookupProducts([l.sku]))[0];
      if (p) sua(l.lineKey, { name: l.name || p.name, unit: l.unit || p.unit, ...(p.taxInCode ? { taxCode: p.taxInCode } : {}) });
    } catch { /* nuot-loi: không tra được danh mục thì người dùng tự gõ tên */ }
  };
  const khoa = readOnly ? 'Chứng từ đã ghi sổ: muốn sửa thì Lập điều chỉnh' : undefined;
  const o = (w: number | string) => ({ width: w });
  return (
    <div className="mh-panel" style={{ padding: 0 }}>
      <table className="mh-lines" style={{ minWidth: 0 }}>
        <thead><tr>
          <th style={o(36)}>#</th><th style={o(110)} title="Mã hàng / dịch vụ trong danh mục — không bắt buộc">Mã hàng</th><th>Tên hàng</th>
          <th style={o(110)} title={chiPhiMua ? 'Chi phí mua hàng cộng vào giá kho từng mã của phiếu nhập — TK kho theo mã hàng' : 'Tài khoản ghi Nợ — điền theo Mục đích của chứng từ, sửa được từng dòng'}>{chiPhiMua ? 'TK kho' : 'TK chi phí'}</th>
          <th style={o(80)}>ĐVT</th><th className="num" style={o(90)}>Số lượng</th><th className="num" style={o(120)}>Đơn giá</th><th className="num" style={o(120)}>Thành tiền</th>
          <th style={o(100)}>Thuế suất</th><th className="num" style={o(100)}>Tiền thuế</th><th style={o(32)} />
        </tr></thead>
        <tbody>
          {lines.map((l, i) => {
            const c = cOf(l.lineKey);
            return (
              <tr key={l.lineKey}>
                <td>{i + 1}</td>
                <td><input className="input mono" style={o('100%')} value={l.sku} disabled={readOnly} title={khoa ?? 'Không bắt buộc'} onChange={(e) => sua(l.lineKey, { sku: e.target.value.trim() })} onBlur={() => void theoMa(l)} /></td>
                <td><input className="input" style={o('100%')} value={l.name} disabled={readOnly} title={khoa} placeholder="Tên hàng, dịch vụ" onChange={(e) => sua(l.lineKey, { name: e.target.value })} />
                  {l.invoice?.no && <small className="muted" title="Hoá đơn riêng của dòng (chứng từ cũ)">HĐ {l.invoice.serial ? `${l.invoice.serial}-` : ''}{l.invoice.no}</small>}</td>
                <td>{chiPhiMua
                  ? <input className="input mono" style={o('100%')} value="156" disabled title="TK kho theo mã hàng của phiếu nhập được phân bổ" />
                  : <input className="input mono" style={o('100%')} list="dv-tk" value={l.account ?? ''} disabled={readOnly} title={khoa ?? 'Trống = TK chi phí mặc định'} placeholder="mặc định" onChange={(e) => sua(l.lineKey, { account: e.target.value.trim() || undefined })} />}</td>
                <td><input className="input" style={o('100%')} value={l.unit} disabled={readOnly} title={khoa} onChange={(e) => sua(l.lineKey, { unit: e.target.value })} /></td>
                <td><NumInput style={o('100%')} value={l.qty || null} disabled={readOnly} title={khoa} onChange={(n) => sua(l.lineKey, { qty: n ?? 0 })} /></td>
                <td><NumInput style={o('100%')} value={l.price || null} disabled={readOnly} title={khoa} onChange={(n) => sua(l.lineKey, { price: n ?? 0 })} /></td>
                <td><NumInput style={o('100%')} value={(c?.gross ?? l.qty * l.price) || null} disabled={readOnly} title={khoa ?? 'Gõ thành tiền thì đơn giá = thành tiền ÷ số lượng'}
                  onChange={(n) => sua(l.lineKey, { price: l.qty > 0 ? Math.round(((n ?? 0) / l.qty) * 100) / 100 : n ?? 0, qty: l.qty > 0 ? l.qty : 1 })} /></td>
                <td><select className="select input" value={l.taxCode} disabled={readOnly} title={khoa ?? 'Thuế suất GTGT đầu vào'} onChange={(e) => sua(l.lineKey, { taxCode: e.target.value })}>
                  {(THUE.includes(l.taxCode) ? THUE : [l.taxCode, ...THUE]).map((x) => <option key={x} value={x}>{TAX_LABEL[x] ?? x}</option>)}</select></td>
                <td className="num">{vnd(c?.tax ?? 0)}</td>
                <td>{!readOnly && lines.length > 1 && <button type="button" className="ct-link" title="Bỏ dòng này" aria-label="Bỏ dòng" onClick={() => onChange(lines.filter((x) => x.lineKey !== l.lineKey))}>×</button>}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr>
          <td colSpan={5}>{!readOnly && <button type="button" className="ct-link" onClick={() => onChange([...lines, { ...dongDichVuMoi(newKey()), account: lines[lines.length - 1]?.account }])}>+ Thêm dòng</button>}</td>
          <td className="num">{vnd(lines.reduce((t, l) => t + (l.qty || 0), 0))}</td><td />
          <td className="num"><b>{vnd(calc.reduce((t, c) => t + c.beforeTax, 0))}</b></td><td />
          <td className="num"><b>{vnd(calc.reduce((t, c) => t + c.tax, 0))}</b></td><td />
        </tr></tfoot>
      </table>
      <datalist id="dv-tk">{tk.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</datalist>
    </div>
  );
}
