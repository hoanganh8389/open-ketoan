/**
 * Form một chính sách mua hàng — dùng ở bảng tổng Chính sách (MH04) và ở từng thẻ của Hồ sơ nhà cung cấp.
 * Đi từ NCC: ô Nhà cung cấp đứng đầu; mã tự đặt "<mã NCC>-<loại>" (ví dụ NC100227-HANMUC), tên tự đặt theo NCC + nội dung.
 * Mở từ hồ sơ NCC thì NCC khoá sẵn và chỉ chọn các loại thuộc thẻ đang mở.
 */
import { ThemHopDongNhanh } from '../hop-dong/ChonHopDong';
import { docThuTu, priorityOf, thuTuOf, thuTuText } from './thuTu';
import { useEffect, useRef, useState } from 'react';
import { ACTIVATION_KINDS, POLICY_LABEL, STACK_KINDS, activationOf, activationText, type Activation, type ActivationPeriod, apRiengChong, canRepeat, coApRieng, giftItemsOf, isRepeat, scopeBranches, uuTienDeThang, type ApRiengChong, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { Link } from 'react-router-dom';
import { Field, Hoi, Modal, NumInput, useViewAgain } from '@/components/ui';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { BranchMultiSelect, BranchPicker, useBranches } from '@/components/filters';
import { ItemPicker, PartnerPicker } from '@/components/pickers';
import { CODE_PREFIX, KIND_HINT, RuleEditor, TEMPLATES, defaultRule, ruleText } from './quyTac';
import { contractFor, monthStart, purchaseApi, today, useBrands, useNames, useSupplierBrands } from '../du-lieu';
import { BrandInput } from '../chung';
import { LichSu } from '../thanh-phan/LichSu';
import { PhienBan } from './PhienBan';
import { useThaoTac } from '@/lib/manHinh';
import { NgayInput } from '@/components/NgayInput';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useWorkBranch } from '@/lib/workBranch';

/** Loại chính sách lập được ở màn Chính sách (tồn min–max đã chuyển sang màn Tồn max MH16 — bảng stock_levels). */
export const ALL_KINDS: PolicyKind[] = Object.keys(POLICY_LABEL) as PolicyKind[];

/** Chính sách mới (điền sẵn loại, NCC, hiệu lực từ đầu tháng, nội dung theo mẫu đầu tiên). */
export const newPolicy = (kind: PolicyKind, scope: Policy['scope'] = {}): Policy => ({ id: `new-${Date.now()}`, code: '', kind, name: '', scope, isActive: true, validFrom: monthStart(), rule: TEMPLATES[kind]?.[0]?.rule ? { ...TEMPLATES[kind][0]!.rule } : defaultRule(kind) });

/**
 * Mua X tặng Y kiểu cũ (một dòng: buy / get / giftSku, mã ở phạm vi) → dạng bảng nhiều dòng: mã chuyển vào dòng, ĐVT trống
 * (= ĐVT trên phiếu, đúng như cách tính cũ). Ghi lại là thành dạng mới.
 */
function toGiftTable(v: Policy): Policy {
  if (v.kind !== 'promo_gift' || Array.isArray(v.rule.items)) return v;
  return { ...v, scope: { ...v.scope, sku: undefined }, rule: { splitIntoCost: Boolean(v.rule.splitIntoCost), items: giftItemsOf(v) } };
}

