/**
 * Hai thẻ của form Mặt hàng (tách riêng cho rõ — ĐVT là cấu hình kho / mua / bán chung; giá bán là cấu hình bán hàng):
 *   DvtQuyDoi — thẻ "Đơn vị tính": khai theo ĐVT trung gian như NCC nói ("1 Thùng = 12 Lốc"), phần mềm tự ra tỉ lệ về ĐVT nhỏ
 *               nhất (48 Lon) — chỉ tỉ lệ này được lưu (product_units.ratio). Dải tóm tắt "1 Thùng = 12 Lốc = 48 Lon".
 *   GiaBan    — thẻ "Giá bán": mỗi bảng giá một DÒNG, mỗi ĐVT một CỘT; ô trống hiện giá gợi ý theo tỉ lệ (bấm "lấy");
 *               dòng chi nhánh có % chênh so với giá công ty; dán cả dòng số từ Excel.
 * Giá MUA không nằm ở đây: thẻ "Mua hàng" (giá mua riêng của sản phẩm + giá theo từng NCC).
 * Phép tính dùng chung ở @ketoan/contracts (dvt.ts) — không viết lại ở chỗ khác.
 */
import { useState, type ClipboardEvent } from 'react';
import { chainText, refOf, sortUnits, suggestPrice, unitProblems } from '@ketoan/contracts';
import { UnitNameInput } from './UnitNameInput';
import { useUnitNames } from './UnitNamesPage';
import { useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { Field, Modal, NumInput } from '@/components/ui';
import { giaTheoLai, type GoiYLai } from './GiaTheoTyLeLai';
import { BieuDoLaiThuc } from './BieuDoLaiThuc';
import { BarChart3 } from 'lucide-react';
import { useBranches } from '@/components/filters';
import './dvt-gia-ban.css';

export interface UnitRow { unit: string; ratio: number; isDefault: boolean; isPurchaseDefault?: boolean; weightKg: number | null; note: string }
export interface PriceRow { priceListCode: string; unit: string; price: number | null; isDefaultUnit: boolean; note: string }
export interface PriceListLite { code: string; name: string; isCompany: boolean; isAuto?: boolean; isActive: boolean; branchCodes: string[] }

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toLocaleString('vi-VN'));
const num = (s: string): number | null => { const t = s.replace(/\./g, '').replace(/\s/g, '').replace(',', '.'); if (t === '') return null; const n = Number(t); return Number.isFinite(n) ? n : null; };
const QUICK = ['Lốc', 'Lốc_4', 'Lốc_6', 'Thùng', 'Hộp', 'Lon', 'Gói', 'Chai', 'Vỉ', 'Túi'];

type Props = {
  units: UnitRow[]; prices: PriceRow[]; lists: PriceListLite[]; shown: string[]; setShown: (f: (x: string[]) => string[]) => void;
  onUnit: (i: number, p: Partial<UnitRow>) => void; onAdd: (u: UnitRow) => void; onRemove: (i: number) => void; setPrice: (list: string, unit: string, price: number | null) => void;
};

