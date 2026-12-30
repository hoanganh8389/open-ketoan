// [2026-12-11 08:30 PM Nguyễn Văn Thủy] BGM — Bảng giá mua (MH38): so sánh giá mua các NCC theo hợp đồng, chọn giá rồi tạo đơn đặt nháp (đóng góp)
/**
 * BẢNG GIÁ MUA (MH38) — so sánh giá mua giữa các nhà cung cấp tại MỘT chi nhánh thực hiện, ngày áp dụng giá và SL dự kiến:
 *   - Tổng hợp: ma trận mặt hàng × NCC (đơn giá sau CK, chưa thuế), ô xanh = giá thấp nhất; bấm ô để chọn NCC cho mặt hàng.
 *   - Chi tiết: một mặt hàng, mọi NCC / hợp đồng: giá gốc, CK, giá sau CK, tổng tiền, trạng thái, chênh lệch; NCC bị loại kèm lý do + cách xử lý.
 *   - Tạo đơn đặt hàng: gom các ô đã chọn theo (NCC, hợp đồng) → mỗi nhóm một đơn đặt nháp; chọn giá cao hơn giá thấp nhất phải ghi lý do.
 * Giá lấy từ bảng giá hợp đồng (giá riêng đơn vị → cấp trên → Công ty), CK theo chính sách đang áp — cùng bộ máy tính của đơn đặt.
 */
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, AlertCircle, Info, MinusCircle, Lock, ShoppingCart, RotateCcw } from 'lucide-react';
import { computeDoc, gomDonDat, oSoSanh, soSanhMotNcc, type BoiCanhSoSanh, type KetQuaGia, type PDoc, type Policy } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { Modal } from '@/components/ui';
// [2026-12-11 10:30 PM Nguyễn Văn Thủy] BGM — ô chọn có tìm kiếm dùng chung (chi nhánh theo cây, NCC, mặt hàng, hợp đồng) (đóng góp)
import { BranchPicker } from '@/components/filters';
import { ListPicker, type PickOption } from '@/components/pickers';
import { api, errorText } from '@/lib/api';
import { useCayDonVi } from '@/lib/cayDonVi';
import { workBranch } from '@/lib/workBranch';
import { purchaseApi, today, useNames } from '../du-lieu';
import { xuatExcel } from '../thanh-phan/NhapExcelChung';
import './bang-gia-mua.css';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: bố cục chung như MH11 (ThanhDanhSach): thẻ Tổng hợp · Chi tiết, kỳ áp dụng giá, Mặt hàng · Chi nhánh thực hiện bên trái; Nhà cung cấp · Hợp đồng · Cột hiển thị vào ngăn Bộ lọc (đóng góp)
import { TheDanhSach, ThanhDanhSach, useBoLoc, useNutBang, BangDong } from '@/components/khung';
import { dateTime, num, parseNum } from '@/lib/format';

type Che = 'tong' | 'ct';
type Cot = 'ck' | 'min' | 'minNcc' | 'diff';
interface MatHang { sku: string; name: string; unit: string; tax?: string }
interface Chon { sku: string; partnerCode: string; contractCode: string }
interface DongDon { sku: string; name: string; unit: string; qty: number; partnerCode: string; contractCode: string; base: number; net: number; taxCode?: string; min: number }

const f0 = (n: number) => num(Math.round(n));
/** Đơn giá: giữ tối đa 2 số lẻ như lưới phiếu (vd 16.666,67). */
const fGia = (n: number) => num(n, 2);
// [2026-12-27 07:13 PM Võ Hoàng] PHASE-047 — VFER-017 lát 6: % chiết khấu số lẻ theo ngôn ngữ đang chọn; giờ báo lỗi dd/mm/yyyy HH:mm giờ Việt Nam (đóng góp)
/** % tới 2 chữ số lẻ, dấu thập phân theo ngôn ngữ đang chọn (vi "12,5%", en "12.5%"). */
export const pct = (n: number) => `${num(n, 2)}%`;
const dmy = (d: string) => (d ? d.split('-').reverse().join('/') : '');
// [2026-12-19 11:59 PM Võ Hoàng] PHASE-047 — I18N đợt 2: ô nhập đọc số theo ngôn ngữ đang chọn (parseNum của lib/format), khớp số đang hiện (đóng góp)
const soSL = (s: string | undefined) => { const n = parseNum(String(s ?? '')) ?? 0; return n > 0 ? n : 0; };
const CHE_DS = [['tong', 'Tổng hợp'], ['ct', 'Chi tiết']] as const;
const COT_DS: [Cot, string][] = [['ck', 'Chiết khấu (%)'], ['min', 'Giá thấp nhất'], ['minNcc', 'NCC giá thấp nhất'], ['diff', 'Chênh lệch tổng']];
/** Ô bắt buộc còn trống trên thanh lọc: viền cam như `.bgm-loc .thieu`. */
const THIEU: CSSProperties = { borderColor: '#e08a1e', boxShadow: '0 0 0 2px #fbe3c4' };
const tenNgan = (s: string) => s.replace(/^(công ty|cty)\s+(tnhh|cổ phần|cp)\s*/i, '').trim();