export function PolicyForm({ value, all, kinds = ALL_KINDS, lockPartner, lockContract, onClose, onSaved }: { value: Policy; all: Policy[]; kinds?: PolicyKind[]; lockPartner?: boolean; /** Mở từ khung hợp đồng: hợp đồng khoá sẵn (kể cả "ngoài hợp đồng"). */ lockContract?: boolean; onClose: () => void; onSaved: (code: string, stay?: boolean) => void }) {
  const isNew = value.id.startsWith('new-');
  const tt = useThaoTac('mua-hang.chinh-sach'); // [2026-11-13 08:00 PM kiennt] NT-HT-003 — nút Ghi theo thao tác "them" / "sua" của màn MH04 (đóng góp)
  const names = useNames();
  const brands = useBrands(all);
  const branchList = useBranches().data ?? [];
  const scopeTag = (x: Policy) => [x.scope.brandCode && `nhãn ${x.scope.brandCode}`, x.scope.sku && `mã ${x.scope.sku}`, scopeBranches(x.scope).length === 1 ? names.branchName(scopeBranches(x.scope)[0]!) : scopeBranches(x.scope).length ? `${scopeBranches(x.scope).length} chi nhánh` : ''].filter(Boolean).join(', ');
  const autoCode = (x: Policy) => {
    const head = x.scope.partnerCode ? `${x.scope.partnerCode}-${CODE_PREFIX[x.kind]}` : `${CODE_PREFIX[x.kind]}-${(x.scope.brandCode || x.scope.sku || 'CHUNG').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(-10)}`;
    const base = x.scope.partnerCode && (x.scope.sku || scopeBranches(x.scope).length === 1) ? `${head}-${(x.scope.sku ?? scopeBranches(x.scope)[0] ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(-10)}` : head;
    const used = new Set(all.filter((o) => o.id !== x.id).map((o) => o.code));
    let c = base; for (let n = 2; used.has(c); n++) c = `${base}-${n}`;
    return c;
  };
  const autoName = (x: Policy) => `${x.scope.partnerCode ? `${names.partnerName(x.scope.partnerCode)}: ` : ''}${ruleText(x)}${scopeTag(x) ? ` (${scopeTag(x)})` : ''}`;
  // Chính sách mới: mã và tên tự đặt theo NCC + loại + nội dung, cho tới khi người dùng tự gõ.
  const [p, setP] = useState(() => { const v0 = toGiftTable(value); return isNew ? { ...v0, code: autoCode(v0), name: autoName(v0) } : v0; });
  const nccBrands = useSupplierBrands(p.scope.partnerCode);
  const [touched, setTouched] = useState({ code: !isNew, name: !isNew });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // [2026-11-07 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1 (S031-5): sửa nội dung = bản mới, áp cho chứng từ từ ngày (mặc định hôm nay), kèm lý do
  const [effectiveFrom, setEffectiveFrom] = useState(today());
  const [reason, setReason] = useState('');
  useEffect(() => { if (!touched.name) setP((x) => ({ ...x, name: autoName(x) })); }, [names.partnerName(p.scope.partnerCode ?? '')]); // eslint-disable-line react-hooks/exhaustive-deps
  const upd = (next: Policy) => setP({ ...next, code: touched.code ? next.code : autoCode(next), name: touched.name ? next.name : autoName(next) });
  const viewAgain = useViewAgain();
  // [2026-11-18 Nguyễn Văn Thủy] hợp đồng của NCC (0163) + nhãn của mã đang chọn (đóng góp)
  const contracts = useQuery({ queryKey: ['mua-hang', 'contracts', p.scope.partnerCode ?? ''], enabled: Boolean(p.scope.partnerCode), queryFn: () => purchaseApi.contracts(p.scope.partnerCode), staleTime: 60_000 }).data ?? [];
  const skuBrand = useQuery({ queryKey: ['mua-hang', 'lookup', p.scope.sku ?? ''], enabled: Boolean(p.scope.sku), staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts([p.scope.sku!]) }).data?.[0]?.brandCode ?? '';
  // [2026-11-18 Nguyễn Văn Thủy] chính sách mới của NCC đang có hợp đồng hiệu lực: tự chọn hợp đồng đó (bỏ chọn được) (đóng góp)
  const hdTouched = useRef(false);
  const [themHd, setThemHd] = useState(false);
  useEffect(() => {
    if (!isNew || lockContract || hdTouched.current || p.scope.contractCode || !contracts.length) return;
    const c = contractFor(contracts, today(), scopeBranches(p.scope)[0] ?? '');
    if (c) upd({ ...p, scope: { ...p.scope, contractCode: c.code } });
  }, [contracts]); // eslint-disable-line react-hooks/exhaustive-deps
  // [2026-11-19 Nguyễn Văn Thủy] đã chọn nhãn hàng (nhóm cấp 2) thì chỉ tìm / chọn được mặt hàng thuộc nhãn đó (đóng góp)
  /** Nhãn giới hạn mã hàng: nhãn của chính sách, không có thì nhãn ghi trong hợp đồng của chính sách. */
  const hdBrands = contracts.find((c) => c.code === p.scope.contractCode)?.brandCodes ?? [];
  /** Hợp đồng ghi mã: chỉ chọn các mã đó (khoanh vùng theo hàng hoá của hợp đồng). */
  const limitSkus = contracts.find((c) => c.code === p.scope.contractCode)?.skus ?? [];
  // [2026-12-10 kiennt] NT-MH-056 — chính sách theo hợp đồng: Chi nhánh áp dụng chỉ chọn trong phạm vi áp dụng của hợp đồng (gồm đơn vị con) (đóng góp)
  const cay = useCayDonVi();
  const gomHd = cay.phamVi(contracts.find((c) => c.code === p.scope.contractCode)?.branchCodes);
  // [2026-12-10 kiennt] NT-MH-057 — chính sách thuộc hợp đồng, người không phải Chủ đơn vị: chỉ chọn được chi nhánh đang làm việc (và đơn vị con) (đóng góp)
  const work = useWorkBranch();
  const pvGia = useQuery({ queryKey: ['mua-hang', 'pham-vi-gia', work], enabled: Boolean(p.scope.contractCode), staleTime: 60_000, queryFn: () => purchaseApi.phamViGia() }).data;
  const chiGom = pvGia && !pvGia.chu && p.scope.contractCode ? (gomHd ? gomHd.filter((c) => pvGia.khai.includes(c)) : pvGia.khai) : gomHd;
  const limitBrands = p.scope.brandCode ? [p.scope.brandCode] : contracts.find((c) => c.code === p.scope.contractCode)?.brandCodes ?? [];
  const pickSku = (c: string) => {
    if (!c) { setScope('sku', ''); return; }
    // Chọn mã: nhãn tự theo mã (danh mục mặt hàng) — không phải tìm nhãn bằng tay.
    void purchaseApi.lookupProducts([c]).then((r) => upd({ ...p, scope: { ...p.scope, sku: c, brandCode: r[0]?.brandCode || p.scope.brandCode } })).catch(() => setScope('sku', c));
  };
  const programKinds = useQuery({ queryKey: ['program-kinds'], queryFn: () => api.get<{ code: string; name: string; side: string; isActive: boolean }[]>('/api/v1/program-kinds'), staleTime: 60_000 });
  // Sửa chính sách đã có rồi Ghi: ở lại hộp thoại, quay về chế độ xem (stay = bên gọi chỉ nạp lại, không đóng).
  const save = async () => {
    const x = { ...p, code: p.code || autoCode(p), name: p.name || autoName(p) };
    setBusy(true); setErr('');
    const { versions: _versions, ...body } = x;
    const version = isNew ? {} : { effectiveFrom: effectiveFrom || undefined, reason: reason.trim() || undefined };
    try { await purchaseApi.savePolicy({ ...body, validFrom: x.validFrom || undefined, validTo: x.validTo || undefined, ...version } as Policy); onSaved(x.code, !isNew); if (!isNew) { setReason(''); viewAgain[1](); } } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const setScope = (k: keyof Policy['scope'], v: string) => upd({ ...p, scope: { ...p.scope, [k]: v || undefined } });
  const templates = TEMPLATES[p.kind] ?? [];
  const remove = async () => {
    if (!window.confirm(`Xoá chính sách ${p.code}? (Đã áp vào phiếu thì không xoá được — chỉ tắt.)`)) return;
    setBusy(true); setErr('');
    try { await purchaseApi.deletePolicy(p.id); onSaved(p.code); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal viewAgain={viewAgain} viewFirst={!isNew} wide={p.kind === 'item_discount' || p.kind === 'promo_gift'} title={`${POLICY_LABEL[p.kind]} ${isNew ? '(mới)' : p.code}`} onClose={onClose}
      footer={<>{(isNew ? tt.them : tt.sua) && <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>Ghi</button>}<button className="btn" onClick={onClose}>Thoát</button></>}>
      <Field label={REBATE_KINDS.includes(p.kind) ? 'Ký với nhà cung cấp (trống = mọi NCC)' : 'Nhà cung cấp (trống = áp cho mọi NCC)'} full>
        {lockPartner ? <div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }}><b className="mono">{p.scope.partnerCode}</b> {names.partnerName(p.scope.partnerCode ?? '')}</div> : <PartnerPicker kind="supplier" activeOnly value={p.scope.partnerCode ?? ''} onChange={(c) => setScope('partnerCode', c)} />}
      </Field>
      {p.scope.partnerCode && lockContract && <Field full label="Thuộc hợp đồng"><div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }}>{p.scope.contractCode ? <b className="mono">{p.scope.contractCode}</b> : 'Giao dịch ngoài hợp đồng'}</div></Field>}
      {p.scope.partnerCode && !lockContract && <Field full label="Thuộc hợp đồng" tip="Chính sách ghi trong hợp đồng mua nào (để xem cùng hợp đồng, đối chiếu, thanh lý). Trống = chính sách chung của NCC. Cách áp vào phiếu không đổi">
        <select className="select input" value={p.scope.contractCode ?? ''} onChange={(e) => { hdTouched.current = true; const c = contracts.find((x) => x.code === e.target.value); upd({ ...p, scope: { ...p.scope, contractCode: e.target.value || undefined }, ...(c && isNew ? { validFrom: c.startDate ?? p.validFrom, validTo: c.endDate ?? p.validTo } : {}) }); }}>
          <option value="">— ngoài hợp đồng —</option>
          {contracts.filter((c) => c.status !== 'liquidated' || c.code === p.scope.contractCode).map((c) => <option key={c.code} value={c.code}>{c.code} · {c.statusText}</option>)}
        </select>
        {/* [2026-11-25 Nguyễn Văn Thủy] nút + thêm hợp đồng ngay tại đây (cùng hộp với phiếu mua) (đóng góp) */}
        <button type="button" className="btn btn-xs" style={{ marginTop: 3 }} title="Thêm hợp đồng mua mới với NCC này" onClick={() => setThemHd(true)}>+ Thêm hợp đồng</button>
        {themHd && <ThemHopDongNhanh partnerCode={p.scope.partnerCode} onClose={() => setThemHd(false)} onSaved={(c) => { setThemHd(false); hdTouched.current = true; upd({ ...p, scope: { ...p.scope, contractCode: c } }); }} />}
        {isNew && p.scope.contractCode && !hdTouched.current && <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>Tự chọn hợp đồng đang hiệu lực của NCC — chương trình ngoài hợp đồng thì chọn "ngoài hợp đồng"</div>}
      </Field>}
      <Field label="Loại chính sách" full>
        <select className="select input" value={p.kind} onChange={(e) => { const k = e.target.value as PolicyKind; upd({ ...p, kind: k, rule: TEMPLATES[k]?.[0]?.rule ? { ...TEMPLATES[k][0]!.rule } : defaultRule(k) }); }}>{kinds.map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}</select>
        <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>{KIND_HINT[p.kind]}</div>
      </Field>
      {/* [2026-11-13 Nguyễn Văn Thủy] chính sách đơn vị mẹ áp cho mọi đơn vị con (đóng góp) */}
      {p.scope.partnerCode && !REBATE_KINDS.includes(p.kind) && <label className="mh-tick full">
        <input type="checkbox" checked={Boolean(p.scope.withChildren)} onChange={(e) => upd({ ...p, scope: { ...p.scope, withChildren: e.target.checked || undefined } })} />
        <span><b>Áp cho cả đơn vị con</b> của {names.partnerName(p.scope.partnerCode)} — phiếu của các chi nhánh / đơn vị con cũng hưởng chính sách này{p.kind === 'credit_limit' ? '; hạn mức dùng chung cho cả nhóm' : ''}.
          <span className="muted"> Đơn vị con có chính sách riêng cùng loại thì chính sách riêng được ưu tiên.</span></span>
      </label>}
      {REBATE_KINDS.includes(p.kind) && <CacBenThuong p={p} onChange={(rule) => upd({ ...p, rule })} />}
      {p.kind !== 'item_discount' && p.kind !== 'promo_gift' && <Field label="Mã hàng (trống = mọi mã)"><ItemPicker brands={limitBrands} skus={limitSkus} value={p.scope.sku ?? ''} onChange={pickSku} />{p.scope.sku && <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>Nhãn của mã: {skuBrand ? `${brands.find((b) => b.code === skuBrand)?.name ?? skuBrand} (${skuBrand})` : 'chưa có nhãn ở danh mục mặt hàng'}</div>}</Field>}
      <BranchMultiSelect label="Chi nhánh áp dụng" emptyText={chiGom ? 'Mọi chi nhánh trong phạm vi hợp đồng' : 'Mọi chi nhánh'} branches={branchList} chiGom={chiGom} value={scopeBranches(p.scope).join(',')} onChange={(v) => upd({ ...p, scope: { ...p.scope, branchCode: undefined, branchCodes: v ? v.split(',') : undefined } })} />
      {/* [2026-11-25 Nguyễn Văn Thủy] #12 tab Test: hợp đồng giới hạn nhãn mà mã đã chọn thuộc nhãn khác → vẫn hiện nhãn của mã (không báo "Không có nhãn khớp") (đóng góp) */}
      {<Field label="Nhãn hàng (trống = mọi nhãn của NCC)">
        <BrandInput value={p.scope.brandCode ?? ''} brands={hdBrands.length ? brands.filter((b) => hdBrands.includes(b.code) || b.code === skuBrand || b.code === p.scope.brandCode) : brands} prefer={nccBrands} onChange={(b) => upd({ ...p, scope: { ...p.scope, brandCode: b || undefined, ...(b && p.scope.sku && skuBrand && skuBrand !== b ? { sku: undefined } : {}) } })} />
        <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>Áp cho các dòng hàng có nhãn này (nhãn theo danh mục mặt hàng){p.scope.partnerCode && nccBrands.length ? ` · NCC đang bán: ${nccBrands.slice(0, 4).map((b) => b.name).join(', ')}` : ''}</div>
      </Field>}
      <div className="full" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
        <b style={{ fontSize: 13 }}>Nội dung</b>
        {templates.length > 0 && <div className="mh-templates"><span className="muted" style={{ fontSize: 12, alignSelf: 'center' }}>Mẫu nhanh:</span>{templates.map((t) => <button key={t.label} type="button" onClick={() => upd({ ...p, rule: { ...t.rule, ...(p.rule.apply ? { apply: p.rule.apply } : {}), ...partiesOf(p.rule) } })}>{t.label}</button>)}</div>}
        <div style={{ marginTop: 6 }}><RuleEditor brands={limitBrands} skus={limitSkus} kind={p.kind} rule={p.rule as Record<string, any>} onChange={(rule) => upd({ ...p, rule: { ...rule, ...partiesOf(p.rule) } })} /></div>
        <div className="alert alert-ok" style={{ fontSize: 12.5, marginTop: 6 }}>Phần mềm sẽ hiểu là: <b>{ruleText(p)}</b> — áp cho {p.scope.partnerCode ? names.partnerName(p.scope.partnerCode) : 'mọi nhà cung cấp'}{scopeTag(p) ? `, ${scopeTag(p)}` : ''}.</div>
      </div>
      {ACTIVATION_KINDS.includes(p.kind) && <DieuKienKichHoat p={p} onChange={(activation) => upd({ ...p, rule: { ...p.rule, activation } })} />}
      {STACK_KINDS.includes(p.kind) && p.kind !== 'promo_gift' && <CachAp p={p} onChange={(rule) => upd({ ...p, rule })} />}
      {/* [2026-11-20 khanhtd] TRA-CUU — cảnh báo chồng chương trình áp riêng theo mã, nút đặt ưu tiên vừa đủ thắng (đóng góp) */}
      {STACK_KINDS.includes(p.kind) && <ChongApRieng p={p} all={all} onPriority={(n) => setP({ ...p, priority: n })} />}
      <Field label="Mã chính sách" tip="Tự đặt theo NCC + loại; sửa được"><input className="input mono" value={p.code} onChange={(e) => { setTouched({ ...touched, code: true }); setP({ ...p, code: e.target.value.trim() }); }} /></Field>
      <Field label="Tên chính sách" tip="Tự đặt theo NCC + nội dung; sửa được"><input className="input" value={p.name} onChange={(e) => { setTouched({ ...touched, name: true }); setP({ ...p, name: e.target.value }); }} /></Field>
      <Field label="Hiệu lực từ"><NgayInput className="input" value={p.validFrom ?? ''} onChange={(e) => setP({ ...p, validFrom: e.target.value || undefined })} /></Field>
      <Field label="Đến (trống = không thời hạn)"><NgayInput className="input" value={p.validTo ?? ''} onChange={(e) => setP({ ...p, validTo: e.target.value || undefined })} /></Field>
      {/* [2026-11-25 Nguyễn Văn Thủy] #29 tab Test: "Thứ tự áp" 1, 2, 3… (1 = áp trước) thay cho số ưu tiên — cách tính giữ nguyên (đóng góp) */}
      <Field full label="Thứ tự áp khi nhiều chương trình cùng khớp" tip="Chỉ dùng khi có từ 2 chương trình cùng khớp một đơn / một mã (cùng loại, cùng phạm vi; hoặc cùng tích Áp riêng). Phần mềm xét lần lượt 1 → 2 → 3…: chương trình đứng trước khớp thì lấy nó; không khớp (hết hạn, chưa đạt điều kiện…) mới xét chương trình kế tiếp. Không chương trình nào khớp thì theo giá hợp đồng / giá niêm yết.">
        <ThuTuAp p={p} all={all} onChange={(priority) => setP({ ...p, priority })} /></Field>
      {/* [2026-11-10 05:00 PM Nguyễn Văn Thủy] PHASE-026 — loại chương trình (đóng góp) */}
      {!lockContract && <Field label="Loại chương trình"><select className="select input" value={(p as Policy & { programKind?: string | null }).programKind ?? ''} onChange={(e) => setP({ ...p, programKind: e.target.value || null } as Policy)}>
        <option value="">— không —</option>
        {(programKinds.data ?? []).filter((k) => k.side !== 'sale' && k.isActive).map((k) => <option key={k.code} value={k.code}>{k.code} — {k.name}</option>)}
      </select></Field>}
      <Field label="Trạng thái"><select className="select input" value={p.isActive ? '1' : '0'} onChange={(e) => setP({ ...p, isActive: e.target.value === '1' })}><option value="1">Đang áp dụng</option><option value="0">Tắt</option></select></Field>
      {!isNew && <Field label="Nội dung đổi thì áp cho chứng từ từ ngày (phiếu trước ngày này giữ bản cũ)"><NgayInput className="input" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} /></Field>}
      {!isNew && <Field label={`Lý do đổi${effectiveFrom && effectiveFrom < today() ? ' (bắt buộc khi áp lùi về trước hôm nay)' : ''}`}><input className="input" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Field>}
      {!isNew && <PhienBan id={value.id} />}
      {!isNew && <div className="full" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}><LichSu docNo={value.code} title="Lịch sử thay đổi của chính sách (ai, lúc nào, đổi gì)" empty="Chưa có lần sửa nào được ghi (chính sách nạp từ dữ liệu cũ)." /></div>}
      {!isNew && <div className="muted full" style={{ fontSize: 12 }}>Tạo bởi {p.createdBy || '—'} lúc {p.createdAt ? new Date(p.createdAt).toLocaleString('vi-VN') : '—'} · Sửa gần nhất {p.updatedBy || '—'} lúc {p.updatedAt ? new Date(p.updatedAt).toLocaleString('vi-VN') : '—'}</div>}
      {err && <div className="alert alert-bad full">{err}</div>}
    </Modal>
  );
}

