// [2026-12-17 11:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-130 P4: phần riêng của phiếu bán BH10 như máy bán — nhân viên bán, người mua hoá đơn (tra MST),
// ship (dòng phí ship + ship thu hộ), điểm thành viên (đổi quà / voucher đổi điểm), phát hành hoá đơn điện tử (P3) (đóng góp)
/**
 * Các khối thêm của phiếu bán (module phieu-ban) — PhieuHangForm gắn vào thẻ Giao hàng / Điểm / Hoá đơn và ô Nhân viên bán ở đầu phiếu.
 * Máy chủ là nơi kiểm: người mua kiểm lúc Phát hành, điểm hỏi lại lúc Ghi / Duyệt, ship thu hộ nộp phiếu lúc Duyệt.
 */
import { useT } from '@bizcity/web-shell/i18n';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { money } from '@/lib/format';
import { Field, NumInput } from '@/components/ui';
import { TaxCodeField } from '@/components/TaxCodeField';
import type { TradeDoc } from '@/lib/tradeDocs';

export type NguoiMua = { name?: string; companyName?: string; taxCode?: string; address?: string; phone?: string; email?: string };
export type ShipThuHo = { amount: number; methodCode: string; docs?: { docKey: string; docNo: string; kind: 'receipt' | 'journal'; amount: number; status: string; error?: string }[] };
export type DiemPhieu = {
  redeem?: string[]; voucher?: string;
  quote?: { earned: number; redeemed: number; tierName: string; balance: number; balanceAfter: number; voucherAmount: number };
  applied?: { rewards: { index: string; name: string; points: number }[]; voucher?: { code: string; amount: number; net: number }; journal?: { docNo: string; status: string } };
};
export type HoaDonBan = { status: 'issuing' | 'issued' | 'error'; version: number; requestedAt: string; requestedByName?: string; invoiceNo?: string; issuedAt?: string; error?: string };
/** Phần thêm của thân phiếu bán (máy chủ trả trong TradeDoc). */
export type BanThem = { employee?: { code: string; name: string }; buyer?: NguoiMua; shipCollect?: ShipThuHo; loyalty?: DiemPhieu; einvoice?: HoaDonBan };
type Doc = TradeDoc & BanThem;

const TAX_CODE_RE = /^(\d{10}|\d{12}|\d{13}|\d{10}-\d{3})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Ô người mua sai / thiếu đầu tiên (cùng luật máy chủ domain/nguoi-mua.ts) — chỉ để báo trước; null = phát hành được. */
export function loiNguoiMua(b: NguoiMua | undefined): { field: keyof NguoiMua; key: string } | null {
  const v = b ?? {};
  const code = (v.taxCode ?? '').trim();
  const email = (v.email ?? '').trim();
  if (code) {
    if (!TAX_CODE_RE.test(code)) return { field: 'taxCode', key: 'sale.buyer.err_tax' };
    if (!(v.name ?? '').trim() && !(v.companyName ?? '').trim()) return { field: 'name', key: 'sale.buyer.err_name' };
    if (!(v.address ?? '').trim()) return { field: 'address', key: 'sale.buyer.err_address' };
    if (code.replace(/\D/g, '').length === 12 && !email) return { field: 'email', key: 'sale.buyer.err_email_cccd' };
  }
  if (email && !EMAIL_RE.test(email)) return { field: 'email', key: 'sale.buyer.err_email' };
  return null;
}

/** Bỏ ô trống; không còn ô nào → undefined. */
const gon = (b: NguoiMua): NguoiMua | undefined => {
  const out = Object.fromEntries(Object.entries(b).filter(([, x]) => typeof x === 'string' && x.trim())) as NguoiMua;
  return Object.keys(out).length ? out : undefined;
};

