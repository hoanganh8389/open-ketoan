// [2026-12-11 08:30 PM Nguyễn Văn Thủy] BGM — Bảng giá mua (MH38): so sánh giá mua các NCC theo hợp đồng, chọn giá rồi tạo đơn đặt nháp (đóng góp)
/**
 * BẢNG GIÁ MUA (MH38) — so sánh giá mua giữa các nhà cung cấp tại MỘT chi nhánh thực hiện, ngày áp dụng giá và SL dự kiến:
 *   - Tổng hợp: ma trận mặt hàng × NCC (đơn giá sau CK, chưa thuế), ô xanh = giá thấp nhất; bấm ô để chọn NCC cho mặt hàng.
 *   - Chi tiết: một mặt hàng, mọi NCC / hợp đồng: giá gốc, CK, giá sau CK, tổng tiền, trạng thái, chênh lệch; NCC bị loại kèm lý do + cách xử lý.
 *   - Tạo đơn đặt hàng: gom các ô đã chọn theo (NCC, hợp đồng) → mỗi nhóm một đơn đặt nháp; chọn giá cao hơn giá thấp nhất phải ghi lý do.
 * Giá lấy từ bảng giá hợp đồng (giá riêng đơn vị → cấp trên → Công ty), CK theo chính sách đang áp — cùng bộ máy tính của đơn đặt.
 */
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, SlidersHorizontal, AlertTriangle, AlertCircle, Info, MinusCircle, Lock, ShoppingCart, RotateCcw } from 'lucide-react';
import { giaNoiBo, gomDonDat, oSoSanh, soSanhMotNcc, type GiaNoiBo, type LanNhapNoiBo, type BoiCanhSoSanh, type KetQuaGia, type PDoc, type Policy } from '@bizcity/mua-hang-domain';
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

type Che = 'tong' | 'ct';
type Cot = 'ck' | 'min' | 'minNcc' | 'diff' | 'noiBo';
interface MatHang { sku: string; name: string; unit: string; tax?: string }
interface Chon { sku: string; partnerCode: string; contractCode: string }
interface DongDon { sku: string; name: string; unit: string; qty: number; partnerCode: string; contractCode: string; base: number; net: number; taxCode?: string; min: number }

