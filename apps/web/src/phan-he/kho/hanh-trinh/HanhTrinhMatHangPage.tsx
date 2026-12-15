// [2026-11-03 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — W1: màn Hành trình mặt hàng (ACC95) — truy vết vòng đời một mặt hàng, "Vì sao giá vốn này?" (ADR-0021, R-CONT-0 / R-CONT-8)
// [2026-11-21 10:10 AM Võ Hoàng] PHASE-031 — S031-23: làn Chính sách (bizcity_lineage@1 0.4.0-draft) — "dòng này tặng theo KEY@bản", kết quả L4b, nút Chính sách căn cứ; không màn mới
/**
 * HÀNH TRÌNH MẶT HÀNG (ACC95). Một mặt hàng, một câu chuyện: mua · nhập → bán · xuất → trả → chuyển kho, bút toán mang mã hàng,
 * giá vốn từng tháng. Sự kiện KẾ TOÁN (đổi sổ / đổi giá trị tồn) viền đậm; sự kiện VẬN HÀNH (chuyển kho cùng nhóm tính giá) nhạt.
 *   - bấm một sự kiện → làm nổi các sự kiện nối với nó (cùng chứng từ, hoặc hàng trả ↔ chứng từ bán gốc);
 *   - "Vì sao giá vốn này?" ở mỗi tháng → công thức đơn giá bằng số thật + các phiếu góp vào;
 *   - phần chưa truy được (`coverage.notes`) nói rõ, không giả vờ đầy đủ.
 * Vào bằng đường dẫn: /bao-cao/hanh-trinh-mat-hang?sku=SUA01&from=2026-10-01&to=2026-10-31 (nút "Truy vết" ở các báo cáo / danh mục).
 * Dữ liệu: GET /api/v1/lineage/* (bizcity_lineage@1, chỉ đọc). Làn Chính sách (0.4.0): `events[].policy`, `policies` — chính sách đã áp
 * trên hành trình, kết quả L4b; "Chính sách căn cứ" mở màn Chính sách, tab Truy vết.
 */
// [2026-12-08 kiennt] NT-KHO-009 — 6 bảng tự dựng (thẻ đang dùng, lịch sử, dòng thời gian, giá vốn tháng, phiếu góp vào giá vốn, bút toán) chuyển sang BangDong;
//   dòng nối với sự kiện đang chọn tô như dòng chọn; "Vì sao giá vốn này?" ở cột Chức năng (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LINEAGE_LANE, type CostExplain, type ItemHistory, type ItemImpact, type LineageEvent, type LineageItem, type LineagePolicyTag } from '@ketoan/contracts';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading, Money } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { ThanhDanhSach, useBoLoc } from '@/components/khung';
import { BangDong } from '@/components/khung/BangDong';
import { ChucNangDong } from '@/components/khung/NutMenu';

interface SearchRow { sku: string; name: string; unit: string; barcode: string; isActive: boolean; isDraft: boolean }
const LANES: { key: 'in' | 'out' | 'return' | 'move'; title: string }[] = [
  { key: 'in', title: 'Mua · nhập' }, { key: 'out', title: 'Bán · xuất' }, { key: 'return', title: 'Trả hàng' }, { key: 'move', title: 'Chuyển kho' },
];
const qty = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Đường dẫn mở chứng từ ở danh sách chứng từ (lọc đúng số chứng từ, đủ ngày). */
const docLink = (e: { docNo: string; at: string }) => `/chung-tu?status=&search=${encodeURIComponent(e.docNo)}&from=${e.at}&to=${e.at}`;
/** Màn Chính sách, tab Truy vết, mở thẳng chuỗi chính sách căn cứ của một chứng từ. */
const policyLink = (docKey: string) => `/he-thong/chinh-sach?xem=truy-vet&chung-tu=${encodeURIComponent(docKey)}`;
/** "tặng theo KEY@bản" cho dòng quà theo chính sách của chính dòng; "theo KEY@bản" khi chính sách ở cấp phiếu. */
const policyText = (t: LineagePolicyTag, isGift: boolean) => `${t.scope === 'line' && isGift ? 'tặng theo' : 'theo'} ${t.key}@${t.version}`;
function PolicyBadges({ e }: { e: LineageEvent }) {
  if (!e.policy?.length) return null;
  return <>{e.policy.map((t) => (
    <span key={`${t.key}@${t.version}`} className={`badge ${t.verdict === 'warn' ? 'badge-warn' : t.verdict === 'pass' ? 'badge-ok' : ''}`} style={{ marginLeft: 4 }}
      title={`${t.scope === 'line' ? 'Chính sách của chính dòng' : 'Chính sách nêu ở cả phiếu'} · ${t.verdict === 'pass' ? 'L4b đạt' : t.verdict === 'warn' ? `L4b cảnh báo ${t.codes.join(', ')}` : 'chưa kiểm'}`}>
      {policyText(t, e.isGift)}
    </span>
  ))}</>;
}

