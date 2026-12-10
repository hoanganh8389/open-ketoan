// [2026-11-19 Nguyễn Văn Thủy] Giá mua + chính sách cạnh nhau — dùng chung cho trang hợp đồng và thẻ "Giao dịch ngoài hợp đồng" của hồ sơ NCC (đóng góp)
/**
 * GIÁ MUA & CHÍNH SÁCH của một hợp đồng (contractCode) hoặc phần "Giao dịch ngoài hợp đồng" (contractCode = '') của một NCC.
 * Trái: bảng giá mua (BangGiaMua, lọc theo hợp đồng, chỉ thêm mã thuộc nhãn của hợp đồng).
 * Phải: mọi chính sách (PolicyBlock + PolicyForm khoá NCC, khoá hợp đồng; hiệu lực mặc định theo hợp đồng).
 * Không viết lại bảng hay form: chỉ ghép các thành phần có sẵn.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { POLICY_LABEL, scopeBranches, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { ChevronDown, FileUp, Lock, Maximize2, Minimize2, Plus } from 'lucide-react';
import { ChipLoc } from '@/components/ChipLoc';
import { DanhSachDonViCay } from '@/components/ChonDonViCay';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useWorkBranch } from '@/lib/workBranch';
import { Modal } from '@/components/ui';
import { nhanLoai, useLoaiThue } from '@/lib/thueGtgt';
import { price as donGia } from '@/lib/format';
import { ruleText } from '../chinh-sach/quyTac';
import { dmy } from '../chung';
import { Loading } from '@/components/ui';
import { P, purchaseApi, today, useMuaHang } from '../du-lieu';
import { PolicyForm, newPolicy } from '../chinh-sach/PolicyForm';
import { CONTRACT_KINDS, PolicyBlock } from '../chinh-sach/PolicyBlock';
import { BangGiaMua } from '../thanh-phan/BangGiaMua';
import { NutLichSuBangGia } from '../gia-mua/LichSuBangGia';
import { CongNoDieuKhoan, DIEU_KHOAN_TT } from './CongNoDieuKhoan';

/** Chính sách mua của hợp đồng / ngoài hợp đồng: bỏ công nợ + điều khoản thanh toán (là điều khoản, khai ở khối riêng). */
const KINDS = CONTRACT_KINDS.filter((k) => !DIEU_KHOAN_TT.includes(k));

// [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11: giá NCC đã khai ngoài hợp đồng (vd ở Thêm mặt hàng) — một nút đưa vào hợp đồng, không khai lại (đóng góp)
export function DuaGiaVaoHd({ partnerCode, contractCode, onDone }: { partnerCode: string; contractCode: string; onDone: () => void }) {
  const qc = useQueryClient();
  const [bao, setBao] = useState('');
  const q = useQuery({ queryKey: ['mua-hang', 'supplier-products', partnerCode, ''], queryFn: () => purchaseApi.supplierProducts({ partnerCode, withGeneral: true }) });
  const ngoai = (q.data?.rows ?? []).filter((x) => x.partnerCode === partnerCode && !x.contractCode && x.isActive !== false);
  const ma = new Set(ngoai.map((x) => x.sku)).size;
  const dua = useMutation({
    mutationFn: () => api.post<{ moved: number; skus: string[] }>(`${P}/contracts/adopt-prices`, { code: contractCode }),
    onSuccess: (r) => { setBao(`Đã đưa ${r.moved} dòng giá (${r.skus.length} mã) vào hợp đồng ${contractCode}.`); void qc.invalidateQueries({ queryKey: ['mua-hang'] }); onDone(); },
    onError: (e) => setBao(errorText(e)),
  });
  if (!ngoai.length && !bao) return null;
  return (
    <div className="alert alert-info row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
      {ngoai.length ? <><span>NCC đã có giá <b>{ma} mã</b> khai ngoài hợp đồng (vd lúc thêm mặt hàng). Đưa vào hợp đồng <b>{contractCode}</b> để phiếu theo hợp đồng dùng luôn, không phải khai lại.</span>
        <button type="button" className="btn btn-sm btn-primary" disabled={dua.isPending} title={dua.isPending ? 'Đang đưa giá vào…' : `Gắn số hợp đồng ${contractCode} cho ${ngoai.length} dòng giá đó (giá giữ nguyên); hợp đồng có danh sách mã thì mã tự thêm vào bước Hàng hoá`} onClick={() => dua.mutate()}>Đưa {ma} mã vào hợp đồng</button></> : null}
      {bao && <span>{bao}</span>}
    </div>
  );
}

