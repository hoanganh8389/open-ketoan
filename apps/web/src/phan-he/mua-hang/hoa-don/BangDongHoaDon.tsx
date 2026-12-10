/**
 * Bảng dòng hàng của hoá đơn NCC — bên trái là cách NCC ghi (mã / tên / ĐVT / SL / giá / thuế), bên phải là mã + ĐVT bên mình.
 * Dòng chưa nhận diện: hiện các gợi ý (điểm giống tên, cùng quy cách) — bấm gợi ý là chọn, hoặc tự chọn mã. Chọn xong, lưu hoá đơn
 * thì phần mềm HỌC cách ghi này của NCC: lần sau tự nhận đúng mã.
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { tenKhacXa, unitFor, type InvoiceLine, type ProductUnit, nhanThue } from '@bizcity/mua-hang-domain';
import { api } from '@/lib/api';
import { ItemPicker } from '@/components/pickers';
import { NumInput } from '@/components/ui';
import { P, purchaseApi, vnd } from '../du-lieu';
import { MATCH_LABEL, invoiceApi } from './api';
import './xu-ly-hoa-don.css';

const q = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });

/** Thành tiền, tiền thuế của dòng gõ tay: SL × đơn giá − CK; thuế = thành tiền × thuế suất. */
const recalc = (l: InvoiceLine): InvoiceLine => {
  const amount = l.isGift ? 0 : Math.round(l.qty * l.price - (l.discountAmount || 0));
  return { ...l, amount, taxAmount: l.taxRate ? Math.round((amount * l.taxRate) / 100) : 0 };
};
export const blankLine = (n: number): InvoiceLine => ({ lineNo: n, nccSku: '', nccName: '', nccUnit: '', qty: 1, price: 0, discountAmount: 0, amount: 0, taxRate: 8, taxAmount: 0, isGift: false, sku: null, unit: null, matchSource: 'none' });