/* [2026-12-05 11:40 AM Nguyễn Văn Thủy] HD — Universal Item Master (DoD: truy vết tới người giữ): một mặt hàng có thể vừa là hàng tồn kho vừa là
   CCDC / TSCĐ / chi phí chờ phân bổ đang dùng. Khối này liệt kê các thẻ trỏ về mặt hàng (assets.sku): loại, người giữ, nguyên giá, còn lại, tình trạng (đóng góp) */
interface TheDangDung { code: string; name: string; kind: 'fixed_asset' | 'tool' | 'prepaid'; quantity: number; originalCost: number; remaining: number; status: string;
  holderEmployeeCode?: string | null; holderDepartmentCode?: string | null; holderLocation?: string | null; branchCode: string; sourceDocNo?: string | null }
const LOAI_THE: Record<TheDangDung['kind'], { ten: string; duong: string }> = {
  tool: { ten: 'CCDC', duong: '/tai-san/cong-cu' }, fixed_asset: { ten: 'TSCĐ', duong: '/tai-san/tscd' }, prepaid: { ten: 'Chờ phân bổ', duong: '/tai-san/chi-phi-tra-truoc' },
};
function DangDung({ sku }: { sku: string }) {
  const q = useQuery({ queryKey: ['the-cua-mat-hang', sku], queryFn: () => api.get<TheDangDung[]>(`/api/v1/assets?sku=${encodeURIComponent(sku)}`) });
  const rows = q.data ?? [];
  if (!rows.length) return null;
  const dang = rows.filter((r) => r.status !== 'disposed');
  const tong = (k: TheDangDung['kind']) => dang.filter((r) => r.kind === k).reduce((s, r) => s + r.quantity, 0);
  return (
    <div className="card card-body" style={{ margin: '6px 0' }}>
      <div className="row" style={{ gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
        <b>Đang dùng</b>
        {(['tool', 'fixed_asset', 'prepaid'] as const).filter((k) => tong(k) > 0).map((k) => <span key={k} className="badge badge-ok">{LOAI_THE[k].ten} {qty(tong(k))}</span>)}
        {rows.length > dang.length && <span className="badge">Đã ghi giảm {rows.length - dang.length}</span>}
      </div>
      <BangDong<TheDangDung> rows={rows} rowKey={(r) => r.code} cot={[
        { key: 'kind', ten: 'Loại', o: (r) => LOAI_THE[r.kind].ten },
        { key: 'code', ten: 'Mã thẻ', o: (r) => <Link to={`${LOAI_THE[r.kind].duong}?the=${encodeURIComponent(r.code)}`}>{r.code}</Link> },
        { key: 'name', ten: 'Tên thẻ', o: (r) => <>{r.name}{r.sourceDocNo ? <span className="muted"> · {r.sourceDocNo}</span> : null}</> },
        { key: 'holder', ten: 'Người giữ', o: (r) => <>{[r.holderEmployeeCode, r.holderDepartmentCode].filter(Boolean).join(' · ') || <span className="muted">{r.branchCode}</span>}{r.holderLocation ? <span className="muted"> ({r.holderLocation})</span> : null}</> },
        { key: 'cost', ten: 'Nguyên giá', so: true, o: (r) => <Money value={r.originalCost} /> },
        { key: 'remain', ten: 'Còn lại', so: true, o: (r) => <Money value={r.remaining} blankZero={false} /> },
        { key: 'status', ten: 'Tình trạng', o: (r) => (r.status === 'disposed' ? 'Đã ghi giảm' : r.status === 'stopped' ? 'Ngừng dùng' : r.remaining <= 0 ? 'Đang dùng · hết giá trị' : 'Đang dùng') },
      ]} />
    </div>
  );
}

export function HanhTrinhMatHangPage() {
  const [sp, setSp] = useSearchParams();
  const sku = sp.get('sku') ?? '';
  const from = sp.get('from') ?? '';
  const to = sp.get('to') ?? '';
  const [text, setText] = useState('');
  const dq = useDebounced(text.trim());
  const [onlyAccounting, setOnlyAccounting] = useState(false);
  const [picked, setPicked] = useState<LineageEvent | null>(null);
  const [period, setPeriod] = useState<{ period: string; costGroup: string } | null>(null);

  const search = useQuery({ queryKey: ['lineage-search', dq], queryFn: () => api.get<SearchRow[]>(`/api/v1/lineage/search?q=${encodeURIComponent(dq)}`), enabled: dq.length > 0 && !sku });
  const qs = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();
  const lin = useQuery({ queryKey: ['lineage', sku, from, to], queryFn: () => api.get<LineageItem>(`/api/v1/lineage/items/${encodeURIComponent(sku)}${qs ? `?${qs}` : ''}`), enabled: Boolean(sku) });
  // [2026-11-04 03:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-10: thẻ Lịch sử (mã cũ / mới, hiệu lực, người đổi, phân loại, lý do)
  const [showHistory, setShowHistory] = useState(false);
  const hist = useQuery({ queryKey: ['lineage-history', sku], queryFn: () => api.get<ItemHistory>(`/api/v1/lineage/items/${encodeURIComponent(sku)}/history`), enabled: Boolean(sku) && showHistory });
  // [2026-11-04 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-11: thẻ Tác động (đọc trước khi đổi mã / nhóm / ngừng dùng)
  const [showImpact, setShowImpact] = useState(false);
  const imp = useQuery({ queryKey: ['lineage-impact', sku], queryFn: () => api.get<ItemImpact>(`/api/v1/lineage/items/${encodeURIComponent(sku)}/impact`), enabled: Boolean(sku) && showImpact });
  const why = useQuery({
    queryKey: ['lineage-cost', sku, period?.period, period?.costGroup],
    queryFn: () => api.get<CostExplain>(`/api/v1/lineage/items/${encodeURIComponent(sku)}/cost?period=${period!.period}&costGroup=${encodeURIComponent(period!.costGroup)}`),
    enabled: Boolean(sku && period),
  });
  useEffect(() => { setPicked(null); setPeriod(null); }, [sku]);

  const d = lin.data;
  const events = useMemo(() => (d?.events ?? []).filter((e) => !onlyAccounting || e.effect === 'accounting'), [d, onlyAccounting]);
  /** Sự kiện nối với sự kiện đang chọn: cùng chứng từ, hoặc hàng trả ↔ chứng từ bán gốc. */
  const related = useMemo(() => {
    if (!picked) return new Set<string>();
    const keys = new Set([picked.docKey, ...(picked.originalDocKey ? [picked.originalDocKey] : [])]);
    for (const e of d?.events ?? []) if (e.originalDocKey === picked.docKey) keys.add(e.docKey);
    return keys;
  }, [picked, d]);
  const go = (s: string) => setSp(s ? { sku: s } : {});
  // [2026-12-15 07:55 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g: chọn / đổi mặt hàng là trường "Mặt hàng" của ngăn Bộ lọc (thay nút Đổi mặt hàng trên thanh); để trống = về ô tìm mặt hàng (đóng góp)
  const bl = useBoLoc({ sku }, (v) => { const m = v.sku.trim(); if (m && m === sku) return; go(m); }, { sku: '' });

  return (
    <div>
      <PageHeader title="Hành trình mặt hàng" code="ACC95" subtitle="Mua → nhập → bán → giá vốn → trả: mọi sự kiện và bút toán của một mặt hàng, và giá vốn hình thành từ đâu" />

      {!sku && (
        <div className="card" style={{ marginBottom: 12 }}>
          <label className="field-label">Tìm mặt hàng (mã, tên hoặc mã vạch)</label>
          <input className="input" style={{ width: '100%', maxWidth: 420 }} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="vd SUA01, sữa bột, 8934…" />
          {search.isFetching && <div className="muted" style={{ marginTop: 6 }}>Đang tìm…</div>}
          {dq && search.data && !search.data.length && <div className="muted" style={{ marginTop: 6 }}>Không có mặt hàng nào khớp "{dq}".</div>}
          <div style={{ marginTop: 8, display: 'grid', gap: 4 }}>
            {(search.data ?? []).map((r) => (
              <button key={r.sku} className="btn" style={{ textAlign: 'left' }} onClick={() => go(r.sku)}>
                <b>{r.sku}</b> · {r.name} <span className="muted">· {r.unit}{r.barcode ? ` · ${r.barcode}` : ''}{!r.isActive ? ' · ngừng' : ''}{r.isDraft ? ' · nháp' : ''}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {sku && lin.isLoading && <Loading />}
      {sku && lin.error && <ErrorBox error={errorText(lin.error)} />}

      {d && (
        <>
          {/* [2026-12-15 02:50 AM Võ Hoàng] PHASE-047 S047-33 — hàng mặt hàng · kỳ · nút theo thanh chung ThanhDanhSach (chip Kỳ thay hai ô ngày) (đóng góp) */}
          {/* [2026-12-15 07:55 AM Võ Hoàng] PHASE-047 — S047-37: tên mặt hàng + lối tắt Sổ chi tiết hàng hoá ra một dòng riêng trên thanh (trai chỉ cho cảnh báo động); Đổi mặt hàng → Bộ lọc; bỏ nutRieng (đóng góp) */}
          <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
            <b style={{ fontSize: 16 }}>{d.item.sku}</b><span>{d.item.name}</span><span className="muted">· {d.item.unit}{d.item.barcode ? ` · ${d.item.barcode}` : ''}</span>
            {d.item.isDraft && <span className="badge badge-warn">Nháp</span>}
            {!d.item.isActive && <span className="badge">Ngừng</span>}
            <Link to={`/bao-cao/so-chi-tiet-hang-hoa?sku=${encodeURIComponent(d.item.sku)}`}>Sổ chi tiết hàng hoá</Link>
          </div>
          <ThanhDanhSach inDs={false} thayDauTrang={false}
            ky={{ from, to, onChange: (a, b) => setSp({ sku, ...(a ? { from: a } : {}), ...(b ? { to: b } : {}) }) }}
            boLoc={bl.boLoc(<div className="field"><label>Mặt hàng (mã)</label>
              <input className="input" value={bl.nhap.sku} onChange={(e) => bl.dat('sku', e.target.value)} placeholder="Để trống để tìm mặt hàng khác" title="Mã mặt hàng cần truy vết; xoá trống rồi bấm Lọc để về ô tìm mặt hàng" /></div>)} />

          {/* [2026-11-04 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2b: định danh + lịch sử mã — mã cũ / mới là MỘT mặt hàng */}
          {d.item.itemId && (
            <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, marginBottom: 4 }}>
              <span className="muted" title="Định danh bất biến của mặt hàng — không đổi khi đổi mã">Định danh <code>{d.item.itemId}</code></span>
              {d.item.codes.length > 1 && <span className="muted">· Các mã:</span>}
              {d.item.codes.length > 1 && d.item.codes.map((c, i) => (
                <span key={i} className={`badge ${c.validTo === null ? 'badge-ok' : ''}`} title={`${c.kind} · ${c.validFrom === '1970-01-01' ? 'từ đầu' : `từ ${c.validFrom}`}${c.validTo ? ` đến trước ${c.validTo}` : ' · đang dùng'}`}>
                  {c.kind === 'sku' ? '' : `${c.kind}: `}{c.code}{c.validTo ? ` (đến ${c.validTo})` : ''}
                </span>
              ))}
            </div>
          )}
          {/* [2026-11-04 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-3: họ mặt hàng theo định danh — mỗi biến thể một hành trình riêng (tồn, giá vốn riêng) */}
          {(d.item.family.parent || d.item.family.children.length > 0 || d.item.family.siblings.length > 0) && (
            <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, marginBottom: 4 }}>
              <span className="muted" title="Biến thể là mặt hàng riêng: tồn kho và giá vốn tính riêng; họ đi theo định danh nên đổi mã không đứt">Họ mặt hàng:</span>
              {d.item.family.parent && <><span className="muted">cha</span> <button type="button" className="btn btn-xs" onClick={() => go(d.item.family.parent!.sku)}>{d.item.family.parent.sku} · {d.item.family.parent.name}</button></>}
              {d.item.family.children.length > 0 && <span className="muted">· biến thể</span>}
              {d.item.family.children.map((c) => <button key={c.itemId} type="button" className="btn btn-xs" onClick={() => go(c.sku)}>{c.sku}</button>)}
              {d.item.family.siblings.length > 0 && <span className="muted">· cùng cha</span>}
              {d.item.family.siblings.map((c) => <button key={c.itemId} type="button" className="btn btn-xs" onClick={() => go(c.sku)}>{c.sku}</button>)}
            </div>
          )}
          <div style={{ margin: '4px 0' }}>
            <button type="button" className="btn btn-sm" onClick={() => setShowHistory(!showHistory)}>{showHistory ? 'Ẩn lịch sử' : 'Lịch sử mặt hàng'}</button>
            {' '}<button type="button" className="btn btn-sm" onClick={() => setShowImpact(!showImpact)} title="Đọc trước khi đổi mã, đổi nhóm hạch toán, đổi đơn vị tính hay ngừng dùng">{showImpact ? 'Ẩn tác động' : 'Tác động'}</button>
            {showImpact && (imp.isLoading ? <Loading /> : imp.error ? <ErrorBox error={errorText(imp.error)} /> : imp.data && (
              <div className="card card-body" style={{ marginTop: 6 }}>
                {imp.data.sentences.map((s, i) => <div key={i} className={`alert ${i === 0 ? 'alert-info' : ''}`} style={{ margin: '2px 0' }}>{s}</div>)}
                <div className="row" style={{ gap: 16, flexWrap: 'wrap', fontSize: 12, marginTop: 6 }}>
                  <div><b>Chứng từ</b>{imp.data.documents.map((x) => <div key={x.docType}>{x.docType}: {x.count} ({x.first} → {x.last})</div>)}</div>
                  <div><b>Tồn theo chi nhánh</b>{imp.data.stock.map((x) => <div key={x.branchCode}>{x.branchCode} · {qty(x.qty)}</div>)}</div>
                  <div><b>Tài khoản</b>{imp.data.accounts.map((x) => <div key={x.account}>{x.account} {x.name} · {x.lines} dòng</div>)}</div>
                  {imp.data.prices.length > 0 && <div><b>Bảng giá</b>{imp.data.prices.map((x, i) => <div key={i}>{x.priceList} · {x.unit} · {x.price ?? '—'}</div>)}</div>}
                  {imp.data.lockedPeriods.length > 0 && <div><b>Kỳ đã khoá</b>{imp.data.lockedPeriods.map((x) => <div key={x.period}>{x.period}: {x.lines} dòng sổ</div>)}</div>}
                  <div><b>Giá vốn</b><div>{imp.data.costMonths} tháng đã tính</div></div>
                </div>
              </div>
            ))}
            {showHistory && (hist.isLoading ? <Loading /> : hist.error ? <ErrorBox error={errorText(hist.error)} /> : hist.data && (
              <div className="card card-body" style={{ marginTop: 6 }}>
                <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Mới nhất trước · nguồn: mã có phiên bản, phân loại theo ngày, nhật ký thao tác — không sửa được</div>
                <BangDong<ItemHistory['entries'][number]> rows={hist.data.entries} rowKey={(_, i) => String(i)} cot={[
                  { key: 'at', ten: 'Lúc', o: (h) => dateTime(h.at) },
                  { key: 'eff', ten: 'Hiệu lực từ', o: (h) => h.effectiveFrom ?? '—' },
                  { key: 'text', ten: 'Thay đổi', o: (h) => h.text },
                  { key: 'by', ten: 'Người', oClass: () => 'muted', o: (h) => h.by },
                ]} />
                {hist.data.truncated && <div className="muted" style={{ fontSize: 12 }}>Danh sách bị cắt — xem nhật ký đầy đủ ở Bàn điều tra.</div>}
              </div>
            ))}
          </div>
          <DangDung sku={d.item.sku} />
          {d.coverage.notes.map((n, i) => <div key={i} className={`alert ${i === 0 ? 'alert-info' : 'alert-warn'}`} style={{ margin: '4px 0' }}>{n}</div>)}
          {d.summary.truncated && <div className="alert alert-warn" style={{ margin: '4px 0' }}>Danh sách quá dài nên bị cắt — thu hẹp khoảng ngày để xem đủ.</div>}

          <div className="row" style={{ gap: 10, margin: '10px 0', flexWrap: 'wrap' }}>
            <Stat label="Sự kiện" value={String(d.summary.events)} sub={`${d.summary.accountingEvents} kế toán · ${d.summary.operationalEvents} vận hành`} />
            <Stat label="Số lượng nhập" value={qty(d.summary.inQty)} />
            <Stat label="Số lượng xuất" value={qty(d.summary.outQty)} />
            <Stat label="Dòng bút toán" value={String(d.summary.entries)} />
          </div>

          <div className="card" style={{ marginBottom: 12 }}>
            <h3 style={{ marginTop: 0 }}>Vòng đời</h3>
            <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Viền xanh = sự kiện kế toán (đổi sổ / đổi giá trị tồn) · viền xám = vận hành (không đổi sổ). Bấm một sự kiện để thấy chuỗi nối với nó.</div>
            {LANES.map((lane) => {
              const list = events.filter((e) => LINEAGE_LANE[e.kind] === lane.key);
              if (!list.length) return null;
              return (
                <div key={lane.key} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 8, padding: '6px 0', borderTop: '1px dashed var(--line, #dfe6ef)' }}>
                  <div className="muted" style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase' }}>{lane.title}</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {list.map((e, i) => {
                      const on = related.has(e.docKey);
                      return (
                        <button key={`${e.docKey}:${e.lineNo}:${e.kind}:${i}`} type="button" onClick={() => setPicked(picked === e ? null : e)} title={e.effectWhy}
                          style={{ textAlign: 'left', minWidth: 190, padding: '6px 10px', borderRadius: 8, background: 'var(--surface, #fff)', cursor: 'pointer', color: e.effect === 'operational' ? 'var(--ink-500, #5d6878)' : undefined,
                            border: '1px solid var(--line, #dfe6ef)', borderLeft: `4px solid ${e.effect === 'accounting' ? 'var(--brand-600, #1e5bb8)' : '#8a94a6'}`, outline: on ? '2px solid var(--brand-600, #1e5bb8)' : undefined }}>
                          <b style={{ display: 'block' }}>{e.docNo}</b>
                          <span style={{ fontSize: 12 }}>{e.at} · {e.label}<br />{qty(e.qty)} {e.unit}{e.amount !== null ? <> · <Money value={e.amount} /></> : <span className="muted"> · chờ giá vốn</span>}</span>
                          {e.policy?.some((t) => t.scope === 'line') && <span style={{ display: 'block', fontSize: 11 }} className="muted">{e.policy.filter((t) => t.scope === 'line').map((t) => policyText(t, e.isGift)).join(' · ')}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {(d.policies ?? []).length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 8, padding: '6px 0', borderTop: '1px dashed var(--line, #dfe6ef)' }}>
                <div className="muted" style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase' }} title="Chính sách nghiệp vụ đã áp trên hành trình (khuyến mại, quà…), theo bản đã phát hành">Chính sách</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {d.policies!.map((p) => (
                    <div key={`${p.policyKey}@${p.version}`} style={{ minWidth: 190, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--line, #dfe6ef)', borderLeft: `4px solid ${p.policyId ? (p.warnEvents ? '#d08a00' : '#2e8b57') : '#c0392b'}` }}
                      title={p.policyId ? `${p.ruleContract ?? ''} · phát hành bởi ${p.publishedBy ?? '—'}${p.legalRef ? ` · căn cứ ${p.legalRef}` : ''}` : 'Không có trong sổ đăng ký chính sách'}>
                      <b style={{ display: 'block' }}>{p.policyKey}@{p.version}</b>
                      <span style={{ fontSize: 12 }}>
                        {p.effectiveFrom ?? 'từ đầu'} → {p.effectiveTo ?? 'nay'} · {p.events} sự kiện{p.giftQty ? ` · tặng ${qty(p.giftQty)}` : ''}
                        {p.warnEvents ? <span className="badge badge-warn" style={{ marginLeft: 4 }}>{p.warnEvents} cảnh báo L4b</span> : null}
                        {!p.policyId && <span className="badge badge-warn" style={{ marginLeft: 4 }}>không có trong sổ đăng ký</span>}
                        {p.hashMatches === false && <span className="badge badge-warn" style={{ marginLeft: 4 }}>băm lệch</span>}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {picked && (
              <div className="alert alert-info" style={{ marginTop: 8 }}>
                <b>{picked.docNo}</b> · {picked.label} · {picked.at} · chi nhánh {picked.branch}{picked.warehouse ? ` · kho ${picked.warehouse}` : ''}{picked.counterBranch ? ` ⇄ ${picked.counterBranch}` : ''}
                <div style={{ fontSize: 12, marginTop: 2 }}>{picked.effectWhy}</div>
                {picked.originalDocKey && <div style={{ fontSize: 12 }}>Hàng trả của chứng từ gốc <b>{picked.originalDocKey}</b>.</div>}
                {picked.policy && picked.policy.length > 0 && <div style={{ fontSize: 12 }}>Chính sách:<PolicyBadges e={picked} /></div>}
                <Link className="btn btn-xs" style={{ marginTop: 4 }} to={docLink(picked)}>Mở chứng từ</Link>
                {picked.policy && picked.policy.length > 0 && <>{' '}<Link className="btn btn-xs" style={{ marginTop: 4 }} to={policyLink(picked.docKey)}>Chính sách căn cứ</Link></>}
              </div>
            )}
          </div>

          <div className="card" style={{ marginBottom: 12 }}>
            <div className="row" style={{ alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Dòng thời gian</h3><span className="spacer" />
              <label className="muted"><input type="checkbox" checked={onlyAccounting} onChange={(e) => setOnlyAccounting(e.target.checked)} /> chỉ sự kiện đổi sổ</label>
            </div>
            <BangDong<LineageEvent> rows={events} rowKey={(_, i) => String(i)} style={{ maxHeight: 320, overflow: 'auto' }}
              rowClass={(e) => (related.has(e.docKey) ? 'sel' : undefined)} onRowClick={(e) => setPicked(picked === e ? null : e)} cot={[
              { key: 'at', ten: 'Ngày', o: (e) => e.at },
              { key: 'label', ten: 'Sự kiện', o: (e) => <>{e.label}<PolicyBadges e={e} /></> },
              { key: 'doc', ten: 'Chứng từ', o: (e) => <><Link to={docLink(e)} onClick={(ev) => ev.stopPropagation()}>{e.docNo}</Link>{e.version > 1 ? <span className="muted"> (v{e.version})</span> : null}{e.code && e.code !== d.item.sku ? <span className="badge" title="Mã hàng tại ngày chứng từ — cùng định danh"> mã cũ {e.code}</span> : null}</> },
              { key: 'branch', ten: 'Chi nhánh / kho', o: (e) => `${e.branch}${e.warehouse ? ` / ${e.warehouse}` : ''}${e.counterBranch ? ` ⇄ ${e.counterBranch}` : ''}` },
              { key: 'qty', ten: 'Số lượng', so: true, o: (e) => qty(e.qty) },
              { key: 'amount', ten: 'Thành tiền', so: true, o: (e) => (e.amount === null ? <span className="muted">chờ giá vốn</span> : <Money value={e.amount} />) },
              { key: 'effect', ten: 'Ảnh hưởng', o: (e) => <span className={`badge ${e.effect === 'accounting' ? 'badge-ok' : ''}`} title={e.effectWhy}>{e.effect === 'accounting' ? 'kế toán' : 'vận hành'}</span> },
              { key: 'status', ten: 'Trạng thái', o: (e) => e.status },
            ]} />
          </div>

          <div className="card" style={{ marginBottom: 12 }}>
            <h3 style={{ marginTop: 0 }}>Giá vốn từng tháng</h3>
            {!d.costPeriods.length ? <div className="muted">Chưa có tháng nào được tính giá vốn.</div> : (
              <BangDong<LineageItem['costPeriods'][number]> rows={d.costPeriods} rowKey={(c) => `${c.period}:${c.costGroup}`} style={{ maxHeight: 260, overflow: 'auto' }} dinhCotCuoi
                rowClass={(c) => (period?.period === c.period && period.costGroup === c.costGroup ? 'sel' : undefined)} cot={[
                { key: 'period', ten: 'Tháng', o: (c) => c.period },
                { key: 'group', ten: 'Nhóm tính giá', o: (c) => `${c.costGroup}${c.costGroupName ? ` · ${c.costGroupName}` : ''}${c.source === 'import' ? ' · nhập Excel' : ''}` },
                { key: 'open', ten: 'Tồn đầu', so: true, o: (c) => qty(c.openingQty) },
                { key: 'in', ten: 'Nhập', so: true, o: (c) => qty(c.inQty) },
                { key: 'unit', ten: 'Đơn giá', so: true, o: (c) => <Money value={c.unitCost} blankZero={false} /> },
                { key: 'out', ten: 'Xuất', so: true, o: (c) => qty(c.outQty) },
                { key: 'close', ten: 'Tồn cuối', so: true, o: (c) => <>{qty(c.closingQty)} · <Money value={c.closingValue} /></> },
                { key: 'cn', ten: 'Chức năng', o: (c) => <ChucNangDong chinh="Vì sao giá vốn này?" onChinh={() => setPeriod({ period: c.period, costGroup: c.costGroup })} /> },
              ]} />
            )}
            {period && (
              <div style={{ marginTop: 10 }}>
                {why.isLoading && <Loading />}
                {why.error && <ErrorBox error={errorText(why.error)} />}
                {why.data && (
                  <div className="alert alert-info">
                    <b>Vì sao đơn giá {why.data.period.slice(5)}/{why.data.period.slice(0, 4)} là {why.data.row ? <Money value={why.data.row.unitCost} blankZero={false} /> : '—'}?</b>
                    <ol style={{ margin: '6px 0 6px 18px' }}>{why.data.sentences.map((s, i) => <li key={i}>{s}</li>)}</ol>
                    {why.data.contributions.length > 0 && (
                      <BangDong<CostExplain['contributions'][number]> rows={why.data.contributions} rowKey={(_, i) => String(i)} cot={[
                        { key: 'at', ten: 'Ngày', o: (c) => c.at },
                        { key: 'doc', ten: 'Chứng từ', o: (c) => c.docNo },
                        { key: 'label', ten: 'Loại', o: (c) => c.label },
                        { key: 'role', ten: 'Vai trong công thức', oTitle: (c) => c.roleWhy, o: (c) => ({ in: 'góp vào đơn giá', out: 'hàng xuất', gift: 'quà (không vào đơn giá)', internal: 'chuyển cùng nhóm', return: 'trả nhà cung cấp' }[c.role]) },
                        { key: 'qty', ten: 'Số lượng', so: true, o: (c) => qty(c.qty) },
                        { key: 'amount', ten: 'Thành tiền', so: true, o: (c) => (c.amount === null ? '—' : <Money value={c.amount} />) },
                      ]} />
                    )}
                    <div className={why.data.reconcile.matchesStored === false ? 'alert alert-warn' : 'muted'} style={{ marginTop: 6, fontSize: 12 }}>{why.data.reconcile.note}</div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Bút toán mang mã hàng</h3>
            {!d.entries.length ? <div className="muted">Chưa có dòng bút toán nào mang mã hàng này trong khoảng đã chọn.</div> : (
              <BangDong<LineageItem['entries'][number]> rows={d.entries} rowKey={(_, i) => String(i)} style={{ maxHeight: 320, overflow: 'auto' }}
                rowClass={(l) => (l.docKey && related.has(l.docKey) ? 'sel' : undefined)} cot={[
                { key: 'date', ten: 'Ngày', o: (l) => l.postingDate },
                { key: 'entry', ten: 'Bút toán', o: (l) => l.entryNo },
                { key: 'acc', ten: 'Tài khoản', o: (l) => `${l.account}${l.accountName ? ` · ${l.accountName}` : ''}` },
                { key: 'debit', ten: 'Nợ', so: true, o: (l) => (l.costFill && !l.debit && !l.credit ? <span className="muted">chờ tính giá</span> : <Money value={l.debit} />) },
                { key: 'credit', ten: 'Có', so: true, o: (l) => (l.costFill && !l.debit && !l.credit ? '' : <Money value={l.credit} />) },
                { key: 'doc', ten: 'Từ chứng từ', o: (l) => l.docNo },
                { key: 'part', ten: 'Loại dòng', o: (l) => l.part },
                { key: 'status', ten: 'Trạng thái', o: (l) => (l.status === 'reversed' ? 'đã đảo' : l.status === 'reversal' ? 'bút toán đảo' : 'ghi sổ') },
              ]} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card" style={{ minWidth: 150, padding: '8px 12px' }}>
      <div className="muted" style={{ fontSize: 12 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700 }}>{value}</div>
      {sub && <div className="muted" style={{ fontSize: 12 }}>{sub}</div>}
    </div>
  );
}
