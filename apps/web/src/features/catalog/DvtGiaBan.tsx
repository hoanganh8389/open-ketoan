/**
 * Hai thẻ của form Mặt hàng (tách riêng cho rõ — ĐVT là cấu hình kho / mua / bán chung; giá bán là cấu hình bán hàng):
 *   DvtQuyDoi — thẻ "Đơn vị tính": khai theo ĐVT trung gian như NCC nói ("1 Thùng = 12 Lốc"), phần mềm tự ra tỉ lệ về ĐVT nhỏ
 *               nhất (48 Lon) — chỉ tỉ lệ này được lưu (product_units.ratio). Dải tóm tắt "1 Thùng = 12 Lốc = 48 Lon".
 *   GiaBan    — thẻ "Giá bán": mỗi bảng giá một DÒNG, mỗi ĐVT một CỘT; ô trống hiện giá gợi ý theo tỉ lệ (bấm "lấy");
 *               dòng chi nhánh có % chênh so với giá công ty; dán cả dòng số từ Excel.
 * Giá MUA không nằm ở đây: thẻ "Mua hàng" (giá mua riêng của sản phẩm + giá theo từng NCC).
 * Phép tính dùng chung ở @ketoan/contracts (dvt.ts) — không viết lại ở chỗ khác.
 */
import { useT } from '@bizcity/web-shell/i18n';
import { useState, type ClipboardEvent } from 'react';
import { chainText, refOf, sortUnits, suggestPrice, unitProblems } from '@ketoan/contracts';
import { UnitNameInput } from './UnitNameInput';
import { useUnitNames } from './UnitNamesPage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { Field, Modal, NumInput } from '@/components/ui';
import { BangDong } from '@/components/khung';
import { giaTheoLai, NguonGiaLink, type GoiYLai, type NguonGia } from './GiaTheoTyLeLai';
/** Giá làm gốc một mã của một chi nhánh (API cost-branches, NT-DM-028). */
type GiaGocCn = { branchCode: string; name: string; cost: number | null; period: string; source: NguonGia | null };
import { money, num as soTheoNgonNgu, parseNum as docSoNhap } from '@/lib/format';
import { BieuDoLaiThuc } from './BieuDoLaiThuc';
import { BarChart3 } from 'lucide-react';
import { useBranches } from '@/components/filters';
import './dvt-gia-ban.css';

export interface UnitRow { unit: string; ratio: number; isDefault: boolean; isPurchaseDefault?: boolean; weightKg: number | null; note: string }
export interface PriceRow { priceListCode: string; unit: string; price: number | null; isDefaultUnit: boolean; note: string }
export interface PriceListLite { code: string; name: string; isCompany: boolean; isAuto?: boolean; isActive: boolean; branchCodes: string[]; /** NT-DM-028: bảng tự động của chi nhánh (rỗng = toàn công ty). */ autoBranchCode?: string }

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '' : soTheoNgonNgu(n));
// [2026-12-19 11:59 PM Võ Hoàng] PHASE-047 — I18N đợt 2: ô nhập đọc số theo ngôn ngữ đang chọn (parseNum của lib/format), khớp số đang hiện (đóng góp)
const num = (s: string): number | null => docSoNhap(s);
const QUICK = ['Lốc', 'Lốc_4', 'Lốc_6', 'Thùng', 'Hộp', 'Lon', 'Gói', 'Chai', 'Vỉ', 'Túi'];

type Props = {
  units: UnitRow[]; prices: PriceRow[]; lists: PriceListLite[]; shown: string[]; setShown: (f: (x: string[]) => string[]) => void;
  onUnit: (i: number, p: Partial<UnitRow>) => void; onAdd: (u: UnitRow) => void; onRemove: (i: number) => void; setPrice: (list: string, unit: string, price: number | null) => void;
};