// [2026-11-13 Nguyễn Văn Thủy] thưởng theo cha – con: tính trên cả nhóm, bên trả, chi nhánh mình nhận (đóng góp)
const REBATE_KINDS: PolicyKind[] = ['period_rebate', 'target_rebate', 'stage_rebate'];
/** Giữ các bên của chính sách thưởng khi đổi mẫu / sửa nội dung. */
const partiesOf = (r: Policy['rule']) => Object.fromEntries((['family', 'payer', 'receiver', 'activation'] as const).filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));

/**
 * Các bên của chính sách thưởng — nói rõ ai ký, tính trên doanh số của ai, ai trả, bên mình nhận ở đâu.
 * Ví dụ: ký với công ty mẹ, cộng hàng mua của mọi chi nhánh của họ, chi nhánh Hà Nội của họ trả, chi nhánh Phú Thọ bên mình nhận.
 */
function CacBenThuong({ p, onChange }: { p: Policy; onChange: (rule: Policy['rule']) => void }) {
  const names = useNames();
  const r = p.rule;
  const ncc = p.scope.partnerCode;
  const nccName = ncc ? names.partnerName(ncc) : '';
  const set = (k: 'family' | 'payer' | 'receiver', val: unknown) => onChange({ ...r, [k]: val || undefined });
  return (
    <fieldset className="fgroup full">
      <legend>Các bên của chính sách thưởng <Hoi text="Nhà cung cấp lớn có công ty mẹ và nhiều chi nhánh: hợp đồng ký ở một nơi, hàng do nơi khác giao, thưởng lại do nơi khác trả. Khai đủ ba ô dưới để phần mềm tự cộng đúng doanh số và lập phiếu thưởng đúng bên." /></legend>
      <div className="field full">
        <label>Tính doanh số trên</label>
        <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
          <label className="checkbox"><input type="radio" checked={!r.family} onChange={() => set('family', false)} /> Chỉ hàng mua của {ncc ? <b>{ncc}</b> : 'NCC đã chọn'}</label>
          <label className="checkbox"><input type="radio" disabled={!ncc} checked={Boolean(r.family)} onChange={() => set('family', true)} /> {ncc ? <b>{ncc}</b> : 'NCC'} và <b>mọi đơn vị con</b> (chi nhánh) của họ</label>
        </div>
      </div>
      <Field label="Bên trả thưởng (trống = bên ký)"><PartnerPicker value={String(r.payer ?? '')} onChange={(c) => set('payer', c)} placeholder={ncc ? `${ncc} - ${nccName}` : 'Bên ký'} /></Field>
      <Field label="Bên mình nhận thưởng tại (trống = chi nhánh mua nhiều nhất)"><BranchPicker value={String(r.receiver ?? '')} onChange={(c) => set('receiver', c)} activeOnly /></Field>
      <div className="muted full" style={{ fontSize: 12.5 }}>
        Ký với <b>{ncc || 'mọi NCC'}</b> · tính trên {r.family ? 'cả nhóm (đơn vị mẹ + đơn vị con)' : 'riêng đơn vị ký'} · <b>{String(r.payer || ncc || 'bên ký')}</b> trả · bên mình nhận tại <b>{r.receiver ? names.branchName(String(r.receiver)) : 'chi nhánh mua nhiều nhất'}</b>
      </div>
    </fieldset>
  );
}

