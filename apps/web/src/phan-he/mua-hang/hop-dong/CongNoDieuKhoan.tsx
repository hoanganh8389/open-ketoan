// [2026-11-21 Nguyễn Văn Thủy] Công nợ & điều khoản thanh toán = ĐIỀU KHOẢN hợp đồng (hoặc của NCC ngoài hợp đồng), tách khỏi chính sách (docs/nghiep-vu/28) (đóng góp)
/**
 * CÔNG NỢ & ĐIỀU KHOẢN THANH TOÁN của một hợp đồng (contractCode) hoặc phần ngoài hợp đồng (contractCode = '') của một NCC.
 * Hai dòng cố định: Điều khoản thanh toán · Hạn mức công nợ — khai / sửa bằng form chính sách có sẵn (loại payment_term, credit_limit,
 * khoá NCC + hợp đồng). Hạn mức hiện luôn đang dùng / còn lại. Hợp đồng chưa thiết lập thì phiếu của hợp đồng dùng bản chung của NCC.
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { POLICY_LABEL, termFromRule, termText, type CreditStatus, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { Loading, NumInput } from '@/components/ui';
import { P, purchaseApi, today, useMuaHang, useNames, vnd } from '../du-lieu';
import { PolicyForm, newPolicy } from '../chinh-sach/PolicyForm';
import { RuleEditor, TEMPLATES, ruleText } from '../chinh-sach/quyTac';
import { UsageBar, dmy } from '../chung';

export const DIEU_KHOAN_TT: PolicyKind[] = ['payment_term', 'credit_limit'];

export function CongNoDieuKhoan({ partnerCode, contractCode, start, end, readOnly, gon }: {
  partnerCode: string; contractCode: string; start?: string; end?: string; readOnly?: boolean; /** Trang hợp đồng 3 thẻ: không khung, không tiêu đề (đã có tiêu đề nhóm). */ gon?: boolean;
}) {
  const qc = useQueryClient();
  const { data: mh, refresh } = useMuaHang();
  const [pol, setPol] = useState<Policy | null>(null);
  const names = useNames();
  const [hmNhap, setHmNhap] = useState<number | null>(null);
  const [hmBusy, setHmBusy] = useState(false);
  const [hmLoi, setHmLoi] = useState('');
  const credit = useQuery({ queryKey: ['mua-hang', 'credit', today()], queryFn: () => api.get<{ partners: (CreditStatus & { partnerCode: string; contractCode?: string })[] }>(`${P}/credit`, { asOf: today() }) });
  if (!mh) return <Loading />;
  const now = today();
  const dangAp = (p: Policy) => p.isActive && (!p.validFrom || p.validFrom <= now) && (!p.validTo || p.validTo >= now);
  const cua = (k: PolicyKind, cc: string) => mh.policies.filter((p) => p.kind === k && p.scope.partnerCode === partnerCode && (p.scope.contractCode ?? '') === cc)
    .sort((a, b) => Number(dangAp(b)) - Number(dangAp(a)) || (b.validFrom ?? '').localeCompare(a.validFrom ?? ''));
  const reload = () => { void qc.invalidateQueries({ queryKey: ['mua-hang'] }); void refresh(); };
  const them = (k: PolicyKind) => setPol({ ...newPolicy(k, { partnerCode, ...(contractCode ? { contractCode } : {}) }), ...(start ? { validFrom: start } : {}), ...(end ? { validTo: end } : {}) });
  // [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11: hạn mức công nợ của HỢP ĐỒNG là một ô nhập thẳng (cả hợp đồng); chia cho chi nhánh ở bước Đăng ký thực hiện —
  // không mở hộp chính sách. Bản ghi vẫn là chính sách credit_limit (hạn mức cũ, phân bổ cũ giữ nguyên) (đóng góp)
  const hm = cua('credit_limit', contractCode).find(dangAp);
  const hmCu = hm ? Number((hm.rule as { limit?: number }).limit ?? 0) : 0;
  const ghiHm = async () => {
    if (hmNhap === null || hmNhap === hmCu) return;
    setHmBusy(true); setHmLoi('');
    try {
      if (hm) { const { versions: _v, ...body } = hm as Policy & { versions?: unknown }; await purchaseApi.savePolicy({ ...body, rule: { ...hm.rule, limit: hmNhap }, reason: 'Sửa hạn mức ở điều khoản hợp đồng' } as Policy); }
      else {
        const base = contractCode ? `${partnerCode}-HM-${contractCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(-12)}` : `${partnerCode}-HM`;
        const used = new Set(mh.policies.map((x) => x.code));
        let code = base; for (let n = 2; used.has(code); n++) code = `${base}-${n}`;
        await purchaseApi.savePolicy({ id: `new-${Date.now()}`, code, kind: 'credit_limit', name: `${names.partnerName(partnerCode)}: Hạn mức công nợ ${vnd(hmNhap)}${contractCode ? ` (HĐ ${contractCode})` : ''}`, scope: contractCode ? { partnerCode, contractCode } : { partnerCode }, isActive: true, validFrom: start, validTo: end, rule: { limit: hmNhap, warnPct: 90 } } as Policy);
      }
      setHmNhap(null); reload();
    } catch (e) { setHmLoi(errorText(e)); } finally { setHmBusy(false); }
  };
  const dong = (k: PolicyKind) => {
    if (k === 'credit_limit' && !readOnly) {
      const dung = credit.data?.partners.find((x) => x.partnerCode === partnerCode && (x.contractCode ?? '') === contractCode);
      const doi = hmNhap !== null && hmNhap !== hmCu;
      return (
        <tr key={k}>
          <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }} title={contractCode ? 'Tổng nợ + đơn đang mở của các phiếu thuộc hợp đồng không vượt số này (vượt thì chặn duyệt, cần duyệt ngoại lệ). Bỏ trống / 0 = không giới hạn. Chia cho từng chi nhánh ở bước Đăng ký thực hiện' : 'Tổng nợ + đơn đang mở với NCC (phiếu ngoài hợp đồng và hợp đồng chưa thiết lập hạn mức riêng) không vượt số này. Bỏ trống / 0 = không giới hạn'}>{contractCode ? 'Hạn mức công nợ' : 'Hạn mức công nợ chung'}</td>
          <td>
            <span className="row" style={{ gap: 6, alignItems: 'center' }}>
              <span style={{ width: 180 }}><NumInput value={hmNhap ?? hmCu} decimals={0} onChange={(n) => setHmNhap(n ?? 0)} /></span> đ
              {doi && <button type="button" className="btn btn-xs btn-primary" disabled={hmBusy} title={hmBusy ? 'Đang ghi…' : 'Ghi hạn mức'} onClick={() => void ghiHm()}>Ghi</button>}
              {doi && <button type="button" className="btn btn-xs" onClick={() => setHmNhap(null)}>Huỷ</button>}
              {!hmCu && !doi && <span className="muted" style={{ fontSize: 12 }}>không giới hạn</span>}
            </span>
            {hmLoi && <div className="o-loi-chu">{hmLoi}</div>}
            {dung && hmCu > 0 && <div style={{ maxWidth: 520, marginTop: 4 }}><UsageBar s={{ ...dung, scope: `Đang dùng ${vnd(dung.current + dung.openOrders)} · còn ${vnd(dung.remaining)}` }} /></div>}
          </td>
          <td style={{ width: 90 }} />
        </tr>
      );
    }
    const ds = cua(k, contractCode);
    const chung = contractCode ? cua(k, '').find(dangAp) : undefined;
    const dung = credit.data?.partners.find((x) => x.partnerCode === partnerCode && (x.contractCode ?? '') === contractCode);
    return (
      <tr key={k}>
        <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{POLICY_LABEL[k]}</td>
        <td>
          {ds.length ? ds.map((p) => (
            <div key={p.id} className={dangAp(p) ? '' : 'muted'} style={{ fontSize: 12.5 }}>
              {k === 'payment_term' ? termText(termFromRule(p.rule)) : ruleText(p)}
              <span className="muted" style={{ fontSize: 11 }}> · {dmy(p.validFrom) || '—'} → {dmy(p.validTo) || '…'}{dangAp(p) ? '' : ' · không áp'}</span>
              {!readOnly && <button type="button" className="btn btn-xs" style={{ marginLeft: 6 }} onClick={() => setPol(p)}>Sửa</button>}
            </div>
          )) : <span className="muted" style={{ fontSize: 12.5 }}>Chưa thiết lập{chung ? <> — phiếu {contractCode ? 'của hợp đồng' : ''} đang tạm lấy điều khoản cũ khai ngoài hợp đồng: <b>{k === 'payment_term' ? termText(termFromRule(chung.rule)) : ruleText(chung)}</b></> : k === 'credit_limit' ? ' — không giới hạn' : contractCode ? ' — NCC cũng chưa có điều khoản chung, phiếu của hợp đồng không có hạn thanh toán' : ' — phiếu mua của NCC không có hạn thanh toán'}</span>}
          {k === 'credit_limit' && dung && <div style={{ maxWidth: 520, marginTop: 4 }}><UsageBar s={{ ...dung, scope: `Đang dùng ${vnd(dung.current + dung.openOrders)} · còn ${vnd(dung.remaining)}` }} /></div>}
        </td>
        <td style={{ width: 90, textAlign: 'right' }}>{!readOnly && !ds.some(dangAp) && <button type="button" className="btn btn-xs btn-primary" onClick={() => them(k)}>+ Thiết lập</button>}</td>
      </tr>
    );
  };
  return (
    <section className={gon ? '' : 'hd-box'} style={{ marginBottom: 10 }}>
      {!gon && <h4 className="mh-h4" title={contractCode ? 'Điều khoản thanh toán và hạn mức công nợ của hợp đồng: phiếu thuộc hợp đồng tự áp; hạn mức tính trên các phiếu thuộc hợp đồng' : 'Điều khoản thanh toán và hạn mức công nợ chung của NCC: áp cho phiếu ngoài hợp đồng (và hợp đồng chưa thiết lập riêng); hạn mức chung tính trên toàn bộ nợ của NCC'}>
        Công nợ &amp; điều khoản thanh toán <span className="muted" style={{ fontWeight: 400 }}>{contractCode ? '(của hợp đồng — phiếu thuộc hợp đồng tự áp)' : '(ngoài hợp đồng — hạn mức chung của NCC)'}</span>
      </h4>}
      <table className="mh-mini" style={{ width: '100%' }}><tbody>{DIEU_KHOAN_TT.map(dong)}</tbody></table>
      {pol && <PolicyForm value={pol} all={mh.policies} kinds={DIEU_KHOAN_TT} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); reload(); }} />}
    </section>
  );
}

