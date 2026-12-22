/**
 * BH28 Điều chuyển cho đơn tạm (phiếu NT-BH-116, chốt 11/12 câu C3) — công tắc BH17 "Đơn online". Theo cửa hàng × mã: hàng đơn online còn mở
 * tới hạn trong 3 · 5 · 7 · 10 giờ tới + dự trữ bán lẻ, so với tồn kho bán → thiếu; gợi ý nguồn (cửa hàng khác, kho tổng) còn dư. Bấm một dòng
 * để xem nguồn, sửa số lượng rồi lập: nguồn cửa hàng → đề nghị KHO04 (Chờ duyệt) như lập tay; nguồn kho tổng → mở KHO01 (KHO04 không đi xuống cấp dưới).
 */
// [2026-12-11 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: màn Điều chuyển cho đơn tạm (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useMemo, useState } from 'react';
// [2026-12-20 10:25 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt C: bảng nguồn điều chuyển dùng BangDong của @ketoan/ui-kit (§3i), chữ qua t() (đóng góp)
import { BangDong, DataGrid, ErrorBox, Loading, Modal, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useChonDong, useMutation, useNutBang, useQuery, useT, type GridColumn } from '@ketoan/ui-kit';
import { M, vnd } from '../lib';

type Source = { branch: string; name: string; isHub: boolean; available: number; ownNeed: number; sold7: number; spare: number; suggest: number };
type Row = {
  branch: string; branchName: string; sku: string; name: string; unit: string; orderQty: number; orderCodes: string[]; sold7: number; reserve: number;
  need: number; available: number; short: number; sources: Source[]; uncovered: number;
};
type Data = {
  now: string; horizonHours: number; coverDays: number; horizons: number[]; rows: Row[];
  byHorizon: { hours: number; orders: number; shortRows: number }[]; problems: { sku: string; message: string }[];
};

const n = (v: number) => vnd(v);
const nguon = (r: Row) => r.sources.filter((s) => s.suggest > 0).map((s) => `${s.isHub ? 'Kho tổng ' : ''}${s.branch} ${n(s.suggest)}`).join(' · ');