/**
 * Hai ô tích cách áp của chương trình chiết khấu / khuyến mại — mỗi ô một câu nghĩa + ví dụ để người khai hiểu ngay:
 *   Áp riêng (rule.apply = 'exclusive'), Cộng dồn (rule.repeat — chỉ mua X tặng Y và CK số tiền có mức tổng đơn).
 */
function CachAp({ p, onChange }: { p: Policy; onChange: (rule: Policy['rule']) => void }) {
  const r = p.rule;
  const repeatable = canRepeat(p);
  const why = p.kind === 'trade_discount' && Number(r.pct) ? 'CK theo % vốn tính theo tiền hàng — đơn lớn thì tự giảm nhiều hơn, không cần cộng dồn'
    : p.kind === 'trade_discount' ? 'Cần khai "Áp khi tổng đơn từ" thì mới cộng dồn được (mỗi đủ mức đó giảm một lần)'
    : p.kind === 'qty_tier' ? 'Bậc số lượng: SL lên bậc nào lấy % bậc đó cho cả dòng — không cộng dồn'
    : 'CK theo mã tính theo từng ĐVT — mua nhiều thì tự giảm nhiều, không cần cộng dồn';
  return (
    <div className="full mh-cach-ap">
      <b style={{ fontSize: 13 }}>Cách áp</b>
      <label className="mh-tick">
        <input type="checkbox" checked={r.apply === 'exclusive'} onChange={(e) => onChange({ ...r, apply: e.target.checked ? 'exclusive' : undefined })} />
        <span><b>Áp riêng</b> — mã hàng nhận chương trình này thì <u>không nhận</u> chương trình chiết khấu / khuyến mại nào khác (mã khác vẫn áp bình thường).
          {/* [2026-11-20 khanhtd] TRA-CUU — bảng CK theo mã: tích theo từng dòng (đóng góp) */}
          {p.kind === 'item_discount' && r.apply !== 'exclusive' && <span className="muted"> Muốn chỉ một số mã áp riêng: để trống ô này, tích cột <b>Áp riêng</b> ở các dòng đó trong bảng{(() => { const n = ((r.items ?? []) as { apply?: string }[]).filter((i) => i.apply === 'exclusive').length; return n ? ` (đang ${n} dòng áp riêng)` : ''; })()}.</span>}
          <span className="muted"> Bỏ tích = áp đồng thời, cộng với các chương trình khác. Ví dụ: CK 7% riêng mã A tích "Áp riêng" + CK 2% chung → mã A chỉ 7%, mã B được 2%. Hai chương trình áp riêng cùng khớp một mã: lấy chương trình có thứ tự áp nhỏ hơn (áp trước), cùng thứ tự lấy cái lợi hơn.</span></span>
      </label>
      <label className={`mh-tick ${repeatable ? '' : 'muted'}`} title={repeatable ? '' : why}>
        <input type="checkbox" disabled={!repeatable} checked={repeatable && isRepeat(p)} onChange={(e) => onChange({ ...r, repeat: e.target.checked })} />
        <span><b>Cộng dồn</b> — đủ điều kiện mấy lần thì hưởng mấy lần.
          <span className="muted"> {p.kind === 'promo_gift' ? `Ví dụ mua ${Number(r.buy) || 2} tặng ${Number(r.get) || 1}: tích → mua ${(Number(r.buy) || 2) * 2} được tặng ${(Number(r.get) || 1) * 2}; bỏ tích → mua bao nhiêu cũng chỉ tặng ${Number(r.get) || 1} lần.`
            : repeatable ? `Ví dụ giảm ${Number(r.amount || 0).toLocaleString('vi-VN')}đ khi đơn từ ${Number(r.minOrder || 0).toLocaleString('vi-VN')}đ: tích → đơn ${(Number(r.minOrder || 0) * 2).toLocaleString('vi-VN')}đ giảm ${(Number(r.amount || 0) * 2).toLocaleString('vi-VN')}đ; bỏ tích → chỉ giảm một lần.`
            : `Không áp dụng: ${why}.`}</span></span>
      </label>
    </div>
  );
}

