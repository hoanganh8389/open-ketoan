/**
 * BH28 Điều chuyển cho đơn tạm (phiếu NT-BH-116, chốt 11/12 câu C3) — công tắc BH17 "Đơn online". Theo cửa hàng × mã: hàng đơn online còn mở
 * tới hạn trong 3 · 5 · 7 · 10 giờ tới + dự trữ bán lẻ, so với tồn kho bán → thiếu; gợi ý nguồn (cửa hàng khác, kho tổng) còn dư. Bấm một dòng
 * để xem nguồn, sửa số lượng rồi lập: nguồn cửa hàng → đề nghị KHO04 (Chờ duyệt) như lập tay; nguồn kho tổng → mở KHO01 (KHO04 không đi xuống cấp dưới).
 */
// [2026-12-11 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: màn Điều chuyển cho đơn tạm (đóng góp)
import { useMemo, useState } from 'react';
import { DataGrid, ErrorBox, Loading, Modal, PageHeader, errorText, useApi, useMutation, useQuery, type GridColumn } from '@bizcity/ui-kit';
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
  const api = useApi();
  const [hours, setHours] = useState(5);
  // [2026-12-11 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: số ngày dự trữ mặc định lấy cài đặt BH17 (máy chủ trả coverDays); sửa trên màn chỉ cho lần xem này (đóng góp)
  const [coverDays, setCoverDays] = useState<number | null>(null);
  const [branch, setBranch] = useState('');
  const [onlyShort, setOnlyShort] = useState(true);
  const [cur, setCur] = useState<Row | null>(null);
  const q = useQuery({
    queryKey: ['pos-transfer-suggest', hours, coverDays, branch],
    queryFn: () => api.get<Data>(`${M}/transfer-suggest?hours=${hours}${coverDays === null ? '' : `&coverDays=${coverDays}`}${branch ? `&branch=${encodeURIComponent(branch)}` : ''}`),
  });
  const d = q.data;
  const rows = (d?.rows ?? []).filter((r) => !onlyShort || r.short > 0);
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
      <div className="row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 8 }}>
        <div className="rp-field" title="Đơn tạm tới hạn trong số giờ tới (giờ hẹn lại, chưa hẹn thì giờ lập đơn); đơn đã quá giờ luôn tính">
          <span>Khung giờ</span>
          <div className="row" style={{ gap: 4 }}>
            {(d?.byHorizon ?? [3, 5, 7, 10].map((h) => ({ hours: h, orders: 0, shortRows: 0 }))).map((h) => (
              <button key={h.hours} type="button" className={`btn${h.hours === hours ? ' btn-primary' : ''}`} onClick={() => setHours(h.hours)}
                title={`${h.orders} đơn tạm tới hạn trong ${h.hours} giờ tới · ${h.shortRows} dòng thiếu hàng`}>
                {h.hours} giờ{h.shortRows ? ` (${h.shortRows})` : ''}
              </button>
            ))}
          </div>
        </div>
        <label className="rp-field" title="Cửa hàng thiếu hàng; trống = mọi cửa hàng">
          <span>Cửa hàng</span>
          <select className="input" value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="">Tất cả</option>
            {[...new Set([...shops, branch].filter(Boolean))].map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>
        <label className="rp-field" title="Giữ đủ bán lẻ bao nhiêu ngày (cả nơi thiếu lẫn nơi xuất); 0 = chỉ tính đơn tạm. Mặc định theo BH17 &quot;Số ngày dự trữ khi điều chuyển&quot;">
          <span>Dự trữ (ngày)</span>
          <input className="input" type="number" min={0} max={30} style={{ width: 80 }} value={coverDays ?? d?.coverDays ?? ''}
            onChange={(e) => setCoverDays(Math.min(30, Math.max(0, Number(e.target.value) || 0)))} />
        </label>
        <label className="row" style={{ gap: 4, alignItems: 'center' }} title="Bỏ chọn để xem cả dòng đủ hàng">
          <input type="checkbox" checked={onlyShort} onChange={(e) => setOnlyShort(e.target.checked)} /> Chỉ dòng thiếu
        </label>
        <button type="button" className="btn" onClick={() => void q.refetch()} title="Đọc lại tồn và đơn tạm lúc này">Tải lại</button>
      </div>
      {q.error ? <ErrorBox error={errorText(q.error)} /> : null}
      {d?.problems.length ? <div className="muted" style={{ marginBottom: 6 }}>{d.problems.map((p) => p.message).join(' · ')}</div> : null}
      {q.isLoading ? <Loading /> : (
        <DataGrid rows={rows} columns={cols} rowKey={(r) => `${r.branch}|${r.sku}`} storageKey="pos.dieu-chuyen-don-tam" onRowClick={setCur}
          emptyText={onlyShort ? 'Không cửa hàng nào thiếu hàng cho đơn tạm trong khung giờ này' : 'Không có đơn tạm tới hạn trong khung giờ này'} />
      )}
      {cur && <NguonDialog row={cur} onClose={() => setCur(null)} />}
    </>
  );
}

function NguonDialog({ row, onClose }: { row: Row; onClose: () => void }) {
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
        <table className="table">
          <thead>
            <tr>
              <th title="Cửa hàng / kho tổng còn dư">Nguồn</th>
              <th title="Tồn kho bán của nguồn">Tồn</th>
              <th title="Đơn tạm của chính nguồn tới hạn trong khung giờ">Đơn tạm</th>
              <th title="Bán 7 ngày gần nhất của nguồn">Bán 7 ngày</th>
              <th title="Dư = tồn − đơn tạm − dự trữ của nguồn">Dư</th>
              <th title="Số lượng chuyển (gợi ý; sửa được, không quá Dư)">Chuyển</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {row.sources.map((s) => (
              <tr key={s.branch}>
                <td>{s.isHub ? 'Kho tổng ' : ''}{s.branch} · {s.name}</td>
                <td className="num">{n(s.available)}</td>
                <td className="num">{n(s.ownNeed)}</td>
                <td className="num">{n(s.sold7)}</td>
                <td className="num">{n(s.spare)}</td>
                <td>
                  <input className="input" type="number" min={0} max={s.spare} style={{ width: 90 }} value={qty[s.branch] ?? 0} disabled={!!done[s.branch]}
                    onChange={(e) => setQty((x) => ({ ...x, [s.branch]: Math.min(s.spare, Math.max(0, Number(e.target.value) || 0)) }))} />
                </td>
                <td>
                  {s.isHub
                    ? <a className="btn" href="/kho/chuyen-kho" title={`Kho tổng chuyển xuống cửa hàng con lập phiếu chuyển kho (KHO01): xuất ${s.branch} → nhận ${row.branch}, ${n(qty[s.branch] ?? 0)} ${row.unit} — đề nghị KHO04 chỉ đi lên cấp trên / sang cùng cấp`}>Lập phiếu chuyển kho (KHO01)</a>
                    : done[s.branch]
                    ? <a href="/app/de-nghi-dieu-chuyen" title="Mở KHO04 để duyệt">Đã lập {done[s.branch]}</a>
                    : <button type="button" className="btn btn-primary" disabled={!(qty[s.branch] ?? 0) || lap.isPending} onClick={() => lap.mutate(s)}
                        title={`Lập đề nghị chuyển từ ${s.branch} sang ${row.branch}`}>Lập đề nghị điều chuyển</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {lap.error ? <ErrorBox error={errorText(lap.error)} /> : null}
    </Modal>
  );
}