export function GiaVaChinhSach({ partnerCode, contractCode, brands, skus, start, end, readOnly, gomThue, dau, phamVi }: {
  /** Dải tóm tắt hàng hoá (trang hợp đồng). */ dau?: ReactNode;
  partnerCode: string; contractCode: string; /** Hợp đồng ghi giá gồm thuế. */ gomThue?: boolean; brands?: string[]; start?: string; end?: string;
  /** Hàng hoá của hợp đồng: bảng giá / chính sách chỉ chọn được các mã này. */
  skus?: string[];
  /** Hợp đồng đã thanh lý: chỉ xem. */
  readOnly?: boolean;
  /** [2026-12-10 kiennt] NT-MH-056 — Phạm vi áp dụng của hợp đồng (mã đơn vị đã chọn; trống = mọi đơn vị): ô chọn đơn vị chỉ hiện đơn vị trong phạm vi (đóng góp) */
  phamVi?: string[];
}) {
  const qc = useQueryClient();
  const { data: mh, refresh } = useMuaHang();
  const [pol, setPol] = useState<Policy | null>(null);
  // [2026-11-30 03:00 AM Nguyễn Văn Thủy] GĐ14 tài liệu 31 §2.1: một bảng một lúc — Giá mua | Chính sách (đóng góp)
  const [suaGia, setSuaGia] = useState<{ them?: boolean; excel?: boolean; sku?: string } | null>(null);
  // [2026-12-10 kiennt] NT-MH-057 — GIÁ VÀ CHÍNH SÁCH THEO TAB ĐƠN VỊ (thay ô "Khai giá và chính sách cho"): tab Công ty + mỗi đơn vị.
  //   Chủ đơn vị sửa mọi tab; người dùng khác chỉ sửa tab chi nhánh đang làm việc (được cấp quyền, trong Phạm vi áp dụng), chỉ thấy Công ty,
  //   chi nhánh đó và cấp trên — máy chủ lọc / chặn cùng luật (GET /pham-vi-gia) (đóng góp)
  const cay = useCayDonVi();
  const work = useWorkBranch();
  const pvQ = useQuery({ queryKey: ['mua-hang', 'pham-vi-gia', work], enabled: Boolean(contractCode), staleTime: 60_000, queryFn: () => purchaseApi.phamViGia() });
  const pv = pvQ.data;
  const chu = Boolean(pv?.chu);
  const chiGom = useMemo(() => cay.phamVi(phamVi), [cay, phamVi]);
  // Đổi chi nhánh làm việc: máy chủ trả giá / chính sách khác → tải lại.
  const workTruoc = useRef(work);
  useEffect(() => { if (workTruoc.current === work) return; workTruoc.current = work; void qc.invalidateQueries({ queryKey: ['mua-hang'] }); }, [work, qc]);
  const tenDv = (c: string) => cay.index.get(c)?.name ?? '';
  const [donVi, setDonVi] = useState(() => new URLSearchParams(window.location.search).get('donvi') ?? '');
  const [themTab, setThemTab] = useState<string[]>([]);
  /** Tab sửa được: Chủ đơn vị mọi tab; người khác chỉ tab chi nhánh đang làm việc được cấp quyền, trong Phạm vi áp dụng. */
  const suaDuoc = (c: string) => !readOnly && Boolean(pv) && (chu || (Boolean(c) && c === pv!.dangLam && pv!.khai.includes(c) && (!chiGom || chiGom.includes(c))));
  // Người dùng chi nhánh: mở sẵn tab chi nhánh mình (nếu sửa được), trừ khi địa chỉ đã chỉ ?donvi.
  const daMo = useRef(Boolean(new URLSearchParams(window.location.search).get('donvi')));
  useEffect(() => { if (daMo.current || !pv) return; daMo.current = true; if (!pv.chu && suaDuoc(pv.dangLam)) setDonVi(pv.dangLam); }, [pv]); // eslint-disable-line react-hooks/exhaustive-deps
  const [moKhoi, setMoKhoi] = useState({ gia: true, cs: true });
  const giaQ = useQuery({ queryKey: ['mua-hang', 'supplier-products', partnerCode, ''], enabled: Boolean(contractCode), queryFn: () => purchaseApi.supplierProducts({ partnerCode, withGeneral: true }) });
  const giaHd = (giaQ.data?.rows ?? []).filter((r) => r.partnerCode === partnerCode && (r.contractCode ?? '') === contractCode);
  const reload = () => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] }); void refresh(); };
  if (!mh) return <Loading />;
  const policies = mh.policies.filter((p) => p.scope.partnerCode === partnerCode && (p.scope.contractCode ?? '') === contractCode);
  const csHd = policies.filter((p) => KINDS.includes(p.kind));
  const coDuLieu = new Set([...giaHd.map((r) => r.branchCode ?? ''), ...csHd.flatMap((p) => scopeBranches(p.scope))].filter(Boolean));
  const tabs: string[] = ['', ...(chu
    ? [...new Set([...(phamVi ?? []), ...[...coDuLieu].sort(), ...themTab])]
    : pv?.dangLam && pv.xem.includes(pv.dangLam) ? [...cay.upOf(pv.dangLam).slice(1).reverse().filter((c) => coDuLieu.has(c)), pv.dangLam] : [])];
  const tab = tabs.includes(donVi) ? donVi : '';
  const ro = !suaDuoc(tab);
  const giaTab = (c: string) => giaHd.filter((r) => (r.branchCode ?? '') === c);
  const csTab = (c: string) => csHd.filter((p) => (c ? scopeBranches(p.scope).includes(c) : !scopeBranches(p.scope).length));
  const nhanDv = (c: string) => (c ? `${c} — ${tenDv(c)}` : 'Công ty');
  const add = (k: PolicyKind) => setPol({ ...newPolicy(k, { partnerCode, ...(contractCode ? { contractCode } : {}), ...(contractCode && tab ? { branchCodes: [tab] } : {}) }), ...(start ? { validFrom: start } : {}), ...(end ? { validTo: end } : {}) });
  if (contractCode) return (
    <div>
      {dau}
      {/* [2026-12-10 kiennt] NT-MH-057 — chọn đơn vị dạng viên (không dùng .tabs cuộn ngang: khung thả "+ Đơn vị" bị kẹp); lời giải thích vào tooltip, một chú thích ngắn (đóng góp) */}
      <div className="gvc-dv" role="tablist" aria-label="Đơn vị khai giá và chính sách">
        {tabs.map((c) => {
          const ngoai = Boolean(c) && Boolean(chiGom) && !chiGom!.includes(c);
          const sua = suaDuoc(c);
          return (
            <button key={c || '_cty'} type="button" role="tab" aria-selected={tab === c} className={`gvc-dv-vien${tab === c ? ' on' : ''}${ngoai ? ' ngoai' : ''}`} onClick={() => setDonVi(c)}
              title={`${c ? `${nhanDv(c)}: giá, chính sách riêng (và đơn vị con), phiếu của đơn vị này dùng trước giá Công ty` : 'Công ty: giá, chính sách chung, áp mọi đơn vị trong phạm vi hợp đồng'}${ngoai ? ' · đơn vị không còn trong Phạm vi áp dụng' : ''}${sua ? '' : ' · chỉ xem'}\n${giaTab(c).length} dòng giá · ${csTab(c).length} chính sách`}>
              {!sua && <Lock size={11} />}
              <span>{c ? c : 'Công ty'}</span>
              <span className="so">{giaTab(c).length} · {csTab(c).length}</span>
            </button>
          );
        })}
        {chu && !readOnly && <ChipLoc icon={<Plus size={13} />} nhan="Đơn vị" giaTri="" rong={340} title="Thêm đơn vị khai giá, chính sách riêng">
          {(dong) => <DanhSachDonViCay value={tab} allowed={chiGom} onPick={(c) => { setThemTab((t) => (t.includes(c) ? t : [...t, c])); setDonVi(c); dong(); }} />}
        </ChipLoc>}
        <span className="gvc-dv-ghi" title={!tab ? 'Đơn vị có giá riêng thì phiếu của đơn vị đó dùng giá riêng trước' : 'Giá, chính sách ở đây chỉ thuộc đơn vị này (và đơn vị con)'}>
          {ro ? <><Lock size={12} /> Chỉ xem{!tab ? ' · do Chủ đơn vị khai' : ''}</> : !tab ? 'Áp mọi đơn vị' : `Riêng ${tab}, ưu tiên hơn giá Công ty`}
          {!chu && pv && !readOnly && !tabs.some(suaDuoc) && <> · chọn chi nhánh làm việc để khai riêng</>}
        </span>
      </div>
      {chu && !readOnly && <DuaGiaVaoHd partnerCode={partnerCode} contractCode={contractCode} onDone={reload} />}
      <BangGiaGon partnerCode={partnerCode} contractCode={contractCode} readOnly={ro} donVi={tab} tenDv={tenDv} onSua={(x) => setSuaGia(x)} mo={moKhoi.gia} onMo={(m) => setMoKhoi((s) => ({ ...s, gia: m }))} />
      <KhungDong id="gvc-cs" tieuDe="Chính sách mua hàng" dem={`${csTab(tab).length} chính sách`} mo={moKhoi.cs} onMo={(m) => setMoKhoi((s) => ({ ...s, cs: m }))}
        nut={!ro && <select className="select input hd-them" value="" title="Chọn loại chính sách cần thêm" onChange={(e) => { if (e.target.value) { setMoKhoi((s) => ({ ...s, cs: true })); add(e.target.value as PolicyKind); } }}><option value="">+ Thêm chính sách</option>{KINDS.map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}</select>}>
        <BangChinhSachGon policies={csTab(tab)} donVi={tab} tenDv={tenDv} onMo={ro ? undefined : (p) => setPol(p)} />
      </KhungDong>
      {suaGia && !ro && <Modal wide title={`Giá mua — hợp đồng ${contractCode} · khai cho ${tab ? nhanDv(tab) : 'Công ty (áp mọi đơn vị)'}`} onClose={() => { setSuaGia(null); reload(); }} footer={<button type="button" className="btn" onClick={() => { setSuaGia(null); reload(); }}>Đóng</button>}>
        <div style={{ gridColumn: '1 / -1', minWidth: 0 }}><BangGiaMua partnerCode={partnerCode} contractCode={contractCode} gomThue={gomThue} brands={brands} skus={skus} data={mh} onChanged={reload} batDauSua={suaGia.them} moExcel={suaGia.excel} timSan={suaGia.sku} donVi={tab} tenDv={tenDv} /></div>
      </Modal>}
      {pol && <PolicyForm value={pol} all={mh.policies} kinds={KINDS} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); reload(); }} />}
    </div>
  );
  return (
    <div className="hd-gia-cs">
      {/* Ngoài hợp đồng: công nợ + điều khoản thanh toán chung của NCC đứng riêng, trên giá mua (hợp đồng khai ở bước Điều khoản). */}
      {!contractCode && <div style={{ gridColumn: '1 / -1' }}><CongNoDieuKhoan partnerCode={partnerCode} contractCode="" readOnly={readOnly} /></div>}
      <section className="hd-box">
        <h4 className="mh-h4">Giá mua <span className="muted" style={{ fontWeight: 400 }}>(NCC × mã × ĐVT{contractCode ? ', thuộc hợp đồng' : ''})</span></h4>
        {contractCode && !readOnly && <DuaGiaVaoHd partnerCode={partnerCode} contractCode={contractCode} onDone={reload} />}
        <fieldset disabled={readOnly} title={readOnly ? 'Hợp đồng đã thanh lý — chỉ xem' : undefined} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <BangGiaMua partnerCode={partnerCode} contractCode={contractCode} gomThue={gomThue} brands={brands} skus={skus} data={mh} onChanged={reload} />
        </fieldset>
      </section>
      <section className="hd-box">
        <h4 className="mh-h4">Chính sách mua <span className="muted" style={{ fontWeight: 400 }}>(chiết khấu, khuyến mại, thưởng, lô / hạn dùng — phiếu tự áp; công nợ &amp; hạn thanh toán khai riêng)</span></h4>
        <fieldset disabled={readOnly} title={readOnly ? 'Hợp đồng đã thanh lý — chỉ xem' : undefined} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <PolicyBlock policies={policies} kinds={KINDS} onAdd={(k) => add(k)} onEdit={(p) => setPol(p)} />
        </fieldset>
      </section>
      {pol && <PolicyForm value={pol} all={mh.policies} kinds={KINDS} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); reload(); }} />}
    </div>
  );
}

