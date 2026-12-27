// [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — màn xem trước "Trả tiền nhà cung cấp theo hoá đơn" / "Thu tiền theo hoá đơn" theo mẫu (tài liệu 57 mục 4) (đóng góp)
/**
 * THU / TRẢ TIỀN THEO HOÁ ĐƠN — màn xem trước dùng chung cho Tiền mặt, Tiền gửi và Mua hàng (nút Trả tiền).
 *
 *   Trên cùng : Phương thức (trả: Tiền mặt / Uỷ nhiệm chi; thu: Tiền mặt / Tiền gửi) · Nhà cung cấp hoặc Khách hàng ·
 *               Nhân viên · Ngày trả / thu tiền · Lấy dữ liệu. Góc phải: tổng Số trả / Số thu chữ lớn.
 *   Bảng      : Chứng từ công nợ còn mở của đối tượng (331 / 131): tích dòng, sửa Số trả; ô "Nhập số trả" chia dần từ chứng từ cũ nhất.
 *   Chân      : Huỷ · Trả tiền / Thu tiền → mở chứng từ tiền (Phiếu chi / Uỷ nhiệm chi / Phiếu thu / Thu tiền gửi) điền sẵn: đối tượng,
 *               nội dung, Tham chiếu (các chứng từ gốc), mỗi chứng từ một dòng hạch toán (TK công nợ sửa được), ghi sổ là trừ đúng khoản đó.
 */
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import type { VoucherTemplateInput, VoucherType } from '@ketoan/contracts';
import { api, errorText } from '@/lib/api';
import { date as showDate, money, today } from '@/lib/format';
import { AccountPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { NgayInput } from '@/components/NgayInput';
import { useDimension } from '@/components/voucher/lookups';
import { useAuth } from '@/lib/auth';
import { DimensionForm } from '../catalog/DimensionsPage';
import { parseAmount, showAmount } from './CashVoucherForm';
import { BlockedHint } from '@/components/BlockedHint';
import { hoiXacNhan } from '@/components/khung/HopXacNhan';

interface Item { id: string; docNo: string; docDate: string; dueDate: string; accountCode: string; amount: number; remaining: number; description: string; reference: string; invoiceNo: string; invoiceDate: string }
interface PartnerInfo { code: string; name: string; address?: string | null; contactName?: string | null }

export type ChieuTien = 'thu' | 'chi';
/** Phương thức: tiền mặt / tiền gửi; trả bằng tiền gửi có ba hình thức: uỷ nhiệm chi, séc chuyển khoản, séc tiền mặt. */
export type PhuongThuc = 'tien-mat' | 'tien-gui' | 'sec-ck' | 'sec-tm';
export const loaiPhieuTien = (chieu: ChieuTien, pt: PhuongThuc): Exclude<VoucherType, 'manual'> =>
  chieu === 'chi' ? (pt === 'tien-mat' ? 'payment' : 'bank_payment') : (pt === 'tien-mat' ? 'receipt' : 'bank_receipt');
const HINH_THUC: Partial<Record<PhuongThuc, 'unc' | 'sec_ck' | 'sec_tm'>> = { 'tien-gui': 'unc', 'sec-ck': 'sec_ck', 'sec-tm': 'sec_tm' };
/** Điều khoản thanh toán suy từ hạn: số ngày từ ngày chứng từ tới hạn thanh toán. */
const dieuKhoan = (i: { docDate: string; dueDate: string }) => { const n = i.dueDate ? Math.round((Date.parse(i.dueDate) - Date.parse(i.docDate)) / 86_400_000) : 0; return n > 0 ? `${n} ngày` : ''; };

export interface KetQuaTheoHoaDon { type: Exclude<VoucherType, 'manual'>; initial: VoucherTemplateInput }

export function TheoHoaDon({ chieu, phuongThuc, partnerCode: dau, chonSan, onClose, onTiep }: {
  chieu: ChieuTien;
  phuongThuc: PhuongThuc;
  /** Mở từ chứng từ mua / bán: đối tượng và các chứng từ gốc (số phiếu nhập, phiếu bán…) đã chọn sẵn. */
  partnerCode?: string;
  chonSan?: string[];
  onClose: () => void;
  onTiep: (kq: KetQuaTheoHoaDon) => void;
}) {
  const qc = useQueryClient();
  const chi = chieu === 'chi';
  const [pt, setPt] = useState<PhuongThuc>(phuongThuc);
  const [partner, setPartner] = useState(dau ?? '');
  const [nv, setNv] = useState('');
  const [ngay, setNgay] = useState(today());
  const [lay, setLay] = useState(Boolean(dau));
  const [tim, setTim] = useState('');
  const [chon, setChon] = useState<Record<string, string>>({});
  const [nhapSo, setNhapSo] = useState('');
  // [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — chiết khấu thanh toán từng chứng từ (tỷ lệ hoặc tiền) + TK chiết khấu, như màn trả tiền cũ của Mua (đóng góp)
  const [ck, setCk] = useState<Record<string, string>>({});
  const [tkCk, setTkCk] = useState<Record<string, string>>({});
  // TK chiết khấu mặc định: TK chi tiết của 515 (trả) / 635 (thu) có tên chiết khấu thanh toán (5152 / 6352), không có thì TK chi tiết đầu tiên.
  const { data: tkCt = [] } = useQuery({ queryKey: ['accounts', 'posting'], queryFn: () => api.get<{ code: string; name: string }[]>('/api/v1/accounts', { postingOnly: true }), staleTime: 60_000 });
  const goc = chi ? '515' : '635';
  const tkCkMacDinh = (tkCt.find((a) => a.code.startsWith(goc) && /chiết khấu thanh toán/i.test(a.name)) ?? tkCt.find((a) => a.code.startsWith(goc)))?.code ?? goc;
  const tongCk = Object.entries(ck).reduce((s, [id, v]) => s + (chon[id] ? parseAmount(v) : 0), 0);
  const [loi, setLoi] = useState<string | null>(null);
  const [themNv, setThemNv] = useState<string | null>(null);
  const canAddDim = useAuth().can('catalog:write');
  const employees = useDimension('employee');

  const q = useQuery({
    queryKey: ['debt-items', 'theo-hd', chieu, partner],
    queryFn: () => api.get<Item[]>('/api/v1/debt-items', { partnerCode: partner, side: chi ? 'credit' : 'debit', account: chi ? '331' : '131', status: 'open', pageSize: 500 }),
    enabled: lay && Boolean(partner),
  });
  const items = useMemo(() => [...(q.data ?? [])].sort((a, b) => a.docDate.localeCompare(b.docDate) || a.docNo.localeCompare(b.docNo)), [q.data]);
  // Mở từ phiếu mua / bán: tích sẵn các chứng từ gốc đó, số trả = số còn nợ.
  useEffect(() => {
    if (!chonSan?.length || !items.length) return;
    const pick: Record<string, string> = {};
    for (const i of items) if (chonSan.includes(i.reference) || chonSan.includes(i.docNo)) pick[i.id] = money(i.remaining);
    if (Object.keys(pick).length) setChon(pick);
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = items.filter((i) => !tim || `${i.reference} ${i.docNo} ${i.invoiceNo}`.toLowerCase().includes(tim.toLowerCase()));
  const tong = Object.values(chon).reduce((s, v) => s + parseAmount(v), 0);
  const tick = (i: Item, on: boolean) => { setChon((m) => { const n = { ...m }; if (on) n[i.id] = money(i.remaining); else delete n[i.id]; return n; }); if (!on) setCk((m) => { const n = { ...m }; delete n[i.id]; return n; }); };
  /** Nhập số trả: chia dần từ chứng từ cũ nhất tới khi hết. */
  const chia = (v: string) => {
    setNhapSo(v);
    let con = parseAmount(v);
    const n: Record<string, string> = {};
    for (const i of items) { if (con <= 0) break; const lay1 = Math.min(con, i.remaining); n[i.id] = money(lay1); con -= lay1; }
    // Trả / thu dư (chuyển quá số cần): phần dư dồn vào chứng từ cuối — ghi sổ thì thành trả trước / khách trả trước (công nợ âm)
    const cuoi = items[items.length - 1];
    if (con > 0 && cuoi) n[cuoi.id] = money(parseAmount(n[cuoi.id] ?? '0') + con);
    setChon(n);
  };

  const tiep = async () => {
    setLoi(null);
    const ds = items.filter((i) => parseAmount(chon[i.id] ?? '') > 0);
    if (!ds.length) return setLoi('Bạn chưa chọn chứng từ. Tích ít nhất một chứng từ công nợ rồi nhập số ' + (chi ? 'trả.' : 'thu.'));
    // [2026-12-15 02:00 AM Nguyễn Văn Thủy] TIEN — như mẫu: Số trả gồm cả chiết khấu (trừ nợ đúng số trả), tiền chi thật = số trả − chiết khấu;
    //   trả vượt số còn nợ không chặn — phần dư thành trả trước (công nợ âm) (đóng góp)
    const ckVuot = ds.find((i) => parseAmount(ck[i.id] ?? '') > parseAmount(chon[i.id] ?? ''));
    if (ckVuot) return setLoi(`Chứng từ ${ckVuot.reference || ckVuot.docNo}: tiền chiết khấu lớn hơn số ${chi ? 'trả' : 'thu'}. Số ${chi ? 'trả' : 'thu'} đã gồm chiết khấu.`);
    // Trả / thu vượt số còn nợ: không chặn, hỏi lại một lần để tránh gõ nhầm — phần dư thành trả trước / khách trả trước
    const du = ds.reduce((t, i) => t + Math.max(0, parseAmount(chon[i.id] ?? '') - i.remaining), 0);
    if (du > 0 && !(await hoiXacNhan({ tieuDe: `Số ${chi ? 'trả' : 'thu'} lớn hơn số còn nợ`, dongY: 'Tiếp tục', huy: 'Sửa lại',
      noiDung: `Số ${chi ? 'trả' : 'thu'} lớn hơn số còn nợ ${money(du)}, phần dư thành ${chi ? 'trả trước cho nhà cung cấp' : 'khách hàng trả trước'}. Tiếp tục?` }))) return;
    const list = await qc.fetchQuery({ queryKey: ['partners', 'pick', partner], queryFn: () => api.get<PartnerInfo[]>('/api/v1/partners', { search: partner, pageSize: 20 }), staleTime: 30_000 });
    const p = list.find((x) => x.code === partner);
    const ten = p?.name ?? partner;
    const soHd = [...new Set(ds.map((i) => i.invoiceNo || i.reference || i.docNo).filter(Boolean))].join(', ');
    const description = `${chi ? 'Trả tiền cho' : 'Thu tiền của'} ${ten} theo hoá đơn ${soHd}`;
    const type = loaiPhieuTien(chieu, pt);
    onTiep({
      type,
      initial: {
        name: '', isActive: true, docType: type, branchCode: '', docDate: ngay, description, counterparty: p?.contactName || ten,
        partnerCode: partner, partnerName: ten, address: p?.address ?? undefined, employeeCode: nv || undefined,
        reference: [...new Set(ds.map((i) => i.reference || i.docNo))].join(', '),
        paymentMethod: chi ? HINH_THUC[pt] : undefined,
        lines: ds.flatMap((i) => {
          const settle = { partnerCode: partner, employee: nv || undefined, settleItemId: i.id, settleDocNo: i.reference || i.docNo, settleDocDate: i.docDate, settleTotal: i.amount, settleRemaining: i.remaining };
          const tienCk = parseAmount(ck[i.id] ?? '');
          const tra = { debitAccount: chi ? i.accountCode : '', creditAccount: chi ? '' : i.accountCode, amount: parseAmount(chon[i.id] ?? '') - tienCk, description, ...settle };
          if (!tienCk) return [tra];
          // Chiết khấu thanh toán: trả Nợ 331 / Có 515; thu Nợ 635 / Có 131 — cùng trừ khoản nợ của chứng từ.
          const tk = tkCk[i.id] || tkCkMacDinh;
          return [...(tra.amount > 0 ? [tra] : []), { debitAccount: chi ? i.accountCode : tk, creditAccount: chi ? tk : i.accountCode, amount: tienCk, paymentDiscount: true,
            description: `Chiết khấu thanh toán ${chi ? 'được hưởng' : 'cho khách hàng'} theo ${i.invoiceNo ? `hoá đơn ${i.invoiceNo}` : `chứng từ ${i.reference || i.docNo}`}`, ...settle }];
        }),
      } as unknown as VoucherTemplateInput,
    });
  };

  const tieuDe = chi ? 'Trả tiền nhà cung cấp theo hoá đơn' : 'Thu tiền theo hoá đơn';
  return (
    <div className="kct-sheet mh-sheet" data-bz-dialog="app">
      {/* vf-ngoai-le: khung phiếu toàn màn cùng mẫu phiếu mua (mh-sheet) — Modal chung chưa có kiểu toàn màn có thanh tổng (đóng góp) */}
      <div className="mh-sheet-box uxc" role="dialog" aria-modal="true">
        <div className="mh-sheet-head">
          <h2>{tieuDe}</h2>
          <span className="cx-gian" />
          <div className="uxc-tong kct-tong"><small>{chi ? 'Số trả' : 'Số thu'}</small><b>{money(tong, { blankZero: false })}</b></div>
          <button className="btn btn-sm btn-ghost" title="Đóng (Esc)" aria-label="Đóng" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="kct-body">
          <div className="kct-the">
            <div className="pt-head">
              <div className="pt-head-left">
                <div className="pt-f"><label className="req">Phương thức thanh toán</label>
                  <ListPicker className="input" style={{ width: '100%' }} items={chi ? [{ code: 'tien-mat', name: 'Tiền mặt' }, { code: 'tien-gui', name: 'Ngân hàng (uỷ nhiệm chi)' }] : [{ code: 'tien-mat', name: 'Tiền mặt' }, { code: 'tien-gui', name: 'Tiền gửi' }]} nameFirst value={pt} onChange={(v) => v && setPt(v as PhuongThuc)} />
                </div>
                <div className="pt-f wide"><label className="req">{chi ? 'Nhà cung cấp' : 'Khách hàng'}</label>
                  <PartnerPicker activeOnly kind={chi ? 'supplier' : 'customer'} addKind={chi ? 'supplier' : 'customer'} value={partner} onChange={(v) => { setPartner(v); setChon({}); setNhapSo(''); setLay(Boolean(v)); }} />
                </div>
                <div className="pt-f"><label>{chi ? 'Nhân viên mua hàng' : 'Nhân viên bán hàng'}</label>
                  <ListPicker className="input" style={{ width: '100%' }} items={employees.filter((e) => e.isActive || e.code === nv)} value={nv} onChange={setNv}
                    onAdd={canAddDim ? (t) => setThemNv(t) : undefined} addLabel="Thêm nhân viên" />
                </div>
                <div className="pt-f"><label className="req">{chi ? 'Ngày trả tiền' : 'Ngày thu tiền'}</label><NgayInput className="input" value={ngay} onChange={(e) => setNgay(e.target.value)} /></div>
                <div className="pt-f" style={{ alignSelf: 'end' }}><button type="button" className="btn" style={{ width: "auto", alignSelf: "flex-start" }} disabled={!partner} title={partner ? undefined : 'Chọn đối tượng trước rồi bấm Lấy dữ liệu'} onClick={() => { setLay(true); void q.refetch(); }}>Lấy dữ liệu</button></div>
              </div>
            </div>
            <div className="pt-tabs">
              <span className="tab-on">Chứng từ công nợ</span>
              <input className="input" style={{ width: 260, marginLeft: 12 }} placeholder="Tìm theo số chứng từ, số hoá đơn" value={tim} onChange={(e) => setTim(e.target.value)} />
              <div className="pt-tools">
                <label style={{ marginRight: 6 }}>Nhập số {chi ? 'trả' : 'thu'}</label>
                <input className="input num" style={{ width: 160 }} inputMode="numeric" value={nhapSo} disabled={!items.length} title={items.length ? undefined : 'Chưa có chứng từ còn nợ — chọn đối tượng rồi bấm Lấy dữ liệu'} onChange={(e) => chia(e.target.value)} onBlur={() => setNhapSo(showAmount(nhapSo))} />
              </div>
            </div>
            <div className="vf-grid-wrap">
              {/* vf-ngoai-le: bảng nhập — tích chọn, ô số trả, chiết khấu, TK chiết khấu sửa tại chỗ từng dòng, chờ lưới nhập chung (VFER-005) (đóng góp) */}
              <table className="vf-grid">
                <thead>
                  <tr>
                    <th className="vf-act"><input type="checkbox" checked={shown.length > 0 && shown.every((i) => chon[i.id])} onChange={(e) => { for (const i of shown) tick(i, e.target.checked); }} /></th>
                    <th>Ngày chứng từ</th><th>Số chứng từ</th><th>Ngày hoá đơn</th><th>Số hoá đơn</th><th style={{ minWidth: 260 }}>Diễn giải</th><th>Hạn thanh toán</th>
                    <th title={chi ? 'Số phải trả ban đầu của chứng từ' : 'Số phải thu ban đầu của chứng từ'}>{chi ? 'Tổng nợ' : 'Số phải thu'}</th>
                    <th title="Số còn lại chưa thanh toán">{chi ? 'Số còn nợ' : 'Số chưa thu'}</th>
                    <th style={{ minWidth: 130 }} title={`Số trừ vào công nợ, đã gồm tiền chiết khấu — tiền ${chi ? "chi" : "thu"} thật = số này − chiết khấu. Lớn hơn số còn nợ thì phần dư thành ${chi ? "trả trước cho NCC" : "khách trả trước"}`}>{chi ? "Số trả" : "Số thu"}</th>
                    <th>{chi ? 'TK phải trả' : 'TK phải thu'}</th>
                    <th title="Số ngày được nợ, suy từ hạn thanh toán">Điều khoản TT</th>
                    <th title="Tỷ lệ chiết khấu thanh toán trên số trả">Tỷ lệ CK (%)</th>
                    <th title={chi ? 'Tiền chiết khấu thanh toán được hưởng — ghi giảm nợ phải trả, Có TK chiết khấu' : 'Tiền chiết khấu thanh toán cho khách — ghi giảm nợ phải thu, Nợ TK chiết khấu'} style={{ minWidth: 120 }}>Tiền chiết khấu</th>
                    <th title={chi ? 'TK ghi Có phần chiết khấu (mặc định 515 doanh thu hoạt động tài chính)' : 'TK ghi Nợ phần chiết khấu (mặc định 635 chi phí tài chính)'}>TK chiết khấu</th>
                  </tr>
                </thead>
                <tbody>
                  {!partner ? <tr><td colSpan={15} className="muted">Chọn {chi ? 'nhà cung cấp' : 'khách hàng'} rồi bấm Lấy dữ liệu.</td></tr>
                    : q.isLoading ? <tr><td colSpan={15} className="muted">Đang tải…</td></tr>
                    : q.error ? <tr><td colSpan={15}><span className="mh-bad">{errorText(q.error)}</span></td></tr>
                    : !shown.length ? <tr><td colSpan={15} className="muted">Không có chứng từ nào còn {chi ? 'nợ' : 'phải thu'}.</td></tr>
                    : shown.map((i) => (
                      <tr key={i.id}>
                        <td className="vf-act"><input type="checkbox" checked={Boolean(chon[i.id])} onChange={(e) => tick(i, e.target.checked)} /></td>
                        <td className="ro">{showDate(i.docDate)}</td><td className="mono ro">{i.reference || i.docNo}</td>
                        <td className="ro">{i.invoiceDate ? showDate(i.invoiceDate) : ''}</td><td className="mono ro">{i.invoiceNo}</td>
                        <td className="ro">{i.description}</td><td className="ro">{showDate(i.dueDate)}</td>
                        <td className="num ro">{money(i.amount)}</td><td className="num ro">{money(i.remaining)}</td>
                        <td><input className="input num" inputMode="numeric" value={chon[i.id] ?? ''} onChange={(e) => setChon((m) => ({ ...m, [i.id]: e.target.value }))} onBlur={() => setChon((m) => { const n = { ...m }; if (parseAmount(n[i.id] ?? '')) n[i.id] = showAmount(n[i.id]!); else delete n[i.id]; return n; })} /></td>
                        <td className="mono ro">{i.accountCode}</td>
                        <td className="ro">{dieuKhoan(i)}</td>
                        <td><input className="input num" style={{ width: 70 }} inputMode="decimal" disabled={!chon[i.id]} value={chon[i.id] && parseAmount(ck[i.id] ?? '') ? String(Math.round((parseAmount(ck[i.id]!) / Math.max(1, parseAmount(chon[i.id]!))) * 10000) / 100) : ''}
                          onChange={(e) => { const tl = Math.min(100, Number(e.target.value.replace(',', '.')) || 0); setCk((m) => ({ ...m, [i.id]: tl ? money(Math.round((parseAmount(chon[i.id] ?? '') * tl) / 100)) : '' })); }} /></td>
                        <td><input className="input num" inputMode="numeric" disabled={!chon[i.id]} title={chon[i.id] ? undefined : 'Tích chọn chứng từ trước rồi mới nhập chiết khấu'} value={ck[i.id] ?? ''} onChange={(e) => setCk((m) => ({ ...m, [i.id]: e.target.value }))} onBlur={() => setCk((m) => ({ ...m, [i.id]: showAmount(m[i.id] ?? '') }))} /></td>
                        <td><BlockedHint blocked={parseAmount(ck[i.id] ?? '') ? null : { why: 'Chưa có tiền chiết khấu', fix: 'Nhập tiền chiết khấu ở cột bên trái' }}><AccountPicker postingOnly hideName className="input mono" value={tkCk[i.id] || tkCkMacDinh} disabled={!parseAmount(ck[i.id] ?? '')} onChange={(v) => setTkCk((m) => ({ ...m, [i.id]: v }))} /></BlockedHint></td>
                      </tr>
                    ))}
                </tbody>
                <tfoot>
                  <tr><td className="vf-act" /><td colSpan={6}><b>Tổng</b> · đã chọn {Object.keys(chon).length}/{items.length}</td>
                    <td className="num"><b>{money(shown.reduce((s, i) => s + i.amount, 0))}</b></td><td className="num"><b>{money(shown.reduce((s, i) => s + i.remaining, 0))}</b></td>
                    <td className="num"><b>{money(tong, { blankZero: false })}</b></td><td /><td /><td /><td className="num"><b>{money(tongCk)}</b></td><td /></tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
        <div className="ct-chan">
          <span className="grow">{loi && <span className="mh-bad">{loi}</span>}</span>
          <button className="btn" onClick={onClose}>Huỷ</button>
          <button className="btn btn-primary" disabled={!partner} title={partner ? undefined : 'Chọn đối tượng và tích chứng từ cần ' + (chi ? 'trả' : 'thu')} onClick={() => void tiep()}>{chi ? 'Trả tiền' : 'Thu tiền'}</button>
        </div>
      </div>
      {themNv !== null && <DimensionForm kind="employee" value={{ isNew: true, isActive: true, code: '', name: themNv }} parents={[]} onClose={() => setThemNv(null)} onSaved={(c) => { setNv(c); setThemNv(null); }} />}
    </div>
  );
}