/** Ô Nhân viên bán ở đầu phiếu: chọn người dùng (có quyền xem danh sách) hoặc gõ tên; trống = người lập (máy chủ điền). */
export function NhanVienBan({ v, set, ro }: { v: Doc; set: (p: Partial<Doc>) => void; ro: boolean }) {
  const { t } = useT();
  const users = useQuery({ queryKey: ['users', 'ten'], queryFn: () => api.get<{ id: string; fullName: string }[]>('/api/v1/users').catch(() => [] as { id: string; fullName: string }[]), staleTime: 10 * 60_000, enabled: !ro }); // nuot-loi: không có quyền xem người dùng — gõ tên tay
  const list = users.data ?? [];
  const cur = v.employee;
  if (ro) return <input className="input" value={cur ? cur.name || cur.code : ''} disabled title={t('ketoan:sale.locked')} placeholder={t('ketoan:sale.employee.creator')} />;
  if (list.length) {
    return (
      <select className="input" value={cur?.code ?? ''} title={t('ketoan:sale.employee.hint')}
        onChange={(e) => { const u = list.find((x) => x.id === e.target.value); set({ employee: u ? { code: u.id, name: u.fullName } : undefined }); }}>
        <option value="">{t('ketoan:sale.employee.creator')}</option>
        {cur && !list.some((x) => x.id === cur.code) && <option value={cur.code}>{cur.name || cur.code}</option>}
        {list.map((u) => <option key={u.id} value={u.id}>{u.fullName || u.id}</option>)}
      </select>
    );
  }
  return <input className="input" value={cur?.name ?? ''} placeholder={t('ketoan:sale.employee.creator')} title={t('ketoan:sale.employee.hint')}
    onChange={(e) => set({ employee: e.target.value.trim() ? { code: e.target.value.trim().slice(0, 64), name: e.target.value } : undefined })} />;
}