// [2026-11-30 04:00 AM Nguyễn Văn Thủy] GĐ15 theo ảnh mẫu: bảng GỌN chỉ xem (mã, tên, ĐVT, giá chưa thuế, hiệu lực, ghi chú) — một nút Thêm giá mua + Nhập Excel;
// sửa / thêm mở trình sửa đầy đủ (BangGiaMua). Hợp đồng lớn: tìm, lọc nhãn, mặc định đợt giá đang áp dụng, 200 dòng / lần (đóng góp)
function BangGiaGon({ partnerCode, contractCode, readOnly, onSua, donVi = '', tenDv, mo = true, onMo }: { mo?: boolean; onMo?: (m: boolean) => void; donVi?: string; tenDv?: (c: string) => string; partnerCode: string; contractCode: string; readOnly?: boolean; onSua: (x: { them?: boolean; excel?: boolean; sku?: string }) => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'supplier-products', partnerCode, ''], queryFn: () => purchaseApi.supplierProducts({ partnerCode, withGeneral: true }) });
  const rows = (q.data?.rows ?? []).filter((r) => r.partnerCode === partnerCode && (r.contractCode ?? '') === contractCode);
  const skus = [...new Set(rows.map((r) => r.sku))];
  const sp = useQuery({ queryKey: ['mua-hang', 'lookup', skus.join(',')], enabled: skus.length > 0, staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(skus) });
  const ten = new Map((sp.data ?? []).map((p) => [p.sku, p]));
  const loaiThue = useLoaiThue();
  const [tim, setTim] = useState('');
  const [nhan, setNhan] = useState('');
  const [tatCaDot, setTatCaDot] = useState(false);
  const [locDv, setLocDv] = useState<'tat' | 'cua' | 'cty'>('tat');
  const tenKhai = (c?: string) => (c ? `${c}${tenDv?.(c) ? ` — ${tenDv(c)}` : ''}` : 'Công ty');
  const nhieuDv = new Set(rows.map((r) => r.branchCode ?? '')).size > 1;
  const [gioiHan, setGioiHan] = useState(200);
  const [caoHet, setCaoHet] = useState(false);
  const hn = today();
  type Dong = (typeof rows)[number];
  // Đợt đang áp dụng: mỗi mã × ĐVT giữ dòng có hiệu lực từ lớn nhất ≤ hôm nay, chưa hết hạn.
  const tot = new Map<string, Dong>();
  for (const r of rows) {
    if (r.isActive === false || (r.validFrom ?? '') > hn || (r.validTo && r.validTo < hn)) continue;
    const k = `${r.branchCode ?? ''}|${r.sku}|${r.unit}`;
    const b = tot.get(k);
    if (!b || (r.validFrom ?? '') > (b.validFrom ?? '')) tot.set(k, r);
  }
  const nhieuDot = rows.length > tot.size;
  const nhanCo = [...new Set(skus.map((s) => ten.get(s)?.brandCode ?? '').filter(Boolean))].sort();
  // [2026-12-01 09:02 AM kiennt] NT-MH-032 — thuế của dòng giá → thuế mặt hàng → trống (không tính theo 0%); mức % theo danh mục loại thuế (đóng góp)
  const loaiCua = (r: Dong) => loaiThue.find((t) => t.code === (r.taxCode || ten.get(r.sku)?.taxInCode || ''));
  const tyLe = (r: Dong) => { const t = loaiCua(r); return t ? Number(t.rate) / 100 : null; };
  const chuaThue = (r: Dong) => (r.price === null || r.price === undefined ? null : !r.priceIncludesVat ? r.price : tyLe(r) === null ? null : r.price / (1 + tyLe(r)!));
  const ds = (tatCaDot ? rows : rows.filter((r) => tot.get(`${r.branchCode ?? ''}|${r.sku}|${r.unit}`) === r || (r.validFrom ?? '') > hn))
    .filter((r) => (locDv === 'tat' || (locDv === 'cua' ? (r.branchCode ?? '') === donVi : !r.branchCode)) && (!nhan || ten.get(r.sku)?.brandCode === nhan) && (!tim || `${r.sku} ${ten.get(r.sku)?.name ?? ''} ${r.nccSku ?? ''}`.toLowerCase().includes(tim.toLowerCase())))
    .sort((a, b) => a.sku.localeCompare(b.sku) || (a.branchCode ?? '').localeCompare(b.branchCode ?? '') || (b.validFrom ?? '').localeCompare(a.validFrom ?? ''));
  return (
    <KhungDong id="gvc-gia" tieuDe="Giá mua" dem={`${rows.length} dòng giá${skus.length ? ` · ${skus.length} mặt hàng` : ''}`} mo={mo} onMo={(m) => onMo?.(m)}
      nut={<>
        {rows.length > 20 && <input className="input" style={{ width: 220 }} placeholder="Tìm mã, tên hàng" value={tim} onChange={(e) => { setTim(e.target.value); setGioiHan(200); }} />}
        {nhanCo.length > 1 && <select className="select input" style={{ width: 150 }} value={nhan} onChange={(e) => setNhan(e.target.value)}><option value="">Mọi nhãn hàng</option>{nhanCo.map((b) => <option key={b} value={b}>{b}</option>)}</select>}
        {nhieuDv && <select className="select input" style={{ width: 190 }} value={locDv} title="Lọc theo đơn vị đã khai giá" onChange={(e) => setLocDv(e.target.value as 'tat' | 'cua' | 'cty')}><option value="tat">Giá mọi đơn vị khai</option><option value="cua">Chỉ giá {donVi ? `của ${donVi}` : 'Công ty'}</option>{donVi && <option value="cty">Chỉ giá Công ty</option>}</select>}
        {nhieuDot && <label className="checkbox" style={{ fontSize: 12 }} title="Mặc định chỉ hiện đợt giá đang áp dụng và đợt sắp áp dụng"><input type="checkbox" checked={tatCaDot} onChange={(e) => setTatCaDot(e.target.checked)} /> Tất cả đợt giá</label>}
        <NutLichSuBangGia partnerCode={partnerCode} contractCode={contractCode} />
        {ds.length > 10 && <button type="button" className="btn btn-sm" title={caoHet ? 'Thu bảng về khung cuộn' : 'Hiện cả bảng, không cuộn trong khung'} onClick={() => setCaoHet((x) => !x)}>{caoHet ? <Minimize2 size={13} /> : <Maximize2 size={13} />} {caoHet ? 'Thu khung' : 'Xem cả bảng'}</button>}
        {!readOnly && <span className="hd-khung-nut"><button type="button" className="btn btn-sm btn-primary" onClick={() => onSua({ them: true })}><Plus size={13} /> Thêm giá mua</button><button type="button" className="btn btn-sm" onClick={() => onSua({ excel: true })}><FileUp size={13} /> Nhập Excel</button></span>}
      </>}>
      {/* chưa có dòng giá: một dòng chữ, không vẽ bảng rỗng nhiều cột */}
      {!rows.length && !q.isLoading ? <div className="muted gvc-trong">Chưa có giá mua.</div> : <>
      <div className={`hd-cuon-ngang${caoHet ? '' : ' gvc-cuon'}`}><table className="mh-mini hd-bang-gon hd-bang-rong">
        <thead><tr><th>Mã hàng</th><th>Tên hàng</th><th>ĐVT</th><th className="num">Giá chưa thuế</th><th className="num" title="Thuế suất GTGT đầu vào của mặt hàng">Thuế</th><th className="num" title="Quy đổi: giá chưa thuế × (1 + thuế suất)">Giá gồm thuế</th><th>Hiệu lực từ</th><th>Hiệu lực đến</th><th title="Đơn vị đã khai dòng giá. Công ty = áp mọi đơn vị">Đơn vị khai</th><th>Mã bên NCC</th><th>Tên hàng bên NCC</th><th>Ghi chú</th><th>Người tạo</th><th>Sửa lần cuối</th></tr></thead>
        <tbody>
          {ds.slice(0, gioiHan).map((r) => {
            const g = chuaThue(r);
            return (
              <tr key={r.id ?? `${r.sku}|${r.unit}|${r.validFrom ?? ''}`} className={tot.get(`${r.branchCode ?? ''}|${r.sku}|${r.unit}`) === r ? '' : 'muted'} style={{ cursor: readOnly ? undefined : 'pointer' }} title={readOnly ? undefined : 'Nhấp đúp để sửa giá'} onDoubleClick={() => !readOnly && onSua({ sku: r.sku })}>
                <td className="mono" style={{ color: 'var(--brand-700)' }}>{r.sku}</td><td>{ten.get(r.sku)?.name ?? ''}</td><td>{r.unit}</td>
                <td className="num">{g === null ? <span className="muted">Chưa thiết lập</span> : donGia(g)}</td><td className="num">{loaiCua(r) ? nhanLoai(loaiCua(r)!) : <span className="mh-warn">Chưa chọn</span>}</td><td className="num">{g === null || tyLe(r) === null ? '' : donGia(Math.round(g * (1 + tyLe(r)!) * 100) / 100)}</td><td>{dmy(r.validFrom) || '—'}</td><td>{dmy(r.validTo) || 'Không thời hạn'}</td><td style={{ whiteSpace: 'nowrap' }}>{(r.branchCode ?? '') === donVi ? <b>{tenKhai(r.branchCode)}</b> : <span className="muted">{tenKhai(r.branchCode)}</span>}</td><td className="mono">{r.nccSku || ''}</td><td>{r.nccName || ''}</td><td>{r.note || ''}</td>
                <td style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>{r.createdBy ? `${r.createdBy} · ${new Date(r.createdAt!).toLocaleString('vi-VN', { hour12: false })}` : ''}</td><td style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>{r.updatedBy ? `${r.updatedBy} · ${new Date(r.updatedAt!).toLocaleString('vi-VN', { hour12: false })}` : ''}</td>
              </tr>
            );
          })}
          {ds.length > gioiHan && <tr><td colSpan={14}><button type="button" className="btn btn-xs" onClick={() => setGioiHan((n) => n + 500)}>Hiện thêm {(ds.length - gioiHan).toLocaleString('vi-VN')} dòng</button></td></tr>}
          {!ds.length && <tr><td colSpan={14} className="muted">{q.isLoading ? 'Đang tải…' : rows.length ? 'Không có dòng khớp bộ lọc.' : 'Chưa thiết lập giá mua — bấm "Thêm giá mua" hoặc "Nhập Excel".'}</td></tr>}
        </tbody>
      </table></div>
      </>}
    </KhungDong>
  );
}

