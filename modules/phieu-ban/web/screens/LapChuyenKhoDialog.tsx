/**
 * Hộp thoại "Lập chuyển kho" của đơn đặt hàng BH20 (phiếu NT-BH-041): đơn Đã gửi thiếu hàng để giữ → chọn MỘT kho có hàng (cùng cửa
 * hàng trừ KCB / KHG → chi nhánh cha → cửa hàng cùng cha), số lượng điền sẵn = min(thiếu − đang chuyển, tồn kho xuất), sửa được (≤ tồn),
 * ghi chú → phiếu chuyển kho KHO01 về kho bán của đơn, xuất luôn.
 *
 * Ba lời gọi theo thứ tự (máy chủ module không tự lập được phiếu của phân hệ Kho — ctx.actions.call chỉ gọi action đọc):
 *   1. POST /api/v1/m/phieu-ban/orders/:id/transfers  { step: 'prepare' } — máy chủ kiểm lại, trả khuôn phiếu KHO01;
 *   2. POST /api/v1/kho/transfers                       — action Kho kho.transfer.create bằng phiên người bấm (quyền kho:transfer-create);
 *   3. POST …/transfers { step: 'record' }               — nối phiếu vào đơn (lịch sử, khung Giữ hàng). Bước 2 lỗi → { step: 'abort' }.
 * Bị từ chối: hộp thoại giữ nguyên dữ liệu đã nhập, tô ô lỗi theo error.details.findings (Q-CHUNG-07).
 */
// [2026-11-25 Võ Hoàng] NGHIEM-THU — NT-BH-041: hộp thoại Lập chuyển kho cho đơn thiếu hàng (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useMemo, useState } from 'react';
import { useT, DataGrid, ErrorBox, Field, Loading, Modal, errorText, useApi, useMutation, useQuery } from '@ketoan/ui-kit';
import { KHO_TRANSFERS, M, SOURCE_GROUP, vnd, type Order, type OrderTransfer, type TransferSources } from '../lib';

type KhoDoc = { id: string | number; docNo: string; status: string };
type Prepared = { seq: number; orderNo: string; payload: { fromBranchCode: string; fromWarehouse: string; toWarehouse: string; lines: { sku: string; qty: number }[] } & Record<string, unknown> };
const num = (s: string) => (s.trim() === '' ? 0 : Number(s.replace(/\./g, '').replace(',', '.')));
const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Lỗi theo ô từ máy chủ (details.findings → { field, title }). */
function fieldErrors(err: unknown): Record<string, string> {
  const f = (err as { details?: { findings?: { field?: string; title?: string }[] } } | null)?.details?.findings;
  return Object.fromEntries((Array.isArray(f) ? f : []).filter((x) => x.field).map((x) => [x.field!, x.title ?? '']));
}