// [2026-11-20 khanhtd] TRA-CUU — chồng áp riêng theo mã (apRiengChong ở @bizcity/mua-hang-domain): ai thắng theo ưu tiên, mã nào bị chặn (đóng góp)
const KET_QUA: Record<ApRiengChong['result'], (mine: number, other: number) => string> = {
  thua: (m, o) => `chính sách này áp SAU (${thuTuText(m)}, bên kia ${thuTuText(o)})`,
  thang: (m, o) => `chính sách này áp TRƯỚC (${thuTuText(m)}, bên kia ${thuTuText(o)})`,
  ngang: (m) => `cùng ${thuTuText(m)}: phiếu nào lợi hơn thì áp`,
  'bi-chan': () => 'chính sách này BỊ CHẶN ở các mã này (nó không tích Áp riêng)',
};
/**
 * Chính sách đang khai chồng chương trình ÁP RIÊNG nào khác, ở mã nào, thắng / thua theo ưu tiên — xét theo phạm vi (NCC, nhãn,
 * mã, chi nhánh, hiệu lực); điều kiện SL / tổng đơn xem từng mã ở màn Tra cứu TC01 (bấm mã).
 */
function ChongApRieng({ p, all, onPriority }: { p: Policy; all: Policy[]; onPriority: (n: number) => void }) {
  const mine = coApRieng(p);
  const rough = apRiengChong(p, all);
  // Nhãn của các mã đang chồng — loại mã thuộc nhãn khác với phạm vi nhãn của bên kia.
  const skus = [...new Set(rough.flatMap((c) => c.skus ?? []))].slice(0, 500);
  const info = useQuery({ queryKey: ['mua-hang', 'lookup', skus.join(',')], enabled: skus.length > 0, staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(skus) }).data;
  const chong = info ? apRiengChong(p, all, (s) => info.find((x) => x.sku === s)?.brandCode ?? undefined) : rough;
  if (!chong.length) return mine ? <div className="full muted" style={{ fontSize: 12 }}>Áp riêng: không chồng chương trình áp riêng nào khác (theo NCC, nhãn, mã, chi nhánh, hiệu lực).</div> : null;
  const n = mine ? uuTienDeThang(p, chong) : undefined;
  const bad = chong.some((c) => c.result === 'thua' || c.result === 'bi-chan');
  return (
    <div className={`full alert ${bad ? 'alert-warn' : 'alert-info'}`} style={{ fontSize: 12.5 }}>
      <b>{mine ? `Chồng ${chong.length} chương trình áp riêng khác` : `${chong.length} chương trình áp riêng khác sẽ chặn chính sách này`}</b>
      <span className="muted"> — mỗi mã chỉ nhận một chương trình áp riêng; bấm mã để tra chi tiết từng phiếu.</span>
      <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
        {chong.slice(0, 8).map((c, k) => (
          <li key={`${c.other.id}-${k}`}>
            <b className="mono">{c.other.code}</b> {c.other.name} — {KET_QUA[c.result](c.myPriority, c.otherPriority)}{c.myRowPriority ? ' — thứ tự ghi ở dòng bảng' : ''},{' '}
            {c.skus === null ? 'trên cả phạm vi (hai bên không ghi mã cụ thể)' : <>ở {c.skus.length} mã: {c.skus.slice(0, 6).map((s, i) => <span key={s}>{i ? ', ' : ''}<Link to={`/app/tra-cuu/chinh-sach?sku=${encodeURIComponent(s)}`} className="mono">{s}</Link></span>)}{c.skus.length > 6 ? ` … và ${c.skus.length - 6} mã` : ''}</>}
          </li>
        ))}
        {chong.length > 8 && <li className="muted">… và {chong.length - 8} chương trình nữa</li>}
      </ul>
      {chong.some((c) => c.myRowPriority && (c.result === 'thua' || c.result === 'ngang')) && <div className="muted" style={{ marginTop: 4 }}>Mã có thứ tự ghi ở dòng bảng: sửa ô Thứ tự áp của dòng đó (ô Thứ tự áp của chính sách không áp cho các mã này).</div>}
      {n !== undefined && <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} title="Đưa chính sách này lên trước mọi chương trình áp riêng đang chồng — bấm Ghi để lưu" onClick={() => onPriority(n)}>Đặt thứ tự áp = {thuTuOf(n) ?? 1} để áp trước</button>}
      {!mine && <div className="muted" style={{ marginTop: 4 }}>Muốn chính sách này áp ở các mã đó: bỏ tích Áp riêng của chương trình kia, hoặc tích Áp riêng ở đây và đặt thứ tự áp nhỏ hơn (áp trước).</div>}
    </div>
  );
}

