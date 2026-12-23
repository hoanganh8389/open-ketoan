/**
 * Form một chính sách mua hàng — dùng ở bảng tổng Chính sách (MH04) và ở từng thẻ của Hồ sơ nhà cung cấp.
 * Đi từ NCC: ô Nhà cung cấp đứng đầu; mã tự đặt "<mã NCC>-<loại>" (ví dụ NC100227-HANMUC), tên tự đặt theo NCC + nội dung.
 * Mở từ hồ sơ NCC thì NCC khoá sẵn và chỉ chọn các loại thuộc thẻ đang mở.
 */
import { ThemHopDongNhanh } from '../hop-dong/ChonHopDong';
import { docThuTu, priorityOf, thuTuOf, thuTuText } from './thuTu';
import { QuetCs, ganTepScan } from './QuetCs';
import { useEffect, useRef, useState } from 'react';
import { CS_INFO, KT_LIST, KT_NAME, csOf, ktOf, proposeEntries, type KtCode } from '@bizcity/mua-hang-domain';
import { ACTIVATION_KINDS, POLICY_LABEL, STACK_KINDS, activationOf, activationText, type Activation, type ActivationPeriod, apRiengChong, canRepeat, coApRieng, giftItemsOf, isRepeat, scopeBranches, uuTienDeThang, type ApRiengChong, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { Link } from 'react-router-dom';
import { Field, Hoi, Modal, NumInput } from '@/components/ui';
import { duongChiTietCs } from './NutThemCs';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { BranchMultiSelect, BranchPicker, useBranches } from '@/components/filters';
import { ItemPicker, PartnerPicker , AccountPicker } from '@/components/pickers';
import { CODE_PREFIX, KIND_HINT, RuleEditor, TEMPLATES, defaultRule, ruleText } from './quyTac';
import { contractFor, monthStart, purchaseApi, today, useBrands, useNames, useSupplierBrands } from '../du-lieu';
import { BrandInput } from '../chung';
import { LichSu } from '../thanh-phan/LichSu';
import { PhienBan } from './PhienBan';
import { useScreenActions } from '@/lib/screenActions';
import { NgayInput } from '@/components/NgayInput';
import { useCayDonVi } from '@/lib/cayDonVi';
import { TepDinhKem } from '../dinh-kem/TepDinhKem';
import { TEN_TRANG_THAI, badgeTrangThai, docStatusOf, trangThaiCs } from './trang-thai';
import type { ReactNode } from 'react';
import './chinh-sach.css';
import { ChonTim } from './ChonTim';
import { OTien } from './OTien';
import { num } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';

/** Loại chính sách lập được ở màn Chính sách (tồn min–max đã chuyển sang màn Tồn max MH16 — bảng stock_levels). */
export const ALL_KINDS: PolicyKind[] = Object.keys(POLICY_LABEL) as PolicyKind[];

/** Chính sách mới (điền sẵn loại, NCC, hiệu lực từ đầu tháng, nội dung theo mẫu đầu tiên). */
export const newPolicy = (kind: PolicyKind, scope: Policy['scope'] = {}, rule?: Record<string, unknown>): Policy => ({ id: `new-${Date.now()}`, code: '', kind, name: '', scope, isActive: true, docStatus: 'draft', validFrom: monthStart(), rule: rule ? { ...rule } : TEMPLATES[kind]?.[0]?.rule ? { ...TEMPLATES[kind][0]!.rule } : defaultRule(kind) });

/**
 * Mua X tặng Y kiểu cũ (một dòng: buy / get / giftSku, mã ở phạm vi) → dạng bảng nhiều dòng: mã chuyển vào dòng, ĐVT trống
 * (= ĐVT trên phiếu, đúng như cách tính cũ). Ghi lại là thành dạng mới.
 */
function toGiftTable(v: Policy): Policy {
  if (v.kind !== 'promo_gift' || Array.isArray(v.rule.items)) return v;
  return { ...v, scope: { ...v.scope, sku: undefined }, rule: { splitIntoCost: Boolean(v.rule.splitIntoCost), items: giftItemsOf(v) } };
}

export function PolicyForm({ value, all, kinds = ALL_KINDS, lockPartner, lockContract, ngoaiHopDong, onClose, onSaved }: { value: Policy; all: Policy[]; kinds?: PolicyKind[]; lockPartner?: boolean; /** Mở từ khung hợp đồng: hợp đồng khoá sẵn (kể cả "ngoài hợp đồng"). */ lockContract?: boolean; /** Lập từ danh mục Chính sách mua hàng (ngoài hợp đồng): không tự chọn hợp đồng đang hiệu lực của NCC. */ ngoaiHopDong?: boolean; onClose: () => void; onSaved: (code: string, stay?: boolean) => void }) {
  const isNew = value.id.startsWith('new-');
  const tt = useScreenActions('mua-hang.chinh-sach'); // [2026-11-13 08:00 PM kiennt] NT-HT-003 — nút Ghi theo thao tác "them" / "sua" của màn MH04 (đóng góp)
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
  const [p, setP] = useState(() => { const v0 = toGiftTable(value); return isNew ? { ...v0, code: autoCode(v0), name: v0.name || autoName(v0) } : v0; });
  const nccBrands = useSupplierBrands(p.scope.partnerCode);
  const [touched, setTouched] = useState({ code: !isNew, name: !isNew || Boolean(value.name) }); // tên có sẵn (đọc từ scan, nhân bản) thì giữ
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // [2026-11-07 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1 (S031-5): sửa nội dung = bản mới, áp cho chứng từ từ ngày (mặc định hôm nay), kèm lý do
  const [effectiveFrom, setEffectiveFrom] = useState(today());
  const [reason, setReason] = useState('');
  useEffect(() => { if (!touched.name) setP((x) => ({ ...x, name: autoName(x) })); }, [names.partnerName(p.scope.partnerCode ?? '')]); // eslint-disable-line react-hooks/exhaustive-deps
  const upd = (next: Policy) => setP({ ...next, code: touched.code ? next.code : autoCode(next), name: touched.name ? next.name : autoName(next) });
  // [2026-12-16] CSTM — form chỉ để khai / sửa; xem, trình duyệt, duyệt ở trang chi tiết. Chính sách đã thuộc hợp đồng: khoá hợp đồng
  const khoaHd = lockContract || (!isNew && Boolean(value.scope.contractCode));
  // [2026-11-18 Nguyễn Văn Thủy] hợp đồng của NCC (0163) + nhãn của mã đang chọn (đóng góp)
  const contracts = useQuery({ queryKey: ['mua-hang', 'contracts', p.scope.partnerCode ?? ''], enabled: Boolean(p.scope.partnerCode), queryFn: () => purchaseApi.contracts(p.scope.partnerCode), staleTime: 60_000 }).data ?? [];
  const skuBrand = useQuery({ queryKey: ['mua-hang', 'lookup', p.scope.sku ?? ''], enabled: Boolean(p.scope.sku), staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts([p.scope.sku!]) }).data?.[0]?.brandCode ?? '';
  // [2026-11-18 Nguyễn Văn Thủy] chính sách mới của NCC đang có hợp đồng hiệu lực: tự chọn hợp đồng đó (bỏ chọn được) (đóng góp)
  const hdTouched = useRef(false);
  const [themHd, setThemHd] = useState(false);
  useEffect(() => {
    if (!isNew || lockContract || ngoaiHopDong || hdTouched.current || p.scope.contractCode || !contracts.length) return;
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
  const chiGom = cay.phamVi(contracts.find((c) => c.code === p.scope.contractCode)?.branchCodes);
  const limitBrands = p.scope.brandCode ? [p.scope.brandCode] : contracts.find((c) => c.code === p.scope.contractCode)?.brandCodes ?? [];
  const pickSku = (c: string) => {
    if (!c) { setScope('sku', ''); return; }
    // Chọn mã: nhãn tự theo mã (danh mục mặt hàng) — không phải tìm nhãn bằng tay.
    void purchaseApi.lookupProducts([c]).then((r) => upd({ ...p, scope: { ...p.scope, sku: c, brandCode: r[0]?.brandCode || p.scope.brandCode } })).catch(() => setScope('sku', c));
  };
  const programKinds = useQuery({ queryKey: ['program-kinds'], queryFn: () => api.get<{ code: string; name: string; side: string; isActive: boolean }[]>('/api/v1/program-kinds'), staleTime: 60_000 });
  // Sửa chính sách đã có rồi Ghi: ở lại hộp thoại, quay về chế độ xem (stay = bên gọi chỉ nạp lại, không đóng).
  // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — chính sách là chứng từ có vòng đời: mới lập = Nháp (chưa áp vào đơn / phiếu nào); Ghi và duyệt = lập xong duyệt luôn (đóng góp)
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — lập mới: Ghi nháp / Ghi và trình duyệt / Ghi và duyệt (0250) (đóng góp)
  const [quet, setQuet] = useState(false); const [tepScan, setTepScan] = useState<File[]>([]);
  const dienScan = (x: Policy, tep: File[]) => {
    const y = toGiftTable(x); if (y.name !== p.name) setTouched({ ...touched, name: true });
    setP({ ...y, code: touched.code ? p.code : autoCode(y) }); setPhamVi(y.scope.sku ? 'sku' : y.scope.brandCode ? 'brand' : 'all'); setTepScan(tep); setQuet(false);
  };
  const save = async (moi: boolean | 'pending' = false) => {
    const x = { ...p, code: p.code || autoCode(p), name: p.name || autoName(p) };
    setBusy(true); setErr('');
    const { versions: _versions, ...body } = x;
    const version = isNew ? { docStatus: moi === 'pending' ? 'pending' : moi ? 'approved' : 'draft' } : { effectiveFrom: effectiveFrom || undefined, reason: reason.trim() || undefined };
    try { await purchaseApi.savePolicy({ ...body, isActive: isNew ? true : x.isActive, validFrom: x.validFrom || undefined, validTo: x.validTo || undefined, ...version } as Policy); if (tepScan.length) await ganTepScan(x.code, tepScan).catch(() => undefined); /* nuot-loi: chính sách đã ghi; tệp gắn lại được ở Tài liệu */ onSaved(x.code, false); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  const ds = docStatusOf(p);
  const nhap = ds !== 'approved';
  const choDuyet = ds === 'pending';
  const trangThai = trangThaiCs(p, today());
  const setScope = (k: keyof Policy['scope'], v: string) => upd({ ...p, scope: { ...p.scope, [k]: v || undefined } });
  const templates = TEMPLATES[p.kind] ?? [];
  // [2026-12-15 Nguyễn Văn Thủy] CSTM — khối 2 Phạm vi (toàn bộ / nhãn / mặt hàng), khối 3 Ước tính, khối 4 Hạch toán + kiểm tra hợp lệ (đóng góp)
  const [phamVi, setPhamVi] = useState<'all' | 'brand' | 'sku'>(() => (value.scope.sku ? 'sku' : value.scope.brandCode ? 'brand' : 'all'));
  // [2026-12-16] TK Nợ / Có chọn tự do (gõ tìm) cho phiếu hỗ trợ bằng tiền (KT02–KT05); trống = TK mặc định theo nhóm KT
  const tk = ((p.rule.taiKhoan ?? {}) as { no?: string; co?: string });
  const setTk = (x: { no?: string; co?: string }) => { const t = { ...tk, ...x }; setP({ ...p, rule: { ...p.rule, taiKhoan: t.no || t.co ? t : undefined } }); };
  const setEst = (x: { base?: number; value?: number; note?: string }) => { const e = { ...((p.rule.estimate as object | undefined) ?? {}), ...x }; setP({ ...p, rule: { ...p.rule, estimate: Object.values(e).some((v) => v !== undefined) ? e : undefined } }); };
  // Chính sách không có tiền (điều khoản thanh toán, hạn mức, lô hạn, KT07) — không ước tính
  const coTien = ktOf(p) !== 'KT07' && !(['payment_term', 'credit_limit', 'lot_tracking'] as PolicyKind[]).includes(p.kind);
  const est = ((p.rule.estimate ?? {}) as { base?: number; value?: number; note?: string });
  const pctUoc = Number((p.rule as { pct?: number }).pct ?? 0) || 0;
  const goiYUoc = est.base && pctUoc ? Math.round((est.base * pctUoc) / 100) : null;
  const estValue = Number((p.rule.estimate as { value?: number } | undefined)?.value ?? 0) || 0;
  const dinhKhoan = proposeEntries(ktOf(p), estValue || 100, { vatRate: ktOf(p) === 'KT03' ? 10 : 0, soldRatio: 0 });
  const kiemTra: { ok: boolean; text: string }[] = [
    { ok: Boolean(p.name.trim()), text: p.name.trim() ? 'Đã có tên chính sách' : 'Thiếu tên chính sách' },
    { ok: !p.validFrom || !p.validTo || p.validTo >= p.validFrom, text: !p.validFrom || !p.validTo || p.validTo >= p.validFrom ? 'Thời gian hiệu lực hợp lệ' : 'Ngày hết hiệu lực trước ngày bắt đầu' },
    { ok: ktOf(p) !== 'KT00', text: ktOf(p) !== 'KT00' ? `Đã xác định bản chất kế toán (${ktOf(p)})` : 'KT00 — chưa xác định bản chất: chặn ghi sổ' },
    { ok: Boolean(p.scope.partnerCode) || REBATE_KINDS.includes(p.kind) || p.kind === 'gift_budget', text: p.scope.partnerCode ? 'Đã chọn nhà cung cấp' : 'Chưa chọn NCC — áp cho mọi nhà cung cấp' },
    ...(!coTien ? [] : [{ ok: estValue > 0, text: estValue > 0 ? 'Đã ước tính giá trị hỗ trợ' : 'Chưa ước tính giá trị hỗ trợ (cột Giá trị dự kiến để trống)' }]),
  ];
  return (
    <Modal wide title={<>{isNew ? 'Tạo chính sách thương mại nhà cung cấp' : <>Sửa chính sách <span className="mono">{p.code}</span></>} <span className={`cstm-tt ${badgeTrangThai(isNew ? 'draft' : trangThai)}`} style={{ marginLeft: 8 }}>{TEN_TRANG_THAI[isNew ? 'draft' : trangThai]}</span></>} onClose={onClose}
      footer={<>{isNew && tt.create && <button className="btn btn-primary" disabled={busy} onClick={() => void save(false)} title="Lưu ở trạng thái Nháp — chưa áp vào đơn / phiếu; duyệt sau">Ghi nháp</button>}
        {isNew && tt.create && <button className="btn" disabled={busy} onClick={() => void save('pending')} title="Lưu và gửi người duyệt">Ghi và trình duyệt</button>}
        {!isNew && tt.update && !choDuyet && <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>Ghi</button>}<button className="btn" onClick={onClose}>Thoát</button></>}>
      {/* [2026-12-15 Nguyễn Văn Thủy] CSTM — form theo mockup đặc tả V1.1: 4 khối đánh số, giống nhau cho MỌI loại chính sách; chỉ khối 3 (cách tính) đổi theo loại (đóng góp) */}
      <div className="cstm-form full">
        {!choDuyet && <div className="cs-dai-scan">{tepScan.length ? <span><b>Đã điền từ {tepScan.map((f) => f.name).join(', ')}</b>. Kiểm lại rồi ghi, tệp sẽ gắn vào chính sách.</span> : <span><b>Có thông báo, phụ lục của NCC?</b> Tải lên để tự điền các ô bên dưới.</span>}<button type="button" className="btn" onClick={() => setQuet(true)}>{tepScan.length ? 'Đọc tệp khác' : '⇪ Đọc từ bản scan'}</button></div>}
        {quet && <QuetCs hienCo={p} partnerCode={lockPartner ? p.scope.partnerCode ?? '' : ''} contractCode={khoaHd ? p.scope.contractCode ?? '' : ''} kinds={kinds} all={all} onClose={() => setQuet(false)} onDien={dienScan} />}
        <ThuocHopDong p={p} />
        {!isNew && nhap && <div className="cstm-luu-y">ⓘ {choDuyet ? 'Đang chờ duyệt — khoá sửa. ' : ''}Trình duyệt, duyệt, từ chối, xoá nháp làm ở <Link to={duongChiTietCs(value)} onClick={onClose}>trang chi tiết chính sách</Link>.</div>}
        <Khoi so={1} ten="Thông tin chung">
          <div className="cstm-cot">
            <Hang l="Nhà cung cấp" bb={!REBATE_KINDS.includes(p.kind)} hoi={REBATE_KINDS.includes(p.kind) ? 'Bên ký chính sách thưởng; trống = mọi NCC' : 'Trống = áp cho mọi nhà cung cấp'}>
              {lockPartner ? <div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }}><b className="mono">{p.scope.partnerCode}</b> {names.partnerName(p.scope.partnerCode ?? '')}</div> : <PartnerPicker kind="supplier" activeOnly value={p.scope.partnerCode ?? ''} onChange={(c) => setScope('partnerCode', c)} />}
            </Hang>
            <Hang l="Tên chính sách" bb hoi="Tự đặt theo NCC + nội dung; sửa được"><input className="input" value={p.name} onChange={(e) => { setTouched({ ...touched, name: true }); setP({ ...p, name: e.target.value }); }} /></Hang>
            <Hang l="Mô tả"><textarea className="input" rows={2} maxLength={1000} placeholder="Nội dung thoả thuận, điều kiện NCC đưa ra…" value={String(p.rule.desc ?? '')} onChange={(e) => setP({ ...p, rule: { ...p.rule, desc: e.target.value || undefined } })} /></Hang>
            <Hang l="Mã chính sách" hoi="Tự đặt theo NCC + loại; bấm Đổi nếu cần mã khác"><TuGoiY nhan={<><b className="mono">{p.code}</b>{!touched.code && <span className="muted"> · tự đặt</span>}</>} mo={touched.code}>
              <input className="input mono" autoFocus value={p.code} onChange={(e) => { setTouched({ ...touched, code: true }); setP({ ...p, code: e.target.value.trim() }); }} /></TuGoiY></Hang>
          </div>
          <div className="cstm-cot">
            <Hang l="Loại chính sách" bb hoi={KIND_HINT[p.kind]}>
              <ChonTim className="input" value={p.kind} onChange={(e) => { const k = e.target.value as PolicyKind; upd({ ...p, kind: k, rule: { ...(TEMPLATES[k]?.[0]?.rule ? { ...TEMPLATES[k][0]!.rule } : defaultRule(k)), ...chungOf(p.rule) } }); }}>{kinds.map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}</ChonTim>
              <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{csOf(p)} · {CS_INFO[csOf(p)].name} — {CS_INFO[csOf(p)].group}</div>
            </Hang>
            <Hang l="Hạch toán theo" hoi="Nhóm bản chất kế toán — phần mềm tự chọn theo loại chính sách. Chỉ đổi khi thoả thuận đặc biệt. KT00 = chưa xác định → chặn ghi sổ.">
              <TuGoiY nhan={<><span className="cstm-kt">{ktOf(p)}</span> {KT_NAME[ktOf(p)]}{!p.rule.kt && <span className="muted"> · tự theo loại</span>}</>} mo={Boolean(p.rule.kt)}>
              <ChonTim className="input" value={String(p.rule.kt ?? '')} onChange={(e) => setP({ ...p, rule: { ...p.rule, kt: e.target.value || undefined } })}>
                <option value="">Theo loại chính sách ({CS_INFO[csOf(p)].kt} - {KT_NAME[CS_INFO[csOf(p)].kt]})</option>
                {KT_LIST.map((k) => <option key={k.code} value={k.code}>{k.code} - {k.name}</option>)}
              </ChonTim></TuGoiY>
            </Hang>
            {p.scope.partnerCode && <Hang l="Thuộc hợp đồng" hoi="Có hợp đồng: áp cho đơn / phiếu thuộc hợp đồng đó. Ngoài hợp đồng: áp cho mọi đơn / phiếu của NCC (kể cả đơn theo hợp đồng); cùng thứ tự áp thì chính sách của hợp đồng được ưu tiên">
              {khoaHd ? <div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }}>{p.scope.contractCode ? <b className="mono">{p.scope.contractCode}</b> : 'Giao dịch ngoài hợp đồng'}</div> : <div className="row" style={{ gap: 6 }}>
                <ChonTim className="input" value={p.scope.contractCode ?? ''} onChange={(e) => { hdTouched.current = true; const c = contracts.find((x) => x.code === e.target.value); upd({ ...p, scope: { ...p.scope, contractCode: e.target.value || undefined }, ...(c && isNew ? { validFrom: c.startDate ?? p.validFrom, validTo: c.endDate ?? p.validTo } : {}) }); }}>
                  <option value="">— ngoài hợp đồng —</option>
                  {contracts.filter((c) => c.status !== 'liquidated' || c.code === p.scope.contractCode).map((c) => <option key={c.code} value={c.code}>{c.code} · {c.statusText}</option>)}
                </ChonTim>
                <button type="button" className="btn btn-sm" title="Thêm hợp đồng mua mới với NCC này" onClick={() => setThemHd(true)}>+</button>
              </div>}
              {themHd && <ThemHopDongNhanh partnerCode={p.scope.partnerCode} onClose={() => setThemHd(false)} onSaved={(c) => { setThemHd(false); hdTouched.current = true; upd({ ...p, scope: { ...p.scope, contractCode: c } }); }} />}
            </Hang>}
          </div>
        </Khoi>

        <Khoi so={2} ten="Phạm vi và hiệu lực">
          <div className="cstm-cot">
            <Hang l="Thời gian hiệu lực" bb hoi="Trống ngày đến = không thời hạn">
              <div className="row" style={{ gap: 6, alignItems: 'center' }}><NgayInput className="input" value={p.validFrom ?? ''} onChange={(e) => setP({ ...p, validFrom: e.target.value || undefined })} /><span>–</span><NgayInput className="input" value={p.validTo ?? ''} onChange={(e) => setP({ ...p, validTo: e.target.value || undefined })} /></div>
            </Hang>
            <Hang l="Phạm vi áp dụng" bb>
              {p.kind === 'item_discount' || p.kind === 'promo_gift' ? <div className="muted" style={{ fontSize: 12.5 }}>Theo bảng mặt hàng ở khối 3 (mỗi dòng một mã).</div> : <div className="cstm-radio">
                <label><input type="radio" checked={phamVi === 'all'} onChange={() => { setPhamVi('all'); upd({ ...p, scope: { ...p.scope, brandCode: undefined, sku: undefined } }); }} /> Toàn bộ hàng hoá</label>
                <label><input type="radio" checked={phamVi === 'brand'} onChange={() => { setPhamVi('brand'); upd({ ...p, scope: { ...p.scope, sku: undefined } }); }} /> Theo nhãn hàng</label>
                {phamVi === 'brand' && <div className="cstm-radio-o"><BrandInput value={p.scope.brandCode ?? ''} brands={hdBrands.length ? brands.filter((b) => hdBrands.includes(b.code) || b.code === p.scope.brandCode) : brands} prefer={nccBrands} onChange={(b) => upd({ ...p, scope: { ...p.scope, brandCode: b || undefined } })} />
                  {p.scope.partnerCode && nccBrands.length > 0 && <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>NCC đang bán: {nccBrands.slice(0, 4).map((b) => b.name).join(', ')}</div>}</div>}
                <label><input type="radio" checked={phamVi === 'sku'} onChange={() => setPhamVi('sku')} /> Theo mặt hàng</label>
                {phamVi === 'sku' && <div className="cstm-radio-o"><ItemPicker brands={limitBrands} skus={limitSkus} value={p.scope.sku ?? ''} onChange={pickSku} />
                  {p.scope.sku && <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>Nhãn của mã: {skuBrand ? `${brands.find((b) => b.code === skuBrand)?.name ?? skuBrand} (${skuBrand})` : 'chưa có nhãn ở danh mục mặt hàng'}</div>}</div>}
              </div>}
            </Hang>
          </div>
          <div className="cstm-hop">
            <div className="cstm-hop-tieu">Phạm vi áp dụng khác</div>
            <BranchMultiSelect label="Chi nhánh / kho áp dụng" emptyText={chiGom ? 'Mọi chi nhánh trong phạm vi hợp đồng' : 'Tất cả'} branches={branchList} chiGom={chiGom} value={scopeBranches(p.scope).join(',')} onChange={(v) => upd({ ...p, scope: { ...p.scope, branchCode: undefined, branchCodes: v ? v.split(',') : undefined } })} />
            {p.scope.partnerCode && !REBATE_KINDS.includes(p.kind) && <label className="mh-tick" style={{ marginTop: 6 }}>
              <input type="checkbox" checked={Boolean(p.scope.withChildren)} onChange={(e) => upd({ ...p, scope: { ...p.scope, withChildren: e.target.checked || undefined } })} />
              <span>Áp cho cả <b>đơn vị con</b> của {names.partnerName(p.scope.partnerCode)}{p.kind === 'credit_limit' ? ' (hạn mức dùng chung cả nhóm)' : ''} <Hoi text="Phiếu của các chi nhánh / đơn vị con cũng hưởng chính sách này. Đơn vị con có chính sách riêng cùng loại thì chính sách riêng được ưu tiên." /></span>
            </label>}
            <details className="cstm-them-tuy"><summary>Tuỳ chọn thêm</summary><div className="field" style={{ marginTop: 6 }}><label>Thứ tự áp <Hoi text="Phần mềm xét lần lượt 1 → 2 → 3…: chương trình đứng trước khớp thì lấy nó; không khớp (hết hạn, chưa đạt điều kiện…) mới xét chương trình kế tiếp." /></label><ThuTuAp p={p} all={all} onChange={(priority) => setP({ ...p, priority })} /></div></details>
          </div>
        </Khoi>

        <Khoi so={3} ten="Phương pháp tính hỗ trợ" lop={!coTien ? 'cstm-k3 khong-uoc' : BANG_RONG.includes(p.kind) ? 'cstm-k3 rong' : 'cstm-k3'}>
          <div className="cstm-cot cstm-k3-chinh">
            {templates.length > 0 && <div className="mh-templates"><span className="muted" style={{ fontSize: 12, alignSelf: 'center' }}>Mẫu nhanh:</span>{templates.map((t) => <button key={t.label} type="button" onClick={() => upd({ ...p, rule: { ...t.rule, ...(p.rule.apply ? { apply: p.rule.apply } : {}), ...partiesOf(p.rule), ...chungOf(p.rule) } })}>{t.label}</button>)}</div>}
            {REBATE_KINDS.includes(p.kind) && <CacBenThuong p={p} onChange={(rule) => upd({ ...p, rule })} />}
            <div style={{ marginTop: 6 }}><RuleEditor brands={limitBrands} skus={limitSkus} kind={p.kind} rule={p.rule as Record<string, any>} onChange={(rule) => upd({ ...p, rule: { ...rule, ...partiesOf(p.rule), ...chungOf(p.rule) } })} /></div>
            <div className="alert alert-ok" style={{ fontSize: 12.5, marginTop: 6 }}>Phần mềm sẽ hiểu là: <b>{ruleText(p)}</b> — áp cho {p.scope.partnerCode ? names.partnerName(p.scope.partnerCode) : 'mọi nhà cung cấp'}{scopeTag(p) ? `, ${scopeTag(p)}` : ''}.</div>
            {ACTIVATION_KINDS.includes(p.kind) && <DieuKienKichHoat p={p} onChange={(activation) => upd({ ...p, rule: { ...p.rule, activation } })} />}
            {STACK_KINDS.includes(p.kind) && p.kind !== 'promo_gift' && <CachAp p={p} onChange={(rule) => upd({ ...p, rule })} />}
            {STACK_KINDS.includes(p.kind) && <ChongApRieng p={p} all={all} onPriority={(n) => setP({ ...p, priority: n })} />}
          </div>
          {coTien && <div className="cstm-uoc2">
            <div className="cstm-uoc2-tieu">Ước tính giá trị hỗ trợ <Hoi text="Giá trị NCC dự kiến hỗ trợ trong cả thời gian hiệu lực — hiện ở cột Giá trị dự kiến, so với số đã hạch toán. Để trống nếu chưa ước tính được (không coi là 0)." /></div>
            <label>Cơ sở tính dự kiến <span className="muted">(doanh số / sản lượng quy tiền)</span></label>
            <OTien width="100%" value={est.base} onChange={(v) => setEst({ base: v })} placeholder="vd 500tr" />
            <label>Giá trị hỗ trợ dự kiến</label>
            <OTien width="100%" value={est.value} onChange={(v) => setEst({ value: v })} placeholder="vd 15tr" />
            {goiYUoc !== null && goiYUoc !== est.value && <button type="button" className="cstm-link-nut" onClick={() => setEst({ value: goiYUoc })}>Gợi ý: {num(goiYUoc)} ₫ ({pctUoc}% × cơ sở) — dùng số này</button>}
            <label>Ghi chú</label>
            <input className="input" maxLength={300} value={est.note ?? ''} onChange={(e) => setEst({ note: e.target.value || undefined })} placeholder="Căn cứ ước tính" />
          </div>}
        </Khoi>

        {kiemTra.some((k) => !k.ok) && <ul className="cstm-kiem cs-nhac-form">{kiemTra.filter((k) => !k.ok).map((k) => <li key={k.text} className="bad">! {k.text}</li>)}</ul>}
        <details className="cs-gon" open={ktOf(p) === 'KT00'}><summary>Định khoản: {KT_NAME[ktOf(p)]} <span className="muted">(tự theo loại chính sách, bấm để xem hoặc đổi tài khoản)</span></summary>
          <div className="cstm-cot rong">
            <Hang l="Hình thức hạch toán"><b>{ktOf(p)} - {KT_NAME[ktOf(p)]}</b> <span className="muted">· TK tham chiếu {KT_LIST.find((k) => k.code === ktOf(p))?.posting}</span><div className="muted" style={{ fontSize: 11.5 }}>{HINH_THUC[ktOf(p)]}</div></Hang>
            <Hang l="Định khoản mặc định" hoi="Bút toán mẫu theo nhóm bản chất — số thực tế lấy từ chứng từ phát sinh (phiếu nhập, phiếu thưởng / hỗ trợ). Đổi định khoản ở Quy tắc hạch toán (ACC41).">
              {dinhKhoan.length ? <table /* vf-ngoai-le: bảng định khoản đề xuất chỉ đọc */ className="cstm-mini"><thead><tr><th>Diễn giải</th><th>Nợ</th><th>Có</th><th className="r">Số tiền (mẫu)</th></tr></thead>
                <tbody>{dinhKhoan.map((x, i) => <tr key={i}><td style={{ minWidth: 140 }}>{x.label}</td>
                  {i === 0 && TK_SUA.includes(ktOf(p)) ? <>
                    <td style={{ minWidth: 150 }}><AccountPicker value={tk.no ?? ''} placeholder={`${x.debit} (theo nhóm KT)`} onChange={(v) => setTk({ no: v || undefined })} /></td>
                    <td style={{ minWidth: 150 }}><AccountPicker value={tk.co ?? ''} placeholder={`${x.credit} (theo nhóm KT)`} onChange={(v) => setTk({ co: v || undefined })} /></td>
                  </> : <><td title="Theo phiếu nhập / định khoản của nghiệp vụ gốc">{x.debit}</td><td title="Theo phiếu nhập / định khoản của nghiệp vụ gốc">{x.credit}</td></>}<td className="r">{estValue ? num(Math.round(x.amount)) : '-'}</td></tr>)}</tbody></table>
                : <div className={ktOf(p) === 'KT00' ? 'alert alert-bad' : 'muted'} style={{ fontSize: 12.5 }}>{ktOf(p) === 'KT00' ? 'Chưa xác định bản chất — không sinh bút toán, chặn ghi sổ cho tới khi chọn nhóm KT.' : 'Không sinh bút toán (điều kiện phi tiền tệ, chỉ theo dõi).'}</div>}
            </Hang>
          </div>
          </details>

        {!isNew && !nhap && <Khoi so={5} ten="Sửa nội dung chính sách đã duyệt">
          <div className="cstm-cot"><Hang l="Áp cho chứng từ từ ngày" hoi="Phiếu trước ngày này giữ bản cũ"><NgayInput className="input" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} /></Hang></div>
          <div className="cstm-cot"><Hang l="Lý do đổi" bb={Boolean(effectiveFrom && effectiveFrom < today())}><input className="input" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Hang></div>
        </Khoi>}
        {!isNew && <Khoi ten="Tài liệu đính kèm"><div className="cstm-cot rong"><TepDinhKem ownerType="policy" ownerId={value.id} compact /><div className="muted" style={{ fontSize: 12 }}>Công văn, thông báo chương trình của NCC, phụ lục, biên bản xác nhận…</div></div></Khoi>}
        {!isNew && !nhap && <Khoi ten="Phiên bản nội dung"><div className="cstm-cot rong"><PhienBan id={value.id} /></div></Khoi>}
        {!isNew && <Khoi ten="Lịch sử phê duyệt & thay đổi"><div className="cstm-cot rong"><LichSu docNo={value.code} title="Ai, lúc nào, đổi gì" empty="Chưa có lần sửa nào được ghi (chính sách nạp từ dữ liệu cũ)." />
          <div className="muted" style={{ fontSize: 12 }}>Tạo bởi {p.createdBy || '—'} lúc {p.createdAt ? new Date(p.createdAt).toLocaleString('vi-VN') : '—'} · Sửa gần nhất {p.updatedBy || '—'} lúc {p.updatedAt ? new Date(p.updatedAt).toLocaleString('vi-VN') : '—'}{p.approvedBy ? <> · Duyệt {p.approvedBy} lúc {p.approvedAt ? new Date(p.approvedAt).toLocaleString('vi-VN') : '—'}</> : nhap ? ' · Chưa duyệt' : ''}</div></div></Khoi>}
        <div className="cstm-luu-y">ⓘ Lưu ý: chính sách sau khi duyệt được dùng để tính hỗ trợ trên đơn đặt / phiếu nhập, đối soát với NCC và sinh hạch toán kế toán theo nhóm bản chất.</div>
      </div>
      {err && <div className="alert alert-bad full">{err}</div>}
    </Modal>
  );
}