// [2026-12-05 01:20 AM Nguyễn Văn Thủy] HD — khongChonMa: hoá đơn thôi chọn mã, nhận diện ở phiếu ghép mã (Hàng NCC chưa ghép mã) (đóng góp)
export function BangDongHoaDon({ lines, onChange, readOnly, editNcc, partnerCode = '', names = {}, docDate, khongChonMa }: { khongChonMa?: boolean; lines: InvoiceLine[]; onChange?: (lines: InvoiceLine[]) => void; readOnly?: boolean; editNcc?: boolean; partnerCode?: string; names?: Record<string, string>; /** Ngày hoá đơn: hiệu lực giá mua khi thêm nhanh mặt hàng. */ docDate?: string }) {
  const latest = useRef(lines);
  latest.current = lines;
  // Gõ tay: dòng chưa có mã, chưa tra (candidates chưa có) → dừng gõ 0,5 giây thì hỏi máy chủ nhận diện. Cách ghi đã học / đã khai
  // → tự điền mã; không chắc → gợi ý. Sửa tên / mã / ĐVT NCC thì xoá kết quả cũ để tra lại.
  const pending = lines.map((l, i) => ({ l, i })).filter(({ l }) => !l.sku && l.candidates === undefined && (l.nccName.trim().length >= 3 || l.nccSku.trim().length >= 2));
  const pendingKey = `${partnerCode}|${pending.map(({ l, i }) => `${i}:${l.nccSku}:${l.nccName}:${l.nccUnit}`).join('|')}`;
  useEffect(() => {
    if (readOnly || !onChange || !pending.length) return;
    const t = setTimeout(() => {
      const asked = pending.map(({ l, i }) => ({ i, nccSku: l.nccSku, nccName: l.nccName, nccUnit: l.nccUnit }));
      void invoiceApi.prepare(partnerCode, [{ no: 'goi-y', lines: asked.map((a) => ({ nccSku: a.nccSku, nccName: a.nccName || a.nccSku, nccUnit: a.nccUnit, qty: 1 })) }]).then((res) => {
        const got = res[0]?.lines ?? [];
        const cur = latest.current;
        onChange(cur.map((l, k) => {
          const j = asked.findIndex((a) => a.i === k);
          const r = got[j];
          // Người dùng đã gõ tiếp / đã chọn mã trong lúc chờ → bỏ kết quả cũ.
          if (j < 0 || !r || l.sku || l.nccSku !== asked[j]!.nccSku || l.nccName !== asked[j]!.nccName || l.nccUnit !== asked[j]!.nccUnit) return l;
          return r.sku ? { ...l, sku: r.sku, unit: r.unit, matchSource: r.matchSource, candidates: [] } : { ...l, candidates: r.candidates ?? [] };
        }));
      }).catch(() => undefined);
    }, 500);
    return () => clearTimeout(t);
  }, [pendingKey, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const skus = [...new Set(lines.map((l) => l.sku).filter(Boolean) as string[])].sort();
  // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — ĐVT luôn lấy mới (trước đệm 60 giây: sửa ĐVT mặt hàng rồi chọn lại mã vẫn ra ĐVT cũ) (đóng góp)
  const units = useQuery({ queryKey: ['mua-hang', 'units', skus.join(',')], enabled: skus.length > 0, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: true, queryFn: () => api.post<Record<string, ProductUnit[]>>(`${P}/units`, { skus }) });
  // Tên mặt hàng của mã đã chọn: so với tên NCC ghi để cảnh báo "tên khác".
  const tenQ = useQuery({ queryKey: ['mua-hang', 'lookup-ten', skus.join(',')], enabled: skus.length > 0 && !readOnly, staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(skus) });
  const tenCua = (sku: string) => names[sku] || tenQ.data?.find((x) => x.sku === sku)?.name || '';
  const [themMa, setThemMa] = useState<{ i: number; n: number } | null>(null);
  // Chọn mã xong mà chưa có ĐVT: ĐVT NCC ghi trùng ĐVT đã khai của mã thì tự điền (không trùng thì để người dùng chọn — không đoán).
  useEffect(() => {
    if (readOnly || !units.data || !onChange) return;
    let changed = false;
    const next = lines.map((l) => {
      if (!l.sku || l.unit) return l;
      const u = unitFor(units.data![l.sku], l.nccUnit);
      if (!u) return l;
      changed = true;
      return { ...l, unit: u };
    });
    if (changed) onChange(next);
  }, [units.data, lines, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (i: number, patch: Partial<InvoiceLine>) => onChange?.(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const setCalc = (i: number, patch: Partial<InvoiceLine>) => onChange?.(lines.map((l, k) => (k === i ? recalc({ ...l, ...patch }) : l)));
  const ed = !readOnly && editNcc;
  const txt = (i: number, k: 'nccSku' | 'nccName' | 'nccUnit', w: number) => <input className="input" style={{ width: w, height: 28 }} value={lines[i]![k]} onChange={(e) => set(i, { [k]: e.target.value, candidates: undefined })} />;
  const nb = (i: number, k: 'qty' | 'price' | 'discountAmount', w = 90) => <NumInput style={{ width: w, height: 28 }} value={lines[i]![k]} onChange={(n) => setCalc(i, { [k]: n ?? 0 })} />;
  // [2026-11-27 03:55 PM Nguyễn Văn Thủy] MH22 — thêm nhanh mặt hàng từ dòng hoá đơn NCC: điền sẵn tên, ĐVT, thuế suất, giá mua theo NCC (đóng góp)
  // Tên dài hơn 50 ký tự mà có tiền tố loại hàng "…: tên" (vd "Thực phẩm dinh dưỡng y học: Ensure …") thì lấy phần sau dấu hai chấm.
  const tenGoiY = (s: string) => { const t = s.trim(); if (t.length <= 50) return t; const sau = t.includes(':') ? t.slice(t.indexOf(':') + 1).trim() : ''; return sau || t; };
  const goiYThem = (l: InvoiceLine) => ({
    name: tenGoiY(l.nccName), unit: l.nccUnit.trim() || undefined, taxRate: l.taxRate,
    ncc: partnerCode ? { partnerCode, unit: l.nccUnit.trim(), price: l.isGift ? null : l.price || null, validFrom: docDate || new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10), nccSku: l.nccSku.trim() } : undefined,
  });
  const choose = (i: number, sku: string, unit?: string, xacNhan = false) => { set(i, { sku: sku || null, unit: sku ? unit ?? null : null, matchSource: sku ? 'manual' : 'none', nameConfirmed: xacNhan || undefined }); if (sku) void units.refetch(); };
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="mh-mini" style={{ minWidth: 1100 }}>
        <thead>
          <tr>
            <th>#</th><th>Mã nhà cung cấp</th><th>Tên hàng (NCC ghi)</th><th>ĐVT NCC</th><th className="num">SL</th><th className="num">Đơn giá chưa thuế</th><th className="num">CK</th><th className="num">Thành tiền</th><th className="num">Thuế</th>
            <th style={{ minWidth: 300 }}>Mã hàng bên mình</th><th>ĐVT bên mình</th><th>Nhận diện</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => {
            const us = l.sku ? units.data?.[l.sku] ?? [] : [];
            return (
              <tr key={i} style={!l.sku ? { background: 'var(--warn-bg, #fff7e6)' } : undefined}>
                <td>{l.lineNo}</td>
                {ed ? <>
                  <td>{txt(i, 'nccSku', 90)}</td>
                  <td>{txt(i, 'nccName', 240)}<label style={{ fontSize: 11, marginLeft: 4 }}><input type="checkbox" checked={l.isGift} onChange={(e) => setCalc(i, { isGift: e.target.checked })} /> tặng</label></td>
                  <td>{txt(i, 'nccUnit', 60)}</td>
                  <td className="num">{nb(i, 'qty', 70)}</td>
                  <td className="num">{nb(i, 'price', 100)}</td>
                  <td className="num">{nb(i, 'discountAmount', 80)}</td>
                  <td className="num">{vnd(l.amount)}</td>
                  <td className="num"><select className="select input" style={{ height: 28 }} value={l.taxRate === null ? 'kct' : String(l.taxRate)} onChange={(e) => setCalc(i, { taxRate: e.target.value === 'kct' ? null : Number(e.target.value) })}>
                    {['0', '5', '8', '10'].map((r) => <option key={r} value={r}>{r}%</option>)}<option value="kct">{l.kkknt ? 'KKKNT' : 'KCT'}</option></select></td>
                </> : <>
                  <td className="mono">{l.nccSku}</td>
                  <td title={l.nccName} style={{ maxWidth: 300 }}>{l.nccName}{l.isGift && <span className="badge badge-info" style={{ marginLeft: 4 }}>Tặng</span>}</td>
                  <td>{l.nccUnit}</td>
                  <td className="num">{q(l.qty)}</td>
                  <td className="num">{l.isGift ? '0' : q(l.price)}</td>
                  <td className="num">{l.discountAmount ? vnd(l.discountAmount) : ''}</td>
                  <td className="num">{vnd(l.amount)}</td>
                  <td className="num">{nhanThue(l.taxRate, l.kkknt)}</td>
                </>}
                <td>
                  {readOnly || khongChonMa ? (l.sku ? <span><b className="mono">{l.sku}</b> {names[l.sku] ?? ''}</span>
                    : l.candidates?.some((c) => c.tenKhac) ? <span className="mh-bad" title={l.candidates.find((c) => c.tenKhac)!.why}>chưa có mã — tên khác "{l.candidates.find((c) => c.tenKhac)!.name}"</span>
                      : <span className="mh-bad">{khongChonMa ? 'chưa ghép mã' : 'chưa chọn mã'}</span>) : (() => {
                    // [2026-12-04 09:30 AM Nguyễn Văn Thủy] MH22 — tên hoá đơn khác tên mặt hàng: cảnh báo + "Đúng là cùng hàng" / "Tạo mã mới"; chưa có mã: nút Tạo mã mới rõ ràng (đóng góp)
                    const ck = !l.sku ? l.candidates?.find((c) => c.tenKhac) : undefined;
                    const tenMa = l.sku ? tenCua(l.sku) : '';
                    const lechTen = Boolean(l.sku && tenMa && !l.nameConfirmed && l.matchSource === 'manual' && tenKhacXa(l.nccName, tenMa));
                    const nutTao = <button type="button" className="btn btn-xs btn-primary" title="Thêm mặt hàng mới: điền sẵn tên, ĐVT, thuế suất, giá mua theo hoá đơn" onClick={() => setThemMa({ i, n: Date.now() })}>+ Tạo mã mới</button>;
                    return (
                      <>
                        <ItemPicker canAdd addInitial={goiYThem(l)} themNgay={themMa?.i === i ? themMa.n : 0} value={l.sku ?? ''} onChange={(v) => choose(i, v)} placeholder="Chọn mã bên mình…" />
                        {ck && (
                          <div className="bd-canh-bao">
                            <div>⚠ Tên trên hoá đơn <b>"{l.nccName}"</b> khác tên mặt hàng <b>{ck.sku} "{ck.name}"</b> đã nối trước đây. Hàng mới thì tạo mã mới.</div>
                            <div className="row" style={{ gap: 6, marginTop: 4 }}>
                              {nutTao}
                              <button type="button" className="btn btn-xs" title="Nhớ cách ghi này là mặt hàng đó, lần sau tự nhận" onClick={() => choose(i, ck.sku, ck.unit, true)}>Đúng là cùng hàng</button>
                            </div>
                          </div>
                        )}
                        {lechTen && (
                          <div className="bd-canh-bao">
                            <div>⚠ Tên trên hoá đơn khác tên mặt hàng <b>"{tenMa}"</b> — có chắc là cùng hàng?</div>
                            <div className="row" style={{ gap: 6, marginTop: 4 }}>
                              <button type="button" className="btn btn-xs" onClick={() => set(i, { nameConfirmed: true })}>Đúng là cùng hàng</button>
                              {nutTao}
                            </div>
                          </div>
                        )}
                        {!l.sku && !ck && !!l.candidates?.length && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                            {l.candidates.map((c) => (
                              <button key={c.sku} type="button" className="btn btn-xs" title={`${c.why} — bấm để chọn`} onClick={() => choose(i, c.sku, c.unit, tenKhacXa(l.nccName, c.name) ? false : undefined)}>
                                {c.sku} · {c.name} <span className={c.score >= 0.75 ? 'mh-ok' : 'muted'}>{Math.round(c.score * 100)}%</span>
                              </button>
                            ))}
                            {nutTao}
                          </div>
                        )}
                        {!l.sku && l.candidates === undefined && (l.nccName.trim().length >= 3 || l.nccSku.trim().length >= 2) && <div className="muted" style={{ fontSize: 11 }}>Đang tìm gợi ý…</div>}
                        {!l.sku && l.candidates !== undefined && !l.candidates.length && <div className="row" style={{ gap: 6, marginTop: 4, alignItems: 'center' }}>{nutTao}<span className="muted" style={{ fontSize: 11 }}>Chưa có mặt hàng giống tên — tạo mã mới, hoặc tìm ở ô trên</span></div>}
                      </>
                    );
                  })()}
                </td>
                <td>
                  {readOnly || khongChonMa || !l.sku ? (l.unit ?? '') : (
                    <select className="select input" style={{ height: 28, ...(l.unit ? {} : { borderColor: 'var(--bad, #d33)' }) }} value={l.unit ?? ''} onChange={(e) => set(i, { unit: e.target.value, matchSource: 'manual' })} title="ĐVT bên mình tương ứng ĐVT NCC ghi (quy đổi theo tỉ lệ đã khai)">
                      {!us.some((u) => u.unit === l.unit) && <option value={l.unit ?? ''}>{l.unit || `— chọn ĐVT${l.nccUnit ? ` ứng với "${l.nccUnit}"` : ''} —`}</option>}
                      {us.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (= ${u.ratio})` : ''}</option>)}
                    </select>
                  )}
                </td>
                <td><span className={`badge ${l.sku ? (l.matchSource === 'manual' ? 'badge-info' : 'badge-ok') : 'badge-bad'}`}>{l.sku && l.nameConfirmed ? 'Đã xác nhận' : MATCH_LABEL[l.sku ? l.matchSource : 'none']}</span>
                  {ed && <button type="button" className="btn btn-xs" style={{ marginLeft: 4 }} title="Bỏ dòng" onClick={() => onChange?.(lines.filter((_, k) => k !== i).map((x, k) => ({ ...x, lineNo: k + 1 })))}>✕</button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {ed && <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => onChange?.([...lines, blankLine(lines.length + 1)])}>+ Thêm dòng</button>}
    </div>
  );
}