export function LapChuyenKhoDialog({ order, live, onClose, onDone }: {
  order: Order;
  /** Trạng thái hiện tại của phiếu đã lập (đọc ở KHO01); không đọc được thì dùng trạng thái lúc lập. */
  live: Record<string, string>;
  onClose: () => void;
  onDone: (o: Order, text: string) => void;
}) {
  const { t } = useT();
  const api = useApi();
  const src = useQuery({ queryKey: ['phieu-ban', 'transfer-sources', order.id], queryFn: () => api.get<TransferSources>(`${M}/orders/${order.id}/transfer-sources`) });
  const [sel, setSel] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const data = src.data;
  const source = data?.sources.find((s) => `${s.branchCode}|${s.warehouseCode}` === sel);
  // Q-CHUNG-03: phiếu đã lập cho đơn còn "Đã xuất" (chưa nhận) → phần đang chuyển trừ khỏi số mặc định, nhắc người lập.
  const moving = useMemo(() => (data?.transfers ?? []).filter((t: OrderTransfer) => (live[t.id] ?? t.status) === 'shipped'), [data, live]);
  const inTransit = (sku: string) => r4(moving.reduce((s, t) => s + t.lines.filter((l) => l.sku === sku).reduce((a, l) => a + l.qty, 0), 0));

  const pick = (key: string) => {
    setSel(key);
    setErrs({});
    const s = data?.sources.find((x) => `${x.branchCode}|${x.warehouseCode}` === key);
    if (!s || !data) return;
    setQty(Object.fromEntries(data.short.map((l) => [l.sku, String(Math.max(0, Math.min(r4(l.need - inTransit(l.sku)), s.stock[l.sku] ?? 0)))])));
  };

  // Báo tại ô trước khi gửi (Q-CHUNG-06): kho xuất, SL > 0 ít nhất một dòng, SL ≤ tồn kho xuất (Q-KHO-02).
  const lines = (data?.short ?? []).map((l) => ({ sku: l.sku, qty: num(qty[l.sku] ?? '') }));
  const local: Record<string, string> = {};
  if (data && !source) local.fromWarehouse = 'Chọn kho xuất';
  lines.forEach((l, i) => {
    if (Number.isNaN(l.qty) || l.qty < 0) local[`lines[${i}].qty`] = 'Số lượng không hợp lệ';
    else if (source && l.qty > (source.stock[l.sku] ?? 0)) local[`lines[${i}].qty`] = `${source.warehouseCode} chỉ còn ${source.stock[l.sku] ?? 0}`;
  });
  if (source && !lines.some((l) => l.qty > 0)) local.lines = 'Nhập số lượng chuyển (> 0) ít nhất một dòng';
  const shown = { ...errs, ...local };
  const blocked = Object.keys(local).length > 0;

  const save = useMutation({
    mutationFn: async () => {
      setErrs({});
      const body = { fromBranchCode: source!.branchCode, fromWarehouse: source!.warehouseCode, lines: lines.filter((l) => l.qty > 0), ...(note.trim() ? { note: note.trim() } : {}) };
      const prep = await api.post<Prepared>(`${M}/orders/${order.id}/transfers`, { step: 'prepare', ...body });
      let t: KhoDoc;
      try {
        t = await api.post<KhoDoc>(KHO_TRANSFERS, prep.payload);
      } catch (e) {
        // nuot-loi: bỏ chỗ "đang lập" chỉ là dọn dẹp — lỗi thật cần báo là lỗi KHO01 ném tiếp bên dưới; chỗ tự hết hạn sau 2 phút
        await api.post(`${M}/orders/${order.id}/transfers`, { step: 'abort' }).catch(() => undefined);
        throw e;
      }
      const o = await api.post<Order>(`${M}/orders/${order.id}/transfers`, {
        step: 'record', fromBranchCode: body.fromBranchCode, fromWarehouse: body.fromWarehouse, lines: prep.payload.lines.map((l) => ({ sku: l.sku, qty: l.qty })),
        transfer: { id: String(t.id), docNo: t.docNo, status: t.status },
      });
      const where = t.status === 'received' ? 'cùng chi nhánh — đã nhận vào kho bán, bấm "Giữ lại hàng" để giữ' : 'khác chi nhánh — chờ thủ kho cửa hàng nhận ở KHO01, nhận xong bấm "Giữ lại hàng"';
      return { o, text: `Đã lập phiếu chuyển kho ${t.docNo}: ${body.fromWarehouse} → ${order.warehouseCode} (${where})` };
    },
    onSuccess: (r) => { onDone(r.o, r.text); onClose(); },
    onError: (e) => setErrs(fieldErrors(e)),
  });

  return (
    <Modal title={`Lập chuyển kho cho đơn ${order.orderNo}`} wide onClose={onClose}
      footer={<>
        <button className="btn btn-primary" disabled={!data || blocked || save.isPending || !data.canCreate}
          title={!data?.canCreate ? 'Cần quyền Lập phiếu chuyển kho (KHO01)' : blocked ? Object.values(local)[0] : 'Lập phiếu chuyển kho KHO01 về kho bán của đơn (xuất luôn)'}
          onClick={() => save.mutate()}>{save.isPending ? 'Đang lập…' : 'Lưu'}</button>
        <button className="btn" disabled={save.isPending} onClick={onClose}>{t('ketoan:action.dismiss')}</button>
      </>}>
      {src.isLoading ? <Loading /> : src.error ? <ErrorBox error={errorText(src.error)} /> : data && (<>
        <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
          Kho nhập: kho bán <b>{data.toWarehouse}</b> của cửa hàng {data.branchCode}. Một phiếu = một kho xuất; thiếu ở nhiều kho thì lập nhiều lần.
          Hàng về kho bán rồi bấm <b>Giữ lại hàng</b> ở khung Giữ hàng.
        </div>
        {moving.length > 0 && (
          <div className="mh-check warn" style={{ marginBottom: 6 }}>
            ⚠ Đã có phiếu {moving.map((t) => `${t.docNo} đang chuyển ${t.lines.map((l) => `${l.sku} × ${vnd(l.qty)}`).join(', ')}`).join('; ')} — số mặc định đã trừ phần đang chuyển
          </div>
        )}
        {!data.short.length ? <div className="mh-check ok">✓ Đơn không còn thiếu hàng để giữ</div> : (<>
          <Field label="Kho xuất (có tồn ít nhất một mã thiếu)" full>
            {data.sources.length === 0 ? <div className="mh-check warn">⚠ Không kho nào (cùng cửa hàng, chi nhánh cha, cửa hàng cùng cha) có hàng các mã thiếu</div> : (
              /* // [2026-12-14 11:55 AM Võ Hoàng] PHASE-047 — S047-5: bảng chọn kho xuất → DataGrid (R-VF-2); bấm dòng hoặc ô chọn đều chọn kho như cũ (đóng góp) */
              <DataGrid
                rows={data.sources}
                rowKey={(s) => `${s.branchCode}|${s.warehouseCode}`}
                onRowClick={(s) => pick(`${s.branchCode}|${s.warehouseCode}`)}
                rowClassName={(s) => (sel === `${s.branchCode}|${s.warehouseCode}` ? 'selected' : '')}
                footerLabel={false}
                columns={[
                  { key: 'pick', header: '', width: 34, noFilter: true, noSort: true, render: (s) => {
                    const key = `${s.branchCode}|${s.warehouseCode}`;
                    return <input type="radio" name="fromWarehouse" checked={sel === key} onChange={() => pick(key)} />;
                  } },
                  { key: 'group', header: 'Nhóm', noFilter: true, value: (s) => SOURCE_GROUP[s.group] },
                  { key: 'branchCode', header: 'Chi nhánh', type: 'code', noFilter: true },
                  { key: 'warehouse', header: 'Kho', noFilter: true, value: (s) => `${s.warehouseCode} — ${s.name}` },
                  { key: 'stock', header: 'Tồn các mã thiếu', noFilter: true, noSort: true, value: (s) => data.short.map((l) => `${l.sku}: ${vnd(s.stock[l.sku] ?? 0)}`).join(' · ') },
                ]}
              />
            )}
            {shown.fromWarehouse && sel && <div className="mh-bad" style={{ fontSize: 12 }}>{shown.fromWarehouse}</div>}
          </Field>
          {/* // [2026-12-14 11:55 AM Võ Hoàng] PHASE-047 — S047-5: bảng số lượng chuyển → DataGrid (R-VF-2); ô SL chuyển, lỗi theo dòng giữ như cũ (đóng góp) */}
          <div style={{ marginTop: 8 }}>
            <DataGrid
              rows={data.short}
              rowKey={(l) => l.sku}
              footerLabel={false}
              columns={[
                { key: 'sku', header: 'Mã hàng', type: 'code', noFilter: true },
                { key: 'name', header: 'Tên', noFilter: true },
                { key: 'unit', header: 'ĐVT', noFilter: true },
                { key: 'need', header: 'Cần', type: 'qty', noFilter: true },
                { key: 'moving', header: 'Đang chuyển', type: 'qty', noFilter: true, value: (l) => inTransit(l.sku) || null },
                { key: 'srcStock', header: 'Tồn kho xuất', noFilter: true, value: (l) => (source ? source.stock[l.sku] ?? 0 : null), render: (l) => (source ? vnd(source.stock[l.sku] ?? 0) : '—') },
                { key: 'qty', header: 'SL chuyển', width: 110, noFilter: true, noSort: true, value: (l) => qty[l.sku] ?? '', render: (l) => {
                  const i = data.short.indexOf(l);
                  const e = shown[`lines[${i}].qty`] ?? shown[`lines[${i}].sku`];
                  return (<>
                    <input className={`input${e ? ' input-error' : ''}`} value={qty[l.sku] ?? ''} disabled={!source} placeholder={source ? `≤ ${vnd(source.stock[l.sku] ?? 0)}` : 'chọn kho'}
                      title={e ?? ''} onChange={(ev) => { setQty({ ...qty, [l.sku]: ev.target.value }); setErrs({}); }} />
                    {e && <div className="mh-bad" style={{ fontSize: 11.5 }}>{e}</div>}
                  </>);
                } },
              ]}
            />
          </div>
          {shown.lines && <div className="mh-bad" style={{ fontSize: 12, marginTop: 4 }}>{shown.lines}</div>}
          <Field label="Ghi chú (thêm vào sau &quot;Chuyển hàng cho đơn đặt hàng …&quot;)" full>
            <input className="input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {!data.canCreate && <div className="mh-check warn">⚠ Cần quyền Lập phiếu chuyển kho (KHO01) — nhờ quản trị cho quyền kho:transfer-create</div>}
        </>)}
        {save.error && <div className="mh-bad" style={{ marginTop: 6 }}>{errorText(save.error)}</div>}
      </>)}
    </Modal>
  );
}