/** Thẻ "Đơn vị tính": ĐVT & quy đổi. */
// [2026-12-11 11:30 PM Nguyễn Văn Thủy] DM10 — tuyChon: mã dịch vụ, ĐVT không bắt buộc — chưa gõ ĐVT nào thì không báo đỏ (đóng góp)
export function DvtQuyDoi({ units, onUnit, onAdd, onRemove, tuyChon }: Pick<Props, 'units' | 'onUnit' | 'onAdd' | 'onRemove'> & { tuyChon?: boolean }) {
  const names = useUnitNames().data ?? [];
  // ĐVT trung gian người dùng chọn cho từng dòng (chỉ để khai / hiển thị; lưu vẫn là tỉ lệ về ĐVT nhỏ nhất).
  const [refs, setRefs] = useState<Record<number, string>>({});
  const base = units.find((u) => Number(u.ratio) === 1);
  const trongHet = !units.some((u) => u.unit.trim());
  const prob = tuyChon && trongHet ? { rows: {} as Record<number, string>, general: [] as string[] } : unitProblems(units);
  const sorted = sortUnits(units);
  const chain = chainText(units);
  const used = new Set(units.map((u) => u.unit.trim().toLowerCase()));
  const quick = QUICK.filter((q) => !used.has(q.toLowerCase()) && names.some((n) => n.name === q && n.isActive)).slice(0, 6);
  const largest = sorted[sorted.length - 1];
  // ĐVT mới (chưa có quy đổi) mặc định khai theo ĐVT lớn nhất đang có: thêm "Thùng" sau "Lốc" là "1 Thùng = … Lốc".
  const refFor = (i: number) => { const u = units[i]!; const want = refs[i] && units.find((x) => x.unit === refs[i] && x.ratio > 0 && x !== u); return want || (u.ratio > 0 ? refOf(units, u) : sortUnits(units.filter((x) => x !== u)).at(-1)) || base; };
  return (
    <div className="full blk-stack">
      {/* Đơn vị tính & quy đổi */}
      <section className="blk blk-blue">
        <header>
          <div><b>Đơn vị tính & quy đổi</b><span>Khai như nhà cung cấp nói: "1 Thùng = 12 Lốc". Tồn kho luôn tính theo ĐVT nhỏ nhất.</span></div>
          {chain && <div className="dvt-chain" title="Quy đổi từ ĐVT lớn nhất về ĐVT nhỏ nhất">{chain.split(' = ').map((p, i) => <span key={i}>{i > 0 && <i>=</i>}<b>{p}</b></span>)}</div>}
        </header>
        <div className="dvt-rows">
          <table className="dvt-units">
          <thead><tr><th style={{ width: 86 }} /><th style={{ width: 220 }}>Tên ĐVT</th><th>Quy đổi</th><th style={{ width: 90 }}>Bán chính</th><th style={{ width: 44 }} /></tr></thead>
          <tbody>
          {units.map((u, i) => {
            const isBase = u === base;
            const ref = isBase ? undefined : refFor(i);
            const qty = ref && u.ratio > 0 ? Math.round((u.ratio / ref.ratio) * 1e6) / 1e6 : null;
            const refChoices = units.filter((x, j) => j !== i && x.unit.trim() && x.ratio > 0 && (!(u.ratio > 0) || x.ratio < u.ratio));
            return (
              <tr key={i} className={`${isBase ? 'is-base' : ''} ${prob.rows[i] ? 'is-bad' : ''}`}>
                <td>{isBase ? <em className="dvt-badge">Nhỏ nhất</em> : <em className="dvt-no">{i + 1}</em>}</td>
                <td><UnitNameInput value={u.unit} onChange={(v) => onUnit(i, { unit: v })} exclude={units.filter((_, j) => j !== i).map((x) => x.unit)} placeholder={isBase || i === 0 ? 'Chọn: Lon, Hộp…' : 'Chọn: Lốc, Thùng…'} invalid={Boolean(prob.rows[i])} /></td>
                <td><div className="dvt-conv">
                  {isBase ? <span className="muted">Đơn vị nhỏ nhất · tồn kho tính theo ĐVT này</span> : <>
                    <span className="dvt-eq">1 {u.unit || 'ĐVT'} =</span>
                    <input className="input num dvt-qty" value={qty ?? ''} placeholder="SL" onChange={(e) => { const n = num(e.target.value); onUnit(i, { ratio: n && ref ? Math.round(n * ref.ratio * 1e6) / 1e6 : 0 }); }} />
                    <select className="select input dvt-ref" value={ref?.unit ?? ''} onChange={(e) => { const r = units.find((x) => x.unit === e.target.value); setRefs((x) => ({ ...x, [i]: e.target.value })); if (r && qty) onUnit(i, { ratio: Math.round(qty * r.ratio * 1e6) / 1e6 }); }}>
                      {refChoices.map((x) => <option key={x.unit} value={x.unit}>{x.unit}</option>)}
                    </select>
                    {ref && base && ref !== base && u.ratio > 0 && <span className="dvt-to">= {fmt(u.ratio)} {base.unit}</span>}
                  </>}
                  {prob.rows[i] && <small className="mh-bad">{prob.rows[i]}</small>}
                </div></td>
                <td className="c"><label className={`dvt-pill ${u.isDefault ? 'on' : ''}`}><input type="radio" name="dvt-chinh" checked={u.isDefault} onChange={() => onUnit(i, { isDefault: true })} />Bán</label></td>
                <td>{units.length > 1 && !isBase && <button type="button" className="btn btn-xs" title="Bỏ ĐVT này (giá của ĐVT bỏ theo)" onClick={() => { setRefs({}); onRemove(i); }}>×</button>}</td>
              </tr>
            );
          })}
          </tbody>
          </table>
        </div>
        {prob.general.map((g) => <div key={g} className="mh-bad" style={{ fontSize: 12 }}>{g}</div>)}
        {/* [2026-11-12 Nguyễn Văn Thủy] tối đa 10 đơn vị tính / mặt hàng (đóng góp) */}
        {units.length > 10 && <div className="mh-bad" style={{ fontSize: 12.5, fontWeight: 600 }}>Tối đa 10 đơn vị tính — đang {units.length}, bỏ bớt dòng.</div>}
        {units.length >= 10 ? <div className="dvt-add muted" style={{ fontSize: 12.5 }}>Đã đủ 10 đơn vị tính (tối đa 10).</div> : <div className="dvt-add">
          <span className="muted">Thêm ĐVT:</span>
          {quick.map((q) => <button key={q} type="button" className="btn btn-xs dvt-chip" onClick={() => onAdd({ unit: q, ratio: 0, isDefault: false, weightKg: null, note: '' })}>+ {q}</button>)}
          <button type="button" className="btn btn-xs" onClick={() => onAdd({ unit: '', ratio: base ? 0 : 1, isDefault: !units.length, weightKg: null, note: '' })}>+ ĐVT khác…</button>
          <span className="muted" style={{ marginLeft: 'auto', fontSize: 12 }}>{units.length}/10 ĐVT{largest && largest !== base ? ` · ĐVT mới mặc định quy đổi theo ${largest.unit}` : ''}</span>
        </div>}
      </section>
    </div>
  );
}

