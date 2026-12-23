/**
 * Thẻ *Có hạn mức* và *Báo cáo hạn mức* của màn Chương trình khuyến mại (BH18, phiếu NT-BH-018 — chuyển từ BH12): danh sách chương trình
 * (lọc trạng thái, tìm; hạn mức / đã dùng / còn lại / bản chính sách) và báo cáo quản lý theo cửa hàng (tiến độ, tốc độ dùng, trong kỳ).
 * Đọc `/api/v1/sale-programs` và `/api/v1/sale-programs/report` (giữ nguyên API).
 */
// [2026-11-15 09:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-018: danh sách + báo cáo chương trình có hạn mức trong module pos (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useMemo, useState, type ReactNode } from 'react';
import { useT, DataGrid, ErrorBox, Loading, ThanhDanhSach, errorText, useApi, useBoLoc, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import type { ThanhCon } from './Drafts';
import { Badge, RangeLayout, SideStats, ngay, useRange, vnd } from '../../lib';
import { PROGRAM_STATE, offerText, type Program, type ProgramKind, type ProgramState, type ReportRow } from './han-muc';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: chương trình khuyến mại BH18 có hạn mức số lượng / ngân sách — bấm dòng mở hộp sửa (áp ngay, nhật ký) (đóng góp)
import { M } from '../../lib';
import { budgetColor, limitText, type Limits } from './han-muc';


const cols: GridColumn<Program>[] = [
  { key: 'code', header: 'Mã', type: 'code', width: 140 },
  { key: 'name', header: 'Tên', width: 220 },
  { key: 'programKind', header: 'Loại', width: 90 },
  { key: 'sku', header: 'Mặt hàng', width: 220, value: (p) => `${p.sku} ${p.skuName ?? ''}` },
  { key: 'offer', header: 'Ưu đãi', width: 190, value: (p) => offerText(p) },
  // [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H4 (P6): cột Thời gian sắp theo ngày gốc (trước sắp theo chữ dd/mm nên 01/12 đứng trước 30/11) (đóng góp)
  { key: 'validFrom', header: 'Thời gian', width: 170, value: (p) => p.validFrom, render: (p) => `${ngay(p.validFrom)} → ${ngay(p.validTo)}` },
  { key: 'quotaTotal', header: 'Hạn mức', type: 'number', sum: true, width: 90 },
  { key: 'usedTotal', header: 'Đã dùng', type: 'number', sum: true, width: 90 },
  { key: 'remainingTotal', header: 'Còn lại', type: 'number', sum: true, width: 90 },
  { key: 'state', header: 'Trạng thái', width: 100, value: (p) => PROGRAM_STATE[p.state].label, render: (p) => <Badge map={PROGRAM_STATE} value={p.state} /> },
  { key: 'version', header: 'Bản', width: 60, value: (p) => (p.version ? `v${p.version}` : '—') },
];

type CtkmLimit = {
  key: string; limits: Limits; used: { total: { gift: number; discountQty: number } };
  budget?: { budget: number; used: number; pct: number | null; level: 'near' | 'over' | null };
};

/** Chương trình khuyến mại (BH18) đã khai hạn mức số lượng quà / hàng được giảm hoặc ngân sách (NT-BH-088). */
export function HanMucCtkmList({ onOpen }: { onOpen: (key: string) => void }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['km', 'limits-all'], queryFn: () => api.getPage<{ items: CtkmLimit[] }>(`${M}/promo/limits/log`) });
  const cost = Boolean(q.data?.meta?.cost);
  const cols: GridColumn<CtkmLimit>[] = [
    { key: 'key', header: 'Mã khuyến mại', type: 'code', width: 150 },
    { key: 'limits', header: 'Hạn mức', width: 360, value: (r) => limitText(cost ? r.limits : { ...r.limits, budget: undefined }), title: 'Tối đa SL quà / SL hàng được giảm (ĐVT nhỏ nhất): tổng, mỗi cửa hàng, riêng cửa hàng' },
    { key: 'gift', header: 'Đã tặng', type: 'qty', width: 90, value: (r) => r.used.total.gift, title: 'Đơn máy bán + phiếu bán BH10 chưa trả, mọi kỳ' },
    { key: 'dq', header: 'Đã giảm', type: 'qty', width: 90, value: (r) => r.used.total.discountQty, title: 'Số lượng hàng được giảm, mọi kỳ' },
    ...(cost ? [{
      key: 'pct', header: '% ngân sách', type: 'number', width: 100, value: (r: CtkmLimit) => r.budget?.pct ?? null,
      render: (r: CtkmLimit) => (r.budget?.pct === null || r.budget?.pct === undefined ? '' : <b style={{ color: budgetColor(r.budget.level) }}>{r.budget.pct} %</b>),
      title: 'Đã dùng (tổng chi phí BH24) / ngân sách',
    } as GridColumn<CtkmLimit>] : []),
  ];
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const rows = q.data?.data.items ?? [];
  if (!rows.length) return <p className="muted" title="Chọn chương trình ở thẻ CTKM, bấm Hạn mức SL / ngân sách">Chưa chương trình nào đặt hạn mức số lượng / ngân sách.</p>;
  return (
    <div style={{ display: 'grid', gap: 4, marginBottom: 12 }}>
      <b>Chương trình khuyến mại có hạn mức số lượng / ngân sách</b>
      <DataGrid rows={rows} columns={cols} rowKey={(r) => r.key} storageKey="pos.khuyen-mai.han-muc-sl" onRowClick={(r) => onOpen(r.key)} maxHeight="30vh"
        exportName="ctkm-han-muc-so-luong" exportTitle="Chương trình khuyến mại có hạn mức số lượng" />
    </div>
  );
}