/**
 * Dải đầu form: chính sách thuộc hợp đồng nào, hay ngoài hợp đồng — và nghĩa là gì khi lên đơn đặt / phiếu nhập.
 * Ngoài hợp đồng: cảnh báo vàng để người khai hiểu chính sách này không nằm trong hợp đồng ký với NCC.
 */
function ThuocHopDong({ p }: { p: Policy }) {
  if (p.scope.contractCode) return (
    <div className="alert alert-info full" style={{ fontSize: 12.5 }}>
      Chính sách thuộc <b>hợp đồng <Link to={`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(p.scope.contractCode)}&the=gia`}>{p.scope.contractCode}</Link></b> — áp cho đơn đặt / phiếu nhập chọn hợp đồng này; xem cùng các điều khoản khác trong hợp đồng.
    </div>);
  return null; // ngoài hợp đồng / chung: ô Nhà cung cấp và Thuộc hợp đồng đã nói rõ, không thêm dải chữ
}

/** Một khối đánh số của form (mockup đặc tả V1.1). */
// Loại có bảng nhiều cột (mua – tặng, chiết khấu từng mã, biểu giá, nhiều bậc): bảng chiếm cả chiều rộng, ô ước tính xuống một hàng ngang
const TK_SUA = ['KT02', 'KT03', 'KT04', 'KT05'];
const BANG_RONG: PolicyKind[] = ['promo_gift', 'item_discount', 'qty_tier', 'target_rebate', 'stage_rebate', 'trade_support'];
function Khoi({ so, ten, lop, children }: { so?: number; ten: string; lop?: string; children: ReactNode }) {
  return <section className="cstm-khoi"><div className="cstm-khoi-head">{so ? `${so}. ` : ''}{ten}</div><div className={`cstm-khoi-body${lop ? ` ${lop}` : ''}`}>{children}</div></section>;
}
/** Một hàng nhãn bên trái – ô bên phải; bb = bắt buộc (dấu *), hoi = giải thích cạnh nhãn. */
/** Ô phần mềm tự gợi ý: chỉ hiện một dòng chữ + nút Đổi; bấm Đổi mới hiện ô sửa. */
function TuGoiY({ nhan, mo, nutMo = 'Đổi', children }: { nhan: ReactNode; mo?: boolean; nutMo?: string; children: ReactNode }) {
  const [sua, setSua] = useState(Boolean(mo));
  return sua ? <>{children}</> : <div className="cstm-goi-y"><span>{nhan}</span><button type="button" className="cstm-link-nut" onClick={() => setSua(true)}>{nutMo}</button></div>;
}
function Hang({ l, bb, hoi, children }: { l: string; bb?: boolean; hoi?: string; children: ReactNode }) {
  return <div className="cstm-hang"><label>{l}{bb && <span className="req"> *</span>}{hoi && <> <Hoi text={hoi} /></>}</label><div>{children}</div></div>;
}
/** Phần chung mọi loại (nhóm KT, mô tả, ước tính) — giữ khi đổi loại / đổi mẫu nội dung. */
const chungOf = (r: Policy['rule']) => Object.fromEntries((['kt', 'desc', 'estimate'] as const).filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));
/** Hình thức hạch toán theo nhóm bản chất (đặc tả V1.1 mục nhóm KT). */
const HINH_THUC: Record<KtCode, string> = {
  KT00: 'Chưa xác định — chặn ghi sổ cho tới khi kế toán phân loại.',
  KT01: 'Giảm giá trị hàng mua: hàng còn tồn giảm 156, hàng đã bán giảm 632 (phiếu thưởng / hỗ trợ MH11).',
  KT02: 'Ghi doanh thu hoạt động tài chính 515 (chiết khấu thanh toán).',
  KT03: 'Bên mình cung cấp dịch vụ cho NCC: xuất hoá đơn, ghi doanh thu 511 và thuế 3331.',
  KT04: 'Giảm chi phí bán hàng / quản lý (641, 642) tương ứng khoản chi được hỗ trợ.',
  KT05: 'Thu nhập khác 711 khi khoản thưởng độc lập, đủ điều kiện ghi nhận.',
  KT06: 'Nhận hiện vật: nhập kho qua phiếu nhập (152, 153, 156, 211).',
  KT07: 'Điều kiện thương mại phi tiền tệ (hạn nợ, hạn mức…): chỉ theo dõi, không sinh bút toán.',
};