/** Thẻ "Giá bán": bảng giá công ty / chi nhánh theo từng ĐVT (cấu hình bán hàng). */
// [2026-11-12 Nguyễn Văn Thủy] hàng chính chỉ khai bảng giá công ty (luôn bán theo giá công ty) (đóng góp)
// [2026-12-11 08:30 PM Nguyễn Văn Thủy] GIABAN — lai: gợi ý giá theo tỷ lệ lãi nhóm hàng (dòng dưới tiêu đề + nút điền ô trống bảng giá công ty) (đóng góp)
// [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — tyLe: ô Tỷ lệ lãi yêu cầu (%) của mặt hàng; bảng giá tự động phần mềm tự ghi → không hiện thành dòng gõ tay (0242) (đóng góp)
export function GiaBan({ units, prices, lists: listsAll, shown: shownAll, setShown, setPrice, onlyCompany, lai, tyLe }: Pick<Props, 'units' | 'prices' | 'lists' | 'shown' | 'setShown' | 'setPrice'> & { onlyCompany?: boolean; lai?: GoiYLai; tyLe?: { value: number | null; set: (n: number | null) => void } }) {
  const lists = listsAll.filter((l) => !l.isAuto);
  const tuDong = listsAll.find((l) => l.isAuto && l.isActive);
  // [2026-11-12 Nguyễn Văn Thủy] chỉ khai giá ĐVT bán chính (đã chọn ở thẻ Đơn vị tính), không gợi ý quy đổi (đóng góp)
  const all = sortUnits(units);
  const main = all.find((u) => u.isDefault) ?? all[0];
  // [2026-11-17 11:52 AM kiennt] DM10 — ĐVT bán chính luôn có cột (bắt buộc); ĐVT khác hiện nếu đã có giá hoặc thêm bằng "+ Thêm giá ĐVT khác" (đóng góp)
  const [them, setThem] = useState<string[]>([]);
  const coGia = (unit: string) => prices.some((p) => p.unit === unit && p.price !== null && p.price !== undefined);
  const sorted = main ? all.filter((u) => u === main || coGia(u.unit) || them.includes(u.unit)) : [];
  const conLai = all.filter((u) => !sorted.includes(u));
  const priceOf = (list: string, unit: string) => prices.find((p) => p.priceListCode === list && p.unit === unit)?.price;
  const rowPrices = (list: string) => sorted.map((u) => ({ unit: u.unit, price: priceOf(list, u.unit) }));
  const company = lists.find((l) => l.isCompany);
  const shown = (onlyCompany ? shownAll.filter((c) => c === company?.code) : shownAll).filter((c) => lists.some((l) => l.code === c));
  const [adding, setAdding] = useState(false);
  const [xemLai, setXemLai] = useState(false); // [2026-12-11 10:00 PM Nguyễn Văn Thủy] GIABAN — biểu đồ lãi thực tế của nhóm (đóng góp)
  const nutLai = lai?.node ? <button type="button" data-view-ok className="btn btn-xs" title="Xem lãi thực tế các mã cùng nhóm (biểu đồ)" onClick={() => setXemLai(true)}><BarChart3 size={13} /> Lãi thực tế</button> : null;
  const listName = new Map(lists.map((l) => [l.code, l]));
  const hidden = lists.filter((l) => l.isActive && !shown.includes(l.code));
  /** Dán từ Excel: nhiều số cách nhau bằng Tab / xuống dòng → điền sang phải (ĐVT) và xuống dưới (bảng giá). */
  const paste = (e: ClipboardEvent<HTMLInputElement>, row: number, col: number) => {
    const text = e.clipboardData.getData('text');
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    text.trim().split(/\r?\n/).forEach((line, dr) => line.split('\t').forEach((cell, dc) => {
      const list = shown[row + dr], u = sorted[col + dc];
      if (list && u) setPrice(list, u.unit, num(cell));
    }));
  };
  return (
    <div className="full blk-stack">
      {/* Giá bán theo bảng giá */}
      <section className="blk blk-green">
        <header>
          <div><b>Giá bán theo bảng giá</b><span>Giá đã gồm thuế. Không bắt buộc — khai sau ở Bảng giá bán cũng được.</span></div>
        </header>
        {tyLe && (
          <div className="dvt-lai" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5, padding: '6px 10px' }}>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }} title="Giá tự động = giá vốn × (1 + tỷ lệ lãi) × (1 + thuế GTGT), làm tròn lên 1.000 đ. Để trống: lấy % của nhóm / nhãn / ngành.">
              Tỷ lệ lãi yêu cầu <NumInput className="input num" style={{ width: 70 }} value={tyLe.value} onChange={(n) => tyLe.set(n === null ? null : Math.min(Math.max(n, 0), 1000))} /> %
            </label>
            {onlyCompany ? <span className="muted">Hàng chính luôn bán theo giá công ty — giá tự động chỉ áp cho hàng thường.</span>
              : lai?.ok && sorted.length > 0 ? <span title={`Ghi vào ${tuDong?.name ?? 'bảng giá tự động'} khi lưu; giá vốn kỳ mới thì bấm Cập nhật giá tự động ở Bảng giá bán`}>Giá tự động: {sorted.map((u) => <span key={u.unit} style={{ marginRight: 8 }}>{u.unit} <b>{fmt(giaTheoLai(lai, Number(u.ratio) || 1))}</b></span>)}</span>
              : <span className="muted">Chưa đủ giá vốn / tỷ lệ lãi — bán theo giá chi nhánh / công ty.</span>}
          </div>
        )}
        {lai && company && sorted.length > 0 && (lai.ok ? (() => {
          const goi = sorted.map((u) => ({ unit: u.unit, gia: giaTheoLai(lai, Number(u.ratio) || 1) }));
          const trong = goi.filter((g) => priceOf(company.code, g.unit) === null || priceOf(company.code, g.unit) === undefined);
          return (
            <div className="dvt-lai" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5, padding: '6px 10px' }}>
              <span title={`Giá vốn ${fmt(Math.round(lai.cost))}/ĐVT gốc chưa thuế (${lai.costFrom}) × (1 + ${lai.pct}%) × (1 + thuế ${lai.tax}%), làm tròn lên 1.000 đ`}>
                Theo tỷ lệ lãi <b>{lai.pct}%</b> ({lai.from}): {goi.map((g) => <span key={g.unit} style={{ marginRight: 8 }}>{g.unit} <b>{fmt(g.gia)}</b></span>)}
              </span>
              <button type="button" className="btn btn-xs" disabled={!trong.length} title={trong.length ? `Điền ${trong.length} ô trống của ${company.name}` : 'Các ô bảng giá công ty đã có giá — sửa tay nếu muốn đổi'}
                onClick={() => trong.forEach((g) => setPrice(company.code, g.unit, g.gia))}>Điền giá công ty</button>
              {nutLai}
            </div>);
        })() : lai.why ? <div className="muted" style={{ fontSize: 12, padding: '6px 10px', display: 'flex', gap: 8, alignItems: 'center' }}>{lai.why}{nutLai}</div> : null)}
        {xemLai && lai?.node && <BieuDoLaiThuc kind={lai.node.kind} code={lai.node.code} onClose={() => setXemLai(false)} />}
        {!sorted.length ?<div className="muted" style={{ padding: 8 }}>Khai ĐVT ở thẻ Đơn vị tính trước.</div> : !company ? <TaoBangGiaCongTy lists={lists} onDone={(c) => setShown((x) => [...new Set([c, ...x])])} /> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="dvt-price">
              <thead><tr><th>Bảng giá</th>{sorted.map((u) => <th key={u.unit} className="num" title={u === main ? 'ĐVT bán chính' : undefined}>{u.unit}{u.ratio !== 1 && <small> ×{fmt(u.ratio)}</small>}</th>)}<th /></tr></thead>
              <tbody>
                {shown.map((code, row) => {
                  const l = listName.get(code);
                  const known = rowPrices(code);
                  const sug = sorted.map((u) => (priceOf(code, u.unit) === null || priceOf(code, u.unit) === undefined ? suggestPrice(sorted, known, u.unit) : undefined));
                  const nSug = sug.filter((x) => x !== undefined).length;
                  return (
                    <tr key={code} className={l?.isCompany ? 'is-company' : ''}>
                      <td className="dvt-list"><b>{l?.name ?? code}</b>{l?.isCompany ? <span className="dvt-tag">Công ty</span> : <small>{l?.branchCodes.length ? `${l.branchCodes.length} chi nhánh` : 'chưa gán chi nhánh'}</small>}</td>
                      {sorted.map((u, col) => {
                        const p = priceOf(code, u.unit);
                        const c = company && !l?.isCompany ? priceOf(company.code, u.unit) : undefined;
                        const diff = p && c ? Math.round(((p - c) / c) * 1000) / 10 : null;
                        return (
                          <td key={u.unit}>
                            <input className="input num" value={fmt(p)} placeholder={sug[col] !== undefined ? `≈ ${fmt(sug[col])}` : ''} onChange={(e) => setPrice(code, u.unit, num(e.target.value))} onPaste={(e) => paste(e, row, col)} />
                            {sug[col] !== undefined ? <button type="button" className="dvt-sug" onClick={() => setPrice(code, u.unit, sug[col]!)} title="Theo tỉ lệ quy đổi từ ĐVT đã có giá">lấy {fmt(sug[col])}</button>
                              : diff !== null && diff !== 0 ? <small className={diff < 0 ? 'dvt-down' : 'dvt-up'}>{diff > 0 ? '+' : ''}{diff}% so với công ty</small> : null}
                          </td>
                        );
                      })}
                      <td className="dvt-act">
                        {nSug > 1 && <button type="button" className="btn btn-xs" onClick={() => sorted.forEach((u, col) => sug[col] !== undefined && setPrice(code, u.unit, sug[col]!))}>Lấy cả {nSug} giá gợi ý</button>}
                        {!l?.isCompany && <>
                          <button type="button" className="btn btn-xs" title="Điền các ô trống bằng giá công ty" onClick={() => sorted.forEach((u) => { const cp = company ? priceOf(company.code, u.unit) : undefined; if ((priceOf(code, u.unit) === null || priceOf(code, u.unit) === undefined) && cp) setPrice(code, u.unit, cp); })}>Lấy giá công ty</button>
                          <button type="button" className="btn btn-xs" title="Ẩn dòng (giá đã khai vẫn giữ; xoá giá thì xoá số trong ô)" onClick={() => setShown((x) => x.filter((c) => c !== code))}>Ẩn</button>
                        </>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {conLai.length > 0 && company && (
          <div className="dvt-add">
            <select className="select input" style={{ height: 30, width: 'auto' }} value="" onChange={(e) => { const u = e.target.value; if (u) setThem((x) => [...x, u]); }}>
              <option value="">+ Thêm giá ĐVT khác…</option>
              {conLai.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (×${fmt(u.ratio)})` : ''}</option>)}
            </select>
          </div>
        )}
        {onlyCompany && company && sorted.length > 0 && <div className="muted" style={{ fontSize: 12, padding: '6px 0' }}>Hàng chính: chỉ khai giá bảng giá công ty.</div>}
        {!onlyCompany && company && sorted.length > 0 && (
          <div className="dvt-add">
            <select className="select input" style={{ height: 30, width: 'auto' }} value="" onChange={(e) => { const c = e.target.value; if (c === '__new') setAdding(true); else if (c) setShown((x) => [...x, c]); }}>
              <option value="">+ Thêm giá riêng cho bảng giá chi nhánh…</option>
              <option value="__new">＋ Thêm bảng giá mới…</option>
              {hidden.map((l) => <option key={l.code} value={l.code}>{l.name}{l.branchCodes.length ? ` (${l.branchCodes.length} chi nhánh)` : ''}</option>)}
            </select>
            <span className="muted" style={{ fontSize: 12 }}>Hàng chính chỉ bán theo giá công ty; hàng thường: giá chi nhánh → giá tự động → giá công ty.</span>
          </div>
        )}
      </section>
      {adding && <ThemBangGia onClose={() => setAdding(false)} onDone={(code) => { setAdding(false); setShown((x) => [...x, code]); }} />}
    </div>
  );
}

// [2026-11-19 03:10 PM khanhtd] DM10 — tạo nhanh bảng giá công ty ngay ở bước Bán hàng & giá (không phải sang màn Bảng giá bán rồi quay lại)
/**
 * Đơn vị chưa có bảng giá công ty: tạo mới (tên + mã, mặc định "Bảng giá công ty" / BGCTY) hoặc chọn một bảng giá
 * đang dùng làm bảng giá công ty. Ghi xong, dòng giá công ty hiện ngay để nhập giá ĐVT bán chính; dữ liệu form giữ nguyên.
 * Bảng giá công ty áp cho mọi chi nhánh chưa gán bảng giá riêng nên không cần chọn chi nhánh ở đây.
 */
function TaoBangGiaCongTy({ lists, onDone }: { lists: PriceListLite[]; onDone: (code: string) => void }) {
  const qc = useQueryClient();
  const active = lists.filter((l) => l.isActive);
  const [mode, setMode] = useState<'new' | 'pick'>('new');
  const [name, setName] = useState('Bảng giá công ty');
  const [code, setCode] = useState('BGCTY');
  const [pick, setPick] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const c = code.trim();
  const trung = mode === 'new' && c !== '' && lists.some((l) => l.code.toLowerCase() === c.toLowerCase());
  const save = async () => {
    setErr('');
    let target: string;
    let body: { name: string; note?: string };
    if (mode === 'new') {
      if (!name.trim()) { setErr('Nhập tên bảng giá.'); return; }
      if (!c) { setErr('Nhập mã bảng giá.'); return; }
      if (trung) { setErr(`Mã ${c} đã có — đổi mã khác hoặc chọn "Dùng bảng giá đang có".`); return; }
      target = c; body = { name: name.trim() };
    } else {
      if (!pick) { setErr('Chọn một bảng giá.'); return; }
      // Lấy bản đầy đủ để giữ tên, ghi chú khi đổi thành bảng giá công ty (PUT ghi đè cả bản ghi).
      const all = await api.get<{ code: string; name: string; note?: string }[]>('/api/v1/catalog/price-lists').catch(() => []);
      const cur = all.find((l) => l.code === pick);
      target = pick; body = { name: cur?.name ?? lists.find((l) => l.code === pick)?.name ?? pick, note: cur?.note ?? '' };
    }
    setBusy(true);
    try {
      await api.put(`/api/v1/catalog/price-lists/${encodeURIComponent(target)}`, { ...body, isCompany: true, isActive: true, note: body.note ?? '' });
      await qc.invalidateQueries({ queryKey: ['price-lists'] });
      onDone(target);
    } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <div style={{ padding: 8, display: 'grid', gap: 8 }}>
      <div className="alert alert-warn" style={{ margin: 0 }}>Đơn vị chưa có <b>bảng giá công ty</b>. Tạo ngay ở đây để nhập giá bán — không cần rời màn này.</div>
      {active.length > 0 && (
        <div className="row" style={{ gap: 16 }}>
          <label className="checkbox"><input type="radio" name="bgct-mode" checked={mode === 'new'} onChange={() => setMode('new')} /> Tạo bảng giá công ty mới</label>
          <label className="checkbox"><input type="radio" name="bgct-mode" checked={mode === 'pick'} onChange={() => setMode('pick')} /> Dùng bảng giá đang có làm bảng giá công ty</label>
        </div>
      )}
      <div className="row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        {mode === 'new' ? <>
          <label style={{ display: 'grid', gap: 2 }}><small className="muted">Tên bảng giá (*)</small><input className="input" style={{ width: 240 }} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></label>
          <label style={{ display: 'grid', gap: 2 }}><small className="muted">Mã (*)</small><input className={`input mono ${trung ? 'invalid' : ''}`} style={{ width: 140 }} value={code} maxLength={64} onChange={(e) => setCode(e.target.value)} /></label>
        </> : (
          <label style={{ display: 'grid', gap: 2 }}><small className="muted">Bảng giá</small>
            <select className="select input" style={{ width: 280 }} value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">— chọn —</option>
              {active.map((l) => <option key={l.code} value={l.code}>{l.code} · {l.name}{l.branchCodes.length ? ` (${l.branchCodes.length} chi nhánh)` : ''}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void save()}>{busy ? 'Đang ghi…' : mode === 'new' ? 'Tạo bảng giá công ty' : 'Đặt làm bảng giá công ty'}</button>
      </div>
      {trung && <small className="mh-bad">Mã {c} đã có.</small>}
      {err && <div className="alert alert-bad" style={{ margin: 0 }}>{err}</div>}
      <small className="muted">Bảng giá công ty áp cho mọi chi nhánh chưa gán bảng giá riêng. Sửa tên, gán chi nhánh sau ở màn Bảng giá bán.</small>
    </div>
  );
}

// [2026-11-12 Nguyễn Văn Thủy] thêm nhanh bảng giá mới ngay ở thẻ Giá bán, chọn luôn chi nhánh áp dụng (đóng góp)
function ThemBangGia({ onClose, onDone }: { onClose: () => void; onDone: (code: string) => void }) {
  const qc = useQueryClient();
  const branches = (useBranches().data ?? []).filter((b) => b.isActive);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [find, setFind] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const t = find.trim().toLowerCase();
  const shown = branches.filter((b) => !t || b.code.toLowerCase().includes(t) || b.name.toLowerCase().includes(t));
  const toggle = (c: string) => setPicked((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
  const save = async () => {
    const c = (code.trim() || name.trim());
    if (!c || !name.trim()) { setErr('Nhập tên bảng giá'); return; }
    setBusy(true); setErr('');
    try {
      await api.put(`/api/v1/catalog/price-lists/${encodeURIComponent(c)}`, { name: name.trim(), isCompany: false, isActive: true, note: '' });
      if (picked.length) await api.put(`/api/v1/catalog/price-lists/${encodeURIComponent(c)}/branches`, { branchCodes: picked });
      await qc.invalidateQueries({ queryKey: ['price-lists'] });
      onDone(c);
    } catch (e) { setErr(errorText(e)); setBusy(false); }
  };
  return (
    <Modal wide title="Thêm bảng giá mới" onClose={onClose} footer={<><button className="btn btn-primary" disabled={busy} onClick={() => void save()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      {err && <div className="alert alert-bad full">{err}</div>}
      <Field label="Tên bảng giá (*)"><input className="input" value={name} maxLength={200} autoFocus onChange={(e) => setName(e.target.value)} placeholder="vd BG Hải Dương" /></Field>
      <Field label="Mã bảng giá" tip="Trống = lấy theo tên"><input className="input mono" value={code} maxLength={64} onChange={(e) => setCode(e.target.value)} placeholder={name || 'theo tên'} /></Field>
      <Field label={`Chi nhánh áp dụng (${picked.length})`} full>
        <div className="row" style={{ gap: 6, marginBottom: 6 }}>
          <input className="input" style={{ flex: 1 }} value={find} onChange={(e) => setFind(e.target.value)} placeholder="Gõ mã / tên chi nhánh để lọc" />
          <button type="button" className="btn btn-sm" onClick={() => setPicked((x) => [...new Set([...x, ...shown.map((b) => b.code)])])}>Chọn hết đang hiện</button>
          <button type="button" className="btn btn-sm" onClick={() => setPicked([])}>Bỏ hết</button>
        </div>
        <div style={{ maxHeight: 240, overflow: 'auto', columns: 3, border: '1px solid var(--line, #e3e7ee)', borderRadius: 6, padding: 6 }}>
          {shown.map((b) => <label key={b.code} className="checkbox" style={{ display: 'flex', gap: 6, padding: '2px 0', breakInside: 'avoid' }}><input type="checkbox" checked={picked.includes(b.code)} onChange={() => toggle(b.code)} /><span><span className="mono">{b.code}</span> {b.name}</span></label>)}
          {!shown.length && <span className="muted">Không có chi nhánh khớp.</span>}
        </div>
      </Field>
    </Modal>
  );
}
