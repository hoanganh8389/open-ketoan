/**
 * CÔNG THỨC ĐẶT HÀNG (MH18) — cấu hình riêng từng chi nhánh, nhân viên mua hàng tự chỉnh:
 *   1. Kho: kho nào cộng vào "Tồn kho", kho nào lấy "Tồn max kho"; kho chuẩn của từng shop (thường mỗi shop một kho).
 *   2. Thành phần: bật / tắt, dấu + / −, hệ số, số ngày bán dự phòng; phần shop cộng gộp hay chỉ cộng phần thiếu.
 *   3. Làm tròn, đuôi mã bỏ qua, tốc độ bán (số ngày đo, số ngày đủ hàng), dự phòng kho, ngưỡng nửa thùng, duyệt tự động.
 * Bên phải: công thức viết bằng chữ + ví dụ tính trên một mã thật (gõ mã để xem), chạy lại theo cấu hình đang sửa (chưa lưu).
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_FORMULA, FORMULA_VARS, formulaText, orderNeed, varLabel, type FormulaConfig, type FormulaTerm } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { BangDong, BangO, DongO } from '@/components/khung';
import { ErrorBox, Loading, NumInput } from '@/components/ui';
import { ItemPicker } from '@/components/pickers';
import { errorText } from '@/lib/api';
// [2026-12-27 07:13 PM Võ Hoàng] PHASE-047 — VFER-017 lát 6: ô hệ số và các ô số lẻ đọc / hiện theo ngôn ngữ đang chọn (NumInput); giá trị lưu không đổi; giờ lưu dd/mm/yyyy HH:mm giờ Việt Nam (đóng góp)
import { dateTime } from '@/lib/format';
import { qtyFmt, stockApi, useHierarchy } from './api';
import { ChonChiNhanhCha, ChuaPhanCap } from './chung';
import { useOrgTree } from '@/lib/orgUnits';
import { useT } from '@bizcity/web-shell/i18n';

export function CongThucPage() {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const h = useHierarchy();
  const [parent, setParent] = useState('');
  const f = useQuery({ queryKey: ['ton-max', 'formula', parent], enabled: Boolean(parent), queryFn: () => stockApi.formula(parent) });
  const [cfg, setCfg] = useState<FormulaConfig | null>(null);
  const [sku, setSku] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (f.data) setCfg(f.data.config); }, [f.data]);
  const ex = useQuery({ queryKey: ['ton-max', 'example', parent, sku], enabled: Boolean(parent && sku), queryFn: () => stockApi.analysis(parent, sku) });
  const node = (h.data?.branches ?? []).find((b) => b.code === parent);
  const shops = (h.data?.branches ?? []).filter((b) => b.level === 'shop' && b.parentCode === parent);
  const excl = new Set(cfg?.excludeShops ?? []);
  // Cửa hàng nhóm theo tỉnh (nút sơ đồ tổ chức gắn với cửa hàng); chưa gắn thì vào nhóm "Chưa gắn sơ đồ tổ chức".
  const org = useOrgTree();
  const orgOf = new Map((org.data?.branches ?? []).map((b) => [b.code, b.orgCode ?? '']));
  const orgName = (c: string) => (c ? org.data?.nodes.find((n) => n.code === c)?.name ?? c : 'Chưa gắn sơ đồ tổ chức');
  const shopGroups = [...shops.reduce((m, sh) => { const g = orgOf.get(sh.code) ?? ''; m.set(g, [...(m.get(g) ?? []), sh]); return m; }, new Map<string, typeof shops>())].sort((x, y) => (x[0] ? 0 : 1) - (y[0] ? 0 : 1) || orgName(x[0]).localeCompare(orgName(y[0]), 'vi'));
  const stopped = shops.filter((s) => !s.isActive && !excl.has(s.code));
  const dirty = Boolean(cfg && f.data && JSON.stringify(cfg) !== JSON.stringify(f.data.config));
  const up = (p: Partial<FormulaConfig>) => setCfg((c) => (c ? { ...c, ...p } : c));
  const upTerm = (key: string, p: Partial<FormulaTerm>) => setCfg((c) => (c ? { ...c, terms: c.terms.map((t) => (t.key === key ? { ...t, ...p } : t)) } : c));
  const move = (i: number, d: -1 | 1) => setCfg((c) => { if (!c) return c; const t = [...c.terms]; const j = i + d; if (j < 0 || j >= t.length) return c; [t[i], t[j]] = [t[j]!, t[i]!]; return { ...c, terms: t }; });
  type WhField = 'stockWarehouses' | 'maxWarehouses' | 'minWarehouses';
  /** Kho đang áp của từng cột khi chưa tích gì: tính tồn = mọi kho đang dùng; lấy max = kho mặc định; lấy min = như lấy max. */
  const effective = (field: WhField): string[] => {
    const saved = cfg?.[field] ?? [];
    if (saved.length) return saved;
    if (field === 'stockWarehouses') return node?.warehouses.filter((w) => w.isActive).map((w) => w.code) ?? [];
    if (field === 'minWarehouses') return effective('maxWarehouses');
    return [node?.warehouses.find((w) => w.isDefault)?.code ?? node?.warehouses[0]?.code ?? ''];
  };
  const toggleWh = (field: WhField, code: string) => setCfg((c) => { if (!c) return c; const cur = effective(field); return { ...c, [field]: cur.includes(code) ? cur.filter((x) => x !== code) : [...cur, code] }; });

  // Ví dụ: số liệu máy chủ trả theo công thức ĐÃ LƯU; tính lại tại chỗ theo cấu hình đang sửa (các thành phần đã có số).
  const row = ex.data?.rows[0];
  const live = useMemo(() => {
    if (!row || !cfg) return null;
    const days = cfg.terms.find((t) => t.key === 'banShop')?.days ?? 7;
    const savedDays = f.data?.config.terms.find((t) => t.key === 'banShop')?.days ?? 7;
    const perDay = row.banShop / Math.max(1, savedDays);
    return orderNeed({ maxKho: row.maxKho, minKho: row.minKho, tonKho: row.tonKho, diDuongKho: row.diDuongKho, diDuongShop: row.diDuongShop, banShopNgay: Array(Math.max(days, 1)).fill(perDay), banThangTruoc: row.banThangTruoc, dangDat: row.dangDat, shops: [{ code: 'all', max: row.maxShop, ton: row.tonShop }] }, cfg);
  }, [row, cfg, f.data]);

  const save = async () => {
    if (!cfg) return;
    setMsg(null);
    try { await stockApi.saveFormula(parent, cfg); setMsg({ ok: true, text: 'Đã lưu công thức — màn Phân tích đặt hàng tính theo công thức mới.' }); await qc.invalidateQueries({ queryKey: ['ton-max'] }); }
    catch (e) { setMsg({ ok: false, text: errorText(e) }); }
  };

  return (
    <>
      <PageHeader title="Công thức đặt hàng" code="MH18" helpKey="mua-hang-cong-thuc" subtitle="Mỗi chi nhánh một công thức tính SL cần nhập: chọn kho, bật / tắt thành phần, dấu, hệ số, số ngày; xem công thức bằng chữ và ví dụ trên mã thật" />
      <div className="card">
        <ChuaPhanCap branches={h.data?.branches} />
        <div className="tm-bar">
          {/* [2026-11-26 kiennt] NT-MH-017 — chọn lại đúng chi nhánh đang xem: không xoá cấu hình (trước đây treo "Đang tải…" vì không tải lại) (đóng góp) */}
          <ChonChiNhanhCha value={parent} onChange={(v) => { if (v === parent) return; setParent(v); setCfg(null); }} />
          {f.data && <span className="muted" style={{ fontSize: 12 }}>{f.data.saved ? `Lưu lần cuối bởi ${f.data.updatedBy} lúc ${dateTime(f.data.updatedAt!)}` : 'Chưa lưu riêng — đang dùng công thức chuẩn'}</span>}
          <span className="grow" />
          {/* [2026-11-25 kiennt] NT-MH-013 — nút "Về công thức chuẩn" đổi tên "Về công thức gợi ý" (đóng góp) */}
          <button className="btn btn-sm" onClick={() => setCfg({ ...DEFAULT_FORMULA, stockWarehouses: cfg?.stockWarehouses ?? [], maxWarehouses: cfg?.maxWarehouses ?? [], minWarehouses: cfg?.minWarehouses ?? [], shopWarehouses: cfg?.shopWarehouses ?? {} })}>Về công thức gợi ý</button>
          {dirty && <button className="btn btn-sm" onClick={() => setCfg(f.data!.config)}>Bỏ thay đổi</button>}
          <button className="btn btn-primary" disabled={!dirty} title={!dirty ? t("bang:khoa.no_changes_save") : undefined} onClick={() => void save()}>Lưu công thức</button>
        </div>
        {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-bad'}`} style={{ margin: '0 12px 8px' }}>{msg.text}</div>}
        <ErrorBox error={f.error ? errorText(f.error) : null} />
        {!cfg ? (parent ? <Loading /> : null) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)', gap: 12, padding: '0 12px 12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <section className="mh-panel">
                <h4>① Kho của chi nhánh</h4>
                <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Tích kho cộng vào <b>Tồn kho</b> (vd kho hàng + kho khuyến mại), kho lấy <b>Tồn max kho</b> và kho lấy <b>Tồn min kho</b> (dùng khi công thức bật Tồn min kho thay cho max). Không tích gì = mọi kho đang dùng / kho mặc định / như kho lấy max.</div>
                <BangDong<NonNullable<typeof node>['warehouses'][number]> className="tm-terms" rows={node?.warehouses ?? []} rowKey={(w) => w.code} rowClass={(w) => (w.isActive ? undefined : 'off')} cot={[
                  { key: 'kho', ten: 'Kho', title: 'Kho của chi nhánh (Danh mục kho DM12)', o: (w) => <><span className="mono">{w.code}</span> · {w.name}{w.isDefault && <span className="tm-chip info" style={{ marginLeft: 6 }}>mặc định</span>}{w.isPromo && <span className="tm-chip warn" style={{ marginLeft: 4 }}>KM</span>}</> },
                  { key: 'ton', ten: 'Tính tồn', title: 'Tích = tồn của kho này cộng vào thành phần Tồn kho', o: (w) => <input type="checkbox" checked={effective('stockWarehouses').includes(w.code)} onChange={() => toggleWh('stockWarehouses', w.code)} aria-label={`Tính tồn ${w.code}`} /> },
                  { key: 'max', ten: 'Lấy max', title: 'Tích = tồn max khai cho kho này cộng vào thành phần Tồn max kho', o: (w) => <input type="checkbox" checked={effective('maxWarehouses').includes(w.code)} onChange={() => toggleWh('maxWarehouses', w.code)} aria-label={`Lấy max ${w.code}`} /> },
                  { key: 'min', ten: 'Lấy min', title: 'Tích = tồn min khai cho kho này cộng vào thành phần Tồn min kho (dùng khi đặt theo min). Không tích ô nào = như kho lấy max', o: (w) => <input type="checkbox" checked={effective('minWarehouses').includes(w.code)} onChange={() => toggleWh('minWarehouses', w.code)} aria-label={`Lấy min ${w.code}`} /> },
                ]} />
              </section>
              <section className="mh-panel">
                <h4>② Cửa hàng tính vào công thức <span className="badge">{shops.length - excl.size} / {shops.length} cửa hàng</span>
                  <Link to="/danh-muc/so-do-to-chuc" className="btn btn-xs" style={{ marginLeft: 'auto' }} title="Cửa hàng thuộc chi nhánh nào: theo sơ đồ tổ chức">Sơ đồ tổ chức (DM16) →</Link></h4>
                <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
                  Cửa hàng xếp theo tỉnh của sơ đồ tổ chức. Ô tích = cửa hàng được cộng vào công thức; bỏ tích cửa hàng đã nghỉ / tạm dừng. Bấm <b>Lưu</b> để áp dụng.
                  {stopped.length > 0 && <> <button type="button" className="btn btn-xs" onClick={() => up({ excludeShops: [...new Set([...(cfg.excludeShops ?? []), ...stopped.map((s) => s.code)])] })}>Bỏ {stopped.length} cửa hàng đang ngừng</button></>}
                </div>
                {/* [2026-11-03 03:00 PM Nguyễn Văn Thủy] SDTC — cửa hàng nhóm theo tỉnh (sơ đồ tổ chức), tích / bỏ cả tỉnh */}
                {shopGroups.map(([g, list]) => {
                  const on = list.filter((s) => !excl.has(s.code)).length;
                  const setAll = (include: boolean) => up({ excludeShops: include ? (cfg.excludeShops ?? []).filter((x) => !list.some((s) => s.code === x)) : [...new Set([...(cfg.excludeShops ?? []), ...list.map((s) => s.code)])] });
                  return (
                    <div key={g} className="tm-prov">
                      <label className="tm-prov-head"><input type="checkbox" checked={on === list.length} ref={(el) => { if (el) el.indeterminate = on > 0 && on < list.length; }} onChange={() => setAll(on !== list.length)} />
                        <b>{orgName(g)}</b> <span className="muted">{on} / {list.length} cửa hàng</span></label>
                      <div className="tm-wh-grid">{list.map((s) => <label key={s.code} title={s.name} style={excl.has(s.code) ? { opacity: 0.55 } : undefined}>
                        <input type="checkbox" checked={!excl.has(s.code)} onChange={(e) => up({ excludeShops: e.target.checked ? (cfg.excludeShops ?? []).filter((x) => x !== s.code) : [...(cfg.excludeShops ?? []), s.code] })} />
                        <span style={{ minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: excl.has(s.code) ? 'line-through' : undefined }}><b className="mono">{s.code}</b> {s.name}</span>
                        {!s.isActive && <span className="badge badge-bad" style={{ fontSize: 10 }}>ngừng</span>}
                        {s.warehouses.length > 1 && <select className="select input" style={{ height: 24, fontSize: 11.5, width: 96 }} title="Kho chuẩn của cửa hàng" value={cfg.shopWarehouses[s.code] ?? ''} onChange={(e) => up({ shopWarehouses: { ...cfg.shopWarehouses, [s.code]: e.target.value } })}>
                          <option value="">mặc định</option>{s.warehouses.map((w) => <option key={w.code} value={w.code}>{w.code}</option>)}</select>}
                      </label>)}</div>
                    </div>
                  );
                })}
              </section>
              <section className="mh-panel">
                <h4>③ Thành phần công thức</h4>
                <BangDong<FormulaConfig['terms'][number]> className="tm-terms" rows={cfg.terms} rowKey={(t) => t.key} rowClass={(t) => (t.on ? undefined : 'off')} cot={[
                  { key: 'on', ten: 'Dùng', title: 'Tích = thành phần này có trong công thức; bỏ tích = không tính (vd bỏ Doanh số bán = không cộng dự phòng bán)', o: (t) => <input type="checkbox" checked={t.on} onChange={(e) => upTerm(t.key, { on: e.target.checked })} aria-label="Dùng" /> },
                  { key: 'ten', ten: 'Thành phần', title: 'Cách lấy số của từng thành phần ghi ngay dưới tên', o: (t) => { const v = FORMULA_VARS.find((x) => x.key === t.key)!; return <div style={{ whiteSpace: 'normal' }}><b>{t.key === 'banShop' ? `Bán ${t.days ?? 7} ngày của mọi shop` : v.label}</b><div className="muted" style={{ fontSize: 11 }}>{v.hint}</div></div>; } },
                  { key: 'dau', ten: 'Dấu', title: '+ cộng vào / − trừ đi khỏi SL cần nhập', o: (t) => <span className="tm-sign"><button className={t.sign > 0 ? 'on' : ''} onClick={() => upTerm(t.key, { sign: 1 })}>+</button><button className={t.sign < 0 ? 'on' : ''} onClick={() => upTerm(t.key, { sign: -1 })}>−</button></span> },
                  { key: 'heSo', ten: 'Hệ số', title: 'Nhân thêm trước khi cộng / trừ, vd doanh số × 1,5 (mặc định 1)', o: (t) => <NumInput className="tm-input" style={{ width: 56 }} value={t.factor ?? 1} blankZero={false} onChange={(v) => upTerm(t.key, { factor: v ?? 0 })} /> },
                  { key: 'ngay', ten: 'Số ngày', title: 'Riêng Doanh số bán: số ngày bán gần nhất cộng vào làm dự phòng', o: (t) => (t.key === 'banShop' ? <input className="tm-input" style={{ width: 50 }} value={t.days ?? 7} onChange={(e) => upTerm(t.key, { days: Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) })} /> : '') },
                  { key: 'thuTu', ten: '', title: 'Đổi thứ tự hiển thị trong công thức bằng chữ', o: (_, i) => <span style={{ whiteSpace: 'nowrap' }}><button className="btn btn-xs" onClick={() => move(i, -1)} title="Lên">↑</button><button className="btn btn-xs" onClick={() => move(i, 1)} title="Xuống">↓</button></span> },
                ]} />
                <div className="row" style={{ gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
                  <label className="checkbox chk-explain"><input type="radio" checked={cfg.shopGapMode === 'sum'} onChange={() => up({ shopGapMode: 'sum' })} /> <span><b>Phần shop cộng gộp</b><small>Tổng max shop − tổng tồn shop (shop dư bù shop thiếu) — cách đang dùng</small></span></label>
                  <label className="checkbox chk-explain"><input type="radio" checked={cfg.shopGapMode === 'positive'} onChange={() => up({ shopGapMode: 'positive' })} /> <span><b>Chỉ cộng phần thiếu từng shop</b><small>Shop dư không bù cho shop thiếu (hàng không điều chuyển giữa shop)</small></span></label>
                </div>
              </section>
              <section className="mh-panel">
                <h4>④ Làm tròn, tốc độ bán, chuyển hàng, duyệt max</h4>
                <BangO>
                  <DongO label="Làm tròn SL gợi ý mua"><select className="select input" value={cfg.roundBuy} onChange={(e) => up({ roundBuy: e.target.value as FormulaConfig['roundBuy'] })}><option value="up">Lên nguyên thùng</option><option value="nearest">Thùng gần nhất</option><option value="none">Không làm tròn</option></select></DongO>
                  <DongO label="Đo tốc độ bán trong"><input className="tm-input" value={cfg.windowDays} onChange={(e) => up({ windowDays: Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) })} /> ngày gần nhất</DongO>
                  <DongO label="Max shop gợi ý đủ bán"><NumInput className="tm-input" value={cfg.coverDays} blankZero={false} onChange={(v) => up({ coverDays: v || 1 })} /> ngày (bán / ngày × số này)</DongO>
                  <DongO label="Max kho gợi ý">tổng max shop + <NumInput className="tm-input" style={{ width: 56 }} value={cfg.warehouseBufferPct} blankZero={false} onChange={(v) => up({ warehouseBufferPct: v ?? 0 })} /> % dự phòng</DongO>
                  <DongO label="Chuyển xuống shop (tự động)">thiếu từ <NumInput className="tm-input" style={{ width: 56 }} value={Math.round(cfg.packThreshold * 100)} blankZero={false} onChange={(v) => up({ packThreshold: Math.min(100, v ?? 0) / 100 })} /> % thùng trở lên thì làm tròn lên nguyên thùng</DongO>
                  <DongO label="Duyệt tự động phiếu đăng ký max">khi max mới lệch max cũ không quá <NumInput className="tm-input" style={{ width: 56 }} value={cfg.autoApprovePct} blankZero={false} onChange={(v) => up({ autoApprovePct: v ?? 0 })} /> % (0 = luôn duyệt tay)</DongO>
                </BangO>
              </section>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, position: 'sticky', top: 8, alignSelf: 'start' }}>
              <section className="mh-panel">
                <h4>Công thức đang dùng {dirty && <span className="tm-chip warn">đang sửa, chưa lưu</span>}</h4>
                <div className="tm-formula">{formulaText(cfg)}</div>
                <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Số dương = cần nhập thêm; số âm = đang dư. SL gợi ý mua làm tròn theo quy cách thùng ({cfg.roundBuy === 'up' ? 'lên' : cfg.roundBuy === 'nearest' ? 'gần nhất' : 'không làm tròn'}). Kho tính tồn: <b>{effective('stockWarehouses').join(', ') || '—'}</b> · kho lấy max: <b>{effective('maxWarehouses').join(', ') || '—'}</b>.</div>
              </section>
              <section className="mh-panel">
                <h4>Ví dụ trên một mã thật</h4>
                <div style={{ width: '100%', marginBottom: 6 }}><ItemPicker value={sku} onChange={setSku} placeholder="Gõ mã / tên hàng để xem ví dụ" /></div>
                {ex.isLoading && <Loading />}
                {row && live && (
                  <BangDong<(typeof live.parts)[number]> rows={live.parts} rowKey={(p) => p.key} cot={[
                    { key: 'ten', ten: 'Thành phần', title: 'Các thành phần đang dùng của công thức', o: (p) => <>{p.sign < 0 ? '−' : '+'} {p.label}</> },
                    { key: 'so', ten: 'Số', so: true, title: 'Số của mã ví dụ, đã nhân dấu và hệ số', o: (p) => qtyFmt(p.value) },
                  ]} dongThem={<>
                    <tr><td><b>= SL cần nhập</b></td><td className={`num ${live.need > 0 ? 'tm-need' : 'tm-need-neg'}`}><b>{qtyFmt(live.need)}</b> {row.baseUnit}</td></tr>
                    {row.pack && <tr><td>Quy cách</td><td className="num">1 {row.packUnit} = {row.pack} {row.baseUnit}</td></tr>}
                  </>} />
                )}
                {row && <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>{row.name} · {row.shopsWithMax} shop có max, {row.shopsBelowMax} shop đang dưới max · bán tháng trước {qtyFmt(row.banThangTruoc)}{row.orders.length ? ` · đang đặt: ${row.orders.map((o) => `${o.docNo} còn ${qtyFmt(o.remaining)}`).join(', ')}` : ''}</div>}
                {sku && ex.data && !row && <div className="muted">Mã này chưa có số liệu ở chi nhánh {parent}.</div>}
                <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>Ví dụ tính lại ngay theo cấu hình đang sửa; kho chọn khác thì bấm Lưu để lấy lại số tồn đúng kho.</div>
              </section>
              <section className="mh-panel"><h4>Ghi nhớ</h4><ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5 }}>
                {FORMULA_VARS.map((v) => <li key={v.key}><b>{varLabel(v.key)}</b>: {v.hint}</li>)}
              </ul></section>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