const STATES: [ProgramState | '', string][] = [['', 'Tất cả'], ['running', 'Đang chạy'], ['upcoming', 'Sắp chạy'], ['ended', 'Đã hết hạn'], ['stopped', 'Đã ngừng']];

// [2026-12-15 10:23 AM Võ Hoàng] PHASE-047 — S047-38: khuôn MH11 (§3g) — ô Tìm + hàng thẻ trạng thái vào ngăn Bộ lọc của thanh danh sách (bấm Lọc mới áp);
//   cột ô tích + thanh "Đã chọn N" (Xem / sửa); bảng nối Xuất Excel / Thiết lập cột; dùng chung thanh của BH18 qua `thanh` (đóng góp)
export function HanMucList({ onOpen, thanh }: { onOpen: (p: Program) => void; /** Hàm dựng thanh danh sách của màn chứa (§3g) — không có thì tự vẽ thanh. */ thanh?: ThanhCon }) {
  const api = useApi();
  const [state, setState] = useState<ProgramState | ''>('');
  const [search, setSearch] = useState('');
  const q = useQuery({ queryKey: ['km', 'sale-programs', state, search], queryFn: () => api.get<Program[]>('/api/v1/sale-programs', { ...(state ? { state } : {}), ...(search.trim() ? { search: search.trim() } : {}) }) });
  const rows = q.data ?? [];
  const ch = useChonDong(rows, (p) => p.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const nb = useNutBang();
  const bl = useBoLoc({ state, search }, (v) => { setState(v.state); setSearch(v.search); ch.boChon(); }, { state: '' as ProgramState | '', search: '' });
  const chon = { so: ch.so, boChon: ch.boChon, thaoTac: (
    <button type="button" className="btn btn-sm" disabled={!mot} onClick={() => mot && onOpen(mot)}>Xem / sửa</button>
  ) };
  const loc = (
    <>
      <input className="input" placeholder="Tìm mã, tên chương trình, mã hàng" value={bl.nhap.search} onChange={(e) => bl.dat('search', e.target.value)} />
      <select className="input" value={bl.nhap.state} onChange={(e) => bl.dat('state', e.target.value as ProgramState | '')}>
        {STATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </>
  );
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {thanh ? thanh({ bang: nb, chon, boLoc: bl.boLoc(loc) }) : <ThanhDanhSach thayDauTrang={false} lamMoi={() => void q.refetch()} bang={nb} chon={chon} boLoc={bl.boLoc(loc)} />}
      {q.error && <ErrorBox error={errorText(q.error)} />}
      {q.isLoading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(p) => p.id} storageKey="pos.khuyen-mai.han-muc" onRowClick={onOpen}
          emptyText="Không có chương trình có hạn mức cửa hàng" exportName="chuong-trinh-han-muc" exportTitle="Chương trình có hạn mức" />
      )}
    </div>
  );
}

