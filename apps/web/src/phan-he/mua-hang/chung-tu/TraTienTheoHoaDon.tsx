// [2026-12-13 Nguyễn Văn Thủy] UXMH — TRẢ TIỀN NHÀ CUNG CẤP THEO HOÁ ĐƠN (như mẫu): chọn phương thức (uỷ nhiệm chi / phiếu chi), NCC, ngày trả;
//   bảng chứng từ công nợ còn nợ của NCC (phiếu nhập / chứng từ mua đã ghi sổ): tích chọn, sửa Số trả từng dòng, hoặc gõ "Nhập số trả" để rải từ
//   phiếu cũ nhất; bấm Trả tiền → lập chứng từ trả tiền NCC (nháp) gắn các phiếu đã chọn, mở ra để kiểm rồi Ghi sổ (luồng Nháp → Ghi sổ) (đóng góp)
import { useMemo, useState } from 'react';
import { ACC, computeDoc, type PDoc } from '@bizcity/mua-hang-domain';
import { NganTruot } from '@/components/NganTruot';
import { NgayInput } from '@/components/NgayInput';
import { KhongDuLieu } from '@/components/KhongDuLieu';
import { PartnerPicker } from '@/components/pickers';
import { NumInput, ErrorBox } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useNames, vnd, type StoredDoc } from '../du-lieu';
import { dmy } from '../chung';

const homNay = () => new Date().toISOString().slice(0, 10);
export const conNoCua = (d: StoredDoc) => Math.max(0, Math.round((d.debt?.owed ?? 0) - (d.debt?.owedPaid ?? 0)));
/** Chứng từ còn nợ NCC: đã ghi sổ, có công nợ chưa trả hết. */
export const laCongNo = (d: StoredDoc) => (d.kind === 'receipt' || d.kind === 'cost') && d.status === 'approved' && conNoCua(d) > 0;