// [2026-12-02 08:30 PM Nguyễn Văn Thủy] HD — khai ĐIỀU KHOẢN THANH TOÁN + HẠN MỨC CÔNG NỢ ngay khi THÊM MỚI hợp đồng (trước đây phải Ghi rồi mới khai):
// giữ tạm trên form, bấm Ghi thì tạo hợp đồng rồi tạo luôn hai chính sách payment_term / credit_limit gắn hợp đồng (cùng quy tắc mã như khối sửa) (đóng góp)
export interface DieuKhoanTam { tt: Record<string, unknown> | null; hanMuc: number | null }
export const DK_TRONG: DieuKhoanTam = { tt: null, hanMuc: null };

export function DieuKhoanMoi({ value, onChange, partnerCode }: { value: DieuKhoanTam; onChange: (v: DieuKhoanTam) => void; partnerCode: string }) {
  const mau = (TEMPLATES.payment_term ?? []) as { label: string; rule: Record<string, unknown> }[];
  const { data: mh } = useMuaHang();
  const now = today();
  // điều khoản chung của NCC (chính sách gắn NCC, không gắn hợp đồng) — hiện đúng con số đang áp, không nói chung chung
  const chung = (k: PolicyKind) => (mh?.policies ?? []).find((p) => p.kind === k && p.isActive && p.scope.partnerCode === partnerCode && !p.scope.contractCode && !p.scope.sku && !p.scope.brandCode
    && (!p.validFrom || p.validFrom <= now) && (!p.validTo || p.validTo >= now));
  const ttChung = partnerCode ? chung('payment_term') : undefined;
  const hmChung = partnerCode ? chung('credit_limit') : undefined;
  const nguon = <span className="muted" style={{ fontSize: 11.5 }}> (khai ở Chính sách mua hàng)</span>;
  return (
    <table className="mh-mini dk-bang" style={{ width: '100%' }}><tbody>
      <tr>
        <td style={{ fontWeight: 600, whiteSpace: 'nowrap', width: 190 }} title="Phiếu thuộc hợp đồng tự tính hạn thanh toán theo điều khoản này">{POLICY_LABEL.payment_term}</td>
        <td>{value.tt
          ? <><RuleEditor kind="payment_term" rule={value.tt as never} onChange={(r) => onChange({ ...value, tt: r as Record<string, unknown> })} />
            <button type="button" className="btn btn-xs" style={{ marginTop: 4 }} onClick={() => onChange({ ...value, tt: null })}>Bỏ điều khoản này</button></>
          : <span className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}><span style={{ fontSize: 12.5, flexBasis: '100%' }}>{!partnerCode ? <span className="muted">Chọn nhà cung cấp để xem điều khoản đang áp.</span>
              : ttChung ? <span className="mh-warn">Chưa khai ở hợp đồng — phiếu đang tạm lấy điều khoản cũ khai ngoài hợp đồng: <b>{termText(termFromRule(ttChung.rule))}</b>{nguon}.{' '}
                  <button type="button" className="btn btn-xs btn-primary" title="Chép điều khoản này vào hợp đồng — từ nay chỉ khai ở hợp đồng" onClick={() => onChange({ ...value, tt: { ...ttChung.rule } as Record<string, unknown> })}>Lấy vào hợp đồng</button> hoặc chọn:</span>
              : <span className="mh-warn">Chưa khai — phiếu của hợp đồng sẽ không có hạn thanh toán. Chọn:</span>}</span>
            {mau.map((m) => <button key={m.label} type="button" className="dk-mau" onClick={() => onChange({ ...value, tt: { ...m.rule } })}><span className="dk-mau-tron" />{m.label}</button>)}</span>}
        </td>
      </tr>
      <tr>
        <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }} title="Tổng nợ + đơn đang mở của các phiếu thuộc hợp đồng không vượt số này (vượt thì chặn duyệt). Bỏ trống = không giới hạn">{POLICY_LABEL.credit_limit}</td>
        <td><span className="row" style={{ gap: 6, alignItems: 'center' }}><span style={{ width: 180 }}><NumInput value={value.hanMuc} decimals={0} onChange={(n) => onChange({ ...value, hanMuc: n ?? null })} /></span> đ
          {!value.hanMuc && <span className="muted" style={{ fontSize: 12 }}>{hmChung ? <>trống = đang tạm lấy hạn mức cũ khai ngoài hợp đồng: <b>{vnd(Number((hmChung.rule as { limit?: number }).limit ?? 0))}</b>{nguon} <button type="button" className="btn btn-xs" onClick={() => onChange({ ...value, hanMuc: Number((hmChung.rule as { limit?: number }).limit ?? 0) || null })}>Lấy vào hợp đồng</button></> : 'trống = không giới hạn'}</span>}</span></td>
      </tr>
    </tbody></table>
  );
}