const f0 = (n: number) => Math.round(n).toLocaleString('vi-VN');
const pct = (n: number) => `${String(Math.round(n * 100) / 100).replace('.', ',')}%`;
/** % một chữ số lẻ (so sánh nội bộ vs NCC — đọc nhanh). */
const pct1 = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')}%`;
const dmy = (d: string) => (d ? d.split('-').reverse().join('/') : '');
const soSL = (s: string | undefined) => { const n = Number(String(s ?? '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };
const tenNgan = (s: string) => s.replace(/^(công ty|cty)\s+(tnhh|cổ phần|cp)\s*/i, '').trim();

export function BangGiaMuaPage() {
  const qc = useQueryClient();
  const names = useNames();
  const cay = useCayDonVi();
  const [che, setChe] = useState<Che>('tong');
  const [branch, setBranch] = useState(() => workBranch.get());
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [ncc, setNcc] = useState('');
  const [tim, setTim] = useState('');
  const [sku, setSku] = useState('');
  const [hd, setHd] = useState('');
  const [nangCao, setNangCao] = useState(false);
  const [cot, setCot] = useState<Record<Cot, boolean>>({ ck: false, min: false, minNcc: false, diff: true, noiBo: true });
  const [qty, setQty] = useState<Record<string, string>>({});
  const [chon, setChon] = useState<Record<string, Chon>>({});
  const [xacNhan, setXacNhan] = useState(false);
  const [lyDo, setLyDo] = useState('');
  const [loiLyDo, setLoiLyDo] = useState(false);
  const [dangTao, setDangTao] = useState(false);
  const [loiTao, setLoiTao] = useState('');
  const [toast, setToast] = useState<{ text: string; xemDon?: boolean } | null>(null);
  /** Chép nội dung (báo lỗi, yêu cầu cấp quyền, báo bộ phận hợp đồng) để dán gửi người xử lý. */
  const chep = (noiDung: string, bao: string) => {
    void navigator.clipboard?.writeText(noiDung).then(() => setToast({ text: bao }), () => setToast({ text: `Không chép được — nội dung: ${noiDung}` }));
  };

  // ---- Dữ liệu: bảng giá hợp đồng (mọi NCC), hợp đồng, chính sách, tên mặt hàng
  const q = useQuery({
    queryKey: ['mua-hang', 'bang-gia-mua'],
    queryFn: async () => {
      const [sp, contracts, policies, nb] = await Promise.all([
        purchaseApi.supplierProducts({}),
        purchaseApi.contracts(),
        api.get<Policy[]>('/api/v1/purchase/policies'),
        // [2026-12-12 10:00 AM Nguyễn Văn Thủy] BGM — giá mua nội bộ (đơn vị nội bộ + giá nhập nội bộ gần nhất) để so với NCC (đóng góp)
        api.get<{ partners: string[]; names: Record<string, string>; last: LanNhapNoiBo[] }>('/api/v1/purchase/internal-prices'),
      ]);
      const laNoiBo = new Set(nb.partners);
      // Đơn vị nội bộ không là cột NCC: đứng riêng cột "Nội bộ" (tham khảo).
      const rows = sp.rows.filter((r) => r.contractCode && r.partnerCode && !laNoiBo.has(r.partnerCode));
      const nbRows = sp.rows.filter((r) => r.partnerCode && laNoiBo.has(r.partnerCode));
      const skus = [...new Set([...rows.map((r) => r.sku), ...nbRows.map((r) => r.sku), ...nb.last.map((x) => x.sku)])];
      const units = { ...sp.units, ...(nb.last.some((x) => !sp.units[x.sku]) ? await purchaseApi.units(nb.last.map((x) => x.sku).filter((x) => !sp.units[x])) : {}) };
      const info = skus.length ? await purchaseApi.lookupProducts(skus) : [];
      return { rows, nbRows, nb, units, contracts, policies, info };
    },
  });

  const d = q.data;
  const hangs: MatHang[] = useMemo(() => {
    if (!d) return [];
    const by = new Map(d.info.map((x) => [x.sku, x]));
    return [...new Set([...d.rows.map((r) => r.sku), ...d.nbRows.map((r) => r.sku), ...d.nb.last.map((x) => x.sku)])].sort().map((s) => {
      const u = d.units[s] ?? [];
      const unit = u.find((x) => x.isPurchaseDefault)?.unit ?? by.get(s)?.unit ?? d.rows.find((r) => r.sku === s)?.unit ?? d.nb.last.find((x) => x.sku === s)?.unit ?? '';
      return { sku: s, name: by.get(s)?.name ?? s, unit, tax: by.get(s)?.taxInCode ?? undefined };
    });
  }, [d]);
  const hangCua = useMemo(() => new Map(hangs.map((h) => [h.sku, h])), [hangs]);
  const nccAll = useMemo(() => (d ? [...new Set(d.rows.map((r) => r.partnerCode!))].sort((a, b) => names.partnerName(a).localeCompare(names.partnerName(b))) : []), [d, names]);
  const nccCot = ncc ? nccAll.filter((x) => x === ncc) : nccAll;
  const hdList = useMemo(() => (d ? d.contracts.filter((c) => d.rows.some((r) => r.contractCode === c.code) && (!ncc || c.partnerCode === ncc)) : []), [d, ncc]);
  const dsHang: PickOption[] = useMemo(() => hangs.map((h) => ({ code: h.sku, name: h.name, hint: h.unit })), [hangs]);
  const dsNcc: PickOption[] = useMemo(() => nccAll.map((n) => ({ code: n, name: names.partnerName(n) })), [nccAll, names]);
  const dsHd: PickOption[] = useMemo(() => hdList.map((c) => ({ code: c.code, name: c.name || c.partnerName, hint: c.partnerName })), [hdList]);
  /** Tên đơn vị nội bộ (danh sách NCC không có). */
  const tenNb = (c: string) => d?.nb.names?.[c] ?? names.partnerName(c);
  const tenDv = (c: string) => cay.index.get(c)?.name ?? names.branchName(c);

  const ctx: BoiCanhSoSanh | null = useMemo(() => {
    if (!d || !branch || !from) return null;
    const rows = hd ? d.rows.filter((r) => r.contractCode === hd) : d.rows;
    return {
      rows, units: d.units, policies: d.policies, branch, branchUp: cay.upOf(branch), date: from,
      contracts: d.contracts.map((c) => ({ code: c.code, name: c.name, partnerCode: c.partnerCode, status: c.status, startDate: c.startDate, endDate: c.endDate, branchCodes: c.branchCodes ?? [] })),
      taxOf: (s) => hangCua.get(s)?.tax, tenDv,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, branch, from, hd, cay, hangCua]);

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
      const nb: GiaNoiBo | null = d ? giaNoiBo(ctx, h.sku, h.unit, { partners: d.nb.partners, rows: d.nbRows, last: d.nb.last }) : null;
      return { h, o, moi, ok, min, max, minNcc: ok.find((x) => x.net === min)?.partnerCode ?? '', nb };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, hangs, nccCot, qty, d]);

  const timL = tim.trim().toLowerCase();
  const hien = bang.filter((r) => (r.ok.length || r.nb || slSai(r.h.sku)) && (!timL || r.h.sku.toLowerCase().includes(timL) || r.h.name.toLowerCase().includes(timL)));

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

  const dieuKien = [ncc && `NCC: ${names.partnerName(ncc)}`, hd && `Hợp đồng: ${hd}`, che === 'tong' && tim && `Mặt hàng: ${tim}`, branch && `Chi nhánh: ${tenDv(branch)}`, from && `Ngày: ${dmy(from)}`].filter(Boolean).join(' · ');
  const tatCa = bang.flatMap((r) => [...r.moi.values()].flat());
  const anQuyen = [...new Map(tatCa.filter((k) => k.code === 'khong_du_quyen').map((k) => [k.contractCode, k])).values()];
  const maAn = bang.filter((r) => !r.ok.length && !r.nb && !slSai(r.h.sku));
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
      'Giá nội bộ': r.nb?.gia ?? '', 'Nội bộ so với NCC thấp nhất (%)': r.nb && r.min ? Math.round(((r.nb.gia - r.min) / r.min) * 1000) / 10 : '', 'Nguồn giá nội bộ': r.nb ? nguonNb(r.nb, tenNb, tenDv) : '',
      'Giá thấp nhất': r.min || '', 'NCC giá thấp nhất': r.minNcc ? names.partnerName(r.minNcc) : '', 'Chênh lệch tổng': r.ok.length > 1 ? (r.max - r.min) * slCua(r.h.sku) : '',
    })));
  };

  const taoDon = async () => {
    if (canLyDo && !lyDo.trim()) { setLoiLyDo(true); return; }
    setDangTao(true); setLoiTao('');
    const nhom = gomDonDat(dongDon);
    const so: string[] = [];
    try {
      for (const [i, g] of nhom.entries()) {
        const doc = {
          id: `new-bgm-${Date.now()}-${i}`, kind: 'order', status: 'draft', docNo: '', docDate: from, branchCode: branch, partnerCode: g.partnerCode, contractCode: g.contractCode,
          priceIncludesVat: false, note: `Lập từ Bảng giá mua${lyDo.trim() && g.dong.some((x) => x.net > x.min) ? ` — Lý do không chọn giá thấp nhất: ${lyDo.trim()}` : ''}`,
          lines: g.dong.map((x, j) => ({ lineKey: `l${j + 1}`, sku: x.sku, name: x.name, unit: x.unit, qty: x.qty, price: x.base, taxCode: x.taxCode ?? 'V08', lineType: 'buy' })),
        } as unknown as PDoc;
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
  const nutPhai = (
    <>
      <button className="btn" onClick={xuat} disabled={!ctx || (che === 'tong' ? !hien.length : !sku)} title={!ctx ? 'Chọn chi nhánh thực hiện trước' : 'Xuất bảng đang xem ra Excel'}><FileSpreadsheet size={15} /> Xuất Excel</button>
      <button className="btn" onClick={() => chonThapNhat(che === 'ct' ? sku : undefined)} disabled={!bang.some((r) => r.ok.length)} title={bang.some((r) => r.ok.length) ? 'Chọn NCC giá thấp nhất cho mọi mặt hàng đang hiện' : 'Chưa có giá để chọn'}>Chọn giá thấp nhất</button>
      <button className="btn btn-primary" onClick={() => { setXacNhan(true); setLoiTao(''); setLoiLyDo(false); }} disabled={!dongDon.length || loiTaiLai} title={loiTaiLai ? 'Dữ liệu bảng giá chưa tải lại được — thử lại trước khi đặt hàng' : dongDon.length ? 'Xem lại và tạo đơn đặt hàng nháp' : 'Bấm vào ô giá để chọn NCC trước'}><ShoppingCart size={15} /> Tạo đơn đặt hàng ({dongDon.length})</button>
    </>
  );

  return (
    <div className="page bgm">
      <PageHeader title="Bảng giá mua" code="MH38" subtitle="So sánh giá mua giữa các nhà cung cấp theo hợp đồng, chọn giá và tạo đơn đặt hàng" helpKey="mua-hang.bang-gia-mua" />

      <div className="bgm-bar">
        <div className="bgm-seg" role="tablist">
          <button className={che === 'tong' ? 'on' : ''} onClick={() => setChe('tong')}>Tổng hợp</button>
          <button className={che === 'ct' ? 'on' : ''} onClick={() => { setChe('ct'); if (!sku && hien[0]) setSku(hien[0].h.sku); }}>Chi tiết</button>
        </div>
        <div className="bgm-sp" />
        {nutPhai}
      </div>

      <div className={`bgm-box bgm-loc${che === 'ct' ? ' ct' : ''}`}>
        {che === 'tong' ? (
          <label>Mặt hàng<input className="input" placeholder="Tìm theo mã hoặc tên hàng" value={tim} onChange={(e) => setTim(e.target.value)} /></label>
        ) : (
          <div className="bgm-f"><span>Mặt hàng <b>*</b></span>
            <ListPicker items={dsHang} value={sku} onChange={setSku} placeholder="Gõ mã hoặc tên mặt hàng" className={`input${!sku ? ' thieu' : ''}`} emptyText="Không thấy mặt hàng có giá hợp đồng" />
          </div>
        )}
        <div className="bgm-f"><span>Nhà cung cấp</span>
          <ListPicker items={dsNcc} value={ncc} onChange={(v) => { setNcc(v); setHd(''); }} placeholder="Tất cả" className="input" emptyText="Không thấy nhà cung cấp" />
        </div>
        <div className="bgm-f"><span>Chi nhánh thực hiện <b>*</b></span>
          <BranchPicker value={branch} onChange={(v) => { setBranch(v); setChon({}); }} activeOnly addable={false} placeholder="Gõ mã hoặc tên chi nhánh" className={`input${!branch ? ' thieu' : ''}`} />
        </div>
        <label><span>Thời gian áp dụng giá <b>*</b></span>
          <span className="bgm-ngay">
            <input type="date" className={`input${!from ? ' thieu' : ''}`} value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} />
            <span>–</span>
            <input type="date" className="input" value={to} min={from} onChange={(e) => setTo(e.target.value)} title="Giá so sánh tại ngày bắt đầu; ngày kết thúc để kiểm tra hợp đồng còn hiệu lực" />
          </span>
        </label>
        {che === 'ct' && (
          <div className="bgm-f"><span>Số hợp đồng</span>
            <ListPicker items={dsHd} value={hd} onChange={setHd} placeholder="Tất cả" className="input" emptyText="Không thấy hợp đồng" />
          </div>
        )}
        <div className="bgm-nangcao">
          <button className="btn" onClick={() => setNangCao((x) => !x)}><SlidersHorizontal size={15} /> Bộ lọc nâng cao</button>
          {nangCao && (
            <div className="bgm-pop">
              <h4>Hợp đồng</h4>
              <ListPicker items={dsHd} value={hd} onChange={setHd} placeholder="Tất cả hợp đồng" className="input" emptyText="Không thấy hợp đồng" />
              <h4>Cột hiển thị</h4>
              {([['ck', 'Chiết khấu (%)'], ['noiBo', 'Giá nội bộ'], ['min', 'Giá thấp nhất'], ['minNcc', 'NCC giá thấp nhất'], ['diff', 'Chênh lệch tổng']] as [Cot, string][]).map(([k, t]) => (
                <label key={k} className="ck"><input type="checkbox" checked={cot[k]} onChange={(e) => setCot((c) => ({ ...c, [k]: e.target.checked }))} />{t}</label>
              ))}
              <button className="btn" onClick={() => setNangCao(false)}>Đóng</button>
            </div>
          )}
        </div>
      </div>

      {(chips.length > 0 || ctx) && (
        <div className="bgm-bar">
          {chips.length > 0 && (
            <div className="bgm-chips">Đang lọc:
              {chips.map((c) => <span key={c.k} className="bgm-chip">{c.k}: <b>{c.v}</b><button onClick={c.bo} title="Bỏ điều kiện lọc này">×</button></span>)}
              <button className="bgm-link" onClick={datLai}>Đặt lại bộ lọc</button>
            </div>
          )}
          <div className="bgm-sp" />
          {ctx && <div className="bgm-legend"><span><i className="min" />Giá thấp nhất</span><span><i className="sel" />Đã chọn</span><span>Đơn giá sau CK, chưa thuế · ngày {dmy(from)}</span></div>}
        </div>
      )}

      {q.isError && (
        <HopTT kieu="do" tieuDe="Không tải được dữ liệu bảng giá"
          nut={<><button className="btn btn-primary" onClick={() => void q.refetch()} disabled={q.isFetching} title={q.isFetching ? 'Đang tải lại' : ''}><RotateCcw size={14} /> {q.isFetching ? 'Đang tải lại…' : 'Thử lại'}</button>
            <button className="btn" onClick={() => chep(`Bảng giá mua (MH38) — lỗi tải dữ liệu lúc ${new Date().toLocaleString('vi-VN')}: ${errorText(q.error)}`, 'Đã chép nội dung lỗi — dán gửi bộ phận hỗ trợ')}>Báo lỗi</button></>}>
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
              <table className="bgm-tb">
                <thead><tr>
                  <th className="st1" style={{ width: 110, minWidth: 110 }}>Mã hàng</th>
                  <th className="st2" style={{ width: 240, minWidth: 240 }}>Mặt hàng</th>
                  <th style={{ width: 56 }}>ĐVT</th>
                  <th className="r" style={{ width: 120 }}>SL dự kiến</th>
                  {nccCot.flatMap((n) => [
                    <th key={n} className="r ncc-h" style={{ width: 140, minWidth: 140 }} title={names.partnerName(n)}>{tenNgan(names.partnerName(n))}</th>,
                    ...(cot.ck ? [<th key={`${n}-ck`} className="r" style={{ width: 64 }} title={`Chiết khấu — ${names.partnerName(n)}`}>CK</th>] : []),
                  ])}
                  {cot.noiBo && <th className="r bgm-nb-h" style={{ width: 150, minWidth: 150 }} title="Giá mua từ đơn vị nội bộ (bảng giá nội bộ, chưa có thì phiếu nhập nội bộ gần nhất) — tham khảo, so với giá NCC thấp nhất">Nội bộ</th>}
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
                            <td key={n} className={cls} onClick={ok ? () => datChon(s, k) : undefined} title={ok ? `HĐ ${k.contractCode} · giá gốc ${f0(k.base!)} · CK ${pct(k.ckPct!)} — bấm để ${laSel ? 'bỏ chọn' : 'chọn'}` : `${k.msg}${k.fix ? ` — ${k.fix}` : ''}`}>
                              {ok ? f0(k.net!) : sai || k.code === 'chua_co_gia' ? '—' : k.code === 'khong_ap_dung_dv' ? <span className="bgm-o-ly">Không áp dụng tại CN</span> : NHAN_O[k.code] ? <span className={`bgm-tag ${NHAN_O[k.code]!.c}`}>{k.code === 'khong_du_quyen' && <Lock size={11} style={{ marginRight: 3 }} />}{NHAN_O[k.code]!.t}</span> : k.msg}
                            </td>,
                            ...(cot.ck ? [<td key={`${n}-ck`} className="r ck">{ok && k.ckPct ? pct(k.ckPct) : ''}</td>] : []),
                          ];
                        })}
                        {cot.noiBo && <td className="r bgm-nb" title={r.nb ? nguonNb(r.nb, tenNb, tenDv) : 'Chưa có giá mua nội bộ'}>{r.nb ? <><b>{f0(r.nb.gia)}</b><SoNcc nb={r.nb.gia} ncc={r.min} /></> : <span className="tot">—</span>}</td>}
                        {cot.min && <td className="r gmin">{r.min ? f0(r.min) : ''}</td>}
                        {cot.minNcc && <td className="ten" title={r.minNcc ? names.partnerName(r.minNcc) : ''}>{r.minNcc ? tenNgan(names.partnerName(r.minNcc)) : ''}</td>}
                        {cot.diff && <td className="r">{r.ok.length > 1 && !sai ? <span className="up">+{f0((r.max - r.min) * slCua(s))}</span> : <span className="tot">—</span>}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {maAn.length > 0 && (
              <div className="bgm-an">Ẩn {maAn.length} mặt hàng không có giá dùng được tại {tenDv(branch)} ngày {dmy(from)} — <button className="bgm-link" onClick={() => { setSku(maAn[0]!.h.sku); setChe('ct'); }}>xem lý do từng nhà cung cấp</button></div>
            )}
          </div>
          </>
        ) : <KhongDuLieu text={`Chưa có hợp đồng mua hàng nào khai báo giá thỏa mãn các điều kiện đang chọn (${dieuKien}). Thử đổi chi nhánh, số lượng hoặc thời gian áp dụng.`} datLai={datLai} />
      ) : (
        <ChiTiet r={bang.find((x) => x.h.sku === sku)} sl={slCua(sku)} qtyText={qty[sku] ?? '1'} setQty={(v) => setQty((m) => ({ ...m, [sku]: v }))} chonK={chonCuaMa(sku)}
          onChon={(k) => setChon((m) => ({ ...m, [sku]: { sku, partnerCode: k.partnerCode, contractCode: k.contractCode } }))}
          nccCot={nccCot} tenNcc={names.partnerName} tenDv={tenDv(branch)} nguonNb={(x) => nguonNb(x, tenNb, tenDv)} tenDvMa={tenDv} onDoiDv={(c) => { setBranch(c); setChon({}); }} chep={chep} onMin={() => chonThapNhat(sku)} onTao={() => { setXacNhan(true); setLoiTao(''); setLoiLyDo(false); }} soDong={dongDon.length} />
      )}

      {xacNhan && (
        <Modal wide title="Xác nhận tạo đơn đặt hàng" onClose={() => !dangTao && setXacNhan(false)}
          footer={<>
            <span style={{ marginRight: 'auto', color: 'var(--ink-500)' }}>Tổng cộng <b style={{ color: 'var(--ink-900)', fontSize: 15 }}>{f0(dongDon.reduce((t, x) => t + x.net * x.qty, 0))}</b></span>
            <button className="btn" onClick={() => setXacNhan(false)} disabled={dangTao} title={dangTao ? 'Đang tạo đơn' : ''}>Quay lại</button>
            <button className="btn btn-primary" onClick={() => void taoDon()} disabled={dangTao || !dongDon.length} title={dangTao ? 'Đang tạo đơn' : ''}>{dangTao ? 'Đang tạo…' : `Tạo ${gomDonDat(dongDon).length} đơn nháp`}</button>
          </>}>
          <div className="bgm-xn">
            <div style={{ color: 'var(--ink-500)' }}>{tenDv(branch)} · {dmy(from)} · mỗi nhà cung cấp + hợp đồng một đơn đặt hàng nháp (giá chưa thuế, CK theo chính sách hợp đồng).</div>
            {gomDonDat(dongDon).map((g) => (
              <div key={`${g.partnerCode}|${g.contractCode}`}>
                <h5>{names.partnerName(g.partnerCode)}<span>Hợp đồng {g.contractCode}</span><em>{f0(g.dong.reduce((t, x) => t + x.net * x.qty, 0))}</em></h5>
                <div className="tb-wrap">
                  <table className="bgm-tb" style={{ width: '100%' }}>
                    <thead><tr><th>Mã hàng</th><th>Mặt hàng</th><th className="r">Số lượng</th><th>ĐVT</th><th className="r">Đơn giá sau CK</th><th className="r">Thành tiền</th></tr></thead>
                    <tbody>{g.dong.map((x) => (
                      <tr key={x.sku}><td className="ma">{x.sku}</td><td className="ten" title={x.name}>{x.name}</td><td className="r">{x.qty.toLocaleString('vi-VN')}</td><td>{x.unit}</td>
                        <td className={`r${x.net > x.min ? ' up' : ''}`} title={x.net > x.min ? `Cao hơn giá thấp nhất ${f0(x.min)} / ${x.unit}` : 'Giá thấp nhất'}>{f0(x.net)}</td><td className="r">{f0(x.net * x.qty)}</td></tr>
                    ))}</tbody>
                  </table>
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
/** Nguồn giá nội bộ (rê chuột / Excel). */
function nguonNb(x: GiaNoiBo, tenNcc: (c: string) => string, tenDv: (c: string) => string): string {
  return x.nguon === 'bang_gia' ? `Bảng giá của ${tenNcc(x.partnerCode)}${x.branchCode ? ` (giá riêng ${tenDv(x.branchCode)})` : ''}`
    : `Phiếu nhập ${x.docNo} ngày ${dmy(x.docDate ?? '')} từ ${tenNcc(x.partnerCode)}${x.branchCode ? ` — ${tenDv(x.branchCode)} nhận` : ''}`;
}
/** Nội bộ so với NCC thấp nhất: rẻ hơn (xanh) / cao hơn (cam). */
function SoNcc({ nb, ncc }: { nb: number; ncc: number }) {
  if (!ncc) return <span className="bgm-nb-so">NCC chưa có giá</span>;
  if (nb === ncc) return <span className="bgm-nb-so">bằng NCC</span>;
  const p = (Math.abs(nb - ncc) / ncc) * 100;
  return <span className={`bgm-nb-so ${nb < ncc ? 'tot-hon' : 'kem-hon'}`}>{nb < ncc ? 'rẻ hơn' : 'cao hơn'} {pct1(p)}</span>;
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

function ChiTiet({ r, sl, qtyText, setQty, chonK, onChon, nccCot, tenNcc, tenDv, tenDvMa, onDoiDv, chep, onMin, onTao, soDong, nguonNb: nguon }: {
  r?: { h: MatHang; moi: Map<string, KetQuaGia[]>; ok: KetQuaGia[]; min: number; max: number; nb: GiaNoiBo | null };
  nguonNb: (x: GiaNoiBo) => string;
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
          {tenNcc(nhieu[0]!.partnerCode)}, {tenDv}, SL {sl.toLocaleString('vi-VN')} {r.h.unit}: {nhieu[0]!.fix.replace(/ Phần mềm không tự chọn.*$/, '')} Hệ thống không tự chọn mức giá; các mức giá được tách khỏi so sánh cho đến khi xác nhận hợp đồng áp dụng (lọc theo Số hợp đồng).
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
        <div className="bgm-card"><div className="k">Giá mua thấp nhất</div><div className="v min">{r.min ? f0(r.min) : '—'}</div><div className="s">/ {r.h.unit}, sau CK, chưa thuế</div></div>
        <div className="bgm-card"><div className="k">Giá mua cao nhất</div><div className="v">{r.max ? f0(r.max) : '—'}</div><div className="s">/ {r.h.unit}</div></div>
        <div className="bgm-card"><div className="k">Chênh lệch tổng ({sl.toLocaleString('vi-VN')} {r.h.unit})</div>
          <div className="v up">{r.ok.length > 1 ? `+${f0((r.max - r.min) * sl)}` : '—'}</div>
          <div className="s">{r.ok.length > 1 && r.min ? `+${pct(((r.max - r.min) / r.min) * 100)} so với giá thấp nhất` : 'Cần ít nhất 2 NCC có giá'}</div></div>
      </div>
      {r.nb && (
        <div className="bgm-box bgm-nb-dong" title={nguon(r.nb)}>
          <span className="bgm-tag nb">Nội bộ</span>
          <span>Giá mua nội bộ <b>{f0(r.nb.gia)}</b> / {r.h.unit}</span>
          {r.min > 0 && <span className={r.nb.gia < r.min ? 'tot-hon' : r.nb.gia > r.min ? 'kem-hon' : ''}>
            {r.nb.gia === r.min ? 'bằng giá NCC thấp nhất' : `${r.nb.gia < r.min ? 'rẻ hơn' : 'cao hơn'} NCC thấp nhất ${f0(Math.abs(r.nb.gia - r.min))} (${pct1((Math.abs(r.nb.gia - r.min) / r.min) * 100)}) · cả đơn ${f0(Math.abs(r.nb.gia - r.min) * sl)}`}
          </span>}
          {!r.min && <span className="muted">NCC chưa có giá để so</span>}
          <span className="muted bgm-nb-nguon">{nguon(r.nb)}</span>
        </div>
      )}
      <div className="bgm-box">
        <div className="bgm-foot" style={{ borderTop: 0, borderBottom: '1px solid var(--line)', background: 'var(--surface)' }}>
          <span>SL dự kiến</span>
          <input className={`input${sai ? ' thieu' : ''}`} style={{ width: 110, textAlign: 'right' }} inputMode="decimal" value={qtyText} onChange={(e) => setQty(e.target.value)} title="CK bậc số lượng tính theo SL này" />
          <span style={{ color: 'var(--ink-500)' }}>{r.h.unit} · Chi nhánh thực hiện: {tenDv}</span>
        </div>
        {sai && <HopTT kieu="info" style={{ margin: '10px 14px' }} tieuDe="Chưa đủ điều kiện để so sánh giá">Cần xác định: <strong>số lượng dự kiến</strong>. Mức giá phụ thuộc vào đơn vị thực hiện, khoảng số lượng và thời điểm áp dụng, nên hệ thống không tự chọn giá khi thiếu điều kiện. Ô còn thiếu được viền cam.</HopTT>}
        <div className="bgm-wrap" style={{ maxHeight: 'none' }}>
          <table className="bgm-tb" style={{ width: '100%' }}>
            <thead><tr>
              <th className="c" style={{ width: 56 }}>Chọn</th><th>Nhà cung cấp</th><th>Số hợp đồng</th><th>Chi nhánh thực hiện</th><th>ĐVT</th><th className="r" title="Bậc số lượng của chính sách CK đang áp theo SL dự kiến">Khoảng SL</th>
              <th className="r">Đơn giá gốc</th><th className="r">CK</th><th className="r">Đơn giá sau CK</th><th className="r">SL dự kiến</th><th className="r">Tổng tiền sau CK</th><th>Trạng thái</th><th className="r">Chênh lệch tổng</th>
            </tr></thead>
            <tbody>
              {hop.length ? hop.sort((a, b) => (a.net ?? 0) - (b.net ?? 0)).map((k) => {
                const ok = k.code === 'ok' && !sai;
                const laSel = ok && chonK?.partnerCode === k.partnerCode && chonK.contractCode === k.contractCode;
                const laMin = ok && k.net === r.min;
                const dl = ok ? (k.net! - r.min) * sl : 0;
                return (
                  <tr key={`${k.partnerCode}|${k.contractCode}`} className={`${laSel ? 'chon' : ''}${laMin ? ' thap' : ''}`} onClick={ok ? () => onChon(k) : undefined} style={{ cursor: ok ? 'pointer' : 'default' }}>
                    <td className="c"><input type="radio" checked={Boolean(laSel)} disabled={!ok} onChange={() => onChon(k)} title={ok ? 'Chọn NCC này' : k.fix} /></td>
                    <td className="ten" title={tenNcc(k.partnerCode)}>{tenNcc(k.partnerCode)}</td>
                    <td><Link className="hd" to={`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(k.contractCode)}`} onClick={(e) => e.stopPropagation()}>{k.contractCode}</Link></td>
                    <td>{tenDv}</td><td>{r.h.unit}</td><td className="r">{k.khoangSL || 'Mọi SL'}</td>
                    <td className="r">{k.base ? f0(k.base) : ''}{k.gomThue && <span className="bgm-vat" title="Giá khai báo trên hợp đồng đã gồm VAT — phần mềm quy về giá chưa VAT để so sánh cùng cơ sở">quy từ giá gồm VAT</span>}</td>
                    <td className="r">{k.ckPct ? pct(k.ckPct) : '0%'}</td>
                    <td className={`r${laMin ? ' gmin' : ''}`}>{k.net ? f0(k.net) : ''}</td>
                    <td className="r">{sl.toLocaleString('vi-VN')}</td>
                    <td className="r">{k.net ? f0(k.net * sl) : ''}</td>
                    <td>{k.code === 'ok' ? <span className="bgm-tag ok">Còn hiệu lực</span> : <span className="bgm-tag gia" title={k.fix}>Cần làm rõ</span>}</td>
                    <td className="r">{!ok ? '' : dl > 0 ? <span className="up">+{f0(dl)} (+{pct((dl / (r.min * sl)) * 100)})</span> : <span className="gmin">Thấp nhất</span>}</td>
                  </tr>
                );
              }) : <tr><td colSpan={13} style={{ color: 'var(--ink-500)' }}>Không NCC nào có giá hợp lệ tại {tenDv}.</td></tr>}
            </tbody>
          </table>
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