// [2026-11-13 Nguyễn Văn Thủy] thưởng theo cha – con: tính trên cả nhóm, bên trả, chi nhánh mình nhận (đóng góp)
const REBATE_KINDS: PolicyKind[] = ['period_rebate', 'target_rebate', 'stage_rebate'];
/** Giữ các bên của chính sách thưởng khi đổi mẫu / sửa nội dung. */
const partiesOf = (r: Policy['rule']) => Object.fromEntries((['family', 'payer', 'receiver', 'activation'] as const).filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));

/**
 * Các bên của chính sách thưởng — nói rõ ai ký, tính trên doanh số của ai, ai trả, bên mình nhận ở đâu.
 * Ví dụ: ký với công ty mẹ, cộng hàng mua của mọi chi nhánh của họ, chi nhánh Hà Nội của họ trả, chi nhánh Phú Thọ bên mình nhận.
 */
function CacBenThuong({ p, onChange }: { p: Policy; onChange: (rule: Policy['rule']) => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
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
          <label className="checkbox"><input type="radio" disabled={!ncc} title={!ncc ? t("bang:khoa.need_supplier") : undefined} checked={Boolean(r.family)} onChange={() => set('family', true)} /> {ncc ? <b>{ncc}</b> : 'NCC'} và <b>mọi đơn vị con</b> (chi nhánh) của họ</label>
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
        <input type="checkbox" disabled={!repeatable} title={!repeatable ? why : undefined} checked={repeatable && isRepeat(p)} onChange={(e) => onChange({ ...r, repeat: e.target.checked })} />
        <span><b>Cộng dồn</b> — đủ điều kiện mấy lần thì hưởng mấy lần.
          <span className="muted"> {p.kind === 'promo_gift' ? `Ví dụ mua ${Number(r.buy) || 2} tặng ${Number(r.get) || 1}: tích → mua ${(Number(r.buy) || 2) * 2} được tặng ${(Number(r.get) || 1) * 2}; bỏ tích → mua bao nhiêu cũng chỉ tặng ${Number(r.get) || 1} lần.`
            : repeatable ? `Ví dụ giảm ${num(Number(r.amount || 0))}đ khi đơn từ ${num(Number(r.minOrder || 0))}đ: tích → đơn ${num(Number(r.minOrder || 0) * 2)}đ giảm ${num(Number(r.amount || 0) * 2)}đ; bỏ tích → chỉ giảm một lần.`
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
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const a = (p.rule.activation as Activation | undefined) ?? {};
  // Giữ đúng ô người dùng đã tích (kể cả chưa nhập số); bỏ hết tích thì xoá điều kiện. Số tiền 0 lúc tính không xét.
  const set = (x: Partial<Activation>) => { const nx = { ...a, ...x }; onChange(Object.values(nx).some((v) => v !== undefined && v !== false) ? nx : undefined); };
  const co = Boolean(activationOf(p));
  const pham = p.scope.contractCode ? `các phiếu thuộc hợp đồng ${p.scope.contractCode}` : p.scope.partnerCode ? 'mọi phiếu của NCC (có hoặc không theo hợp đồng)' : 'các phiếu trong phạm vi chính sách';
  return (
    <div className="full" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}>
      <b style={{ fontSize: 13 }}>Điều kiện kích hoạt</b> <span className="muted" style={{ fontSize: 12 }}>(không bắt buộc — đạt hết mới áp chương trình; tính trên {pham})</span>
      <div style={{ display: 'grid', gap: 6, marginTop: 6, fontSize: 13 }}>
        <label className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="checkbox" checked={Boolean(a.minPurchase)} onChange={(e) => set({ minPurchase: e.target.checked ? { amount: a.minPurchase?.amount ?? 0, period: a.minPurchase?.period ?? 'month', includeCurrent: true } : undefined })} />
          Doanh số mua (trước thuế) trong
          <ChonTim className="input" style={{ width: 160 }} disabled={!a.minPurchase} value={a.minPurchase?.period ?? 'month'} onChange={(e) => set({ minPurchase: { ...(a.minPurchase ?? { amount: 0 }), period: e.target.value as ActivationPeriod } })}>
            <option value="month">tháng</option><option value="quarter">quý</option><option value="year">năm</option><option value="contract">{p.scope.contractCode ? 'thời hạn hợp đồng' : 'từ ngày áp chính sách'}</option>
          </ChonTim>
          đạt tối thiểu <NumInput value={a.minPurchase?.amount ?? 0} disabled={!a.minPurchase} onChange={(v) => set({ minPurchase: { ...(a.minPurchase ?? { period: 'month' }), amount: v ?? 0 } })} />
          <label className="row" style={{ gap: 4, alignItems: 'center' }} title="Bỏ tích: chỉ tính doanh số các phiếu đã duyệt trước phiếu này"><input type="checkbox" disabled={!a.minPurchase} checked={a.minPurchase?.includeCurrent !== false} onChange={(e) => set({ minPurchase: { ...(a.minPurchase ?? { amount: 0, period: 'month' }), includeCurrent: e.target.checked } })} /> tính cả phiếu đang lập</label>
        </label>
        <label className="row" style={{ gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={Boolean(a.minDocValue)} onChange={(e) => set({ minDocValue: e.target.checked ? (a.minDocValue || 1) : undefined })} />
          Giá trị đơn / phiếu (trước thuế, trước chiết khấu) tối thiểu <NumInput value={a.minDocValue ?? 0} disabled={!a.minDocValue} title={!a.minDocValue ? t("bang:khoa.tick_first") : undefined} onChange={(v) => set({ minDocValue: v || 1 })} />
        </label>
        <label className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={Boolean(a.noOverdue)} onChange={(e) => set({ noOverdue: e.target.checked || undefined })} /> Không có nợ quá hạn tại thời điểm lên đơn / phiếu</label>
        <label className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" checked={Boolean(a.withinCreditLimit)} onChange={(e) => set({ withinCreditLimit: e.target.checked || undefined })} /> Tổng dư nợ sau đơn / phiếu không vượt hạn mức công nợ</label>
        {/* [2026-11-25 Nguyễn Văn Thủy] #49 tab Test: điều kiện thanh toán riêng của chương trình (vd mua X tặng Y phải trả ngay, khác điều khoản 30 ngày của hợp đồng) (đóng góp) */}
        <label className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }} title="So với hạn thanh toán của đơn / phiếu (ô Hạn TT trên phiếu; trống thì theo điều khoản thanh toán của hợp đồng / NCC). Phiếu chọn hạn dài hơn thì không áp chương trình này">
          <input type="checkbox" checked={a.maxPayDays !== undefined} onChange={(e) => set({ maxPayDays: e.target.checked ? 0 : undefined })} />
          Điều kiện thanh toán riêng: phiếu thanh toán trong tối đa
          <input className="input num" style={{ width: 64 }} disabled={a.maxPayDays === undefined} title={a.maxPayDays === undefined ? t("bang:khoa.tick_first") : undefined} inputMode="numeric" value={a.maxPayDays ?? 0}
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
      <ChonTim className="input" value={cur ?? ''} onChange={(e) => onChange(priorityOf(e.target.value ? Number(e.target.value) : null))}>
        <option value="">Không xếp — xét sau cùng (sau mọi chương trình có thứ tự)</option>
        {Array.from({ length: max }, (_, k) => k + 1).map((t) => (
          <option key={t} value={t}>{t} — {nhan(t)}{cung.some((c) => c.t === t) ? ` (đang có: ${cung.filter((c) => c.t === t).map((c) => c.x.code).join(', ')})` : ''}</option>
        ))}
      </ChonTim>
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