// [2026-12-07 11:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G3: khung báo cáo chung ghim bên trái (Kỳ, chi nhánh tích chọn, Loại; Tìm kiếm mới tải), số tổng xếp dọc dưới nút, bảng bên phải (đóng góp)
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B5: báo cáo "Theo hạn mức" của thẻ Báo cáo — đầu bảng là thống kê hạn mức SL / ngân sách của chương trình (bảng trên thẻ Có hạn mức cũ) (đóng góp)
export function HanMucReport({ today, dauBang }: { today: string; /** Khối đặt trên bảng (NT-BH-099: thống kê hạn mức SL / ngân sách). */ dauBang?: ReactNode }) {
  const { t } = useT();
  const api = useApi();
  const r = useRange({ from: `${today.slice(0, 8)}01`, to: today, kind: '' });
  const { from, to } = r.applied;
  const kind = r.applied.kind ?? '';
  // API nhận một cửa hàng: tích đúng một → lọc ở máy chủ; tích nhiều → lọc dòng ở đây (số tổng = cộng các dòng, như máy chủ tính).
  const picked = (r.applied.branches ?? '').split(',').filter((x) => x && x !== '-');
  const branch = picked.length === 1 ? picked[0]! : '';
  const kinds = useQuery({ queryKey: ['km', 'program-kinds'], queryFn: () => api.get<ProgramKind[]>('/api/v1/program-kinds'), staleTime: 60_000 }).data ?? [];
  const q = useQuery({
    queryKey: ['km', 'sale-programs', 'report', from, to, kind, branch],
    queryFn: () => api.get<{ items: ReportRow[]; totals: { quota: number; used: number; periodQty: number; periodAmount: number } }>('/api/v1/sale-programs/report', { from, to, ...(kind ? { kind } : {}), ...(branch ? { branchCode: branch } : {}) }),
  });
  const items = useMemo(() => (q.data?.items ?? []).filter((x) => picked.length <= 1 || picked.includes(x.branchCode)), [q.data, picked.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const totals = useMemo(() => ({
    quota: items.reduce((a, x) => a + x.quota, 0), used: items.reduce((a, x) => a + x.used, 0),
    periodQty: items.reduce((a, x) => a + x.periodQty, 0), periodAmount: items.reduce((a, x) => a + x.periodAmount, 0),
  }), [items]);
  const groups = useMemo(() => {
    const m = new Map<string, ReportRow[]>();
    for (const r of items) m.set(r.program, [...(m.get(r.program) ?? []), r]);
    return [...m.entries()];
  }, [items]);
  return (
    <RangeLayout r={r} id="pos-bao-cao-han-muc" ghim more={(
      <label className="rp-field"><span>{t('ketoan:field.type')}</span><select className="select input" value={r.draft.kind ?? ''} onChange={(e) => r.setDraft({ ...r.draft, kind: e.target.value })}><option value="">{t('ketoan:choice.all')}</option>{kinds.map((k) => <option key={k.code} value={k.code}>{k.name}</option>)}</select></label>
    )} side={q.data ? (
      <SideStats title="Số tổng" items={[
        { key: 'quota', label: 'Hạn mức', value: totals.quota, hint: 'Cộng hạn mức của các cửa hàng đang xem' },
        { key: 'used', label: 'Đã dùng (tổng)', value: totals.used, hint: 'Đã dùng từ đầu chương trình (mọi ngày), các cửa hàng đang xem' },
        { key: 'periodQty', label: 'Dùng trong kỳ', value: totals.periodQty, tone: 'info', hint: 'Số lượng dùng trong khoảng ngày lọc' },
        { key: 'periodAmount', label: 'Giá trị trong kỳ (đ)', value: totals.periodAmount, tone: 'info', hint: 'Giá trị quà / tiền giảm trong khoảng ngày lọc' },
      ]} />
    ) : undefined}>
      {dauBang}
      {q.error && <ErrorBox error={errorText(q.error)} />}
      {q.isLoading ? <Loading /> : (
        <div style={{ overflowX: 'auto' }}>
          <b>Chương trình có hạn mức cửa hàng — theo cửa hàng</b>
          {/* vf-ngoai-le: hạn mức theo cửa hàng — ô chương trình gộp dọc qua các cửa hàng (rowSpan), bảng chung chưa gộp ô dọc (đóng góp) */}
          <table className="grid-table" style={{ width: '100%' }}>
            <thead><tr>
              <th>{t('ketoan:trade.program')}</th><th>Cửa hàng</th><th className="num" title="Hạn mức của cửa hàng">Hạn mức</th><th className="num" title="Đã dùng từ đầu chương trình">Đã dùng</th>
              <th className="num">{t('ketoan:amount.remaining')}</th><th title="Phần đã dùng trên hạn mức">Tiến độ</th>
              <th className="num" title="Tốc độ dùng so với thời gian đã trôi: trên 100 = dùng nhanh hơn kế hoạch (sắp hết sớm), dưới 100 = chậm (còn tồn)">Tốc độ</th>
              <th className="num" title="Số lượng dùng trong khoảng ngày lọc">Trong kỳ</th><th className="num" title="Giá trị quà / tiền giảm trong kỳ">Giá trị trong kỳ</th><th className="num" title="Số phiếu bán trong kỳ">{t('ketoan:voucher.slip_number')}</th>
            </tr></thead>
            <tbody>
              {groups.map(([code, rows]) => rows.map((r, i) => (
                <tr key={`${code}-${r.branchCode}`}>
                  {i === 0 && <td rowSpan={rows.length} title={`${r.sku} ${r.skuName ?? ''} · ${ngay(r.validFrom)} → ${ngay(r.validTo)}`}><b className="mono">{code}</b><div className="muted">{r.name}</div></td>}
                  <td className="mono">{r.branchCode}</td>
                  <td className="num">{vnd(r.quota)}</td><td className="num">{vnd(r.used)}</td>
                  <td className="num"><b style={r.remaining ? undefined : { color: '#b91c1c' }}>{vnd(r.remaining)}</b></td>
                  <td title={`${r.usedPct}%`}><div style={{ width: 110, height: 8, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${Math.min(100, r.usedPct)}%`, background: '#16a34a' }} /></div></td>
                  <td className="num" style={r.pace !== null && r.pace > 120 ? { color: '#b91c1c' } : undefined}>{r.pace ?? ''}</td>
                  <td className="num">{vnd(r.periodQty)}</td><td className="num">{vnd(r.periodAmount)}</td><td className="num">{r.periodDocs}</td>
                </tr>
              )))}
              {!items.length && <tr><td colSpan={10} className="muted">Không có chương trình nào trong khoảng ngày này.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </RangeLayout>
  );
}
