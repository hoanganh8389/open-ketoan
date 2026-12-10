// [2026-12-07 Nguyễn Văn Thủy] VD — lưới dòng của chứng từ Mua dịch vụ (theo mẫu): tên dịch vụ, TK chi phí, thuế suất (docs/nghiep-vu/42 mục 6) (đóng góp)
// [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước H3 — MUA HÀNG KHÔNG QUA KHO dùng lưới giống phiếu nhập (như mẫu "Mua hàng trong nước không qua kho"):
//   Mã hàng · Tên hàng · TK chi phí · ĐVT · Số lượng · Đơn giá · Thành tiền · Thuế suất · Tiền thuế. Hoá đơn ghi ở thẻ Hoá đơn của chứng từ (như phiếu nhập),
//   không ở từng dòng; dòng cũ có hoá đơn riêng vẫn hiện số hoá đơn dưới tên (đóng góp)
// [2026-12-10 kiennt] NT-MH-055 — sửa tay Thành tiền / Tiền thuế dòng mua dịch vụ cho khớp hoá đơn GTGT (đóng góp)
// [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — như mẫu chứng từ mua dịch vụ: thêm cột TK công nợ, TK thuế GTGT; ô TK chọn từ danh mục, để thả (kế toán tự chọn) (đóng góp)
/**
 * DÒNG MUA KHÔNG QUA KHO: mỗi dòng một khoản (tiền điện, internet, văn phòng phẩm dùng ngay…). Mã hàng không bắt buộc.
 * TK chi phí điền theo Mục đích của chứng từ, sửa được từng dòng. Chi phí mua hàng (cước vận chuyển…) thì cột này là TK kho (phân bổ vào giá hàng).
 */
import { useRef } from 'react';
import { invoiceFixTolerance, invoiceFixWith, type LineCalc, type PLine } from '@bizcity/mua-hang-domain';
import { NumInput } from '@/components/ui';
import { AccountPicker } from '@/components/pickers';
import { TAX_LABEL, purchaseApi, vnd } from '../du-lieu';

const THUE = ['V10', 'V08', 'V05', 'V00', 'KCT', 'KKKN'];
export const dongDichVuMoi = (key: string): PLine => ({ lineKey: key, sku: '', name: '', unit: '', qty: 1, price: 0, taxCode: 'V08', lineType: 'buy' });