// [2026-11-21 Nguyễn Văn Thủy] ĐIỀU KIỆN KÍCH HOẠT (không bắt buộc): đạt mới áp chương trình — doanh số mua, giá trị phiếu, nợ quá hạn, hạn mức (docs/nghiep-vu/29) (đóng góp)
function DieuKienKichHoat({ p, onChange }: { p: Policy; onChange: (a: Activation | undefined) => void }) {
  const a = (p.rule.activation as Activation | undefined) ?? {};
  // Giữ đúng ô người dùng đã tích (kể cả chưa nhập số); bỏ hết tích thì xoá điều kiện. Số tiền 0 lúc tính không xét.
  const set = (x: Partial<Activation>) => { const nx = { ...a, ...x }; onChange(Object.values(nx).some((v) => v !== undefined && v !== false) ? nx : undefined); };
  const co = Boolean(activationOf(p));
  const pham = p.scope.contractCode ? `các phiếu thuộc hợp đồng ${p.scope.contractCode}` : p.scope.partnerCode ? 'các phiếu KHÔNG theo hợp đồng của NCC' : 'các phiếu trong phạm vi chính sách';
  return (
    <div className="full" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
      <b style={{ fontSize: 13 }}>Điều kiện kích hoạt</b> <span className="muted" style={{ fontSize: 12 }}>(không bắt buộc — đạt hết mới áp chương trình; tính trên {pham})</span>
      <div style={{ display: 'grid', gap: 6, marginTop: 6, fontSize: 13 }}>
        <label className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="checkbox" checked={Boolean(a.minPurchase)} onChange={(e) => set({ minPurchase: e.target.checked ? { amount: a.minPurchase?.amount ?? 0, period: a.minPurchase?.period ?? 'month', includeCurrent: true } : undefined })} />
          Doanh số mua (trước thuế) trong
          <select className="select input" style={{ width: 160 }} disabled={!a.minPurchase} value={a.minPurchase?.period ?? 'month'} onChange={(e) => set({ minPurchase: { ...(a.minPurchase ?? { amount: 0 }), period: e.target.value as ActivationPeriod } })}>
            <option value="month">tháng</option><option value="quarter">quý</option><option value="year">năm</option><option value="contract">{p.scope.contractCode ? 'thời hạn hợp đồng' : 'từ ngày áp chính sách'}</option>
          </select>
          đạt tối thiểu <NumInput value={a.minPurchase?.amount ?? 0} disabled={!a.minPurchase} onChange={(v) => set({ minPurchase: { ...(a.minPurchase ?? { period: 'month' }), amount: v ?? 0 } })} />
          <label className="row" style={{ gap: 4, alignItems: 'center' }} title="Bỏ tích: chỉ tính doanh số các phiếu đã duyệt trước phiếu này"><input type="checkbox" disabled={!a.minPurchase} checked={a.minPurchase?.includeCurrent !== false} onChange={(e) => set({ minPurchase: { ...(a.minPurchase ?? { amount: 0, period: 'month' }), includeCurrent: e.target.checked } })} /> tính cả phiếu đang lập</label>
        </label>
        <label className="row" style={{ gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={Boolean(a.minDocValue)} onChange={(e) => set({ minDocValue: e.target.checked ? (a.minDocValue || 1) : undefined })} />
          Giá trị đơn / phiếu (trước thuế, trước chiết khấu) tối thiểu <NumInput value={a.minDocValue ?? 0} disabled={!a.minDocValue} onChange={(v) => set({ minDocValue: v || 1 })} />
        </label>
        <label className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={Boolean(a.noOverdue)} onChange={(e) => set({ noOverdue: e.target.checked || undefined })} /> Không có nợ quá hạn tại thời điểm lên đơn / phiếu</label>
        <label className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={Boolean(a.withinCreditLimit)} onChange={(e) => set({ withinCreditLimit: e.target.checked || undefined })} /> Tổng dư nợ sau đơn / phiếu không vượt hạn mức công nợ</label>
        {/* [2026-11-25 Nguyễn Văn Thủy] #49 tab Test: điều kiện thanh toán riêng của chương trình (vd mua X tặng Y phải trả ngay, khác điều khoản 30 ngày của hợp đồng) (đóng góp) */}
        <label className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }} title="So với hạn thanh toán của đơn / phiếu (ô Hạn TT trên phiếu; trống thì theo điều khoản thanh toán của hợp đồng / NCC). Phiếu chọn hạn dài hơn thì không áp chương trình này">
          <input type="checkbox" checked={a.maxPayDays !== undefined} onChange={(e) => set({ maxPayDays: e.target.checked ? 0 : undefined })} />
          Điều kiện thanh toán riêng: phiếu thanh toán trong tối đa
          <input className="input num" style={{ width: 64 }} disabled={a.maxPayDays === undefined} inputMode="numeric" value={a.maxPayDays ?? 0}
            onChange={(e) => set({ maxPayDays: Math.max(0, Math.min(365, Number(e.target.value.replace(/\D/g, '')) || 0)) })} />
          ngày <span className="muted">(0 = trả ngay; khác điều khoản thanh toán chung của hợp đồng)</span>
        </label>
      </div>
      {co && <div className="alert alert-info" style={{ fontSize: 12.5, marginTop: 6 }}>{activationText(activationOf(p))} — chưa đạt thì đơn đặt / phiếu nhập không áp chương trình này, Trợ lý ghi rõ còn thiếu gì.</div>}
    </div>
  );
}