/** Thẻ Giao hàng – ship: thêm dòng phí ship (mã dịch vụ khai ở BH17) + ship thu hộ (đơn vị vận chuyển thu hộ, nộp phiếu lúc Duyệt). */
export function KhungShip({ v, set, ro, methods, onThemPhiShip }: {
  v: Doc; set: (p: Partial<Doc>) => void; ro: boolean; methods: { code: string; name: string }[]; onThemPhiShip: (sku: string) => void;
}) {
  const { t } = useT();
  const cfg = useQuery({ queryKey: ['phieu-ban', 'order-settings'], queryFn: () => api.get<{ ship?: { shipFeeSku: string | null; shipFeeWarning: string | null } }>('/api/v1/m/phieu-ban/order-settings').catch(() => null), staleTime: 300_000 }); // nuot-loi: không đọc được cài đặt ship — nút phí ship khoá, nói lý do
  const feeSku = cfg.data?.ship?.shipFeeSku ?? null;
  const coPhi = Boolean(feeSku) && v.lines.some((l) => l.sku === feeSku);
  const s = v.shipCollect;
  return (
    <fieldset className="fgroup" disabled={ro} title={ro ? t('ketoan:sale.locked') : undefined}>
      <legend>{t('ketoan:sale.ship.title')}</legend>
      <div className="full" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-sm" disabled={ro || !feeSku || coPhi} title={!feeSku ? t('ketoan:sale.ship.no_fee_sku') : coPhi ? t('ketoan:sale.ship.fee_added') : undefined}
          onClick={() => feeSku && onThemPhiShip(feeSku)}>{t('ketoan:sale.ship.add_fee')}{feeSku ? ` (${feeSku})` : ''}</button>
        <span className="muted" style={{ fontSize: 12 }}>{t('ketoan:sale.ship.fee_note')}</span>
      </div>
      {cfg.data?.ship?.shipFeeWarning && <div className="full mh-check warn">⚠ {cfg.data.ship.shipFeeWarning}</div>}
      <Field label={t('ketoan:sale.ship.collect')}>
        <NumInput value={s?.amount || undefined} onChange={(n) => set({ shipCollect: n && n > 0 ? { amount: n, methodCode: s?.methodCode || methods[0]?.code || 'TM' } : undefined })} />
      </Field>
      <Field label={t('ketoan:sale.ship.method')}>
        <select className="input" value={s?.methodCode ?? ''} disabled={!s} onChange={(e) => s && set({ shipCollect: { ...s, methodCode: e.target.value } })}>
          {!s && <option value="">—</option>}
          {methods.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
        </select>
      </Field>
      <div className="full muted" style={{ fontSize: 12 }}>{t('ketoan:sale.ship.collect_note')}</div>
      {(s?.docs ?? []).map((d) => (
        <div key={d.docKey} className={`full mh-check ${d.error ? 'warn' : 'ok'}`}>{d.kind === 'receipt' ? t('ketoan:sale.ship.doc_receipt') : t('ketoan:sale.ship.doc_journal')} {d.docNo} · {money(d.amount)} · {d.status}{d.error ? ` — ${d.error}` : ''}</div>
      ))}
    </fieldset>
  );
}

type Choice = { index: string; kind: 'gift' | 'voucher'; name: string; points: number; sku?: string; quantity: number; canRedeem: boolean };
type Quote = { enabled: boolean; tierName?: string; balance?: number; available?: number; points: number; earned: number; voucher?: { code: string; amount: number }; problems: string[]; choices?: Choice[] };

/** Thẻ Điểm: hỏi điểm của khách cho phiếu đang lập, chọn phần thưởng đổi, voucher đổi điểm khách dùng. Ghi thì máy chủ thêm / bỏ dòng quà đổi điểm. */
export function KhungDiem({ v, set, ro }: { v: Doc; set: (p: Partial<Doc>) => void; ro: boolean }) {
  const { t } = useT();
  const l = v.loyalty ?? {};
  const [q, setQ] = useState<Quote | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const customer = v.partner?.code ?? '';
  const hoi = async (redeem = l.redeem ?? [], voucher = l.voucher) => {
    setErr('');
    if (!v.branchCode) { setErr(t('ketoan:sale.loyalty.need_branch')); return; }
    setBusy(true);
    try {
      setQ(await api.post<Quote>('/api/v1/m/phieu-ban/docs/loyalty-quote', {
        ...(v.id ? { id: v.id } : {}), branchCode: v.branchCode, ...(customer ? { partnerCode: customer } : {}), total: v.totals.total,
        items: v.lines.filter((x) => x.sku && !x.isGift && x.qty > 0).map((x) => ({ sku: x.sku, qty: x.qty })), redeem, ...(voucher ? { voucher } : {}),
      }));
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const doiRedeem = (index: string, on: boolean) => {
    const redeem = on ? [...(l.redeem ?? []), index] : (l.redeem ?? []).filter((x) => x !== index);
    set({ loyalty: { ...l, redeem } });
    void hoi(redeem);
  };
  const daDuyet = Boolean(l.applied);
  return (
    <fieldset className="fgroup" disabled={ro} title={ro ? t('ketoan:sale.locked') : undefined}>
      <legend>{t('ketoan:sale.loyalty.title')}</legend>
      {!customer && <div className="full muted" style={{ fontSize: 12 }}>{t('ketoan:sale.loyalty.need_customer')}</div>}
      {l.quote && !q && (
        <div className="full mh-check ok">{t('ketoan:sale.loyalty.saved_quote', { tier: l.quote.tierName || '—', balance: money(l.quote.balance) || '0', earned: money(l.quote.earned) || '0', redeemed: money(l.quote.redeemed) || '0', after: money(l.quote.balanceAfter) || '0' })}</div>
      )}
      {daDuyet && l.applied && (
        <div className="full mh-check ok">
          {t('ketoan:sale.loyalty.applied')}: {l.applied.rewards.map((r) => `${r.name} (${money(r.points) || 0})`).join(' · ') || '—'}
          {l.applied.voucher ? ` · ${l.applied.voucher.code} −${money(l.applied.voucher.amount)}` : ''}
          {l.applied.journal ? ` · ${l.applied.journal.docNo} (${l.applied.journal.status})` : ''}
        </div>
      )}
      {!ro && (
        <div className="full" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="btn btn-sm" disabled={busy || (!customer && !l.voucher)} title={!customer && !l.voucher ? t('ketoan:sale.loyalty.need_customer') : undefined} onClick={() => void hoi()}>{busy ? t('ketoan:sale.loyalty.asking') : t('ketoan:sale.loyalty.ask')}</button>
          {err && <span className="mh-bad">{err}</span>}
        </div>
      )}
      {q && (<>
        <div className="full">
          {q.enabled
            ? t('ketoan:sale.loyalty.quote', { tier: q.tierName || '—', available: money(q.available ?? 0) || '0', points: money(q.points) || '0', earned: money(q.earned) || '0' })
            : t('ketoan:sale.loyalty.disabled')}
          {q.voucher ? ` · ${t('ketoan:sale.loyalty.voucher_amount', { code: q.voucher.code, amount: money(q.voucher.amount) || '0' })}` : ''}
        </div>
        {q.problems.map((p) => <div key={p} className="full mh-check warn">⚠ {p}</div>)}
        {(q.choices ?? []).length > 0 && (
          <div className="full">
            <div className="muted" style={{ fontSize: 12 }}>{t('ketoan:sale.loyalty.choices')}</div>
            {(q.choices ?? []).map((c) => {
              const on = (l.redeem ?? []).includes(c.index);
              return (
                <label key={c.index} className="checkbox" style={{ display: 'flex', gap: 6 }} title={!c.canRedeem && !on ? t('ketoan:sale.loyalty.not_enough') : undefined}>
                  <input type="checkbox" checked={on} disabled={ro || (!c.canRedeem && !on)} title={ro ? t('ketoan:sale.locked') : !c.canRedeem && !on ? t('ketoan:sale.loyalty.not_enough') : undefined} onChange={(e) => doiRedeem(c.index, e.target.checked)} />
                  {c.name}{c.sku ? ` (${c.sku} × ${c.quantity})` : ''} — {money(c.points) || 0} {t('ketoan:sale.loyalty.points')}
                </label>
              );
            })}
          </div>
        )}
      </>)}
      <Field label={t('ketoan:sale.loyalty.voucher')}>
        <input className="input mono" value={l.voucher ?? ''} onChange={(e) => set({ loyalty: { ...l, voucher: e.target.value.trim().toUpperCase() || undefined } })} onBlur={() => { if (l.voucher) void hoi(); }} />
      </Field>
      {(l.redeem ?? []).length > 0 && !ro && <div className="full muted" style={{ fontSize: 12 }}>{t('ketoan:sale.loyalty.save_hint')}</div>}
    </fieldset>
  );
}

/** Người mua trên hoá đơn điện tử + phát hành (phiếu đã ghi sổ). */
export function KhungNguoiMua({ v, set, ro, onPhatHanh, phatHanhBusy }: { v: Doc; set: (p: Partial<Doc>) => void; ro: boolean; onPhatHanh?: () => void; phatHanhBusy?: boolean }) {
  const { t } = useT();
  const b = v.buyer ?? {};
  const doi = (p: NguoiMua) => set({ buyer: gon({ ...b, ...p }) });
  const loi = loiNguoiMua(v.buyer);
  const hd = v.einvoice;
  const daCoHd = hd?.status === 'issued' || hd?.status === 'issuing';
  // Phiếu đã ghi sổ chưa có hoá đơn: sửa người mua được (gửi kèm lúc bấm Phát hành); phiếu nháp đang xem: bấm Sửa trước.
  const khoaO = daCoHd || (ro && !(onPhatHanh && v.status === 'approved'));
  const khoaLyDo = daCoHd ? t('ketoan:sale.buyer.locked_issued') : khoaO ? t('ketoan:sale.locked') : undefined;
  return (
    // [2026-12-23 02:45 PM Nguyễn Văn Thủy] LOI-HDSD-#60 — phiếu đã duyệt chưa có hoá đơn: ô người mua + nút Phát hành sửa / bấm được nên hiện bình thường
    //   (data-view-ok: không bị tô mờ theo phiếu đang xem) (đóng góp)
    <fieldset className="fgroup" {...(!khoaO ? { 'data-view-ok': true } : {})}>
      <legend>{t('ketoan:sale.buyer.title')}</legend>
      <div className="full muted" style={{ fontSize: 12 }}>{t('ketoan:sale.buyer.note')}</div>
      {khoaO
        ? <Field label={t('ketoan:sale.buyer.tax_code')}><input className="input mono" disabled title={khoaLyDo} value={b.taxCode ?? ''} readOnly /></Field>
        : <TaxCodeField value={b.taxCode ?? ''} autoWhenEmpty={!b.companyName} showExisting={false} full={false} label={t('ketoan:sale.buyer.tax_code')}
          onChange={(x) => doi({ taxCode: x })} onFill={(f, overwrite) => doi({
            companyName: overwrite || !b.companyName ? f.name : b.companyName, address: overwrite || !b.address ? f.address : b.address,
          })} />}
      <Field label={t('ketoan:sale.buyer.company')}><input className="input" disabled={khoaO} title={khoaLyDo} value={b.companyName ?? ''} onChange={(e) => doi({ companyName: e.target.value })} /></Field>
      <Field label={t('ketoan:sale.buyer.name')}><input className="input" disabled={khoaO} title={khoaLyDo} value={b.name ?? ''} onChange={(e) => doi({ name: e.target.value })} /></Field>
      <Field label={t('ketoan:sale.buyer.address')} full><input className="input" disabled={khoaO} title={khoaLyDo} value={b.address ?? ''} onChange={(e) => doi({ address: e.target.value })} /></Field>
      <Field label={t('ketoan:sale.buyer.phone')}><input className="input" disabled={khoaO} title={khoaLyDo} value={b.phone ?? ''} onChange={(e) => doi({ phone: e.target.value })} /></Field>
      <Field label={t('ketoan:sale.buyer.email')}><input className="input" disabled={khoaO} title={khoaLyDo} value={b.email ?? ''} onChange={(e) => doi({ email: e.target.value })} /></Field>
      {loi && <div className="full mh-check warn">⚠ {t(`ketoan:${loi.key}`)}</div>}
      <div className="full" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {hd && (
          <span className={`badge ${hd.status === 'issued' ? 'badge-ok' : hd.status === 'error' ? 'badge-warn' : 'badge-info'}`}>
            {hd.status === 'issued' ? t('ketoan:sale.einvoice.issued', { no: hd.invoiceNo ?? '' }) : hd.status === 'issuing' ? t('ketoan:sale.einvoice.issuing') : t('ketoan:sale.einvoice.error')}
          </span>
        )}
        {hd?.status === 'error' && hd.error && <span className="mh-bad">{hd.error}</span>}
        {onPhatHanh && v.status === 'approved' && !daCoHd && (
          <button type="button" className="btn btn-sm btn-primary" disabled={phatHanhBusy || Boolean(loi)} title={loi ? t(`ketoan:${loi.key}`) : t('ketoan:sale.einvoice.issue_hint')} onClick={onPhatHanh}>
            {phatHanhBusy ? t('ketoan:sale.einvoice.issuing') : hd?.status === 'error' ? t('ketoan:sale.einvoice.reissue') : t('ketoan:sale.einvoice.issue')}
          </button>
        )}
        {v.status !== 'approved' && <span className="muted" style={{ fontSize: 12 }}>{t('ketoan:sale.einvoice.need_approve')}</span>}
      </div>
    </fieldset>
  );
}