/** Sau khi hợp đồng mới được ghi: tạo chính sách điều khoản thanh toán / hạn mức công nợ gắn hợp đồng. Trả lỗi (nếu có) để báo, không chặn. */
export async function ghiDieuKhoanMoi(dk: DieuKhoanTam, hd: { partnerCode: string; contractCode: string; start?: string | null; end?: string | null; tenNcc: string }): Promise<string[]> {
  if (!hd.partnerCode || (!dk.tt && !dk.hanMuc)) return [];
  // danh sách tên NCC trên máy có thể chưa có NCC vừa tạo → hỏi thẳng máy chủ
  // nuot-loi: không lấy được tên thì để mã NCC trong tên chính sách, không chặn việc tạo điều khoản
  const ten = hd.tenNcc && hd.tenNcc !== hd.partnerCode ? hd.tenNcc : await api.get<{ code: string; name?: string; companyName?: string }[]>('/api/v1/partners', { search: hd.partnerCode, pageSize: 20, status: 'all' }).then((ds) => { const x = ds.find((p) => p.code === hd.partnerCode); return x?.companyName || x?.name || hd.partnerCode; }).catch(() => hd.partnerCode);
  const dung = new Set((await api.get<Policy[]>(`${P}/policies`)).map((x) => x.code));
  const ma = (tienTo: string) => { const duoi = hd.contractCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(-12); const g = duoi ? `${hd.partnerCode}-${tienTo}-${duoi}` : `${hd.partnerCode}-${tienTo}`; let m = g; for (let i = 2; dung.has(m); i++) m = `${g}-${i}`; dung.add(m); return m; };
  const loi: string[] = [];
  const base = (kind: PolicyKind) => ({ ...newPolicy(kind, { partnerCode: hd.partnerCode, ...(hd.contractCode ? { contractCode: hd.contractCode } : {}) }), ...(hd.start ? { validFrom: hd.start } : {}), ...(hd.end ? { validTo: hd.end } : {}) });
  if (dk.tt) {
    const p = { ...base('payment_term'), code: ma('TT'), rule: dk.tt as Policy['rule'] };
    try { await purchaseApi.savePolicy({ ...p, name: `${ten}: ${ruleText(p)}${hd.contractCode ? ` (HĐ ${hd.contractCode})` : ''}` }); } catch (e) { loi.push(`điều khoản thanh toán: ${errorText(e)}`); }
  }
  if (dk.hanMuc) {
    const p = { ...base('credit_limit'), code: ma('HM'), rule: { limit: dk.hanMuc, warnPct: 90, branches: {} } as Policy['rule'] };
    try { await purchaseApi.savePolicy({ ...p, name: `${ten}: Hạn mức công nợ ${vnd(dk.hanMuc)}${hd.contractCode ? ` (HĐ ${hd.contractCode})` : ''}` }); } catch (e) { loi.push(`hạn mức công nợ: ${errorText(e)}`); }
  }
  return loi;
}