// [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — chứng từ đã nằm trong phiếu trả nháp: nhắc ngay ở dòng (chống lập hai phiếu trả trùng) (đóng góp)
export function TraTienTheoHoaDon({ docs, ncc, chon: chonDau, onClose, onLap }: {
  docs: StoredDoc[];
  ncc?: string;
  /** Phiếu tích sẵn (mở từ nút Trả tiền của một phiếu). */
  chon?: string[];
  onClose: () => void;
  /** Chứng từ trả tiền (nháp) đã dựng — nơi gọi mở form để kiểm, ghi sổ. */
  onLap: (phieu: PDoc[]) => void;
}) {
  const names = useNames();
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — đủ như mẫu: 4 phương thức (séc ghi kèm diễn giải), cột hạn TT, TK phải trả (theo khoản nợ của phiếu), điều khoản TT,
  //   tỷ lệ / tiền chiết khấu thanh toán + TK chiết khấu (dùng khi ghi sổ), phân trang, Lấy dữ liệu theo ngày trả (đóng góp)
  const [cach, setCach] = useState<'cash' | 'bank' | 'sec_ck' | 'sec_tm'>('bank');
  const [ck, setCk] = useState<Record<string, number>>({});
  const [tkCk, setTkCk] = useState<Record<string, string>>({});
  const [coSo, setCoSo] = useState(20);
  const [trang, setTrang] = useState(1);
  const [denNgay, setDenNgay] = useState(homNay());
  const [doiTac, setDoiTac] = useState(ncc ?? '');
  const [nv, setNv] = useState('');
  const [ngay, setNgay] = useState(homNay());
  const [tim, setTim] = useState('');
  const [loi, setLoi] = useState('');
  const ds = useMemo(() => docs.filter((d) => d.partnerCode === doiTac && laCongNo(d) && d.docDate <= denNgay).sort((a, b) => a.docDate.localeCompare(b.docDate) || a.docNo.localeCompare(b.docNo)), [docs, doiTac, denNgay]);
  const hanTT = useMemo(() => new Map(ds.map((d) => { try { return [d.id, computeDoc(d, []).dueDate ?? '']; } catch { return [d.id, '']; } })), [ds]);
  const tkNo = (d: StoredDoc) => d.lines.find((l) => l.accounts?.payable)?.accounts?.payable || ACC.payable;
  const dkTT = (d: StoredDoc) => (d.term ? `${d.term.days} ngày${d.term.workingDays ? ' làm việc' : ''}` : '');
  const [tra, setTra] = useState<Record<string, number>>(() => Object.fromEntries((chonDau ?? []).map((id) => { const d = docs.find((x) => x.id === id); return [id, d ? conNoCua(d) : 0]; })));
  const q = tim.trim().toLowerCase();
  const loc = ds.filter((d) => !q || d.docNo.toLowerCase().includes(q) || (d.invoice?.no ?? '').toLowerCase().includes(q));
  const soTrang = Math.max(1, Math.ceil(loc.length / coSo));
  const trangDung = Math.min(trang, soTrang);
  const hien = loc.slice((trangDung - 1) * coSo, trangDung * coSo);
  const tongCk = ds.reduce((s, d) => s + ((tra[d.id] ?? 0) > 0 ? ck[d.id] ?? 0 : 0), 0);
  const tong = ds.reduce((s, d) => s + (tra[d.id] ?? 0), 0);
  const daChon = ds.filter((d) => (tra[d.id] ?? 0) > 0);
  const datTra = (id: string, n: number) => setTra((x) => ({ ...x, [id]: Math.max(0, n) }));
  const tich = (d: StoredDoc, b: boolean) => { datTra(d.id, b ? conNoCua(d) : 0); if (!b) setCk((x) => ({ ...x, [d.id]: 0 })); };
  /** Rải số tiền từ phiếu cũ nhất. */
  const rai = (n: number) => { let con = Math.max(0, Math.round(n)); const m: Record<string, number> = {}; for (const d of ds) { const a = Math.min(con, conNoCua(d)); m[d.id] = a; con -= a; } setTra(m); };
  const lap = () => {
    setLoi('');
    if (!daChon.length) { setLoi('Chọn ít nhất một chứng từ và nhập số trả'); return; }
    const vuot = daChon.find((d) => (tra[d.id] ?? 0) > conNoCua(d));
    if (vuot) { setLoi(`Số trả của ${vuot.docNo} vượt số còn nợ ${vnd(conNoCua(vuot))}`); return; }
    // Chứng từ trả tiền trừ theo thứ tự phiếu: phiếu trả đủ trước, phiếu trả một phần sau cùng. Nhiều phiếu trả một phần thì mỗi phiếu một chứng từ.
    // Dòng có chiết khấu thanh toán: mỗi phiếu một chứng từ (chiết khấu trừ đúng khoản nợ của phiếu đó).
    const coCk = daChon.filter((d) => (ck[d.id] ?? 0) > 0);
    const conLai = daChon.filter((d) => !((ck[d.id] ?? 0) > 0));
    const du = conLai.filter((d) => tra[d.id] === conNoCua(d));
    const motPhan = conLai.filter((d) => tra[d.id] !== conNoCua(d));
    const nhom = [...(motPhan.length <= 1 ? (du.length || motPhan.length ? [[...du, ...motPhan]] : []) : [...(du.length ? [du] : []), ...motPhan.map((d) => [d])]), ...coCk.map((d) => [d])];
    const vuotCk = daChon.find((d) => (tra[d.id] ?? 0) + (ck[d.id] ?? 0) > conNoCua(d));
    if (vuotCk) { setLoi(`Số trả + tiền chiết khấu của ${vuotCk.docNo} vượt số còn nợ ${vnd(conNoCua(vuotCk))}`); return; }
    const tenCach = { cash: 'Phiếu chi', bank: 'Uỷ nhiệm chi', sec_ck: 'Séc chuyển khoản', sec_tm: 'Séc tiền mặt' }[cach];
    const t = Date.now();
    const phieu = nhom.map((g, i): PDoc => ({
      id: `new-${t}-${i}`, kind: 'payment', status: 'draft', docNo: '', docDate: ngay, branchCode: g[0]!.branchCode, partnerCode: doiTac, priceIncludesVat: false, lines: [],
      method: cach === 'cash' || cach === 'sec_tm' ? 'cash' : 'bank', refIds: g.map((d) => d.id), amount: g.reduce((s, d) => s + (tra[d.id] ?? 0), 0), ...(nv ? { nvMua: nv } : {}),
      ...(g.length === 1 && (ck[g[0]!.id] ?? 0) > 0 ? { ckttAmount: ck[g[0]!.id], ...(tkCk[g[0]!.id] && tkCk[g[0]!.id] !== ACC.finIncome ? { tkChietKhau: tkCk[g[0]!.id] } : {}) } : {}),
      note: `${cach.startsWith('sec') ? `${tenCach} — ` : ''}Trả tiền ${names.partnerName(doiTac)} theo ${g.length > 1 ? `${g.length} chứng từ` : `chứng từ ${g[0]!.docNo}`}${g.some((d) => d.invoice?.no) ? ` (HĐ ${g.map((d) => d.invoice?.no).filter(Boolean).join(', ')})` : ''}`.slice(0, 500),
    }));
    try { onLap(phieu); } catch (e) { setLoi(errorText(e)); }
  };
  return (
    <NganTruot toanManLuc title="Trả tiền nhà cung cấp theo hoá đơn" onClose={onClose} help="Chọn chứng từ còn nợ, nhập số trả từng dòng (hoặc gõ Nhập số trả để rải từ phiếu cũ nhất), bấm Trả tiền — phần mềm lập chứng từ trả tiền (nháp) để kiểm rồi Ghi sổ"
      footer={<><button type="button" className="btn" onClick={onClose}>Hủy</button><button type="button" className="btn btn-primary" disabled={!daChon.length} title={daChon.length ? 'Lập chứng từ trả tiền cho các chứng từ đã chọn' : 'Chọn ít nhất một chứng từ có số trả'} onClick={lap}>Trả tiền</button></>}>
      <div className="uxc tt-hd">
        {loi && <ErrorBox error={loi} />}
        <div className="tt-dau">
          <div className="tt-o">
            <div className="field tt-pt"><label>Phương thức thanh toán</label>
              <select className="select input" value={cach} onChange={(e) => setCach(e.target.value as typeof cach)}><option value="cash">Tiền mặt</option><option value="bank">Uỷ nhiệm chi</option><option value="sec_ck">Séc chuyển khoản</option><option value="sec_tm">Séc tiền mặt</option></select></div>
            <div className="field"><label>Nhà cung cấp</label><PartnerPicker kind="supplier" value={doiTac} onChange={(c) => { setDoiTac(c); setTra({}); }} activeOnly addKind="supplier" /></div>
            <div className="tt-hang">
              <div className="field"><label>Nhân viên mua hàng</label><input className="input" value={nv} onChange={(e) => setNv(e.target.value)} /></div>
              <div className="field"><label>Ngày trả tiền</label><NgayInput className="input" value={ngay} onValueChange={(x) => x && setNgay(x)} /></div>
              <button type="button" className="btn tt-lay" title="Lấy chứng từ còn nợ đến ngày trả tiền" onClick={() => { setDenNgay(ngay); setTrang(1); }}>Lấy dữ liệu</button>
            </div>
          </div>
          <div className="tt-tong"><small>Số trả</small><b>{vnd(tong)}</b></div>
        </div>
        <div className="tt-bang">
          <div className="tt-thanh">
            <b>Chứng từ công nợ</b>
            <input className="input" style={{ width: 300 }} value={tim} placeholder="Tìm theo số chứng từ, số hoá đơn" onChange={(e) => setTim(e.target.value)} />
            <span style={{ flex: 1 }} />
            <span>Nhập số trả</span><NumInput style={{ width: 200 }} value={null} placeholder="Rải từ phiếu cũ nhất" onChange={(n) => rai(n ?? 0)} />
          </div>
          <table className="mh-mini cp-bang">
            <thead><tr>
              <th style={{ width: 34 }}><input type="checkbox" checked={ds.length > 0 && daChon.length === ds.length} onChange={(e) => (e.target.checked ? setTra(Object.fromEntries(ds.map((d) => [d.id, conNoCua(d)]))) : setTra({}))} /></th>
              <th>Ngày chứng từ</th><th>Số chứng từ</th><th>Ngày hoá đơn</th><th>Số hoá đơn</th><th>Diễn giải</th><th>Hạn thanh toán</th><th className="num">Tổng nợ</th><th className="num">Số còn nợ</th><th className="num">Số trả</th>
              <th title="TK công nợ của phiếu nhập — trả tiền ghi Nợ đúng TK này để trừ đúng khoản nợ">TK phải trả</th><th>Điều khoản TT</th><th className="num">Tỷ lệ CK (%)</th><th className="num">Tiền chiết khấu</th><th>TK chiết khấu</th>
            </tr></thead>
            <tbody>
              {hien.map((d) => { const con = conNoCua(d); const t = tra[d.id] ?? 0; return <tr key={d.id} className={t > 0 ? 'sel' : ''}>
                <td><input type="checkbox" checked={t > 0} onChange={(e) => tich(d, e.target.checked)} /></td>
                <td>{dmy(d.docDate)}</td><td className="mono">{d.docNo}{(() => { const nhap = docs.filter((p) => p.kind === 'payment' && p.status === 'draft' && (p.refIds ?? []).includes(d.id)).map((p) => p.docNo || 'chưa số'); return nhap.length ? <div className="mh-bad" style={{ fontSize: 11, fontFamily: 'inherit' }} title="Chứng từ này đã nằm trong phiếu trả tiền còn nháp — trả thêm ở đây dễ trùng; ghi sổ phiếu nào trước thì phiếu sau bị chặn nếu hết nợ">Đang có phiếu trả nháp {nhap.join(', ')}</div> : null; })()}</td><td>{d.invoice?.date ? dmy(d.invoice.date) : ''}</td><td className="mono">{d.invoice?.no ?? ''}</td>
                <td style={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.note}>{d.note ?? ''}</td>
                <td>{hanTT.get(d.id) ? dmy(hanTT.get(d.id)!) : ''}</td>
                <td className="num">{vnd(Math.round(d.debt?.owed ?? 0))}</td><td className="num">{vnd(con)}</td>
                <td className="num"><NumInput style={{ width: 120 }} value={t || null} onChange={(n) => datTra(d.id, Math.min(con, n ?? 0))} /></td>
                <td className="mono" title="TK công nợ của phiếu nhập — không đổi ở đây">{tkNo(d)}</td>
                <td>{dkTT(d)}</td>
                <td className="num"><NumInput style={{ width: 70 }} decimals={2} value={t && ck[d.id] ? Math.round((ck[d.id]! / t) * 10000) / 100 : null} disabled={!t} title={t ? 'Tỷ lệ chiết khấu thanh toán trên số trả' : 'Nhập số trả trước'} onChange={(n) => setCk((x) => ({ ...x, [d.id]: Math.round((t * Math.min(100, n ?? 0)) / 100) }))} /></td>
                <td className="num"><NumInput style={{ width: 110 }} decimals={0} value={ck[d.id] || null} disabled={!t} title={t ? 'Tiền chiết khấu thanh toán được hưởng — ghi giảm nợ, Có TK chiết khấu' : 'Nhập số trả trước'} onChange={(n) => setCk((x) => ({ ...x, [d.id]: Math.max(0, n ?? 0) }))} /></td>
                <td><input className="input mono" style={{ width: 80 }} value={tkCk[d.id] ?? ACC.finIncome} disabled={!ck[d.id]} title={ck[d.id] ? 'TK ghi Có phần chiết khấu thanh toán (mặc định doanh thu tài chính)' : 'Có tiền chiết khấu mới cần TK'} onChange={(e) => setTkCk((x) => ({ ...x, [d.id]: e.target.value.trim() }))} /></td>
              </tr>; })}
              {!hien.length && <tr><td colSpan={15}><KhongDuLieu chu={doiTac ? 'NCC không còn chứng từ nợ' : 'Chọn nhà cung cấp'} /></td></tr>}
            </tbody>
            {ds.length > 0 && <tfoot><tr><td colSpan={7}>Tổng</td><td className="num">{vnd(ds.reduce((s, d) => s + Math.round(d.debt?.owed ?? 0), 0))}</td><td className="num">{vnd(ds.reduce((s, d) => s + conNoCua(d), 0))}</td><td className="num">{vnd(tong)}</td><td colSpan={3} /><td className="num">{vnd(tongCk)}</td><td /></tr></tfoot>}
          </table>
          <div className="tt-trang">
            <span>Đã chọn <b>{daChon.length}/{ds.length}</b> bản ghi</span>
            <span style={{ flex: 1 }} />
            <span>Số dòng/trang</span>
            <select className="select input" style={{ width: 80 }} value={coSo} onChange={(e) => { setCoSo(Number(e.target.value)); setTrang(1); }}>{[10, 20, 30, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}</select>
            <button type="button" className="btn btn-xs" disabled={trangDung <= 1} title="Trang đầu" onClick={() => setTrang(1)}>«</button>
            <button type="button" className="btn btn-xs" disabled={trangDung <= 1} title="Trang trước" onClick={() => setTrang(trangDung - 1)}>‹</button>
            <span>{trangDung} / {soTrang}</span>
            <button type="button" className="btn btn-xs" disabled={trangDung >= soTrang} title="Trang sau" onClick={() => setTrang(trangDung + 1)}>›</button>
            <button type="button" className="btn btn-xs" disabled={trangDung >= soTrang} title="Trang cuối" onClick={() => setTrang(soTrang)}>»</button>
          </div>
        </div>
      </div>
    </NganTruot>
  );
}