/** Thẻ "Đơn vị tính": ĐVT & quy đổi. */
// [2026-12-11 11:30 PM Nguyễn Văn Thủy] DM10 — tuyChon: mã dịch vụ, ĐVT không bắt buộc — chưa gõ ĐVT nào thì không báo đỏ (đóng góp)
export function DvtQuyDoi({ units, onUnit, onAdd, onRemove, tuyChon }: Pick<Props, 'units' | 'onUnit' | 'onAdd' | 'onRemove'> & { tuyChon?: boolean }) {
  const { t } = useT();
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
          {/* [2026-12-20 10:51 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt D: bảng ĐVT dùng BangDong của khung; màu dòng ĐVT nhỏ nhất / dòng lỗi giữ qua lớp dvt-bang (đóng góp) */}
          <BangDong<(typeof units)[number]>
            className="dvt-bang"
            rows={units}
            rowKey={(_u, i) => String(i)}
            rowClass={(u, i) => [u === base ? 'is-base' : '', prob.rows[i] ? 'is-bad' : ''].filter(Boolean).join(' ') || undefined}
            cot={[
              { key: 'stt', ten: '', title: t('bang:dvt.col_order'), rong: 86, o: (u, i) => { const isBase = u === base; return isBase ? <em className="dvt-badge">Nhỏ nhất</em> : <em className="dvt-no">{i + 1}</em>; } },
              { key: 'unit', ten: t('bang:dvt.col_name'), title: t('bang:dvt.col_name'), rong: 220, o: (u, i) => { const isBase = u === base; return <UnitNameInput value={u.unit} onChange={(v) => onUnit(i, { unit: v })} exclude={units.filter((_, j) => j !== i).map((x) => x.unit)} placeholder={isBase || i === 0 ? 'Chọn: Lon, Hộp…' : 'Chọn: Lốc, Thùng…'} invalid={Boolean(prob.rows[i])} />; } },
              { key: 'conv', ten: t('bang:dvt.col_conv'), title: t('bang:dvt.col_conv'), o: (u, i) => { const isBase = u === base;
                const ref = isBase ? undefined : refFor(i);
                const qty = ref && u.ratio > 0 ? Math.round((u.ratio / ref.ratio) * 1e6) / 1e6 : null;
                const refChoices = units.filter((x, j) => j !== i && x.unit.trim() && x.ratio > 0 && (!(u.ratio > 0) || x.ratio < u.ratio));
                return <div className="dvt-conv">
                  {isBase ? <span className="muted">Đơn vị nhỏ nhất · tồn kho tính theo ĐVT này</span> : <>
                    <span className="dvt-eq">1 {u.unit || 'ĐVT'} =</span>
                    <input className="input num dvt-qty" value={qty ?? ''} placeholder="SL" onChange={(e) => { const n = num(e.target.value); onUnit(i, { ratio: n && ref ? Math.round(n * ref.ratio * 1e6) / 1e6 : 0 }); }} />
                    <select className="select input dvt-ref" value={ref?.unit ?? ''} onChange={(e) => { const r = units.find((x) => x.unit === e.target.value); setRefs((x) => ({ ...x, [i]: e.target.value })); if (r && qty) onUnit(i, { ratio: Math.round(qty * r.ratio * 1e6) / 1e6 }); }}>
                      {refChoices.map((x) => <option key={x.unit} value={x.unit}>{x.unit}</option>)}
                    </select>
                    {ref && base && ref !== base && u.ratio > 0 && <span className="dvt-to">= {fmt(u.ratio)} {base.unit}</span>}
                  </>}
                  {prob.rows[i] && <small className="mh-bad">{prob.rows[i]}</small>}
                </div>; } },
              { key: 'main', ten: t('bang:dvt.col_main'), title: t('bang:dvt.main_tip'), rong: 90, oClass: () => 'c', o: (u, i) => <label className={`dvt-pill ${u.isDefault ? 'on' : ''}`}><input type="radio" name="dvt-chinh" checked={u.isDefault} onChange={() => onUnit(i, { isDefault: true })} />Bán</label> },
              { key: 'bo', ten: '', title: t('ketoan:action.remove_line'), rong: 44, o: (u, i) => { const isBase = u === base; return <>{units.length > 1 && !isBase && <button type="button" className="btn btn-xs" title="Bỏ ĐVT này (giá của ĐVT bỏ theo)" onClick={() => { setRefs({}); onRemove(i); }}>×</button>}</>; } },
            ]}
          />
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

/** Thẻ "Giá bán": bảng giá công ty / chi nhánh / giá bán cố định theo từng ĐVT — CHỈ XEM (giá khai một đầu mối ở DM14). */
// [2026-11-12 Nguyễn Văn Thủy] hàng chính chỉ khai bảng giá công ty (luôn bán theo giá công ty) (đóng góp)
// [2026-12-11 08:30 PM Nguyễn Văn Thủy] GIABAN — lai: gợi ý giá theo tỷ lệ lãi nhóm hàng (dòng dưới tiêu đề) (đóng góp)
// [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — tyLe: ô Tỷ lệ lãi yêu cầu (%) của mặt hàng; bảng giá tự động phần mềm tự ghi (0242) (đóng góp)
// [2026-12-14 07:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 (luồng khai giá DM14 14/12): thẻ Giá bán ở DM10 chỉ XEM giá các bảng giá + dòng Giá bán cố định
// (bảng tự động); khai / sửa giá bằng nút "Mở Bảng giá bán" (DM14 lọc sẵn mã). Form không gửi giá khi lưu. Ô Tỷ lệ lãi yêu cầu vẫn khai ở đây (đóng góp)
/** Một dòng của bảng giá chỉ xem: bảng giá khai tay, bảng tự động toàn công ty, bảng tự động của từng chi nhánh. */
type DongGia = { loai: 'bang' | 'tuDong' | 'tuDongCn'; l: PriceListLite };

export function GiaBan({ sku, units, prices, lists: listsAll, onlyCompany, lai, tyLe }: Pick<Props, 'units' | 'prices' | 'lists'> & { sku?: string; onlyCompany?: boolean; lai?: GoiYLai; tyLe?: { value: number | null; set: (n: number | null) => void } }) {
  const { t } = useT(); // [2026-12-15 03:56 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: chữ màn qua t() (SC-UI-5) (đóng góp)
  const lists = listsAll.filter((l) => !l.isAuto);
  // [2026-12-15 03:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-028: bảng tự động toàn công ty + mỗi chi nhánh một dòng (khi giá theo chi nhánh) (đóng góp)
  const tuDong = listsAll.find((l) => l.isAuto && l.isActive && !l.autoBranchCode);
  const all = sortUnits(units).filter((u) => u.unit.trim());
  const priceOf = (list: string, unit: string) => prices.find((p) => p.priceListCode === list && p.unit === unit)?.price;
  const coGia = (list: string) => all.some((u) => { const p = priceOf(list, u.unit); return p !== null && p !== undefined; });
  const company = lists.find((l) => l.isCompany);
  const tuDongCn = listsAll.filter((l) => l.isAuto && l.isActive && l.autoBranchCode && coGia(l.code));
  // [2026-12-16 10:20 AM Võ Hoàng] NGHIEM-THU — NT-DM-028 (góp ý 16/12): đang giá theo chi nhánh → dòng "Giá bán cố định" phía trên là của TOÀN CÔNG TY
  //   (shop không thuộc chi nhánh); mỗi dòng "· CN …" hiện giá làm gốc + nguồn của chi nhánh đó (cùng luồng máy chủ ghi bảng TU-DONG-<CN>) (đóng góp)
  const theoCn = listsAll.some((l) => l.isAuto && l.isActive && l.autoBranchCode);
  const gocCn = useQuery({ queryKey: ['sale-markup-cost-branches', sku], enabled: theoCn && Boolean(sku),
    queryFn: () => api.get<{ scope: 'company' | 'branch'; rows: GiaGocCn[] }>('/api/v1/catalog/sale-markups/cost-branches', { sku: sku! }) });
  const gocCua = (bc?: string) => gocCn.data?.rows.find((r) => r.branchCode === bc);
  const [xemLai, setXemLai] = useState(false); // [2026-12-11 10:00 PM Nguyễn Văn Thủy] GIABAN — biểu đồ lãi thực tế của nhóm (đóng góp)
  const nutLai = lai?.node ? <button type="button" data-view-ok className="btn btn-xs" title="Xem lãi thực tế các mã cùng nhóm (biểu đồ)" onClick={() => setXemLai(true)}><BarChart3 size={13} /> Lãi thực tế</button> : null;
  const hang = [...(company ? [company] : []), ...lists.filter((l) => !l.isCompany && !onlyCompany && coGia(l.code))];
  const moDm14 = sku ? `/danh-muc/bang-gia?sku=${encodeURIComponent(sku)}` : '';
  const dongGia: DongGia[] = [...hang.map((l) => ({ loai: 'bang' as const, l })), ...(tuDong ? [{ loai: 'tuDong' as const, l: tuDong }] : []), ...tuDongCn.map((l) => ({ loai: 'tuDongCn' as const, l }))];
  return (
    <div className="full blk-stack">
      <section className="blk blk-green">
        <header>
          <div><b>Giá bán theo bảng giá</b><span>{t('ketoan:price.view_only_note')}</span></div>
          {moDm14 ? <a className="btn btn-sm" data-view-ok href={moDm14} target="_blank" rel="noreferrer" title={t('ketoan:price.open_dm14_tip')}>Mở Bảng giá bán</a>
            : <span className="muted" style={{ fontSize: 12 }}>Lưu mặt hàng rồi khai giá ở DM14 Bảng giá bán.</span>}
        </header>
        {tyLe && (
          <div className="dvt-lai" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12.5, padding: '6px 10px' }}>
            {/* [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027: giá làm gốc = giá mua NCC cao nhất (chưa có thì giá vốn); dòng "lấy từ" + link mở MH38 / ACC49 (đóng góp) */}
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }} title={t('ketoan:price.markup_tip')}>
              {t('ketoan:price.markup_label')} <NumInput className="input num" style={{ width: 70 }} value={tyLe.value} onChange={(n) => tyLe.set(n === null ? null : Math.min(Math.max(n, 0), 1000))} /> %
            </label>
            {lai?.ok && all.length > 0 ? <span title={t('ketoan:price.fixed_tip', { base: money(Math.round(lai.cost)), list: tuDong?.name ?? t('ketoan:price.auto_list') })}>
                {t('ketoan:price.fixed_head', { pct: lai.pct, from: lai.from })}{theoCn && <b> {t('ketoan:price.fixed_scope_company')}</b>}{onlyCompany && <span className="muted"> {t('ketoan:price.main_item_note')}</span>}:
                <span className="muted" style={{ display: 'block', marginLeft: 12 }}>{t('ketoan:price.base_from')} <NguonGiaLink sku={sku ?? ''} source={lai.costSource} /></span>
                {all.map((u) => { const r = Number(u.ratio) || 1; const von = lai.cost * r; return (
                  <span key={u.unit} style={{ display: 'block', marginLeft: 12 }}>
                    {u.unit}: <b>{fmt(giaTheoLai(lai, r))}</b> <span className="muted">{t(lai.costSource.kind === 'ncc' ? 'ketoan:price.calc_supplier' : 'ketoan:price.calc_cost', {
                      base: money(Math.round(von)),
                      conv: r !== 1 ? ` (= ${money(Math.round(lai.cost))} × ${r})` : '', pct: lai.pct, tax: lai.tax, raw: money(Math.round(von * (100 + lai.pct) * (100 + lai.tax) / 10000)) })}</span>
                  </span>); })}</span>
              : <span className="muted">{lai && !lai.ok && lai.why ? lai.why : t('ketoan:price.missing_base')} — {onlyCompany ? t('ketoan:price.keep_old_company') : t('ketoan:price.keep_old_branch')}</span>}
            {nutLai}
          </div>
        )}
        {xemLai && lai?.node && <BieuDoLaiThuc kind={lai.node.kind} code={lai.node.code} onClose={() => setXemLai(false)} />}
        {!all.length ? <div className="muted" style={{ padding: 8 }}>Khai ĐVT ở thẻ Đơn vị tính trước.</div> : (
          <div style={{ overflowX: 'auto' }}>
            {/* [2026-12-20 10:51 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt D: bảng giá (chỉ xem) dùng BangDong của khung, cột theo ĐVT (đóng góp) */}
            <BangDong<DongGia>
              className="dvt-bang"
              rows={dongGia}
              rowKey={(d) => `${d.loai}:${d.l.code}`}
              rowClass={(d) => (d.loai === 'bang' && d.l.isCompany ? 'is-company' : undefined)}
              trong={t('bang:dvt.no_list')}
              cot={[
                { key: 'list', ten: t('bang:dvt.col_list'), title: t('bang:dvt.col_list'), rong: 220, oClass: () => 'dvt-list', o: (d) => (
                  <div style={{ whiteSpace: 'normal' }}>{d.loai === 'bang'
                    ? <><b>{d.l.name}</b>{d.l.isCompany ? <span className="dvt-tag">Công ty</span> : <small>{d.l.branchCodes.length ? `${d.l.branchCodes.length} chi nhánh` : 'chưa gán chi nhánh'}</small>}</>
                    : d.loai === 'tuDong'
                    ? <><b>{theoCn ? t('ketoan:price.fixed_row_company') : 'Giá bán cố định'}</b><small>{d.l.name} · phần mềm tự ghi</small></>
                    : <><b>Giá bán cố định · CN {d.l.autoBranchCode}</b><small>{d.l.name} · phần mềm tự ghi</small>
                      {(() => { const g = gocCua(d.l.autoBranchCode); if (!g) return null; return g.source
                        ? <small style={{ display: 'block' }}>{t('ketoan:price.base_from')} <NguonGiaLink sku={sku ?? ''} source={g.source} /></small>
                        : <small className="muted" style={{ display: 'block' }}>{t('ketoan:price.cn_no_base')}</small>; })()}</>}
                  </div>
                ) },
                ...all.map((u) => ({
                  key: `u:${u.unit}`, so: true, title: u.isDefault ? t('bang:dvt.main_tip') : u.unit,
                  ten: <>{u.unit}{u.ratio !== 1 && <small> ×{fmt(u.ratio)}</small>}</>,
                  o: (d: DongGia) => {
                    const p = priceOf(d.l.code, u.unit);
                    const c = d.loai === 'bang' && company && !d.l.isCompany ? priceOf(company.code, u.unit) : undefined;
                    const diff = p && c ? Math.round(((p - c) / c) * 1000) / 10 : null;
                    return <>{p === null || p === undefined ? <span className="muted">—</span> : fmt(p)}{diff !== null && diff !== 0 && <small className={diff < 0 ? 'dvt-down' : 'dvt-up'}> {diff > 0 ? '+' : ''}{diff}%</small>}</>;
                  },
                })),
              ]}
            />
          </div>
        )}
        <div className="muted" style={{ fontSize: 12, padding: '6px 0' }}>{onlyCompany ? 'Hàng chính: bán theo giá công ty; chưa có giá công ty thì dùng giá bán cố định.' : 'Hàng thường: giá chi nhánh → giá bán cố định → giá công ty.'}{theoCn && <> {t('ketoan:price.order_branch_note')}</>}</div>
      </section>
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
      // [2026-12-20 11:04 AM Võ Hoàng] PHASE-047 — R-LOG-2: tải danh sách lỗi thì báo và dừng, không PUT ghi đè ghi chú thành rỗng (đóng góp)
      let all: { code: string; name: string; note?: string }[];
      try { all = await api.get<{ code: string; name: string; note?: string }[]>('/api/v1/catalog/price-lists'); }
      catch (e) { setErr(errorText(e)); return; }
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