export function DieuChuyenDonTamPage() {
  const { t } = useT();
  const api = useApi();
  const [hours, setHours] = useState(5);
  // [2026-12-11 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: số ngày dự trữ mặc định lấy cài đặt BH17 (máy chủ trả coverDays); sửa trên màn chỉ cho lần xem này (đóng góp)
  const [coverDays, setCoverDays] = useState<number | null>(null);
  const [branch, setBranch] = useState('');
  const [onlyShort, setOnlyShort] = useState(true);
  const [cur, setCur] = useState<Row | null>(null);
  // [2026-12-21 10:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-135: gửi `branchCodes` (tên tham số lõi nhận) để tài khoản bị giới hạn chi nhánh mở được BH28 (đóng góp)
  const q = useQuery({
    queryKey: ['pos-transfer-suggest', hours, coverDays, branch],
    queryFn: () => api.get<Data>(`${M}/transfer-suggest?hours=${hours}${coverDays === null ? '' : `&coverDays=${coverDays}`}${branch ? `&branchCodes=${encodeURIComponent(branch)}` : ''}`),
  });
  const d = q.data;
  const rows = (d?.rows ?? []).filter((r) => !onlyShort || r.short > 0);
  const nb = useNutBang();
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g): Khung giờ rời `trai` vào ngăn Bộ lọc; cột ô tích + thanh "Đã chọn N" (Điều chuyển khi chọn một dòng); bấm đúp mở nguồn (trước: bấm một lần) (đóng góp)
  const bl = useBoLoc<{ hours: number; branch: string; coverDays: number | null; onlyShort: boolean }>({ hours, branch, coverDays, onlyShort },
    (v) => { setHours(v.hours); setBranch(v.branch); setCoverDays(v.coverDays); setOnlyShort(v.onlyShort); }, { hours: 5, branch: '', coverDays: null, onlyShort: true });
  const ch = useChonDong(rows, (r) => `${r.branch}|${r.sku}`);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const khung = d?.byHorizon ?? [3, 5, 7, 10].map((h) => ({ hours: h, orders: 0, shortRows: 0 }));
  const shops = useMemo(() => [...new Set((d?.rows ?? []).map((r) => r.branch))].sort(), [d]);
  const cols: GridColumn<Row>[] = [
    { key: 'branch', header: 'Cửa hàng', type: 'code', width: 90, title: 'Cửa hàng có đơn tạm (đơn online còn mở) tới hạn trong khung giờ' },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hàng', width: 220 },
    { key: 'unit', header: 'ĐVT', width: 60, title: 'Đơn vị nhỏ nhất — mọi số trên dòng tính theo đơn vị này' },
    { key: 'orderQty', header: 'Đơn tạm cần', type: 'number', width: 95, title: 'Tổng SL các đơn online còn mở (Mới / Đã xác nhận / Đang giao) tới hạn trong khung giờ — tới hạn = giờ hẹn lại, chưa hẹn thì giờ lập đơn' },
    { key: 'sold7', header: 'Bán 7 ngày', type: 'number', width: 85, title: 'SL máy bán đã bán (đơn đã thu) 7 ngày gần nhất ở cửa hàng này' },
    { key: 'reserve', header: 'Dự trữ', type: 'number', width: 75, title: 'Giữ đủ bán lẻ N ngày = bán 7 ngày ÷ 7 × số ngày dự trữ, làm tròn lên' },
    { key: 'need', header: 'Cần', type: 'number', width: 75, title: 'Cần = Đơn tạm cần + Dự trữ' },
    { key: 'available', header: 'Tồn', type: 'number', width: 75, title: 'Tồn kho bán của cửa hàng lúc mở màn (đơn tạm chưa trừ tồn — chỉ trừ lúc Hoàn tất)' },
    { key: 'short', header: 'Thiếu', type: 'number', width: 75, title: 'Thiếu = Cần − Tồn (không âm)', render: (r) => <b style={{ color: r.short > 0 ? 'var(--bad)' : undefined }}>{n(r.short)}</b> },
    { key: 'sources', header: 'Gợi ý nguồn', width: 260, value: nguon, title: 'Nơi còn dư (tồn − đơn tạm của nơi đó − dự trữ của nơi đó), nhiều dư trước; chia phần thiếu lần lượt' },
    { key: 'uncovered', header: 'Chưa có nguồn', type: 'number', width: 95, title: 'Phần thiếu không nơi nào còn dư để chuyển — cần nhập mua / báo khách' },
  ];
  return (
    <>
      <PageHeader helpKey="pos-dieu-chuyen-don-tam" title="Điều chuyển cho đơn tạm" code="BH28"
        subtitle="Hàng thiếu cho đơn online còn mở theo cửa hàng và khung giờ, gợi ý lấy từ cửa hàng khác / kho tổng. Bấm một dòng để lập đề nghị điều chuyển (KHO04)." />
      {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Khung giờ trên thanh, Cửa hàng / Dự trữ / Chỉ dòng thiếu ở ngăn Bộ lọc, Tải lại = Làm mới (đóng góp) */}
      <div className="card">
      <ThanhDanhSach huongDan="pos-dieu-chuyen-don-tam" lamMoi={() => void q.refetch()} bang={nb}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
          <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? 'Xem nguồn còn dư, sửa số lượng rồi lập đề nghị điều chuyển (hoặc bấm đúp dòng)' : 'Chọn một dòng'}
            onClick={() => mot && setCur(mot)}>Điều chuyển</button>
        ) }}
        boLoc={bl.boLoc(<>
          <label className="rp-field" title="Đơn tạm tới hạn trong số giờ tới (giờ hẹn lại, chưa hẹn thì giờ lập đơn); đơn đã quá giờ luôn tính. Số trong ngoặc = dòng thiếu hàng">
            <span>Khung giờ</span>
            <select className="input" value={bl.nhap.hours} onChange={(e) => bl.dat('hours', Number(e.target.value))}>
              {khung.map((h) => <option key={h.hours} value={h.hours}>{h.hours} giờ tới{h.shortRows ? ` (${h.shortRows} dòng thiếu)` : ''} · {h.orders} đơn tạm</option>)}
            </select>
          </label>
          <label className="rp-field" title="Cửa hàng thiếu hàng; trống = mọi cửa hàng">
            <span>Cửa hàng</span>
            <select className="input" value={bl.nhap.branch} onChange={(e) => bl.dat('branch', e.target.value)}>
              <option value="">{t('ketoan:choice.all')}</option>
              {[...new Set([...shops, branch, bl.nhap.branch].filter(Boolean))].map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>
          <label className="rp-field" title="Giữ đủ bán lẻ bao nhiêu ngày (cả nơi thiếu lẫn nơi xuất); 0 = chỉ tính đơn tạm. Mặc định theo BH17 &quot;Số ngày dự trữ khi điều chuyển&quot;">
            <span>Dự trữ (ngày)</span>
            <input className="input" type="number" min={0} max={30} style={{ width: 80 }} value={bl.nhap.coverDays ?? d?.coverDays ?? ''}
              onChange={(e) => bl.dat('coverDays', Math.min(30, Math.max(0, Number(e.target.value) || 0)))} />
          </label>
          <label className="row" style={{ gap: 4, alignItems: 'center' }} title="Bỏ chọn để xem cả dòng đủ hàng">
            <input type="checkbox" checked={bl.nhap.onlyShort} onChange={(e) => bl.dat('onlyShort', e.target.checked)} /> Chỉ dòng thiếu
          </label>
        </>)} />
      {q.error ? <ErrorBox error={errorText(q.error)} /> : null}
      {d?.problems.length ? <div className="muted" style={{ marginBottom: 6 }}>{d.problems.map((p) => p.message).join(' · ')}</div> : null}
      {q.isLoading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(r) => `${r.branch}|${r.sku}`} storageKey="pos.dieu-chuyen-don-tam" onRowDoubleClick={setCur}
          emptyText={onlyShort ? 'Không cửa hàng nào thiếu hàng cho đơn tạm trong khung giờ này' : 'Không có đơn tạm tới hạn trong khung giờ này'} />
      )}
      </div>
      {cur && <NguonDialog row={cur} onClose={() => setCur(null)} />}
    </>
  );
}