// [2026-11-25 Nguyễn Văn Thủy] #29 tab Test: chọn thứ tự áp bằng danh sách có giải thích + thấy thứ tự của các chính sách cùng NCC / hợp đồng (đóng góp)
/** Ô chọn thứ tự áp: 1 = xét đầu tiên, 2 = xét khi chương trình thứ tự 1 không khớp…; kèm danh sách thứ tự đang có của các chính sách cùng NCC, cùng hợp đồng, cùng loại. */
function ThuTuAp({ p, all, onChange }: { p: Policy; all: Policy[]; onChange: (priority: number) => void }) {
  const cur = thuTuOf(p.priority);
  const cung = all.filter((x) => x.id !== p.id && x.isActive && x.kind === p.kind && (x.scope.partnerCode ?? '') === (p.scope.partnerCode ?? '') && (x.scope.contractCode ?? '') === (p.scope.contractCode ?? ''))
    .map((x) => ({ x, t: thuTuOf(x.priority) })).sort((a, b) => (a.t ?? 999) - (b.t ?? 999));
  const max = Math.max(5, cur ?? 0, ...cung.map((c) => c.t ?? 0)) + 1;
  const nhan = (t: number) => (t === 1 ? 'xét đầu tiên' : `xét khi chương trình thứ tự ${t - 1} không khớp`);
  return (
    <div>
      <select className="select input" value={cur ?? ''} onChange={(e) => onChange(priorityOf(e.target.value ? Number(e.target.value) : null))}>
        <option value="">Không xếp — xét sau cùng (sau mọi chương trình có thứ tự)</option>
        {Array.from({ length: max }, (_, k) => k + 1).map((t) => (
          <option key={t} value={t}>{t} — {nhan(t)}{cung.some((c) => c.t === t) ? ` (đang có: ${cung.filter((c) => c.t === t).map((c) => c.x.code).join(', ')})` : ''}</option>
        ))}
      </select>
      {cung.length > 0 && (
        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
          Cùng loại, cùng {p.scope.contractCode ? `hợp đồng ${p.scope.contractCode}` : p.scope.partnerCode ? 'NCC' : 'phạm vi chung'}:{' '}
          {cung.slice(0, 6).map((c, k) => <span key={c.x.id}>{k ? ' · ' : ''}<b>{c.t ?? '—'}</b> {c.x.code}</span>)}
          {cung.length > 6 ? ` · và ${cung.length - 6} chính sách khác` : ''}
        </div>
      )}
    </div>
  );
}
