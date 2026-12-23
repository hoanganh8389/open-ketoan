/**
 * TỔNG QUAN hợp đồng & chính sách NCC — thẻ đầu của MH04, góc nhìn phòng mua hàng HO.
 * [2026-12-16 Nguyễn Văn Thủy] CSTM — 6 ô số · NCC nào hỗ trợ bao nhiêu / đã về bao nhiêu · theo loại · theo tháng · cột Việc cần xử lý (đóng góp).
 *   Mọi con số, mọi dòng cảnh báo bấm vào là tới đúng chỗ xử lý. Không bảng riêng: đọc từ chính sách, chứng từ mua, hợp đồng.
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CS_INFO, cacBuocDuyet, chenhDoiSoat, csOf, duyetOf, ktOf, type CsCode, type Policy } from '@bizcity/mua-hang-domain';
import { purchaseApi, tenChiNhanh, today, useNames, type StoredDoc } from '../du-lieu';
import { dmy } from '../chung';
import { duongChiTietCs } from './NutThemCs';
import { giaTriTheoChinhSach } from './gia-tri';
import { donCuaChinhSach, duongTaoDon, lichKhaiTruong } from './don-dat';
import { trangThaiCs } from './trang-thai';
import { num } from '@/lib/format';

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const vnd = (n: number) => num(Math.round(n));
/** Số tiền ngắn cho nhãn biểu đồ: 1,25 tỷ · 350 tr · 800 k. */
export const gonTien = (n: number) => {
  const a = Math.abs(n); const f = (x: number, d: number) => num(x, d);
  return a >= 1e9 ? `${f(n / 1e9, 2)} tỷ` : a >= 1e6 ? `${f(n / 1e6, 1)} tr` : a >= 1e3 ? `${f(n / 1e3, 0)} k` : f(n, 0);
};
// [2026-12-22 03:40 PM Võ Hoàng] S047-19 — dòng phụ ô Đã hạch toán dựng theo số (có dự kiến hay chưa), không lọc theo câu đang hiện (đóng góp)
/** Dòng phụ của ô "Đã hạch toán": tỷ lệ so với dự kiến và phần chưa có dự kiến; chưa có dự kiến nào thì một câu. */
export function phuDaHachToan(tien: { dk: number; ht: number; htDk: number }): string {
  if (!tien.dk) return 'Chưa có dự kiến';
  return [`${Math.round((tien.htDk / tien.dk) * 100)}% dự kiến`, tien.ht - tien.htDk > 0 ? `${gonTien(tien.ht - tien.htDk)} chưa có dự kiến` : ''].filter(Boolean).join(' · ');
}
const soNgay = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 864e5);
const congNgay = (d: string, n: number) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

interface Viec { key: string; gap?: boolean; chu: string; phu: string; den: string; nut?: { chu: string; den: string } }
interface NhomViec { ten: string; ds: Viec[] }
interface DongThanh { k: string; ten: string; dk: number; ht: number; n: number }