function NguonDialog({ row, onClose }: { row: Row; onClose: () => void }) {
  const { t } = useT();
  const api = useApi();
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(row.sources.map((s) => [s.branch, s.suggest])));
  const [done, setDone] = useState<Record<string, string>>({});
  const lap = useMutation({
    mutationFn: (s: Source) => api.post<{ id: string; docNo?: string }>('/api/v1/m/de-nghi-dieu-chuyen/phieu', {
      branchCode: s.branch, toBranchCode: row.branch, source: 'ketoan',
      note: `Cho đơn tạm ${row.orderCodes.join(', ')} (BH28)`,
      lines: [{ sku: row.sku, name: row.name, unit: row.unit, qty: qty[s.branch] ?? 0 }],
    }).then((r) => ({ s, r })),
    onSuccess: ({ s, r }) => setDone((x) => ({ ...x, [s.branch]: r.docNo || r.id })),
  });
  return (
    <Modal title={`${row.sku} · ${row.name} → ${row.branch} thiếu ${n(row.short)} ${row.unit}`} onClose={onClose}>
      <p className="muted" style={{ marginTop: 0 }}>
        Đơn tạm: {row.orderCodes.join(', ')}. Cần {n(row.need)} (đơn tạm {n(row.orderQty)} + dự trữ {n(row.reserve)}), tồn {n(row.available)}.
        Nguồn nào cũng phải giữ đủ đơn tạm và dự trữ của chính nó. Sửa số lượng nếu cần rồi lập: nguồn là cửa hàng → đề nghị điều chuyển KHO04 (Chờ duyệt);
        nguồn là kho tổng → phiếu chuyển kho KHO01 (KHO04 chỉ đi lên cấp trên hoặc sang cùng cấp).
      </p>
      {!row.sources.length ? <p>Không nơi nào còn dư mã này — cần nhập mua hoặc báo khách.</p> : (
        <BangDong<Source> rows={row.sources} rowKey={(s) => s.branch} rongToiThieu={760}
          cot={[
            { key: 'src', ten: t('ketoan:field.source'), title: t('pos:tbl.dc_src'), o: (s) => `${s.isHub ? t('pos:tbl.hub') + ' ' : ''}${s.branch} · ${s.name}` },
            { key: 'avail', ten: t('ketoan:stock.on_hand'), title: t('pos:tbl.dc_avail'), so: true, o: (s) => n(s.available) },
            { key: 'own', ten: t('pos:tbl.dc_own_h'), title: t('pos:tbl.dc_own'), so: true, o: (s) => n(s.ownNeed) },
            { key: 'sold7', ten: t('pos:tbl.dc_sold7_h'), title: t('pos:tbl.dc_sold7'), so: true, o: (s) => n(s.sold7) },
            { key: 'spare', ten: t('pos:tbl.dc_spare_h'), title: t('pos:tbl.dc_spare'), so: true, o: (s) => n(s.spare) },
            { key: 'qty', ten: t('pos:tbl.dc_qty_h'), title: t('pos:tbl.dc_qty'), rong: 100, o: (s) => (
              <input className="input" type="number" min={0} max={s.spare} style={{ width: 90 }} value={qty[s.branch] ?? 0} disabled={!!done[s.branch]}
                title={done[s.branch] ? t('pos:tbl.dc_done', { doc: done[s.branch] ?? '' }) : t('pos:tbl.dc_qty')}
                onChange={(e) => setQty((x) => ({ ...x, [s.branch]: Math.min(s.spare, Math.max(0, Number(e.target.value) || 0)) }))} />
            ) },
            { key: 'act', ten: '', title: t('pos:tbl.action'), o: (s) => (s.isHub
              ? <a className="btn" href="/kho/chuyen-kho" title={t('pos:tbl.dc_hub_tip', { from: s.branch, to: row.branch, qty: n(qty[s.branch] ?? 0), unit: row.unit })}>{t('pos:tbl.dc_hub_btn')}</a>
              : done[s.branch]
              ? <a href="/app/de-nghi-dieu-chuyen" title={t('pos:tbl.dc_open')}>{t('pos:tbl.dc_done', { doc: done[s.branch] ?? '' })}</a>
              : <button type="button" className="btn btn-primary" disabled={!(qty[s.branch] ?? 0) || lap.isPending} onClick={() => lap.mutate(s)}
                  title={!(qty[s.branch] ?? 0) ? t('pos:tbl.dc_need_qty') : lap.isPending ? t('bang:busy') : t('pos:tbl.dc_make_tip', { from: s.branch, to: row.branch })}>{t('pos:tbl.dc_make_btn')}</button>) },
          ]} />
      )}
      {lap.error ? <ErrorBox error={errorText(lap.error)} /> : null}
    </Modal>
  );
}