/** Khối có tiêu đề bấm để thu gọn / mở; thu gọn vẫn thấy số đếm. */
function KhungDong({ id, tieuDe, dem, mo, onMo, nut, children }: { id: string; tieuDe: string; dem?: string; mo: boolean; onMo: (m: boolean) => void; nut?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className={`hd-khung gvc-khung${mo ? '' : ' dong'}`}>
      <div className="hd-khung-dau">
        <button type="button" className="gvc-dau" aria-expanded={mo} title={mo ? 'Thu gọn khối này' : 'Mở khối này'} onClick={() => onMo(!mo)}>
          <ChevronDown size={16} className="gvc-mui" /><b>{tieuDe}</b>{dem && <span className="gvc-dem">{dem}</span>}
        </button>
        {mo && nut}
      </div>
      {mo && children}
    </section>
  );
}

/** Bảng chính sách gọn: Loại · Nội dung · Phạm vi áp dụng · Hiệu lực · Trạng thái; nhấp đúp mở chính sách. */
function BangChinhSachGon({ policies, onMo, donVi = '', tenDv }: { policies: Policy[]; /** Không có = tab chỉ xem (NT-MH-057). */ onMo?: (p: Policy) => void; donVi?: string; tenDv?: (c: string) => string }) {
  const hn = today();
  const [gomHet, setGomHet] = useState(false);
  // [2026-12-02 06:00 PM Nguyễn Văn Thủy] HD — chỉ giấu chính sách HẾT HẠN; chính sách nháp (Ngừng áp dụng, còn hạn — vd lập từ bản scan) vẫn hiện để kiểm rồi bật (đóng góp)
  const het = (p: Policy) => Boolean(p.validTo && p.validTo < hn);
  const ds = policies.filter((p) => gomHet || !het(p)).sort((a, b) => a.kind.localeCompare(b.kind) || (b.validFrom ?? '').localeCompare(a.validFrom ?? ''));
  return (
    <>
      {policies.some(het) && <label className="checkbox" style={{ fontSize: 12 }}><input type="checkbox" checked={gomHet} onChange={(e) => setGomHet(e.target.checked)} /> Gồm chính sách hết hiệu lực</label>}
      {!policies.length ? <div className="muted gvc-trong">Chưa có chính sách.</div> : <>
      <table className="mh-mini hd-bang-gon">
        <thead><tr><th>Loại chính sách</th><th>Nội dung</th><th>Phạm vi hàng hoá</th><th title="Đơn vị khai / áp dụng chính sách. Công ty = mọi đơn vị">Đơn vị khai</th><th>Hiệu lực</th><th>Trạng thái</th></tr></thead>
        <tbody>
          {ds.map((p) => {
            const st = !p.isActive ? 'Ngừng áp dụng' : p.validTo && p.validTo < hn ? 'Hết hiệu lực' : p.validFrom && p.validFrom > hn ? 'Chưa hiệu lực' : 'Đang hiệu lực';
            const dv = scopeBranches(p.scope);
            return (
              <tr key={p.id} style={{ cursor: onMo ? 'pointer' : undefined }} title={onMo ? 'Nhấp đúp để mở chính sách' : 'Chỉ xem'} onDoubleClick={() => onMo?.(p)}>
                <td><b>{POLICY_LABEL[p.kind]}</b></td><td>{ruleText(p)}</td>
                <td>{[p.scope.sku ? `Mã ${p.scope.sku}` : '', p.scope.brandCode ? `Nhãn ${p.scope.brandCode}` : ''].filter(Boolean).join(' · ') || 'Tất cả hàng hoá'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{!dv.length ? (donVi ? <span className="muted">Công ty</span> : <b>Công ty</b>) : dv.map((c) => <div key={c} className={c === donVi ? '' : 'muted'}>{c === donVi ? <b>{c}</b> : c}{tenDv?.(c) ? ` — ${tenDv(c)}` : ''}</div>)}</td>
                <td>{dmy(p.validFrom) || '—'} – {dmy(p.validTo) || 'Không thời hạn'}</td>
                <td><span className={`badge ${st === 'Đang hiệu lực' ? 'badge-ok' : 'badge-gray'}`}>{st}</span></td>
              </tr>
            );
          })}
          {!ds.length && <tr><td colSpan={6} className="muted">{policies.length ? 'Không có chính sách còn hiệu lực.' : 'Chưa thiết lập chính sách — chọn "+ Thêm chính sách".'}</td></tr>}
        </tbody>
      </table>
      </>}
    </>
  );
}