export function TongQuanCs({ policies, docs, denThe }: { policies: Policy[]; docs: StoredDoc[]; denThe: (the: string, loc?: Record<string, string>) => void }) {
  const names = useNames(); const navigate = useNavigate(); const now = today();
  const hdQ = useQuery({ queryKey: ['mua-hang', 'contracts', ''], queryFn: () => purchaseApi.contracts(), staleTime: 60_000 });
  const hd = useMemo(() => hdQ.data ?? [], [hdQ.data]);
  const gt = useMemo(() => giaTriTheoChinhSach(policies, docs), [policies, docs]);
  const st = (p: Policy) => trangThaiCs(p, now);
  const han30 = congNgay(now, 30);
  const dang = policies.filter((p) => st(p) === 'active');
  const cho = policies.filter((p) => p.docStatus === 'pending');
  const hdDang = hd.filter((c) => c.status === 'active' && (!c.endDate || c.endDate >= now));
  const csHet = dang.filter((p) => p.validTo && p.validTo <= han30);
  const hdHet = hdDang.filter((c) => c.endDate && c.endDate <= han30);
  // Giá trị: mọi chính sách đã duyệt (kể cả đã hết hạn — tiền NCC còn nợ vẫn phải đòi)
  const daDuyet = policies.filter((p) => ['active', 'upcoming', 'expired', 'off'].includes(st(p)));
  const tien = daDuyet.reduce((s, p) => { const g = gt.get(p.code); return { htDk: s.htDk + (g?.duKien != null ? g.daHachToan : 0), dk: s.dk + (g?.duKien ?? 0), ht: s.ht + (g?.daHachToan ?? 0), cl: s.cl + Math.max(0, g?.conLai ?? 0) }; }, { dk: 0, ht: 0, cl: 0, htDk: 0 });
  const chuaUoc = dang.filter((p) => ktOf(p) !== 'KT07' && gt.get(p.code)?.duKien == null).length;

  const gom = (key: (p: Policy) => string, ten: (k: string) => string): DongThanh[] => {
    const m = new Map<string, DongThanh>();
    for (const p of daDuyet) {
      const g = gt.get(p.code); if (!g || (!g.duKien && !g.daHachToan)) continue;
      const k = key(p); const x = m.get(k) ?? { k, ten: ten(k), dk: 0, ht: 0, n: 0 };
      x.dk += g.duKien ?? 0; x.ht += g.daHachToan; x.n += 1; m.set(k, x);
    }
    return [...m.values()].sort((a, b) => Math.max(b.dk, b.ht) - Math.max(a.dk, a.ht));
  };
  const theoNcc = gom((p) => p.scope.partnerCode ?? '', (k) => (k ? names.partnerName(k) || k : 'Mọi NCC'));
  const theoLoai = gom((p) => csOf(p), (k) => CS_INFO[k as CsCode].name);

  // 12 tháng gần nhất: số đã ghi sổ theo tháng chứng từ
  const thang = useMemo(() => {
    const ds: { k: string; v: number }[] = []; const [y, m] = now.split('-').map(Number);
    for (let i = 11; i >= 0; i--) ds.push({ k: new Date(Date.UTC(y!, m! - 1 - i, 1)).toISOString().slice(0, 7), v: 0 });
    for (const g of gt.values()) for (const c of g.chungTu) if (c.posted) { const o = ds.find((x) => x.k === c.docDate.slice(0, 7)); if (o) o.v += c.amount; }
    return ds;
  }, [gt, now]);

  const viec = useMemo((): NhomViec[] => {
    const ncc = (p: Policy) => (p.scope.partnerCode ? names.partnerName(p.scope.partnerCode) || p.scope.partnerCode : 'Mọi NCC');
    const khai = dang.filter((p) => csOf(p) === 'CS12').flatMap((p) => lichKhaiTruong(p).filter((o) => o.date >= now && soNgay(now, o.date) <= Math.max(14, Number((p.rule as R).remindDays ?? 7))).map((o): Viec => {
      const don = donCuaChinhSach(p, docs, o.branch)[0]; const con = soNgay(now, o.date);
      return { key: `${p.id}-${o.branch}`, gap: con <= 7 && !don, chu: `${tenChiNhanh.get(o.branch) ?? o.branch} · ${dmy(o.date)}`, den: duongChiTietCs(p),
        phu: `${con ? `Còn ${con} ngày` : 'Hôm nay'} · ${ncc(p)} · ${don ? `${don.daNhan ? 'đã nhận hàng' : 'đã đặt'} ${don.don.docNo || '(đơn nháp)'}` : 'chưa đặt hàng'}`,
        ...(don ? {} : { nut: { chu: 'Tạo đơn', den: duongTaoDon(p, o.branch) } }) };
    }));
    const duyet = cho.map((p): Viec => {
      const n = p.updatedAt ? soNgay(p.updatedAt.slice(0, 10), now) : 0;
      return { key: p.id, gap: n >= 3, chu: p.name, phu: `Chờ ${cacBuocDuyet(p)[duyetOf(p).buoc]?.vaiTro ?? 'duyệt'}${n > 0 ? ` · ${n} ngày` : ''}`, den: duongChiTietCs(p) };
    });
    const het = [
      ...hdHet.map((c): Viec => ({ key: `hd-${c.code}`, gap: soNgay(now, c.endDate!) <= 7, chu: `Hợp đồng ${c.code} · ${c.partnerName}`, phu: `Còn ${soNgay(now, c.endDate!)} ngày (${dmy(c.endDate!)})`, den: `/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(c.code)}` })),
      ...csHet.map((p): Viec => ({ key: p.id, gap: soNgay(now, p.validTo!) <= 7, chu: p.name, phu: `${ncc(p)} · còn ${soNgay(now, p.validTo!)} ngày (${dmy(p.validTo!)})`, den: duongChiTietCs(p) })),
    ];
    const ky = now.slice(0, 7); const ngay = Number(now.slice(8, 10));
    const anh = dang.filter((p) => p.kind === 'trade_support' && CS_INFO[csOf(p)].basis === 'shop').flatMap((p): Viec[] => {
      const r = p.rule as R; const shops = ((r.shops ?? []) as R[]).filter((s) => s.branch); const han = Number(r.photoDueDay ?? 20);
      const thieu = shops.filter((s) => !docs.some((d) => d.kind === 'rebate' && d.status !== 'cancelled' && d.rebate?.policyCode === p.code && d.rebate?.period === ky && d.branchCode === s.branch));
      return thieu.length && ngay >= han - 7 ? [{ key: p.id, gap: ngay > han, chu: `${thieu.length}/${shops.length} cửa hàng · ${p.name}`, phu: `Hạn ngày ${han} hằng tháng · ${ncc(p)}`, den: '/mua-hang/chinh-sach?the=thuc-hien&buoc=chua' }] : [];
    });
    const lech = docs.filter((d) => d.kind === 'rebate' && d.status === 'draft' && d.rebate?.confirmed !== undefined).flatMap((d): Viec[] => {
      const tgs = Number((d.rebate?.thucHien as R | undefined)?.tgs ?? 0); const ch = tgs ? chenhDoiSoat(tgs, d.rebate!.confirmed!) : null;
      return ch ? [{ key: d.id, gap: true, chu: `${vnd(ch)} ₫ · ${names.partnerName(d.partnerCode) || d.partnerCode}`, phu: `${d.rebate?.policyCode} · kỳ ${d.rebate?.period}`, den: '/mua-hang/chinh-sach?the=thuc-hien&buoc=lech' }] : [];
    });
    const kt0 = policies.filter((p) => ktOf(p) === 'KT00' && !['expired', 'off'].includes(st(p))).map((p): Viec => ({ key: p.id, gap: true, chu: p.name, phu: 'Chưa chọn cách hạch toán, không ghi sổ được', den: duongChiTietCs(p) }));
    return [{ ten: 'Sắp khai trương', ds: khai }, { ten: 'Chờ phê duyệt', ds: duyet }, { ten: 'NCC xác nhận lệch', ds: lech }, { ten: 'Chưa nộp kết quả', ds: anh }, { ten: 'Sắp hết hạn', ds: het }, { ten: 'Chưa phân loại hạch toán', ds: kt0 }].filter((x) => x.ds.length);
  }, [policies, docs, hd, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const tongViec = viec.reduce((s, x) => s + x.ds.length, 0);

  return <div className="cs-tq">
    <div className="cs-tq-kpi">
      <O nhan="Hợp đồng hiệu lực" so={hdDang.length} phu={hdHet.length ? `${hdHet.length} sắp hết hạn` : 'Không có sắp hết hạn'} canh={hdHet.length > 0} onClick={() => navigate('/mua-hang/hop-dong')} />
      <O nhan="Chính sách hiệu lực" so={dang.length} phu={`${dang.filter((p) => p.scope.contractCode).length} trong · ${dang.filter((p) => !p.scope.contractCode).length} ngoài hợp đồng`} onClick={() => denThe('ds', { tt: 'active' })} />
      <O nhan="Chờ phê duyệt" so={cho.length} phu={cho.length ? 'Bấm để duyệt' : 'Không có'} canh={cho.length > 0} onClick={() => denThe('duyet')} />
      <O nhan="NCC hỗ trợ, dự kiến" so={gonTien(tien.dk)} dv="₫" phu={chuaUoc ? `${chuaUoc} chính sách chưa ước tính` : 'Đã ước tính đủ'} title={`${vnd(tien.dk)} ₫`} onClick={() => denThe('bao-cao')} />
      <O nhan="Đã hạch toán" so={gonTien(tien.ht)} dv="₫" phu={phuDaHachToan(tien)} title={`${vnd(tien.ht)} ₫`} onClick={() => denThe('bao-cao', { xem: 'tung' })} />
      <O nhan="NCC còn phải trả" so={gonTien(tien.cl)} dv="₫" phu="Dự kiến chưa hạch toán" title={`${vnd(tien.cl)} ₫`} onClick={() => denThe('bao-cao', { xem: 'tung' })} />
    </div>
    <div className="cs-tq-luoi">
      <div className="cs-tq-trai">
        <section className="cstm-card cs-bd"><DauBd ten="Theo nhà cung cấp" /><Thanh ds={theoNcc} onPick={(k) => denThe('ds', { ncc: k })} /></section>
        <section className="cstm-card cs-bd"><DauBd ten="Theo loại chính sách" /><Thanh ds={theoLoai} onPick={() => denThe('bao-cao', { xem: 'loai' })} /></section>
        <section className="cstm-card cs-bd rong"><div className="cs-bd-dau"><b>Đã hạch toán theo tháng</b></div><Cot ds={thang} /></section>
      </div>
      <section className="cstm-card cs-viec">
        <div className="cs-bd-dau"><b>Việc cần xử lý</b>{tongViec > 0 && <span className="cstm-dem">{tongViec}</span>}</div>
        {viec.map((n) => <NhomV key={n.ten} n={n} />)}
        {!tongViec && <div className="cs-tq-trong">Không có việc nào đang chờ.</div>}
      </section>
    </div>
  </div>;
}

/** Một ô số: bấm vào tới danh sách tương ứng. */
function O({ nhan, so, dv, phu, canh, title, onClick }: { nhan: string; so: number | string; dv?: string; phu?: string; canh?: boolean; title?: string; onClick: () => void }) {
  return <button type="button" className="cs-o" title={title} onClick={onClick}>
    <span className="cs-o-nhan">{nhan}</span><span className="cs-o-so">{so}{dv && <small> {dv}</small>}</span><span className={`cs-o-phu${canh ? ' canh' : ''}`}>{canh ? '⚑ ' : ''}{phu}</span>
  </button>;
}
const DauBd = ({ ten }: { ten: string }) => <div className="cs-bd-dau"><b>{ten}</b><span className="cs-chu-giai"><i className="dk" />Dự kiến<i className="ht" />Đã hạch toán</span></div>;

/** Thanh ngang: nền nhạt = dự kiến, phần đậm = đã hạch toán (cùng một màu, một thang). */
function Thanh({ ds, onPick }: { ds: DongThanh[]; onPick: (k: string) => void }) {
  const [het, setHet] = useState(false);
  if (!ds.length) return <div className="cs-tq-trong">Chưa có chính sách nào có giá trị dự kiến.</div>;
  const max = Math.max(...ds.map((x) => Math.max(x.dk, x.ht)), 1); const hien = het ? ds : ds.slice(0, 7);
  return <div className="cs-thanh">
    {hien.map((x) => <button type="button" key={x.k} className="cs-thanh-d" onClick={() => onPick(x.k)} title={`${x.ten}\nDự kiến ${vnd(x.dk)} ₫ · đã hạch toán ${vnd(x.ht)} ₫ · ${x.n} chính sách`}>
      <span className="ten">{x.ten}</span>
      <span className="o"><i className="dk" style={{ width: `${(x.dk / max) * 100}%` }} /><i className="ht" style={{ width: `${(x.ht / max) * 100}%` }} /></span>
      <span className="so">{gonTien(x.ht)}{x.dk ? <> / <b>{gonTien(x.dk)}</b></> : null}</span>
    </button>)}
    {ds.length > 7 && <button type="button" className="cstm-link" onClick={() => setHet(!het)}>{het ? 'Thu gọn' : `Xem thêm ${ds.length - 7}`}</button>}
  </div>;
}

/** Cột theo tháng: một màu; chỉ ghi số ở tháng lớn nhất và tháng này, rê chuột xem từng tháng. */
function Cot({ ds }: { ds: { k: string; v: number }[] }) {
  const max = Math.max(...ds.map((x) => x.v), 1); const lon = ds.reduce((a, b) => (b.v > a.v ? b : a), ds[0]!);
  if (!ds.some((x) => x.v)) return <div className="cs-tq-trong">Chưa có khoản nào ghi sổ trong 12 tháng.</div>;
  return <div className="cs-cot">{ds.map((x, i) => <div key={x.k} className="cs-cot-o" title={`Tháng ${x.k.slice(5)}/${x.k.slice(0, 4)}: ${vnd(x.v)} ₫`}>
    <span className="v">{x.v && (x === lon || i === ds.length - 1) ? gonTien(x.v) : ''}</span><i style={{ height: x.v ? Math.max(2, (x.v / max) * 100) : 0 }} /><span className="t">{Number(x.k.slice(5))}/{x.k.slice(2, 4)}</span>
  </div>)}</div>;
}

function NhomV({ n }: { n: NhomViec }) {
  const [het, setHet] = useState(false); const hien = het ? n.ds : n.ds.slice(0, 4);
  return <div className="cs-viec-nhom"><div className="cs-viec-ten">{n.ten} <span>{n.ds.length}</span></div>
    {hien.map((v) => <div key={v.key} className={`cs-viec-o${v.gap ? ' gap' : ''}`}><Link to={v.den} className="chinh" title={v.chu}><b>{v.chu}</b><small>{v.phu}</small></Link>{v.nut && <Link className="btn btn-sm" to={v.nut.den}>{v.nut.chu}</Link>}</div>)}
    {n.ds.length > 4 && <button type="button" className="cstm-link" onClick={() => setHet(!het)}>{het ? 'Thu gọn' : `Xem thêm ${n.ds.length - 4}`}</button>}
  </div>;
}
