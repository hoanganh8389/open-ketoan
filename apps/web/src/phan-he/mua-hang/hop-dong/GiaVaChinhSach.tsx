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
import { BadgePercent, Building2, ChevronDown, FileUp, Maximize2, Minimize2, Plus, Tags } from 'lucide-react';
import { ChipLoc } from '@/components/ChipLoc';
import { DanhSachDonViCay } from '@/components/ChonDonViCay';
import { GoiY } from '@/components/GoiY';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useWorkBranch } from '@/lib/workBranch';
import { Modal } from '@/components/ui';
import { Link, useNavigate } from 'react-router-dom';
import { NutThemCs, duongChiTietCs } from '../chinh-sach/NutThemCs';
import { KIND_HINT } from '../chinh-sach/quyTac';
import { TEN_TRANG_THAI, badgeTrangThai, trangThaiCs } from '../chinh-sach/trang-thai';
import { nhanLoai, useLoaiThue } from '@/lib/thueGtgt';
import { price as donGia, num, dateTime } from '@/lib/format';
import { ruleText } from '../chinh-sach/quyTac';
import { dmy } from '../chung';
import { Loading } from '@/components/ui';
import { P, purchaseApi, today, useMuaHang } from '../du-lieu';
import { PolicyForm, newPolicy } from '../chinh-sach/PolicyForm';
import { QuetCs } from '../chinh-sach/QuetCs';
import { duongTaoDon, taoDonDuoc } from '../chinh-sach/don-dat';
import { CONTRACT_KINDS, PolicyBlock } from '../chinh-sach/PolicyBlock';
import { BangGiaMua } from '../thanh-phan/BangGiaMua';
import { NutLichSuBangGia } from '../gia-mua/LichSuBangGia';
import { CongNoDieuKhoan, DIEU_KHOAN_TT } from './CongNoDieuKhoan';
import { BangDong } from '@/components/khung';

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
  const [quet, setQuet] = useState(false);
  // [2026-11-30 03:00 AM Nguyễn Văn Thủy] GĐ14 tài liệu 31 §2.1: một bảng một lúc — Giá mua | Chính sách (đóng góp)
  const [suaGia, setSuaGia] = useState<{ them?: boolean; excel?: boolean; sku?: string } | null>(null);
  // [2026-11-30 10:00 AM Nguyễn Văn Thủy] GĐ16: KHAI GIÁ VÀ CHÍNH SÁCH THEO HỢP ĐỒNG TỪ CẤP CHI NHÁNH — chọn đơn vị đang khai ('' = Công ty, áp mọi đơn vị);
  // thấy giá / chính sách các đơn vị khác đã khai (chỉ xem), cột Đơn vị khai. Mặc định: ?donvi trên địa chỉ, rồi đơn vị đang làm việc (trừ cấp Công ty) (đóng góp)
  const cay = useCayDonVi();
  const work = useWorkBranch();
  const [donVi, setDonVi] = useState(() => new URLSearchParams(window.location.search).get('donvi') ?? '');
  const daDat = useRef(Boolean(new URLSearchParams(window.location.search).get('donvi')));
  const chiGom = useMemo(() => cay.phamVi(phamVi), [cay, phamVi]);
  useEffect(() => { if (daDat.current || !cay.ready || !work) return; daDat.current = true; if (cay.index.get(work)?.parentCode && (!chiGom || chiGom.includes(work))) setDonVi(work); }, [cay.ready, work]); // eslint-disable-line react-hooks/exhaustive-deps
  const tenDv = (c: string) => cay.index.get(c)?.name ?? '';
  const [moChon, setMoChon] = useState(0);
  const [moKhoi, setMoKhoi] = useState({ gia: true, cs: true });
  const giaQ = useQuery({ queryKey: ['mua-hang', 'supplier-products', partnerCode, ''], enabled: Boolean(contractCode), queryFn: () => purchaseApi.supplierProducts({ partnerCode, withGeneral: true }) });
  const soDongGia = (giaQ.data?.rows ?? []).filter((r) => r.partnerCode === partnerCode && (r.contractCode ?? '') === contractCode).length;
  const nhanDv = donVi ? `${donVi} — ${tenDv(donVi)}` : 'Công ty (áp mọi đơn vị)';
  const reload = () => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] }); void refresh(); };
  if (!mh) return <Loading />;
  const policies = mh.policies.filter((p) => p.scope.partnerCode === partnerCode && (p.scope.contractCode ?? '') === contractCode);
  const csHd = policies.filter((p) => KINDS.includes(p.kind));
  const moVaCuon = (id: string) => { setMoKhoi((s) => ({ ...s, [id === 'gvc-gia' ? 'gia' : 'cs']: true })); window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); };
  const add = (k: PolicyKind, rule?: Record<string, unknown>) => setPol({ ...newPolicy(k, { partnerCode, ...(contractCode ? { contractCode } : {}), ...(contractCode && donVi ? { branchCodes: [donVi] } : {}) }, rule), ...(start ? { validFrom: start } : {}), ...(end ? { validTo: end } : {}) });
  if (contractCode) return (
    <div>
      {dau}
      <div className="tlc hd-khai-dv">
        <ChipLoc moNgoai={moChon} icon={<Building2 size={14} />} nhan="Khai giá và chính sách cho" giaTri={nhanDv} rong={380} title="Đơn vị đang khai giá mua và chính sách của hợp đồng. Công ty = áp mọi đơn vị; chi nhánh khai riêng thì phiếu của chi nhánh (và đơn vị cấp dưới) ưu tiên giá, chính sách đó">
          {(dong) => <DanhSachDonViCay value={donVi} allowed={chiGom} dauDs={{ nhan: 'Công ty (áp mọi đơn vị)', onClick: () => { setDonVi(''); dong(); } }} onPick={(c) => { setDonVi(c); dong(); }} />}
        </ChipLoc>
        {!readOnly && <button type="button" className="btn btn-sm btn-primary" title="Chọn chi nhánh / đơn vị để khai giá mua, chính sách riêng của đơn vị đó" onClick={() => setMoChon((n) => n + 1)}><Building2 size={13} /> {donVi ? 'Chuyển sang đơn vị khác' : 'Chuyển sang khai cho đơn vị'}</button>}
        {donVi && <button type="button" className="btn btn-sm" title="Khai giá, chính sách chung của Công ty (áp mọi đơn vị)" onClick={() => setDonVi('')}>Về khai giá Công ty</button>}
      </div>
      {donVi
        ? <div className="alert alert-warn hd-khai-canh"><b>Đang khai cho đơn vị {nhanDv}</b> — giá, chính sách thêm mới chỉ thuộc đơn vị này (và đơn vị cấp dưới). Dòng của đơn vị khác hiện mờ; cột Đơn vị khai đổi được khi sửa bảng giá.</div>
        : <GoiY style={{ marginBottom: 8 }}>Đang khai giá <b>Công ty</b> (áp mọi đơn vị). Chi nhánh có giá, chính sách riêng: bấm <b>Chuyển sang khai cho đơn vị</b> rồi chọn chi nhánh.</GoiY>}
      {!readOnly && <DuaGiaVaoHd partnerCode={partnerCode} contractCode={contractCode} onDone={reload} />}
      {/* [2026-12-03 09:00 AM Nguyễn Văn Thủy] HD — đóng / mở thông minh: dải nhảy nhanh Giá mua · Chính sách; mỗi khối thu gọn được (thu gọn vẫn thấy số dòng);
          bảng giá nhiều dòng cuộn trong khung — không phải kéo hết bảng giá mới tới chính sách (đóng góp) */}
      <div className="gvc-nhay">
        <span className="muted">Đi tới:</span>
        <button type="button" className="gvc-chip" onClick={() => moVaCuon('gvc-gia')}><Tags size={13} /> Giá mua <b>{soDongGia}</b></button>
        <button type="button" className="gvc-chip" onClick={() => moVaCuon('gvc-cs')}><BadgePercent size={13} /> Chính sách mua hàng <b>{csHd.length}</b></button>
      </div>
      <BangGiaGon partnerCode={partnerCode} contractCode={contractCode} readOnly={readOnly} donVi={donVi} tenDv={tenDv} onSua={(x) => setSuaGia(x)} mo={moKhoi.gia} onMo={(m) => setMoKhoi((s) => ({ ...s, gia: m }))} />
      <KhungDong id="gvc-cs" tieuDe="Chính sách mua hàng" dem={`${csHd.length} chính sách`} mo={moKhoi.cs} onMo={(m) => setMoKhoi((s) => ({ ...s, cs: m }))}
        nut={!readOnly && <NutThemCs nho kinds={KINDS} hint={KIND_HINT} onPick={(k, rule) => { setMoKhoi((s) => ({ ...s, cs: true })); add(k, rule); }} onScan={() => setQuet(true)} />}>
        <BangChinhSachGon policies={csHd} donVi={donVi} tenDv={tenDv} onSua={readOnly ? undefined : (p) => setPol(p)} />
      </KhungDong>
      {suaGia && <Modal wide title={`Giá mua — hợp đồng ${contractCode} · khai cho ${nhanDv}`} onClose={() => { setSuaGia(null); reload(); }} footer={<button type="button" className="btn" onClick={() => { setSuaGia(null); reload(); }}>Đóng</button>}>
        <div style={{ gridColumn: '1 / -1', minWidth: 0 }}><BangGiaMua partnerCode={partnerCode} contractCode={contractCode} gomThue={gomThue} brands={brands} skus={skus} data={mh} onChanged={reload} batDauSua={suaGia.them} moExcel={suaGia.excel} timSan={suaGia.sku} donVi={donVi} tenDv={tenDv} chiGom={chiGom} /></div>
      </Modal>}
      {quet && <QuetCs partnerCode={partnerCode} contractCode={contractCode} kinds={KINDS} all={mh.policies} onClose={() => setQuet(false)} onDone={reload} />}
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
          <PolicyBlock policies={policies} kinds={KINDS} onAdd={(k, _ks, rule) => add(k, rule)} onEdit={(p) => setPol(p)} onScan={() => setQuet(true)} />
        </fieldset>
      </section>
      {quet && <QuetCs partnerCode={partnerCode} contractCode={contractCode} kinds={KINDS} all={mh.policies} onClose={() => setQuet(false)} onDone={reload} />}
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
      {!rows.length && !q.isLoading ? <div className="muted gvc-trong">Chưa thiết lập giá mua{readOnly ? '' : ' — bấm "Thêm giá mua" hoặc "Nhập Excel"'}.</div> : <>
      <div className={`hd-cuon-ngang${caoHet ? '' : ' gvc-cuon'}`}><BangDong
        className="hd-bang-gon hd-bang-rong"
        rows={ds.slice(0, gioiHan)}
        rowKey={(r) => r.id ? String(r.id) : `${r.sku}|${r.unit}|${r.validFrom ?? ''}`}
        rowClass={(r) => (tot.get(`${r.branchCode ?? ''}|${r.sku}|${r.unit}`) === r ? undefined : 'muted')}
        rowTitle={() => (readOnly ? undefined : 'Nhấp đúp để sửa giá')}
        onRowDoubleClick={readOnly ? undefined : (r) => onSua({ sku: r.sku })}
        trong={q.isLoading ? 'Đang tải…' : rows.length ? 'Không có dòng khớp bộ lọc.' : 'Chưa thiết lập giá mua — bấm "Thêm giá mua" hoặc "Nhập Excel".'}
        dongThem={ds.length > gioiHan ? <tr><td colSpan={14}><button type="button" className="btn btn-xs" onClick={() => setGioiHan((n) => n + 500)}>Hiện thêm {num(ds.length - gioiHan)} dòng</button></td></tr> : null}
        cot={[
          { key: 'sku', ten: 'Mã hàng', oClass: () => 'mono', o: (r) => <span style={{ color: 'var(--brand-700)' }}>{r.sku}</span> },
          { key: 'ten', ten: 'Tên hàng', o: (r) => ten.get(r.sku)?.name ?? '' },
          { key: 'dvt', ten: 'ĐVT', o: (r) => r.unit },
          { key: 'gia', ten: 'Giá chưa thuế', so: true, o: (r) => { const g = chuaThue(r); return g === null ? <span className="muted">Chưa thiết lập</span> : donGia(g); } },
          { key: 'thue', ten: 'Thuế', so: true, title: 'Thuế suất GTGT đầu vào của mặt hàng', o: (r) => loaiCua(r) ? nhanLoai(loaiCua(r)!) : <span className="mh-warn">Chưa chọn</span> },
          { key: 'gom', ten: 'Giá gồm thuế', so: true, title: 'Quy đổi: giá chưa thuế × (1 + thuế suất)', o: (r) => { const g = chuaThue(r); return g === null || tyLe(r) === null ? '' : donGia(Math.round(g * (1 + tyLe(r)!) * 100) / 100); } },
          { key: 'tu', ten: 'Hiệu lực từ', o: (r) => dmy(r.validFrom) || '—' },
          { key: 'den', ten: 'Hiệu lực đến', o: (r) => dmy(r.validTo) || 'Không thời hạn' },
          { key: 'dv', ten: 'Đơn vị khai', title: 'Đơn vị đã khai dòng giá. Công ty = áp mọi đơn vị', o: (r) => (r.branchCode ?? '') === donVi ? <b>{tenKhai(r.branchCode)}</b> : <span className="muted">{tenKhai(r.branchCode)}</span> },
          { key: 'nccsku', ten: 'Mã bên NCC', oClass: () => 'mono', o: (r) => r.nccSku || '' },
          { key: 'nccten', ten: 'Tên hàng bên NCC', o: (r) => r.nccName || '' },
          { key: 'gc', ten: 'Ghi chú', o: (r) => r.note || '' },
          { key: 'tao', ten: 'Người tạo', o: (r) => <span style={{ fontSize: 11.5 }}>{r.createdBy ? `${r.createdBy} · ${dateTime(r.createdAt!)}` : ''}</span> },
          { key: 'sua', ten: 'Sửa lần cuối', o: (r) => <span style={{ fontSize: 11.5 }}>{r.updatedBy ? `${r.updatedBy} · ${dateTime(r.updatedAt!)}` : ''}</span> },
        ]}
      /></div>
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
function BangChinhSachGon({ policies, onSua, donVi = '', tenDv }: { policies: Policy[]; onSua?: (p: Policy) => void; donVi?: string; tenDv?: (c: string) => string }) {
  const hn = today();
  const navigate = useNavigate();
  const [gomHet, setGomHet] = useState(false);
  // [2026-12-02 06:00 PM Nguyễn Văn Thủy] HD — chỉ giấu chính sách HẾT HẠN; chính sách nháp (Ngừng áp dụng, còn hạn — vd lập từ bản scan) vẫn hiện để kiểm rồi bật (đóng góp)
  const het = (p: Policy) => Boolean(p.validTo && p.validTo < hn);
  const ds = policies.filter((p) => gomHet || !het(p)).sort((a, b) => a.kind.localeCompare(b.kind) || (b.validFrom ?? '').localeCompare(a.validFrom ?? ''));
  return (
    <>
      {policies.some(het) && <label className="checkbox" style={{ fontSize: 12 }}><input type="checkbox" checked={gomHet} onChange={(e) => setGomHet(e.target.checked)} /> Gồm chính sách hết hiệu lực</label>}
      {!policies.length ? <div className="muted gvc-trong">Chưa thiết lập chính sách — chọn "+ Thêm chính sách".</div> : <>
      <BangDong
        className="hd-bang-gon"
        rows={ds}
        rowKey={(p) => String(p.id)}
        rowTitle={() => 'Bấm đúp để mở chi tiết chính sách (trình duyệt / duyệt ở đó)'}
        onRowDoubleClick={(p) => navigate(duongChiTietCs(p))}
        trong={policies.length ? 'Không có chính sách còn hiệu lực.' : 'Chưa thiết lập chính sách — chọn "+ Thêm chính sách".'}
        cot={[
          // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — chính sách nháp (chưa duyệt) trong hợp đồng (đóng góp)
          { key: 'ma', ten: 'Mã', oClass: () => 'mono', o: (p) => <><Link to={duongChiTietCs(p)}>{p.code}</Link></> },
          { key: 'loai', ten: 'Loại chính sách', o: (p) => <><b>{POLICY_LABEL[p.kind]}</b></> },
          { key: 'nd', ten: 'Nội dung', o: (p) => ruleText(p) },
          { key: 'pv', ten: 'Phạm vi hàng hoá', o: (p) => [p.scope.sku ? `Mã ${p.scope.sku}` : '', p.scope.brandCode ? `Nhãn ${p.scope.brandCode}` : ''].filter(Boolean).join(' · ') || 'Tất cả hàng hoá' },
          { key: 'dv', ten: 'Đơn vị khai', title: 'Đơn vị khai / áp dụng chính sách. Công ty = mọi đơn vị', o: (p) => { const dv = scopeBranches(p.scope); return !dv.length ? (donVi ? <span className="muted">Công ty</span> : <b>Công ty</b>) : dv.map((c) => <div key={c} className={c === donVi ? '' : 'muted'}>{c === donVi ? <b>{c}</b> : c}{tenDv?.(c) ? ` — ${tenDv(c)}` : ''}</div>); } },
          { key: 'hl', ten: 'Hiệu lực', o: (p) => <>{dmy(p.validFrom) || '—'} – {dmy(p.validTo) || 'Không thời hạn'}</> },
          { key: 'tt', ten: 'Trạng thái', o: (p) => { const st = trangThaiCs(p, hn); return <><span className={`cstm-tt ${badgeTrangThai(st)}`}>{TEN_TRANG_THAI[st]}</span></>; } },
          { key: 'nut', ten: '', o: (p) => <><span className="cs-nut-dong">{taoDonDuoc(p) && <Link className="cstm-link" to={duongTaoDon(p)} title="Lập đơn đặt hàng điền sẵn theo chính sách">Đặt hàng</Link>}{onSua && p.docStatus !== 'pending' && <button type="button" className="cstm-link" onClick={(e) => { e.stopPropagation(); onSua(p); }}>Sửa</button>}</span></> },
        ]}
      />
      </>}
    </>
  );
}