export function DongDichVu({ lines, calc, onChange, readOnly, chiPhiMua, newKey, goiY }: {
  lines: PLine[]; calc: LineCalc[]; onChange: (ls: PLine[]) => void; readOnly: boolean; chiPhiMua: boolean; ngayCt?: string; newKey: () => string;
  /** TK gợi ý (ACC41): chi phí, phải trả, thuế đầu vào — hiện khi dòng chưa chọn. */
  goiY?: { expense?: string; payable?: string; vatIn?: string };
}) {
  const sua = (k: string, p: Partial<PLine>) => onChange(lines.map((l) => (l.lineKey === k ? { ...l, ...p } : l)));
  /** TK công nợ / thuế của dòng; chọn đúng TK gợi ý thì bỏ (theo ACC41). */
  const datTk = (l: PLine, k: 'payable' | 'tax', x: string) => {
    const g = k === 'payable' ? goiY?.payable : goiY?.vatIn;
    const a = { ...l.accounts, [k]: x && x !== g ? x : undefined };
    sua(l.lineKey, { accounts: a.payable || a.tax ? a : undefined });
  };
  const cOf = (k: string) => calc.find((c) => c.lineKey === k);
  // [2026-12-10 kiennt] NT-MH-055 — sửa tay Thành tiền / Tiền thuế cho khớp hoá đơn GTGT, như lưới hàng hoá (đóng góp).
  // Ô Thành tiền: dòng đã có đơn giá lúc bấm vào ô → giữ đơn giá, ghi số sửa tay; chưa có đơn giá → tính ngược đơn giá như cũ.
  const cachGo = useRef<Record<string, 'sua-tay' | 'ra-gia'>>({});
  const tay = (c: LineCalc | undefined, f: 'beforeTax' | 'tax') => Boolean(c?.fixed && c.invoiceFix?.[f] !== undefined);
  const soTinh = (c: LineCalc, f: 'beforeTax' | 'tax') => (f === 'beforeTax' ? c.beforeTaxAuto! : c.taxAuto!);
  const kieuO = (c: LineCalc | undefined, f: 'beforeTax' | 'tax') => {
    if (!c || !tay(c, f)) return { width: '100%', minWidth: 0 };
    const vuot = Math.abs((f === 'beforeTax' ? c.beforeTax : c.tax) - soTinh(c, f)) > invoiceFixTolerance(c.qty);
    return { width: '100%', minWidth: 0, fontWeight: 700, ...(vuot ? { background: '#fef3c7', borderColor: '#f59e0b' } : {}) };
  };
  const goiYO = (c: LineCalc | undefined, f: 'beforeTax' | 'tax', thuong: string) => {
    if (!c || !tay(c, f)) return thuong;
    const lech = (f === 'beforeTax' ? c.beforeTax : c.tax) - soTinh(c, f);
    return `Đã sửa tay theo hoá đơn — phần mềm tính ${vnd(soTinh(c, f))}, lệch ${lech > 0 ? '+' : ''}${vnd(lech)}${Math.abs(lech) > invoiceFixTolerance(c.qty) ? ' (quá mức làm tròn — kiểm lại số hoá đơn)' : ''}. Đổi SL / giá / thuế suất thì về số tính`;
  };
  const veSoTinh = (c: LineCalc | undefined, f: 'beforeTax' | 'tax') => !readOnly && c && tay(c, f)
    ? <button type="button" className="btn btn-xs btn-ghost" title={`Về số tính ${vnd(soTinh(c, f))}`} onClick={() => sua(c.lineKey, { invoiceFix: invoiceFixWith(c, f, null) })}>↺</button> : null;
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
          {!chiPhiMua && <th style={o(110)} title="TK phải trả nhà cung cấp của dòng — gợi ý theo ACC41, sửa thẳng trên dòng">TK công nợ</th>}
          <th style={o(80)}>ĐVT</th><th className="num" style={o(90)}>Số lượng</th><th className="num" style={o(120)}>Đơn giá</th><th className="num" style={o(140)}>Thành tiền</th>
          <th style={o(100)}>Thuế suất</th><th className="num" style={o(124)}>Tiền thuế</th>{!chiPhiMua && <th style={o(110)} title="TK thuế GTGT đầu vào của dòng — gợi ý theo loại thuế / ACC41">TK thuế GTGT</th>}<th style={o(32)} />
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
                  : readOnly ? <span className="mono">{l.account || goiY?.expense}</span>
                  : <AccountPicker postingOnly value={l.account || goiY?.expense || ''} style={o('100%')} onChange={(x) => sua(l.lineKey, { account: x && x !== goiY?.expense ? x : undefined })} />}</td>
                {!chiPhiMua && <td>{readOnly ? <span className="mono">{l.accounts?.payable || goiY?.payable}</span>
                  : <AccountPicker postingOnly value={l.accounts?.payable || goiY?.payable || ''} style={o('100%')} onChange={(x) => datTk(l, 'payable', x)} />}</td>}
                <td><input className="input" style={o('100%')} value={l.unit} disabled={readOnly} title={khoa} onChange={(e) => sua(l.lineKey, { unit: e.target.value })} /></td>
                <td><NumInput style={o('100%')} value={l.qty || null} disabled={readOnly} title={khoa} onChange={(n) => sua(l.lineKey, { qty: n ?? 0 })} /></td>
                <td><NumInput style={o('100%')} value={l.price || null} disabled={readOnly} title={khoa} onChange={(n) => sua(l.lineKey, { price: n ?? 0 })} /></td>
                <td><span className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
                  <NumInput style={kieuO(c, 'beforeTax')} value={(tay(c, 'beforeTax') ? c!.beforeTax : c?.gross ?? l.qty * l.price) || null} disabled={readOnly}
                    title={khoa ?? goiYO(c, 'beforeTax', l.price > 0 ? 'Sửa thành tiền cho khớp hoá đơn GTGT (lệch làm tròn) — đơn giá giữ nguyên; xoá trống để về số tính' : 'Gõ thành tiền thì đơn giá = thành tiền ÷ số lượng')}
                    onFocus={() => { cachGo.current[l.lineKey] = l.price > 0 && l.qty > 0 && c ? 'sua-tay' : 'ra-gia'; }}
                    onChange={(n) => (cachGo.current[l.lineKey] === 'sua-tay' && c
                      ? sua(l.lineKey, { invoiceFix: invoiceFixWith(c, 'beforeTax', n) })
                      : sua(l.lineKey, { price: l.qty > 0 ? Math.round(((n ?? 0) / l.qty) * 100) / 100 : n ?? 0, qty: l.qty > 0 ? l.qty : 1, invoiceFix: undefined }))} />
                  {veSoTinh(c, 'beforeTax')}</span></td>
                <td><select className="select input" value={l.taxCode} disabled={readOnly} title={khoa ?? 'Thuế suất GTGT đầu vào'} onChange={(e) => sua(l.lineKey, { taxCode: e.target.value })}>
                  {(THUE.includes(l.taxCode) ? THUE : [l.taxCode, ...THUE]).map((x) => <option key={x} value={x}>{TAX_LABEL[x] ?? x}</option>)}</select></td>
                <td className="num">{readOnly || !c ? vnd(c?.tax ?? 0) : <span className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
                  <NumInput style={kieuO(c, 'tax')} decimals={0} blankZero={false} value={c.tax} title={goiYO(c, 'tax', 'Sửa tiền thuế cho khớp hoá đơn GTGT (lệch làm tròn) — xoá trống để về số tính')}
                    onChange={(n) => sua(l.lineKey, { invoiceFix: invoiceFixWith(c, 'tax', n) })} />
                  {veSoTinh(c, 'tax')}</span>}</td>
                {!chiPhiMua && <td>{readOnly ? <span className="mono">{l.accounts?.tax || goiY?.vatIn}</span>
                  : <AccountPicker postingOnly value={l.accounts?.tax || goiY?.vatIn || ''} style={o('100%')} onChange={(x) => datTk(l, 'tax', x)} />}</td>}
                <td>{!readOnly && lines.length > 1 && <button type="button" className="ct-link" title="Bỏ dòng này" aria-label="Bỏ dòng" onClick={() => onChange(lines.filter((x) => x.lineKey !== l.lineKey))}>×</button>}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr>
          <td colSpan={chiPhiMua ? 5 : 6}>{!readOnly && <button type="button" className="ct-link" onClick={() => onChange([...lines, { ...dongDichVuMoi(newKey()), account: lines[lines.length - 1]?.account }])}>+ Thêm dòng</button>}</td>
          <td className="num">{vnd(lines.reduce((t, l) => t + (l.qty || 0), 0))}</td><td />
          <td className="num"><b>{vnd(calc.reduce((t, c) => t + c.beforeTax, 0))}</b></td><td />
          <td className="num"><b>{vnd(calc.reduce((t, c) => t + c.tax, 0))}</b></td>{!chiPhiMua && <td />}<td />
        </tr></tfoot>
      </table>
    </div>
  );
}