export function BangGiaMuaPage() {
  const qc = useQueryClient();
  const names = useNames();
  const cay = useCayDonVi();
  // [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027: mở từ "giá làm gốc lấy từ" (DM10 / DM14) — ?sku=&ncc=&cn= lọc sẵn: có mã thì xem Chi tiết mã đó (đóng góp)
  const [sp] = useSearchParams();
  const [che, setChe] = useState<Che>(() => (sp.get('sku') ? 'ct' : 'tong'));
  const [branch, setBranch] = useState(() => sp.get('cn') || workBranch.get());
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [ncc, setNcc] = useState(() => sp.get('ncc') ?? '');
  const [tim, setTim] = useState('');
  const [sku, setSku] = useState(() => sp.get('sku') ?? '');
  const [hd, setHd] = useState('');
  const [cot, setCot] = useState<Record<Cot, boolean>>({ ck: false, min: false, minNcc: false, diff: true });
  const [qty, setQty] = useState<Record<string, string>>({});
  const [chon, setChon] = useState<Record<string, Chon>>({});
  const [xacNhan, setXacNhan] = useState(false);
  const [lyDo, setLyDo] = useState('');
  const [loiLyDo, setLoiLyDo] = useState(false);
  const [dangTao, setDangTao] = useState(false);
  const [loiTao, setLoiTao] = useState('');
  const [toast, setToast] = useState<{ text: string; xemDon?: boolean } | null>(null);
  // [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: Mặt hàng, Chi nhánh thực hiện vào ngăn Bộ lọc (bản nháp, áp khi bấm Lọc); đổi chi nhánh bỏ các ô giá đã chọn như trước (đóng góp)
  const bl = useBoLoc({ ncc, hd, tim, sku, branch }, (v) => { setNcc(v.ncc); setHd(v.hd); setTim(v.tim); setSku(v.sku); if (v.branch !== branch) { setBranch(v.branch); setChon({}); } },
    { ncc: '', hd: '', tim: '', sku: '', branch: workBranch.get() });
  const [moCot, setMoCot] = useState(false);
  const nb = useNutBang();
  /** Chép nội dung (báo lỗi, yêu cầu cấp quyền, báo bộ phận hợp đồng) để dán gửi người xử lý. */
  const chep = (noiDung: string, bao: string) => {
    void navigator.clipboard?.writeText(noiDung).then(() => setToast({ text: bao }), () => setToast({ text: `Không chép được — nội dung: ${noiDung}` }));
  };

  // ---- Dữ liệu: bảng giá hợp đồng (mọi NCC), hợp đồng, chính sách, tên mặt hàng
  const q = useQuery({
    queryKey: ['mua-hang', 'bang-gia-mua'],
    queryFn: async () => {
      const [sp, contracts, policies] = await Promise.all([
        purchaseApi.supplierProducts({}),
        purchaseApi.contracts(),
        api.get<Policy[]>('/api/v1/purchase/policies'),
      ]);
      const rows = sp.rows.filter((r) => r.contractCode && r.partnerCode);
      const skus = [...new Set(rows.map((r) => r.sku))];
      const info = skus.length ? await purchaseApi.lookupProducts(skus) : [];
      return { rows, units: sp.units, contracts, policies, info };
    },
  });

  const d = q.data;
  const hangs: MatHang[] = useMemo(() => {
    if (!d) return [];
    const by = new Map(d.info.map((x) => [x.sku, x]));
    return [...new Set(d.rows.map((r) => r.sku))].sort().map((s) => {
      const u = d.units[s] ?? [];
      const unit = u.find((x) => x.isPurchaseDefault)?.unit ?? by.get(s)?.unit ?? d.rows.find((r) => r.sku === s)?.unit ?? '';
      return { sku: s, name: by.get(s)?.name ?? s, unit, tax: by.get(s)?.taxInCode ?? undefined };
    });
  }, [d]);
  const hangCua = useMemo(() => new Map(hangs.map((h) => [h.sku, h])), [hangs]);
  const nccAll = useMemo(() => (d ? [...new Set(d.rows.map((r) => r.partnerCode!))].sort((a, b) => names.partnerName(a).localeCompare(names.partnerName(b))) : []), [d, names]);
  const nccCot = ncc ? nccAll.filter((x) => x === ncc) : nccAll;
  const hdList = useMemo(() => (d ? d.contracts.filter((c) => d.rows.some((r) => r.contractCode === c.code) && (!bl.nhap.ncc || c.partnerCode === bl.nhap.ncc)) : []), [d, bl.nhap.ncc]);
  const dsHang: PickOption[] = useMemo(() => hangs.map((h) => ({ code: h.sku, name: h.name, hint: h.unit })), [hangs]);
  const dsNcc: PickOption[] = useMemo(() => nccAll.map((n) => ({ code: n, name: names.partnerName(n) })), [nccAll, names]);
  const dsHd: PickOption[] = useMemo(() => hdList.map((c) => ({ code: c.code, name: c.name || c.partnerName, hint: c.partnerName })), [hdList]);
  const tenDv = (c: string) => cay.index.get(c)?.name ?? names.branchName(c);

  // [2026-12-14 12:10 PM Nguyễn Văn Thủy] UXMH — so giá tại NGÀY CUỐI của khoảng thời gian áp dụng (mặc định hôm nay): chọn từ ngày cũ đến nay vẫn thấy giá đang hiệu lực, không chỉ giá của ngày đầu; ô không có giá để trống, không dấu — (đóng góp)
  const ctx: BoiCanhSoSanh | null = useMemo(() => {
    if (!d || !branch || !from) return null;
    const rows = hd ? d.rows.filter((r) => r.contractCode === hd) : d.rows;
    return {
      rows, units: d.units, policies: d.policies, branch, branchUp: cay.upOf(branch), date: to || from,
      contracts: d.contracts.map((c) => ({ code: c.code, name: c.name, partnerCode: c.partnerCode, status: c.status, startDate: c.startDate, endDate: c.endDate, branchCodes: c.branchCodes ?? [] })),
      taxOf: (s) => hangCua.get(s)?.tax, tenDv,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, branch, from, to, hd, cay, hangCua]);

  const slCua = (s: string) => soSL(qty[s] ?? '1');
  const slSai = (s: string) => qty[s] !== undefined && soSL(qty[s]) <= 0;

  // ---- Ma trận: mỗi mã × NCC một ô (giá hợp lệ duy nhất hoặc lý do ưu tiên)
  const bang = useMemo(() => {
    if (!ctx) return [];
    return hangs.map((h) => {
      const sl = slCua(h.sku) || 1;
      const o = new Map<string, KetQuaGia>();
      const moi = new Map<string, KetQuaGia[]>();
      for (const n of nccCot) { const kq = soSanhMotNcc(ctx, h.sku, n, sl, h.unit); moi.set(n, kq); o.set(n, oSoSanh(kq)); }
      const ok = [...o.values()].filter((x) => x.code === 'ok');
      const min = ok.length ? Math.min(...ok.map((x) => x.net!)) : 0;
      const max = ok.length ? Math.max(...ok.map((x) => x.net!)) : 0;
      return { h, o, moi, ok, min, max, minNcc: ok.find((x) => x.net === min)?.partnerCode ?? '' };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, hangs, nccCot, qty]);

  const timL = tim.trim().toLowerCase();
  const hien = bang.filter((r) => (r.ok.length || slSai(r.h.sku)) && (!timL || r.h.sku.toLowerCase().includes(timL) || r.h.name.toLowerCase().includes(timL)));

  // ---- Chọn
  const chonCuaMa = (s: string): KetQuaGia | undefined => {
    const c = chon[s]; if (!c) return undefined;
    return bang.find((r) => r.h.sku === s)?.moi.get(c.partnerCode)?.find((x) => x.code === 'ok' && x.contractCode === c.contractCode);
  };
  const datChon = (s: string, k: KetQuaGia) => setChon((m) => {
    const cu = m[s];
    if (cu && cu.partnerCode === k.partnerCode && cu.contractCode === k.contractCode) { const { [s]: _bo, ...con } = m; return con; }
    return { ...m, [s]: { sku: s, partnerCode: k.partnerCode, contractCode: k.contractCode } };
  });
  const chonThapNhat = (chiMa?: string) => setChon((m) => {
    const out = { ...m };
    for (const r of bang) {
      if (chiMa && r.h.sku !== chiMa) continue;
      const k = r.ok.find((x) => x.net === r.min);
      if (k && !slSai(r.h.sku)) out[r.h.sku] = { sku: r.h.sku, partnerCode: k.partnerCode, contractCode: k.contractCode };
    }
    return out;
  });
  const dongDon: DongDon[] = Object.values(chon).flatMap((c) => {
    const r = bang.find((x) => x.h.sku === c.sku); const k = chonCuaMa(c.sku);
    if (!r || !k || slSai(c.sku)) return [];
    return [{ sku: c.sku, name: r.h.name, unit: r.h.unit, qty: slCua(c.sku), partnerCode: c.partnerCode, contractCode: c.contractCode, base: k.base!, net: k.net!, taxCode: k.taxCode, min: r.min }];
  });
  const canLyDo = dongDon.some((x) => x.net > x.min);

  // ---- Điều kiện đủ để so sánh
  const thieu: string[] = [];
  if (!branch) thieu.push('Chi nhánh thực hiện');
  if (!from) thieu.push('Thời gian áp dụng giá');
  if (che === 'ct' && !sku) thieu.push('Mặt hàng');

  const datLai = () => { setNcc(''); setTim(''); setHd(''); setTo(from); };
  const chips: { k: string; v: string; bo: () => void }[] = [];
  if (ncc) chips.push({ k: 'Nhà cung cấp', v: names.partnerName(ncc), bo: () => setNcc('') });
  if (hd) chips.push({ k: 'Hợp đồng', v: hd, bo: () => setHd('') });
  if (che === 'tong' && tim) chips.push({ k: 'Mặt hàng', v: tim, bo: () => setTim('') });

  const dieuKien = [ncc && `NCC: ${names.partnerName(ncc)}`, hd && `Hợp đồng: ${hd}`, che === 'tong' && tim && `Mặt hàng: ${tim}`, branch && `Chi nhánh: ${tenDv(branch)}`, from && `Ngày: ${dmy(to || from)}`].filter(Boolean).join(' · ');
  const tatCa = bang.flatMap((r) => [...r.moi.values()].flat());
  const anQuyen = [...new Map(tatCa.filter((k) => k.code === 'khong_du_quyen').map((k) => [k.contractCode, k])).values()];
  const maAn = bang.filter((r) => !r.ok.length && !slSai(r.h.sku));
  /** Tải lại thất bại khi đang có số cũ: số có thể chưa cập nhật — không dùng để đặt hàng. */
  const loiTaiLai = q.isError && Boolean(d);

  const xuat = () => {
    if (che === 'ct') {
      const r = bang.find((x) => x.h.sku === sku); if (!r) return;
      void xuatExcel(`bang-gia-mua-${sku}.xlsx`, 'Chi tiết', nccCot.flatMap((n) => (r.moi.get(n) ?? []).map((k) => ({
        'Nhà cung cấp': names.partnerName(n), 'Số hợp đồng': k.contractCode, 'Chi nhánh thực hiện': tenDv(branch), 'ĐVT': r.h.unit,
        'Đơn giá gốc': k.base ?? '', 'CK (%)': k.ckPct ?? '', 'Đơn giá sau CK': k.net ?? '', 'SL dự kiến': slCua(sku), 'Tổng tiền sau CK': k.net ? k.net * slCua(sku) : '',
        'Trạng thái': k.code === 'ok' ? 'Còn hiệu lực' : k.msg, 'Ghi chú': k.fix,
      }))));
      return;
    }
    void xuatExcel('bang-gia-mua.xlsx', 'Bảng giá mua', hien.map((r) => ({
      'Mã hàng': r.h.sku, 'Mặt hàng': r.h.name, 'ĐVT': r.h.unit, 'SL dự kiến': slCua(r.h.sku),
      ...Object.fromEntries(nccCot.map((n) => { const k = r.o.get(n)!; return [names.partnerName(n), k.code === 'ok' ? k.net! : k.msg]; })),
      'Giá thấp nhất': r.min || '', 'NCC giá thấp nhất': r.minNcc ? names.partnerName(r.minNcc) : '', 'Chênh lệch tổng': r.ok.length > 1 ? (r.max - r.min) * slCua(r.h.sku) : '',
    })));
  };
  nb.xuat.current = () => { if (ctx && (che === 'tong' ? hien.length : sku)) xuat(); };
  nb.cot.current = () => setMoCot(true);

  // [2026-12-12 10:20 PM Nguyễn Văn Thủy] BGM — một hàm dựng đơn nháp cho cả ô xác nhận lẫn lúc tạo; ô xác nhận chạy đúng bộ tính của phiếu (computeDoc)
  // → đơn giá trước CK, CK %, CK (đ), thành tiền chưa thuế, thuế, phải trả khớp tới đồng với đơn được tạo (trước: lấy đơn giá sau CK đã làm tròn × SL nên lệch) (đóng góp)
  const donNhap = (g: { partnerCode: string; contractCode: string; dong: DongDon[] }, i: number) => ({
    id: `new-bgm-${Date.now()}-${i}`, kind: 'order', status: 'draft', docNo: '', docDate: to || from, branchCode: branch, partnerCode: g.partnerCode, contractCode: g.contractCode,
    priceIncludesVat: false, note: `Lập từ Bảng giá mua${lyDo.trim() && g.dong.some((x) => x.net > x.min) ? ` — Lý do không chọn giá thấp nhất: ${lyDo.trim()}` : ''}`,
    lines: g.dong.map((x, j) => ({ lineKey: `l${j + 1}`, sku: x.sku, name: x.name, unit: x.unit, qty: x.qty, price: x.base, taxCode: x.taxCode ?? 'V08', lineType: 'buy' })),
  }) as unknown as PDoc;
  const duTinh = (doc: PDoc) => { try { return ctx ? computeDoc(doc, ctx.policies, { units: ctx.units }) : null; } catch { return null; } };
  const nhomDon = xacNhan ? gomDonDat(dongDon).map((g, i) => ({ g, kq: duTinh(donNhap(g, i)) })) : [];
  const truocThueNhom = (x: (typeof nhomDon)[number]) => x.kq?.beforeTax ?? x.g.dong.reduce((s, d) => s + d.net * d.qty, 0);
  const tongTruocThue = nhomDon.reduce((t, x) => t + truocThueNhom(x), 0);

  const taoDon = async () => {
    if (canLyDo && !lyDo.trim()) { setLoiLyDo(true); return; }
    setDangTao(true); setLoiTao('');
    const nhom = gomDonDat(dongDon);
    const so: string[] = [];
    try {
      for (const [i, g] of nhom.entries()) {
        const doc = donNhap(g, i);
        const saved = await purchaseApi.save(doc);
        so.push(saved.docNo || saved.id);
      }
      setXacNhan(false); setChon({}); setLyDo('');
      setToast({ text: `Đã tạo ${so.length} đơn đặt hàng nháp: ${so.join(', ')}`, xemDon: true });
      void qc.invalidateQueries({ queryKey: ['mua-hang'] });
    } catch (e) {
      setLoiTao(`${so.length ? `Đã tạo ${so.join(', ')}. ` : ''}${errorText(e)}`);
    } finally { setDangTao(false); }
  };

  // ---- Giao diện
  const chonChe = (k: Che) => { setChe(k); if (k === 'ct' && !sku && hien[0]) setSku(hien[0].h.sku); };

  return (
    <div className="page bgm">
      <PageHeader title="Bảng giá mua" code="MH38" subtitle="So sánh giá mua giữa các nhà cung cấp theo hợp đồng, chọn giá và tạo đơn đặt hàng" helpKey="mua-hang.bang-gia-mua" />

      {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: bố cục chung như MH11 (ThanhDanhSach): thay dải nút đoạn + khung lọc lưới + Bộ lọc nâng cao (đóng góp) */}
      <div className="card">
        <TheDanhSach ds={CHE_DS} chon={che} onChon={chonChe} />
        {/* [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: §3g — Mặt hàng · Chi nhánh thực hiện từ `trai` vào Bộ lọc; Chọn giá thấp nhất vào mũi tên Thêm; Tạo đơn đặt hàng vào thanh "Đã chọn N" (ô giá đã chọn); Xuất Excel / Cột hiển thị nối nút chuẩn của thanh (đóng góp) */}
        <ThanhDanhSach huongDan="mua-hang.bang-gia-mua" inDs={false} lamMoi={() => void q.refetch()} bang={nb}
          ky={{ from, to, onChange: (a, b) => { setFrom(a); setTo(b); } }}
          them={{ luaChon: [{ key: 'thap-nhat', label: 'Chọn giá thấp nhất', onClick: () => { if (bang.some((r) => r.ok.length)) chonThapNhat(che === 'ct' ? sku : undefined); } }] }}
          chon={{ so: Object.keys(chon).length, boChon: () => setChon({}), thaoTac: <button className="btn btn-sm btn-primary" onClick={() => { setXacNhan(true); setLoiTao(''); setLoiLyDo(false); }} disabled={!dongDon.length || loiTaiLai} title={loiTaiLai ? 'Dữ liệu bảng giá chưa tải lại được — thử lại trước khi đặt hàng' : dongDon.length ? 'Xem lại và tạo đơn đặt hàng nháp' : 'Bấm vào ô giá để chọn NCC trước'}><ShoppingCart size={15} /> Tạo đơn đặt hàng ({dongDon.length})</button> }}
          boLoc={bl.boLoc(<>
            {che === 'tong' ? (
              <div className="field"><label>Mặt hàng</label><input className="input" placeholder="Tìm theo mã hoặc tên hàng" value={bl.nhap.tim} onChange={(e) => bl.dat('tim', e.target.value)} /></div>
            ) : (
              <div className="field" style={!bl.nhap.sku ? THIEU : undefined}><label>Mặt hàng <b>*</b></label>
                <ListPicker items={dsHang} value={bl.nhap.sku} onChange={(v) => bl.dat('sku', v)} placeholder="Gõ mã hoặc tên mặt hàng" className="input" emptyText="Không thấy mặt hàng có giá hợp đồng" />
              </div>
            )}
            <div className="field" style={!bl.nhap.branch ? THIEU : undefined}><label>Chi nhánh thực hiện <b>*</b></label>
              <BranchPicker value={bl.nhap.branch} onChange={(v) => bl.dat('branch', v)} activeOnly addable={false} placeholder="Gõ mã hoặc tên chi nhánh" className="input" />
            </div>
            <div className="field"><label>Nhà cung cấp</label>
              <ListPicker items={dsNcc} value={bl.nhap.ncc} onChange={(v) => { bl.dat('ncc', v); bl.dat('hd', ''); }} placeholder="Tất cả" className="input" emptyText="Không thấy nhà cung cấp" />
            </div>
            <div className="field"><label>Hợp đồng</label>
              <ListPicker items={dsHd} value={bl.nhap.hd} onChange={(v) => bl.dat('hd', v)} placeholder="Tất cả hợp đồng" className="input" emptyText="Không thấy hợp đồng" />
            </div>
          </>)} />
      </div>
      {moCot && (
        <Modal small title="Cột hiển thị" onClose={() => setMoCot(false)} footer={null}>
          {COT_DS.map(([k, t]) => (
            <label key={k} className="ck"><input type="checkbox" checked={cot[k]} onChange={(e) => setCot((c) => ({ ...c, [k]: e.target.checked }))} />{t}</label>
          ))}
        </Modal>
      )}

      {(chips.length > 0 || ctx) && (
        <div className="bgm-bar">
          {chips.length > 0 && (
            <div className="bgm-chips">Đang lọc:
              {chips.map((c) => <span key={c.k} className="bgm-chip">{c.k}: <b>{c.v}</b><button onClick={c.bo} title="Bỏ điều kiện lọc này">×</button></span>)}
              <button className="bgm-link" onClick={datLai}>Đặt lại bộ lọc</button>
            </div>
          )}
          <div className="bgm-sp" />
          {ctx && <div className="bgm-legend"><span><i className="min" />Giá thấp nhất</span><span><i className="sel" />Đã chọn</span><span>Đơn giá sau CK, chưa thuế · ngày {dmy(to || from)}</span></div>}
        </div>
      )}

      {q.isError && (
        <HopTT kieu="do" tieuDe="Không tải được dữ liệu bảng giá"
          nut={<><button className="btn btn-primary" onClick={() => void q.refetch()} disabled={q.isFetching} title={q.isFetching ? 'Đang tải lại' : ''}><RotateCcw size={14} /> {q.isFetching ? 'Đang tải lại…' : 'Thử lại'}</button>
            <button className="btn" onClick={() => chep(`Bảng giá mua (MH38) — lỗi tải dữ liệu lúc ${dateTime(new Date())}: ${errorText(q.error)}`, 'Đã chép nội dung lỗi — dán gửi bộ phận hỗ trợ')}>Báo lỗi</button></>}>
          Kết nối tới dữ liệu hợp đồng mua hàng bị gián đoạn ({errorText(q.error)}).{d ? ' Kết quả đang hiển thị có thể chưa cập nhật; không dùng để đặt hàng cho đến khi tải lại thành công.' : ''}
        </HopTT>
      )}
      {(q.isLoading || (!cay.ready && !q.isError)) ? <KhungTai /> : !d ? null : thieu.length ? (
        <HopTT kieu="info" tieuDe="Chưa đủ điều kiện để so sánh giá">
          Cần xác định: <strong>{thieu.join(', ').toLowerCase()}</strong>. Mức giá phụ thuộc vào đơn vị thực hiện, khoảng số lượng và thời điểm áp dụng, nên hệ thống không tự chọn giá khi thiếu điều kiện. Ô còn thiếu được viền cam.
        </HopTT>
      ) : !hangs.length ? (
        <KhongDuLieu text="Chưa có hợp đồng mua hàng nào khai báo bảng giá." />
      ) : che === 'tong' ? (
        hien.length ? (
          <>
          {anQuyen.length > 0 && <HopQuyen ds={anQuyen} tenNcc={names.partnerName} chep={chep} />}
          <div className="bgm-box">
            <div className="bgm-wrap">
              <table className="bgm-tb">{/* vf-ngoai-le: ma trận NCC × mặt hàng (bấm từng ô để chọn giá, cột dính trái) theo mẫu so sánh giá MH39 */}
                <thead><tr>
                  <th className="st1" style={{ width: 110, minWidth: 110 }}>Mã hàng</th>
                  <th className="st2" style={{ width: 240, minWidth: 240 }}>Mặt hàng</th>
                  <th style={{ width: 56 }}>ĐVT</th>
                  <th className="r" style={{ width: 120 }}>SL dự kiến</th>
                  {nccCot.flatMap((n) => [
                    <th key={n} className="r ncc-h" style={{ width: 140, minWidth: 140 }} title={names.partnerName(n)}>{tenNgan(names.partnerName(n))}</th>,
                    ...(cot.ck ? [<th key={`${n}-ck`} className="r" style={{ width: 64 }} title={`Chiết khấu — ${names.partnerName(n)}`}>CK</th>] : []),
                  ])}
                  {cot.min && <th className="r" style={{ width: 130 }}>Giá thấp nhất</th>}
                  {cot.minNcc && <th style={{ width: 180 }}>NCC giá thấp nhất</th>}
                  {cot.diff && <th className="r" style={{ width: 150 }} title="(Giá cao nhất − giá thấp nhất) × SL dự kiến">Chênh lệch tổng</th>}
                </tr></thead>
                <tbody>
                  {hien.map((r) => {
                    const s = r.h.sku; const sai = slSai(s); const c = chon[s];
                    return (
                      <tr key={s}>
                        <td className="st1 ma">{s}</td>
                        <td className="st2 ten" title={r.h.name}><button className="bgm-link" style={{ fontWeight: 400, color: 'inherit' }} onClick={() => { setSku(s); setChe('ct'); }} title="Xem chi tiết so sánh">{r.h.name}</button></td>
                        <td>{r.h.unit}</td>
                        <td className="r"><input className={`input sl${sai ? ' sai' : ''}`} inputMode="decimal" value={qty[s] ?? '1'} onChange={(e) => setQty((m) => ({ ...m, [s]: e.target.value }))} title={sai ? 'Nhập SL dự kiến lớn hơn 0' : 'SL dự kiến — CK bậc số lượng tính theo SL này'} /></td>
                        {nccCot.flatMap((n) => {
                          const k = r.o.get(n)!; const ok = k.code === 'ok' && !sai;
                          const laSel = ok && c?.partnerCode === n && c.contractCode === k.contractCode;
                          const laMin = ok && r.ok.length > 0 && k.net === r.min;
                          const cls = `o r${!ok ? ' khong' : laSel ? ' sel' : laMin ? ' min' : ''}`;
                          return [
                            <td key={n} className={cls} onClick={ok ? () => datChon(s, k) : undefined} title={ok ? `HĐ ${k.contractCode} · giá gốc ${fGia(k.base!)} · CK ${pct(k.ckPct!)} — bấm để ${laSel ? 'bỏ chọn' : 'chọn'}` : `${k.msg}${k.fix ? ` — ${k.fix}` : ''}`}>
                              {ok ? fGia(k.net!) : sai || k.code === 'chua_co_gia' ? '' : k.code === 'khong_ap_dung_dv' ? <span className="bgm-o-ly">Không áp dụng tại CN</span> : NHAN_O[k.code] ? <span className={`bgm-tag ${NHAN_O[k.code]!.c}`}>{k.code === 'khong_du_quyen' && <Lock size={11} style={{ marginRight: 3 }} />}{NHAN_O[k.code]!.t}</span> : k.msg}
                            </td>,
                            ...(cot.ck ? [<td key={`${n}-ck`} className="r ck">{ok && k.ckPct ? pct(k.ckPct) : ''}</td>] : []),
                          ];
                        })}
                        {cot.min && <td className="r gmin">{r.min ? fGia(r.min) : ''}</td>}
                        {cot.minNcc && <td className="ten" title={r.minNcc ? names.partnerName(r.minNcc) : ''}>{r.minNcc ? tenNgan(names.partnerName(r.minNcc)) : ''}</td>}
                        {cot.diff && <td className="r">{r.ok.length > 1 && !sai ? <span className="up">+{f0((r.max - r.min) * slCua(s))}</span> : null}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {maAn.length > 0 && (
              <div className="bgm-an">Ẩn {maAn.length} mặt hàng không có giá dùng được tại {tenDv(branch)} ngày {dmy(to || from)} — <button className="bgm-link" onClick={() => { setSku(maAn[0]!.h.sku); setChe('ct'); }}>xem lý do từng nhà cung cấp</button></div>
            )}
          </div>
          </>
        ) : <KhongDuLieu text={`Chưa có hợp đồng mua hàng nào khai báo giá thỏa mãn các điều kiện đang chọn (${dieuKien}). Thử đổi chi nhánh, số lượng hoặc thời gian áp dụng.`} datLai={datLai} />
      ) : (
        <ChiTiet r={bang.find((x) => x.h.sku === sku)} sl={slCua(sku)} qtyText={qty[sku] ?? '1'} setQty={(v) => setQty((m) => ({ ...m, [sku]: v }))} chonK={chonCuaMa(sku)}
          onChon={(k) => setChon((m) => ({ ...m, [sku]: { sku, partnerCode: k.partnerCode, contractCode: k.contractCode } }))}
          nccCot={nccCot} tenNcc={names.partnerName} tenDv={tenDv(branch)} tenDvMa={tenDv} onDoiDv={(c) => { setBranch(c); setChon({}); }} chep={chep} onMin={() => chonThapNhat(sku)} onTao={() => { setXacNhan(true); setLoiTao(''); setLoiLyDo(false); }} soDong={dongDon.length} />
      )}

      {xacNhan && (
        <Modal wide title="Xác nhận tạo đơn đặt hàng" onClose={() => !dangTao && setXacNhan(false)}
          footer={<>
            <span style={{ marginRight: 'auto', color: 'var(--ink-500)' }}>Tổng cộng (chưa thuế, sau CK) <b style={{ color: 'var(--ink-900)', fontSize: 15 }}>{f0(tongTruocThue)}</b></span>
            <button className="btn" onClick={() => setXacNhan(false)} disabled={dangTao} title={dangTao ? 'Đang tạo đơn' : ''}>Quay lại</button>
            <button className="btn btn-primary" onClick={() => void taoDon()} disabled={dangTao || !dongDon.length} title={dangTao ? 'Đang tạo đơn' : ''}>{dangTao ? 'Đang tạo…' : `Tạo ${gomDonDat(dongDon).length} đơn nháp`}</button>
          </>}>
          <div className="bgm-xn">
            <div style={{ color: 'var(--ink-500)' }}>{tenDv(branch)} · {dmy(to || from)} · mỗi nhà cung cấp + hợp đồng một đơn đặt hàng nháp (giá chưa thuế, CK theo chính sách hợp đồng).</div>
            {nhomDon.map(({ g, kq }) => (
              <div key={`${g.partnerCode}|${g.contractCode}`}>
                <h5>{names.partnerName(g.partnerCode)}<span>Hợp đồng {g.contractCode}</span><em title="Thành tiền chưa thuế, sau CK — đúng số của đơn sẽ tạo">{f0(truocThueNhom({ g, kq }))}</em></h5>
                <div className="tb-wrap">
                  {/* Mọi số chưa thuế (chuẩn của màn): đơn giá trước CK → CK → đơn giá sau CK (ô đã chọn trên bảng) → thành tiền sau CK, khớp lưới đơn đặt hàng */}
                  <BangDong
                    className="bgm-tb"
                    rows={g.dong}
                    rowKey={(x) => x.sku}
                    cot={[
                      { key: 'sku', ten: 'Mã hàng', oClass: () => 'ma', o: (x) => x.sku },
                      { key: 'ten', ten: 'Mặt hàng', oClass: () => 'ten', oTitle: (x) => x.name, o: (x) => x.name },
                      { key: 'sl', ten: 'Số lượng', so: true, o: (x) => num(x.qty) },
                      { key: 'dvt', ten: 'ĐVT', o: (x) => x.unit },
                      { key: 'gia', ten: 'Đơn giá chưa thuế', so: true, title: 'Đơn giá theo hợp đồng, chưa thuế, trước chiết khấu', oTitle: () => 'Đơn giá theo hợp đồng, chưa thuế, trước CK', o: (x) => fGia(x.base) },
                      { key: 'ckp', ten: 'CK %', so: true, o: (x, j) => { const l = kq?.lines[j]; const ck = l ? l.lineDiscount + (l.orderDiscount ?? 0) : null; return l && l.gross ? `${num(Math.round(((ck ?? 0) / l.gross) * 10000) / 100)}%` : ''; } },
                      { key: 'ck', ten: 'CK (đ)', so: true, o: (x, j) => { const l = kq?.lines[j]; const ck = l ? l.lineDiscount + (l.orderDiscount ?? 0) : null; return ck !== null ? f0(ck) : ''; } },
                      { key: 'net', ten: 'Đơn giá sau CK', so: true, oClass: (x) => (x.net > x.min ? 'up' : undefined), oTitle: (x) => (x.net > x.min ? `Cao hơn giá thấp nhất ${fGia(x.min)} / ${x.unit}` : 'Giá thấp nhất'), o: (x) => fGia(x.net) },
                      { key: 'tt', ten: 'Thành tiền chưa thuế (sau CK)', so: true, o: (x, j) => { const l = kq?.lines[j]; return <b>{l ? f0(l.beforeTax) : f0(x.net * x.qty)}</b>; } },
                    ]}
                  />
                </div>
              </div>
            ))}
            {canLyDo && (
              <div style={{ marginTop: 14 }}>
                <label style={{ fontWeight: 600, fontSize: 13 }}>Lý do không chọn giá thấp nhất <b style={{ color: 'var(--bad)' }}>*</b></label>
                <textarea className={`input${loiLyDo && !lyDo.trim() ? ' thieu' : ''}`} value={lyDo} onChange={(e) => { setLyDo(e.target.value); setLoiLyDo(false); }} placeholder="VD: NCC giao nhanh hơn, còn hạn mức công nợ…" />
                {loiLyDo && !lyDo.trim() && <div style={{ color: 'var(--bad)', fontSize: 12 }}>Nhập lý do trước khi tạo đơn.</div>}
              </div>
            )}
            {loiTao && <div className="bgm-tt do" style={{ marginTop: 12 }}><AlertTriangle size={16} /><div>{loiTao}</div></div>}
          </div>
        </Modal>
      )}

      {toast && <div className="bgm-toast" role="status"><div>{toast.text}{toast.xemDon && <>. <Link to="/mua-hang/tong-hop" style={{ color: '#fff', textDecoration: 'underline' }}>Xem đơn</Link></>}</div><button onClick={() => setToast(null)} title="Đóng">×</button></div>}
    </div>
  );
}

// [2026-12-11 11:00 PM Nguyễn Văn Thủy] BGM — 10 trạng thái / ngoại lệ theo mẫu: mỗi hộp nêu nguyên nhân + hướng xử lý + nút làm ngay (đóng góp)
type KieuTT = 'info' | 'xam' | 'vang' | 'do';
const ICON_TT: Record<KieuTT, typeof Info> = { info: Info, xam: MinusCircle, vang: AlertTriangle, do: AlertCircle };
function HopTT({ kieu, icon, tieuDe, children, nut, style }: { kieu: KieuTT; icon?: typeof Info; tieuDe: ReactNode; children?: ReactNode; nut?: ReactNode; style?: CSSProperties }) {
  const I = icon ?? ICON_TT[kieu];
  return (
    <div className={`bgm-tt ${kieu}`} style={style} role={kieu === 'do' ? 'alert' : 'status'}>
      <I size={20} className="bgm-tt-i" />
      <div className="bgm-tt-n"><b>{tieuDe}</b>{children && <div>{children}</div>}{nut && <div className="nut">{nut}</div>}</div>
    </div>
  );
}
const linkHd = (code: string) => `/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(code)}`;

function KhungTai() {
  return (
    <div className="bgm-box" aria-busy="true" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="bgm-sk" style={{ height: 36 }} />
      {[92, 78, 86, 64, 88, 72].map((w, i) => <div key={i} className="bgm-sk" style={{ width: `${w}%` }} />)}
      <span style={{ fontSize: 13, color: 'var(--ink-500)' }}>Đang tải dữ liệu bảng giá từ hợp đồng mua hàng…</span>
    </div>
  );
}

function KhongDuLieu({ text, datLai }: { text: string; datLai?: () => void }) {
  return (
    <HopTT kieu="xam" tieuDe="Không có mức giá phù hợp với bộ lọc"
      nut={<>{datLai && <button className="btn" onClick={datLai}>Đặt lại bộ lọc</button>}<Link className="btn" to="/mua-hang/hop-dong">Đến Hợp đồng mua hàng</Link></>}>{text}</HopTT>
  );
}

/** Nhãn ngắn của ô ma trận khi NCC không có giá dùng được. */
const NHAN_O: Partial<Record<KetQuaGia['code'], { t: string; c: string }>> = {
  het_hieu_luc: { t: 'Hết hiệu lực', c: 'het' }, chua_hieu_luc: { t: 'Chưa hiệu lực', c: 'xam' }, chua_duyet: { t: 'HĐ chưa duyệt', c: 'xam' },
  nhieu_hop_dong: { t: 'Cần làm rõ', c: 'gia' }, khong_du_quyen: { t: 'Không đủ quyền', c: 'xam' }, chua_quy_doi_dvt: { t: 'Khác ĐVT', c: 'lam-ro' },
  gia_khong_hieu_luc: { t: 'Giá hết hạn', c: 'xam' },
};

/** 08 · Không đủ quyền: giá thuộc hợp đồng người xem không được cấp quyền — ẩn, không so sánh. */
function HopQuyen({ ds, tenNcc, chep }: { ds: KetQuaGia[]; tenNcc: (c: string) => string; chep: (t: string, bao: string) => void }) {
  const ten = ds.map((k) => `${k.contractCode} (${tenNcc(k.partnerCode)})`).join(', ');
  return (
    <HopTT kieu="xam" icon={Lock} tieuDe={`${ds.length} mức giá được ẩn do không đủ quyền`}
      nut={<button className="btn" onClick={() => chep(`Đề nghị cấp quyền xem hợp đồng mua hàng: ${ten} — để so sánh giá ở màn Bảng giá mua (MH38).`, 'Đã chép đề nghị cấp quyền — dán gửi quản trị hệ thống')}>Yêu cầu cấp quyền</button>}>
      Bạn chưa được cấp quyền xem hợp đồng {ten}. Giá thuộc hợp đồng này không hiển thị và không tham gia so sánh. Liên hệ quản trị hệ thống để được cấp quyền.
    </HopTT>
  );
}

function ChiTiet({ r, sl, qtyText, setQty, chonK, onChon, nccCot, tenNcc, tenDv, tenDvMa, onDoiDv, chep, onMin, onTao, soDong }: {
  r?: { h: MatHang; moi: Map<string, KetQuaGia[]>; ok: KetQuaGia[]; min: number; max: number };
  sl: number; qtyText: string; setQty: (v: string) => void; chonK?: KetQuaGia; onChon: (k: KetQuaGia) => void;
  nccCot: string[]; tenNcc: (c: string) => string; tenDv: string; tenDvMa: (c: string) => string; onDoiDv: (c: string) => void; chep: (t: string, bao: string) => void;
  onMin: () => void; onTao: () => void; soDong: number;
}) {
  if (!r) return <KhongDuLieu text="Mặt hàng chưa có giá trong bảng giá hợp đồng." />;
  const tat = nccCot.flatMap((n) => r.moi.get(n) ?? []);
  // Ngoại lệ của mặt hàng: không áp dụng tại đơn vị (gợi ý đơn vị có giá), nhiều mức giá, không đủ quyền, khác ĐVT.
  const khongDv = tat.filter((k) => k.code === 'khong_ap_dung_dv');
  const dvGoiY = [...new Set(khongDv.flatMap((k) => k.dvCo ?? []))];
  const nhieu = tat.filter((k) => k.code === 'nhieu_hop_dong');
  const quyen = tat.filter((k) => k.code === 'khong_du_quyen');
  const dvt = tat.filter((k) => k.code === 'chua_quy_doi_dvt');
  const hop = tat.filter((k) => k.code === 'ok' || k.code === 'nhieu_hop_dong');
  const loai = tat.filter((k) => k.code !== 'ok' && k.code !== 'nhieu_hop_dong');
  const nccHop = new Set(r.ok.map((k) => k.partnerCode)).size;
  const sai = sl <= 0;
  const chenh = chonK && chonK.net! > r.min ? chonK.net! - r.min : 0;
  /** Ô của một NCC trong bảng chi tiết: dùng được, đang chọn, thấp nhất, chênh so với giá thấp nhất. */
  const xet = (k: (typeof hop)[number]) => {
    const ok = k.code === 'ok' && !sai;
    const laSel = ok && chonK?.partnerCode === k.partnerCode && chonK.contractCode === k.contractCode;
    const laMin = ok && k.net === r.min;
    return { ok, laSel, laMin, dl: ok ? (k.net! - r.min) * sl : 0 };
  };
  return (
    <>
      {!r.ok.length && khongDv.length > 0 && (
        <HopTT kieu="xam" tieuDe={`${r.h.name} chưa có giá tại ${tenDv}`}
          nut={<>{dvGoiY.slice(0, 3).map((c) => <button key={c} className="btn" onClick={() => onDoiDv(c)}>Đổi sang {tenDvMa(c)}</button>)}<Link className="btn" to="/mua-hang/hop-dong">Đến Hợp đồng mua hàng</Link></>}>
          Các hợp đồng hiện có chỉ khai báo giá cho {dvGoiY.map(tenDvMa).join(', ') || 'đơn vị khác'} ({khongDv.length} hợp đồng: {khongDv.map((k) => k.contractCode).join(', ')}). Giá giữa các đơn vị không được dùng thay cho nhau.
        </HopTT>
      )}
      {nhieu.length > 0 && (
        <HopTT kieu="vang" tieuDe={`Có ${nhieu.length} mức giá cùng thỏa mãn điều kiện`}
          nut={<><Link className="btn" to={linkHd(nhieu[0]!.contractCode)}>Xem hợp đồng</Link>
            <button className="btn" onClick={() => chep(`Bảng giá mua — ${r.h.sku} ${r.h.name}, ${tenNcc(nhieu[0]!.partnerCode)}, ${tenDv}: ${nhieu[0]!.fix}`, 'Đã chép nội dung — dán gửi bộ phận hợp đồng')}>Báo bộ phận hợp đồng</button></>}>
          {tenNcc(nhieu[0]!.partnerCode)}, {tenDv}, SL {num(sl)} {r.h.unit}: {nhieu[0]!.fix.replace(/ Phần mềm không tự chọn.*$/, '')} Hệ thống không tự chọn mức giá; các mức giá được tách khỏi so sánh cho đến khi xác nhận hợp đồng áp dụng (lọc theo Số hợp đồng).
          <div className="bgm-tt-ghi"><span className="bgm-tag gia">Cần làm rõ</span>Quy tắc ưu tiên khi nhiều mức giá cùng thỏa mãn</div>
        </HopTT>
      )}
      {quyen.length > 0 && <HopQuyen ds={quyen} tenNcc={tenNcc} chep={chep} />}
      {dvt.length > 0 && (
        <HopTT kieu="vang" tieuDe={`${dvt.length} mức giá không cùng cơ sở so sánh`}
          nut={<><Link className="btn" to={linkHd(dvt[0]!.contractCode)}>Xem hợp đồng</Link><Link className="btn" to="/danh-muc/mat-hang">Khai báo quy đổi ĐVT</Link></>}>
          Các mức giá sau được tách khỏi so sánh:
          <ul className="bgm-ds">{dvt.map((k) => <li key={k.contractCode}>{tenNcc(k.partnerCode)} — HĐ {k.contractCode}: {k.fix}</li>)}</ul>
        </HopTT>
      )}
      <div className="bgm-cards">
        <div className="bgm-card"><div className="k">NCC có giá phù hợp</div><div className="v">{nccHop}/{nccCot.length}</div><div className="s">{r.h.sku} — {r.h.name}</div></div>
        <div className="bgm-card"><div className="k">Giá mua thấp nhất</div><div className="v min">{r.min ? fGia(r.min) : ''}</div><div className="s">/ {r.h.unit}, sau CK, chưa thuế</div></div>
        <div className="bgm-card"><div className="k">Giá mua cao nhất</div><div className="v">{r.max ? fGia(r.max) : ''}</div><div className="s">/ {r.h.unit}</div></div>
        <div className="bgm-card"><div className="k">Chênh lệch tổng ({num(sl)} {r.h.unit})</div>
          <div className="v up">{r.ok.length > 1 ? `+${f0((r.max - r.min) * sl)}` : ''}</div>
          <div className="s">{r.ok.length > 1 && r.min ? `+${pct(((r.max - r.min) / r.min) * 100)} so với giá thấp nhất` : 'Cần ít nhất 2 NCC có giá'}</div></div>
      </div>
      <div className="bgm-box">
        <div className="bgm-foot" style={{ borderTop: 0, borderBottom: '1px solid var(--line)', background: 'var(--surface)' }}>
          <span>SL dự kiến</span>
          <input className={`input${sai ? ' thieu' : ''}`} style={{ width: 110, textAlign: 'right' }} inputMode="decimal" value={qtyText} onChange={(e) => setQty(e.target.value)} title="CK bậc số lượng tính theo SL này" />
          <span style={{ color: 'var(--ink-500)' }}>{r.h.unit} · Chi nhánh thực hiện: {tenDv}</span>
        </div>
        {sai && <HopTT kieu="info" style={{ margin: '10px 14px' }} tieuDe="Chưa đủ điều kiện để so sánh giá">Cần xác định: <strong>số lượng dự kiến</strong>. Mức giá phụ thuộc vào đơn vị thực hiện, khoảng số lượng và thời điểm áp dụng, nên hệ thống không tự chọn giá khi thiếu điều kiện. Ô còn thiếu được viền cam.</HopTT>}
        <div className="bgm-wrap" style={{ maxHeight: 'none' }}>
          <BangDong
            className="bgm-tb"
            rows={[...hop].sort((x, y) => (x.net ?? 0) - (y.net ?? 0))}
            rowKey={(k) => `${k.partnerCode}|${k.contractCode}`}
            rowClass={(k) => { const { laSel, laMin } = xet(k); return `${laSel ? 'chon' : ''}${laMin ? ' thap' : ''}`.trim() || undefined; }}
            onRowClick={(k) => { if (xet(k).ok) onChon(k); }}
            trong={<span style={{ color: 'var(--ink-500)' }}>Không NCC nào có giá hợp lệ tại {tenDv}.</span>}
            cot={[
              { key: 'chon', ten: 'Chọn', rong: 56, o: (k) => { const { ok, laSel } = xet(k); return <span style={{ display: 'block', textAlign: 'center' }}><input type="radio" checked={Boolean(laSel)} disabled={!ok} onChange={() => onChon(k)} title={ok ? 'Chọn NCC này' : k.fix} /></span>; } },
              { key: 'ncc', ten: 'Nhà cung cấp', oClass: () => 'ten', oTitle: (k) => tenNcc(k.partnerCode), o: (k) => tenNcc(k.partnerCode) },
              { key: 'hd', ten: 'Số hợp đồng', o: (k) => <Link className="hd" to={`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(k.contractCode)}`} onClick={(e) => e.stopPropagation()}>{k.contractCode}</Link> },
              { key: 'cn', ten: 'Chi nhánh thực hiện', o: () => tenDv },
              { key: 'dvt', ten: 'ĐVT', o: () => r.h.unit },
              { key: 'khoang', ten: 'Khoảng SL', so: true, title: 'Bậc số lượng của chính sách CK đang áp theo SL dự kiến', o: (k) => k.khoangSL || 'Mọi SL' },
              { key: 'goc', ten: 'Đơn giá gốc', so: true, o: (k) => <>{k.base ? fGia(k.base) : ''}{k.gomThue && <span className="bgm-vat" title="Giá khai báo trên hợp đồng đã gồm VAT — phần mềm quy về giá chưa VAT để so sánh cùng cơ sở">quy từ giá gồm VAT</span>}</> },
              { key: 'ck', ten: 'CK', so: true, o: (k) => (k.ckPct ? pct(k.ckPct) : '0%') },
              { key: 'net', ten: 'Đơn giá sau CK', so: true, oClass: (k) => (xet(k).laMin ? 'gmin' : undefined), o: (k) => (k.net ? fGia(k.net) : '') },
              { key: 'sl', ten: 'SL dự kiến', so: true, o: () => num(sl) },
              { key: 'tong', ten: 'Tổng tiền sau CK', so: true, o: (k) => (k.net ? f0(k.net * sl) : '') },
              { key: 'tt', ten: 'Trạng thái', o: (k) => (k.code === 'ok' ? <span className="bgm-tag ok">Còn hiệu lực</span> : <span className="bgm-tag gia" title={k.fix}>Cần làm rõ</span>) },
              { key: 'cl', ten: 'Chênh lệch tổng', so: true, o: (k) => { const { ok, dl } = xet(k); return !ok ? '' : dl > 0 ? <span className="up">+{f0(dl)} (+{pct((dl / (r.min * sl)) * 100)})</span> : <span className="gmin">Thấp nhất</span>; } },
            ]}
          />
        </div>
        <div className="bgm-foot">
          <span>Đã chọn: {chonK ? <b>{tenNcc(chonK.partnerCode)} · {f0(chonK.net! * sl)}</b> : <span style={{ color: 'var(--ink-500)' }}>chưa chọn</span>}</span>
          {chenh > 0 && <span className="canh"><AlertTriangle size={13} style={{ verticalAlign: -2 }} /> Cao hơn giá thấp nhất {f0(chenh)} / {r.h.unit} ({f0(chenh * sl)} cho cả đơn). Cần nhập lý do khi tạo đơn.</span>}
          <div className="bgm-sp" style={{ flex: 1 }} />
          <button className="btn" onClick={onMin} disabled={!r.ok.length || sai} title={r.ok.length ? 'Chọn NCC giá thấp nhất' : 'Chưa có giá để chọn'}>Chọn giá thấp nhất</button>
          <button className="btn btn-primary" onClick={onTao} disabled={!soDong} title={soDong ? 'Xem lại và tạo đơn đặt hàng nháp' : 'Chọn một NCC trước'}><ShoppingCart size={15} /> Tạo đơn đặt hàng ({soDong})</button>
        </div>
        {loai.length > 0 && (
          <div className="bgm-loai">
            <h4>Nhà cung cấp không đưa vào so sánh ({loai.length})</h4>
            <ul>{loai.map((k) => (
              <li key={`${k.partnerCode}|${k.contractCode}`}><b>{tenNcc(k.partnerCode)}</b>{k.contractCode ? ` · HĐ ${k.contractCode}` : ''} — <span className={`bgm-tag ${NHAN_O[k.code]?.c ?? 'xam'}`}>{NHAN_O[k.code]?.t ?? k.msg}</span> <span className="fix">{k.fix}</span>
                {k.contractCode && k.code !== 'khong_du_quyen' && <> <Link className="bgm-link" to={linkHd(k.contractCode)}>Xem hợp đồng</Link></>}
                {k.code === 'khong_ap_dung_dv' && (k.dvCo ?? []).slice(0, 2).map((c) => <span key={c}> · <button className="bgm-link" onClick={() => onDoiDv(c)}>Đổi sang {tenDvMa(c)}</button></span>)}</li>
            ))}</ul>
          </div>
        )}
      </div>
    </>
  );
}
