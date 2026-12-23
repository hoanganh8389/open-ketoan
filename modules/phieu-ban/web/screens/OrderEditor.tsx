/**
 * Form một đơn đặt hàng (NT-BH-023): sửa khi Nháp / Chờ duyệt / Đã gửi; nút theo trạng thái — Ghi, Gửi, Duyệt, Từ chối, Giao, Đóng, Huỷ,
 * In báo giá; thẻ Lịch sử (người, lúc, cũ → mới). Máy chủ tính lại tiền, kiểm hạn mức, giữ hàng; màn chỉ gửi và hiện kết quả.
 * NT-BH-032: khối Thông tin giao; "Lập chuyến giao" theo số "Giao lần này" và bảng chuyến giao (Đi giao / Đã giao / Hoàn, nhật ký);
 * "Giao tại quầy" = Giao cũ (phiếu bán nháp xuất thẳng từ KCB); nút Copy đơn (đơn mới nháp, giá + khuyến mại tính lại).
 * NT-BH-037: khung phiếu `DocSheet` cùng mẫu phiếu mua — đầu phiếu, thẻ Hàng hoá / Giao hàng / Lịch sử, cột Trợ lý (Kiểm tra, Giữ hàng,
 * Tổng tiền). Chỉ đổi bố cục: nút, lời gọi API, dữ liệu gửi, quyền giữ nguyên.
 * NT-BH-041: khung Giữ hàng — đơn Đã gửi thiếu hàng có nút "Lập chuyển kho" (hộp thoại chọn kho có hàng → phiếu KHO01 về kho bán) và
 * "Giữ lại hàng" (cân giữ lại theo tồn kho bán hiện tại); danh sách phiếu chuyển của đơn với trạng thái đọc ở KHO01.
 */
// [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-023: màn Đơn đặt hàng (đóng góp)
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: thông tin giao, chuyến giao, copy đơn (đóng góp)
// [2026-11-22 Võ Hoàng] NGHIEM-THU — NT-BH-037: hộp Lập / sửa đơn dựng lại bằng DocSheet cùng mẫu phiếu mua (đóng góp)
// [2026-11-25 Võ Hoàng] NGHIEM-THU — NT-BH-041: nút Lập chuyển kho + Giữ lại hàng ở khung Giữ hàng (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useEffect, useState } from 'react';
import { BranchPicker, DataGrid, DocSheet, DocSheetPanel, ErrorBox, Field, ItemPicker, Loading, Modal, errorText, useApi, useCan, useMutation, useQuery, useQueryClient, NgayInput, useT } from '@ketoan/ui-kit';
import { ACTION, KHO01_PATH, KHO_STATUS, KHO_TRANSFERS, M, SELF_CARRIER, SHIP_NEXT, SHIP_STATUS, STATUS, fmt, printQuote, remaining, time, today, vnd, type HistoryEvent, type Order, type PolicyRef, type ShipStatus } from '../lib';
import { LapChuyenKhoDialog } from './LapChuyenKhoDialog';

// [2026-11-24 Võ Hoàng] NGHIEM-THU — thử thật BH20 24/11: lý do đóng đơn (closeReason của máy chủ) bằng tiếng Việt (đóng góp)
const CLOSE_REASON: Record<string, string> = { delivered: 'đã giao đủ', manual: 'đóng tay — thôi giữ phần chưa giao' };

// [2026-11-25 khanhtd] NGHIEM-THU — BH20: giữ căn cứ khuyến mại (policyRef dòng, policyRefs đơn) khi Ghi — trước đây form bỏ mất, đơn có
//   khuyến mại (vd đơn Copy) Ghi lại là mất căn cứ chương trình; sửa tay chiết khấu / giá / mã / quà của dòng khuyến mại → thành dòng gõ tay
// [2026-12-15 01:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT trên dòng đơn — chưa đặt thì máy chủ điền (kế thừa chính sách BH18 / Khai thuế) (đóng góp)
type DraftLine = { lineKey: string; sku: string; qty: string; unitPrice: string; discount: string; isGift: boolean; policyRef?: PolicyRef; xuatVat?: boolean };
const XUAT_VAT_PERMISSION = 'thue:vat-flag-clear';
const MSG_XUAT_VAT_KHONG_QUYEN = 'Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống.';
const TIP_XUAT_VAT = 'Xuất VAT — tích (mặc định): mặt hàng có hoá đơn, kê khai GTGT. Bỏ tích: không xuất hoá đơn (phiếu bán khi giao tách sang phiếu số + Z); vẫn ghi doanh thu, giá vốn, tồn kho. Dòng áp chương trình khuyến mại kế thừa ô của chương trình.';
type Draft = {
  orderDate: string; validUntil: string; branchCode: string; warehouseCode: string; partnerCode: string; customerName: string; phone: string;
  source: 'manual' | 'livestream'; note: string; lines: DraftLine[]; policyRefs: NonNullable<Order['policyRefs']>;
  // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C2): ô Kênh bán như BH10 — khuyến mại máy chủ tính theo kênh của đơn (đóng góp)
  saleChannel: string;
  // [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: ô Loại bán — Bán buôn thì khuyến mại tính theo loại đơn "bán sỉ", phiếu bán khi giao kế thừa (đóng góp)
  saleType: 'retail' | 'wholesale';
  receiver: string; shipPhone: string; address: string; fee: string; carrier: string; trackingNo: string; cod: string;
};

const fromOrder = (o: Order): Draft => ({
  orderDate: o.orderDate, validUntil: o.validUntil ?? '', branchCode: o.branchCode, warehouseCode: o.warehouseCode, partnerCode: o.partner?.code ?? '',
  customerName: o.customer?.name ?? '', phone: o.customer?.phone ?? o.phone ?? '', source: o.source, note: o.note ?? '', policyRefs: o.policyRefs ?? [], saleChannel: o.saleChannel ?? '',
  saleType: o.saleType === 'wholesale' ? 'wholesale' : 'retail',
  lines: o.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, qty: String(l.qty), unitPrice: String(l.unitPrice), discount: l.discount ? String(l.discount) : '', isGift: l.isGift,
    ...(l.policyRef ? { policyRef: l.policyRef } : {}), ...(l.xuatVat === false ? { xuatVat: false } : {}) })),
  receiver: o.shipping?.receiver ?? '', shipPhone: o.shipping?.phone ?? '', address: o.shipping?.address ?? '', fee: o.shipping?.fee ? String(o.shipping.fee) : '',
  carrier: o.shipping?.carrier ?? '', trackingNo: o.shipping?.trackingNo ?? '', cod: o.shipping?.cod ? String(o.shipping.cod) : '',
});
const blank = (): Draft => ({
  orderDate: today(), validUntil: today(3), branchCode: '', warehouseCode: '', partnerCode: '', customerName: '', phone: '', source: 'manual', note: '', policyRefs: [], saleChannel: '', saleType: 'retail',
  lines: [{ lineKey: 'L1', sku: '', qty: '1', unitPrice: '', discount: '', isGift: false }],
  receiver: '', shipPhone: '', address: '', fee: '', carrier: '', trackingNo: '', cod: '',
});
const n = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(/\./g, '').replace(',', '.')));

function toInput(d: Draft) {
  const lines = d.lines.filter((l) => l.sku);
  const used = new Set(lines.flatMap((l) => (l.policyRef ? [l.policyRef.key] : [])));
  const policyRefs = d.policyRefs.filter((p) => used.has(p.key));
  return {
    ...(policyRefs.length ? { policyRefs } : {}),
    orderDate: d.orderDate, validUntil: d.validUntil, branchCode: d.branchCode, ...(d.warehouseCode ? { warehouseCode: d.warehouseCode } : {}), source: d.source,
    ...(d.partnerCode ? { partner: { code: d.partnerCode } } : {}),
    ...(d.customerName || d.phone ? { customer: { ...(d.customerName ? { name: d.customerName } : {}), ...(d.phone ? { phone: d.phone } : {}) } } : {}),
    ...(d.note ? { note: d.note } : {}), ...(d.saleChannel ? { saleChannel: d.saleChannel } : {}),
    ...(d.saleType === 'wholesale' ? { saleType: 'wholesale' } : {}),
    ...(d.receiver || d.shipPhone || d.address || d.carrier || d.trackingNo || n(d.fee) || n(d.cod) ? { shipping: {
      ...(d.receiver ? { receiver: d.receiver } : {}), ...(d.shipPhone ? { phone: d.shipPhone } : {}), ...(d.address ? { address: d.address } : {}),
      ...(d.carrier ? { carrier: d.carrier } : {}), ...(d.trackingNo ? { trackingNo: d.trackingNo } : {}), fee: n(d.fee) ?? 0, cod: n(d.cod) ?? 0,
    } } : {}),
    lines: lines.map((l) => ({
      lineKey: l.lineKey, sku: l.sku, qty: n(l.qty) ?? 0, ...(n(l.unitPrice) !== undefined ? { unitPrice: n(l.unitPrice) } : {}),
      ...(n(l.discount) ? { discount: n(l.discount) } : {}), ...(l.isGift ? { isGift: true } : {}), ...(l.policyRef ? { policyRef: l.policyRef } : {}),
      ...(l.xuatVat !== undefined ? { xuatVat: l.xuatVat } : {}),
    })),
  };
}

type Dup = { orderId: string; orderNo: string; skus: string[] };

export function OrderEditor({ order, onClose }: { order: Order | null; onClose: () => void }) {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const [cur, setCur] = useState<Order | null>(order);
  const [d, setD] = useState<Draft>(order ? fromOrder(order) : blank());
  const [tab, setTab] = useState<'hang' | 'giao' | 'history'>('hang');
  const [give, setGive] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string>('');
  const [dups, setDups] = useState<Dup[]>([]);
  const status = cur?.status ?? 'draft';
  const editable = !cur || ['draft', 'pending', 'open'].includes(status);
  const write = can('phieu-ban:write');
  const approver = can('phieu-ban:order-approve');
  const canWholesale = can('phieu-ban:wholesale');
  const quyenXuatVat = can(XUAT_VAT_PERMISSION);
  const shipLap = can('phieu-ban:delivery-create');
  const shipSua = can('phieu-ban:delivery-update');
  // Danh sách không kèm chuyến giao — mở đơn thì đọc chi tiết (có chuyến giao).
  const detail = useQuery({ queryKey: ['phieu-ban', 'order', order?.id], enabled: Boolean(order), queryFn: () => api.get<Order>(`${M}/orders/${order!.id}`) });
  useEffect(() => { if (detail.data) setCur(detail.data); }, [detail.data]);
  // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C2): danh mục Kênh bán hàng (module pos) cho ô Kênh bán (đóng góp)
  const channels = useQuery({ queryKey: ['pos-channels'], staleTime: 300_000,
    // nuot-loi: module pos chưa bật → ô Kênh bán chỉ còn "Mặc định", máy chủ vẫn kiểm kênh khi Ghi
    queryFn: () => api.get<{ items: { code: string; name: string; active: boolean; kind: 'online' | 'offline' }[] }>('/api/v1/m/pos/channels').then((r) => r.items).catch(() => []) }).data ?? [];
  const history = useQuery({ queryKey: ['phieu-ban', 'order-history', cur?.id], enabled: Boolean(cur) && tab === 'history',
    queryFn: () => api.get<{ events: HistoryEvent[] }>(`${M}/orders/${cur!.id}/history`) });

  const done = (o: Order, text: string) => { setCur(o); setD(fromOrder(o)); setGive({}); setMsg(text); qc.invalidateQueries({ queryKey: ['phieu-ban', 'orders'] }); };
  const run = useMutation({
    mutationFn: async (what: { act: string; body?: unknown; onDuplicate?: 'keep' | 'merge'; mergeInto?: string }) => {
      setMsg('');
      if (what.act === 'save') {
        if (cur) return { o: await api.put<Order>(`${M}/orders/${cur.id}`, toInput(d)), text: 'Đã ghi' };
        const r = await api.post<{ created: boolean; merged?: boolean; order?: Order; duplicates?: Dup[] }>(`${M}/orders`, {
          ...toInput(d), ...(what.onDuplicate ? { onDuplicate: what.onDuplicate } : {}), ...(what.mergeInto ? { mergeInto: what.mergeInto } : {}) });
        if (r.duplicates?.length) { setDups(r.duplicates); return null; }
        setDups([]);
        return { o: r.order!, text: r.merged ? `Đã gộp vào đơn ${r.order!.orderNo}` : 'Đã lập đơn nháp' };
      }
      if (what.act === 'copy') {
        const o = await api.post<Order>(`${M}/orders/copy`, { from: 'order', id: cur!.id });
        return { o, text: `Đã lập đơn nháp ${o.orderNo} — copy từ ${cur!.orderNo}, giá + khuyến mại tính theo hôm nay` };
      }
      const r = await api.post<Order | { order: Order; doc: { docNo: string } }>(`${M}/orders/${cur!.id}/${what.act}`, what.body ?? {});
      if ('doc' in r) return { o: r.order, text: `Đã sinh phiếu bán nháp ${r.doc.docNo} (BH10) — kế toán duyệt phiếu để ghi sổ` };
      if (what.act.startsWith('shipments/')) {
        const sid = what.act.split('/')[1];
        const sh = r.shipments?.find((x) => x.id === sid);
        return { o: r, text: sh?.status === 'delivered' ? `Chuyến ${sh.seq} đã giao — phiếu bán nháp ${sh.saleDocNo} (BH10) xuất từ kho ${sh.shipWarehouseCode}; kế toán duyệt để ghi doanh thu`
          : sh ? `Chuyến ${sh.seq}: ${SHIP_STATUS[sh.status].label}` : 'Xong' };
      }
      if (what.act === 'shipments') return { o: r, text: 'Đã lập chuyến giao (Chờ lấy hàng)' };
      // NT-BH-041: Giữ lại hàng — không giữ thêm được thì nói kho bán chưa có hàng, kèm phiếu chuyển còn chưa nhận (trạng thái ở KHO01).
      if (what.act === 'hold') {
        const sum = (o: Order) => o.lines.reduce((a, l) => a + l.held, 0);
        const more = Math.round((sum(r) - sum(cur!)) * 10_000) / 10_000;
        const wait = (r.transfers ?? []).filter((t) => (live.data?.[t.id] ?? t.status) === 'shipped').map((t) => t.docNo);
        return { o: r, text: more > 0 ? `Đã giữ thêm ${vnd(more)} (${r.warehouseCode} → ${r.holdWarehouseCode})`
          : `Kho bán ${r.warehouseCode} chưa có thêm hàng${wait.length ? ` (phiếu ${wait.join(', ')} chưa nhận)` : ''}` };
      }
      return { o: r, text: r.status === 'pending' ? `Chờ duyệt: ${r.pendingReasons.join(' · ')}` : 'Xong' };
    },
    onSuccess: (r) => { if (r) done(r.o, r.text); },
  });
  const act = (a: string, body?: unknown) => run.mutate({ act: a, body });
  // [2026-11-24 Võ Hoàng] NGHIEM-THU — thử thật BH20 24/11: hỏi ghi chú / mã vận đơn bằng hộp thoại trong màn, thay hộp nhập của trình duyệt (window.prompt) (đóng góp)
  const [hoi, setHoi] = useState<{ title: string; noteLabel: string; required: boolean; tracking: boolean; ok: (note: string, tracking: string) => void } | null>(null);
  const ask = (a: string, label: string, required = false) =>
    setHoi({ title: label, noteLabel: required ? 'Lý do (bắt buộc)' : 'Ghi chú / lý do (tuỳ chọn)', required, tracking: false, ok: (note) => act(a, { note }) });
  // Sửa mã / giá / chiết khấu / quà của dòng khuyến mại → dòng gõ tay (bỏ policyRef); đổi số lượng thì giữ — máy chủ tính lại khi Ghi.
  const setLine = (i: number, patch: Partial<DraftLine>) => setD({ ...d, lines: d.lines.map((l, k) => {
    if (k !== i) return l;
    const manual = ['sku', 'unitPrice', 'discount', 'isGift'].some((f) => f in patch);
    // NT-BH-124: dòng khuyến mại thành dòng gõ tay thì thôi kế thừa ô Xuất VAT của chương trình — máy chủ điền lại.
    return manual ? { ...l, ...(l.policyRef ? { xuatVat: undefined } : {}), ...patch, policyRef: undefined } : { ...l, ...patch };
  }) });
  const addLine = () => {
    let k = d.lines.length + 1;
    while (d.lines.some((l) => l.lineKey === `L${k}`)) k++;
    setD({ ...d, lines: [...d.lines, { lineKey: `L${k}`, sku: '', qty: '1', unitPrice: '', discount: '', isGift: false }] });
  };
  const line = (key: string) => cur?.lines.find((l) => l.lineKey === key);
  const giveLines = () => Object.entries(give).map(([lineKey, v]) => ({ lineKey, qty: Number(v) || 0 })).filter((x) => x.qty > 0);
  const hasGive = giveLines().length > 0;
  const shipTo = (sid: string, to: ShipStatus, label: string) =>
    setHoi({ title: label, noteLabel: `Ghi chú${to === 'returned' ? ' / lý do hoàn' : ''} (tuỳ chọn)`, required: false, tracking: to === 'shipping',
      ok: (note, tracking) => act(`shipments/${sid}/status`, { status: to, ...(note ? { note } : {}), ...(tracking ? { trackingNo: tracking } : {}) }) });
  const noShipLap = shipLap ? '' : 'Cần quyền phieu-ban:delivery-create';
  const noShipSua = shipSua ? '' : 'Cần quyền phieu-ban:delivery-update (cập nhật chuyến giao)';
  const lockedHead = status === 'open';
  const noWrite = write ? '' : 'Cần quyền phieu-ban:write (kế toán, kế toán trưởng, chủ đơn vị)';
  const noApprove = approver ? '' : 'Chỉ kế toán trưởng / chủ đơn vị duyệt (quyền phieu-ban:order-approve)';
  // NT-BH-041 Q7: không có quyền KHO01 → nút mờ kèm câu nói quyền thiếu (máy chủ vẫn chặn 403).
  const khoLap = can('kho:transfer-create');
  const noKhoLap = !write ? noWrite : khoLap ? '' : 'Cần quyền Lập phiếu chuyển kho (KHO01)';
  const [lapCk, setLapCk] = useState(false);
  const transfers = cur?.transfers ?? [];
  // Trạng thái hiện tại của các phiếu chuyển (KHO01); không có quyền xem KHO01 / lỗi → dùng trạng thái lúc lập.
  const live = useQuery({
    queryKey: ['phieu-ban', 'order-transfers', cur?.id, transfers.map((t) => t.id).join(',')], enabled: transfers.length > 0 && can('kho:transfer-read'), retry: false,
    queryFn: async () => Object.fromEntries(await Promise.all(transfers.map(async (t) => [t.id, (await api.get<{ status: string }>(`${KHO_TRANSFERS}/${t.id}`)).status] as const))) as Record<string, string>,
  });

  // Trợ lý — chỉ nhắc (máy chủ vẫn kiểm khi Ghi / Gửi; nút Ghi không khoá theo các dòng này, như trước).
  const filled = d.lines.filter((l) => l.sku);
  const checks = editable ? [
    ...(d.branchCode ? [] : ['Chưa chọn cửa hàng']),
    ...(filled.length ? [] : ['Chưa có dòng hàng (mã hàng)']),
    ...(filled.some((l) => !((n(l.qty) ?? 0) > 0)) ? ['Có dòng số lượng trống / bằng 0'] : []),
    ...(d.partnerCode || d.customerName || d.phone ? [] : ['Chưa có khách: mã khách, tên người đặt hoặc SĐT']),
    ...(d.validUntil && d.orderDate && d.validUntil < d.orderDate ? ['Hiệu lực đến trước ngày đơn'] : []),
  ] : [];
  const giu = (cur?.lines ?? []).map((l) => ({ l, can: remaining(l), held: l.held }));
  // NT-BH-041: máy chủ trả mã còn thiếu (bỏ dòng dịch vụ); bản cũ chưa có thì tính theo dòng như trước.
  const thieu = status !== 'open' ? [] : cur?.holdShort ?? giu.filter((x) => x.can > x.held);
  const shipments = cur?.shipments ?? [];
  const tabs: ['hang' | 'giao' | 'history', string][] = [
    ['hang', `Hàng hoá (${filled.length})`],
    ['giao', `Giao hàng${shipments.length ? ` (${shipments.length})` : ''}`],
    ...(cur ? [['history', 'Lịch sử'] as ['history', string]] : []),
  ];
  const on = (k: keyof Draft) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value });

  return (
    <DocSheet
      title={cur ? `Đơn đặt hàng ${cur.orderNo}` : 'Đơn đặt hàng (mới)'}
      badges={<span className={`badge badge-${STATUS[status].tone}`}>{STATUS[status].label}</span>}
      total={{ label: 'Giá trị đơn', value: cur?.totals.total ?? 0 }}
      readOnly={!editable}
      onClose={onClose}
      sideTitle="Trợ lý đơn hàng"
      keys="Ctrl + S - Ghi · Esc - Thoát"
      footNote={run.error ? <span className="mh-bad">{errorText(run.error)}</span> : msg ? <span>{msg}</span> : null}
      footer={<>
        {editable && <button className="btn btn-primary" disabled={!write || run.isPending} title={noWrite || 'Ghi đơn (máy chủ tính lại tiền)'} onClick={() => run.mutate({ act: 'save' })}>{t('ketoan:action.save')}</button>}
        {cur && status === 'draft' && <button className="btn" disabled={!write || run.isPending} title={noWrite || 'Kiểm hạn mức, nợ quá hạn; không vướng thì giữ hàng ngay'} onClick={() => act('send')}>{t('ketoan:action.send')}</button>}
        {cur && status === 'pending' && <button className="btn" disabled={!approver || run.isPending} title={noApprove || 'Duyệt: đơn vào Đã gửi và giữ hàng'} onClick={() => ask('approve', 'Duyệt đơn')}>{t('ketoan:action.approve')}</button>}
        {cur && status === 'pending' && <button className="btn" disabled={!approver || run.isPending} title={noApprove || 'Từ chối: đơn về Nháp'} onClick={() => ask('reject', 'Từ chối đơn', true)}>{t('ketoan:action.reject')}</button>}
        {cur && status === 'open' && (
          <button className="btn" disabled={!shipLap || run.isPending || !hasGive}
            title={noShipLap || (hasGive ? 'Lập chuyến giao (Chờ lấy hàng) theo số "Giao lần này"; phí ship, COD, hãng theo Thông tin giao' : 'Nhập số "Giao lần này" ở dòng hàng trước')}
            onClick={() => act('shipments', { lines: giveLines() })}>Lập chuyến giao</button>
        )}
        {cur && status === 'open' && (
          <button className="btn" disabled={!write || run.isPending || !hasGive}
            title={noWrite || (hasGive ? 'Khách nhận ngay tại cửa hàng: sinh phiếu bán BH10 nháp xuất từ kho KCB' : 'Nhập số "Giao lần này" ở dòng hàng trước')}
            onClick={() => act('deliver', { lines: giveLines() })}>Giao tại quầy</button>
        )}
        {cur && status === 'open' && <button className="btn" disabled={!write || run.isPending} title={noWrite || 'Thôi giữ phần chưa giao: chuyển từ KCB về kho bán'} onClick={() => ask('close', 'Đóng đơn')}>Đóng đơn</button>}
        {cur && ['draft', 'pending', 'open'].includes(status) && <button className="btn" disabled={!write || run.isPending} title={noWrite || 'Chỉ huỷ được khi chưa giao gì; đã giao một phần thì dùng Đóng đơn'} onClick={() => ask('cancel', 'Huỷ đơn')}>Huỷ đơn</button>}
        {cur && <button className="btn" data-view-ok disabled={!write || run.isPending} title={noWrite || 'Lập đơn nháp mới cùng khách, hàng, số lượng, thông tin giao; giá + khuyến mại tính theo hôm nay'} onClick={() => act('copy')}>Copy đơn</button>}
        {cur && <button className="btn" data-view-ok onClick={() => printQuote(cur)}>In báo giá</button>}
        <button className="btn" data-view-ok onClick={onClose}>Đóng cửa sổ</button>
      </>}
      side={<>
        <DocSheetPanel title={t('ketoan:action.check')} badge={editable ? (checks.length ? <span className="badge badge-warn">{checks.length}</span> : <span className="badge badge-ok">ổn</span>) : undefined}>
          {msg && <div className="mh-check ok">✓ {msg}</div>}
          {cur?.status === 'pending' && <div className="mh-check warn">⚠ Chờ duyệt: {cur.pendingReasons.join(' · ')}</div>}
          {cur?.rejection && status === 'draft' && <div className="mh-check warn">⚠ Bị từ chối bởi {cur.rejection.by} lúc {time(cur.rejection.at)}: {cur.rejection.note}</div>}
          {cur?.copiedFrom && <div className="muted" style={{ fontSize: 12, marginBottom: 3 }}>Copy từ {cur.copiedFrom.slice(cur.copiedFrom.indexOf(':') + 1)}</div>}
          {/* // [2026-11-24 Võ Hoàng] NGHIEM-THU — thử thật BH20 24/11: lý do đóng bằng tiếng Việt; câu "ổn" theo trạng thái đơn (đóng góp) */}
          {!editable ? <div className="mh-check ok">✓ Đơn {STATUS[status].label.toLowerCase()} — chỉ xem{cur?.closeReason ? `: ${CLOSE_REASON[cur.closeReason] ?? cur.closeReason}` : ''}</div>
            : checks.length ? checks.map((c) => <div key={c} className="mh-check warn">⚠ {c}</div>)
            : <div className="mh-check ok">✓ {!cur ? 'Đủ thông tin — bấm Ghi để lưu đơn' : status === 'draft' ? 'Đủ thông tin — bấm Gửi để giữ hàng' : status === 'open' ? 'Đơn đang mở — nhập "Giao lần này" rồi Lập chuyến giao / Giao tại quầy' : 'Đủ thông tin'}</div>}
          {editable && (
            <ol className="mh-guide" style={{ marginTop: 6 }}>
              <li className={cur ? 'done' : ''}><b>{t('ketoan:action.save')}</b> lưu đơn nháp — máy chủ tính lại giá, áp khuyến mại đang hiệu lực theo ngày đơn (đơn Nháp / Chờ duyệt), tiền</li>
              <li className={status !== 'draft' ? 'done' : ''}><b>{t('ketoan:action.send')}</b>: kiểm hạn mức, nợ quá hạn; vướng thì chờ duyệt, không vướng thì giữ hàng ngay</li>
              <li><b>Lập chuyến giao</b> / <b>Giao tại quầy</b> theo số &quot;Giao lần này&quot; (đơn Đã gửi)</li>
            </ol>
          )}
        </DocSheetPanel>
        <DocSheetPanel title="Giữ hàng" badge={thieu.length ? <span className="badge badge-warn">thiếu {thieu.length}</span> : undefined}>
          {!cur || status === 'draft' || status === 'pending'
            ? <div className="muted" style={{ fontSize: 12 }}>Chưa giữ hàng — đơn được gửi (hoặc duyệt) thì máy chủ chuyển hàng từ kho bán sang kho giữ (KCB).</div>
            : (<>
              {cur.holdWarehouseCode && <div style={{ fontSize: 12, marginBottom: 4 }}>Giữ ở kho <b>{cur.holdWarehouseCode}</b> (kho bán {cur.warehouseCode})</div>}
              <div className="mh-kv">
                <span className="muted">Mã hàng · còn phải giao</span><span className="muted">Đang giữ</span>
                {giu.map((x) => [
                  <span key={`${x.l.lineKey}-a`} className={status === 'open' && x.can > x.held ? 'mh-warn' : ''}>{x.l.sku} · {vnd(x.can)}</span>,
                  <span key={`${x.l.lineKey}-b`}>{vnd(x.held)}</span>,
                ])}
              </div>
              {thieu.length > 0 && <div className="mh-check warn" style={{ marginTop: 4 }}>⚠ {thieu.length} dòng giữ chưa đủ số còn phải giao (thiếu tồn lúc giữ)</div>}
              {status === 'open' && thieu.length > 0 && (
                <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                  <button className="btn btn-sm" disabled={Boolean(noKhoLap) || run.isPending} title={noKhoLap || 'Chọn kho có hàng → phiếu chuyển kho KHO01 về kho bán của đơn'}
                    onClick={() => setLapCk(true)}>Lập chuyển kho</button>
                  <button className="btn btn-sm" disabled={!write || run.isPending} title={noWrite || 'Kho bán đã có thêm hàng (phiếu chuyển đã nhận): giữ phần còn thiếu sang kho KCB'}
                    onClick={() => act('hold')}>Giữ lại hàng</button>
                </div>
              )}
              {transfers.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 12 }}>
                  <div className="muted">Phiếu chuyển kho của đơn</div>
                  {transfers.map((t) => {
                    const st = live.data?.[t.id] ?? t.status;
                    return (
                      <div key={t.id}>
                        <a href={KHO01_PATH} title={`Mở KHO01 Phiếu chuyển kho — tìm số ${t.docNo}`}>{t.docNo}</a> · {t.fromWarehouse} → {t.toWarehouse} · {t.lines.map((l) => `${l.sku} × ${vnd(l.qty)}`).join(', ')}{' '}
                        <span className={`badge badge-${KHO_STATUS[st]?.tone ?? 'gray'}`} title={live.data?.[t.id] ? 'Trạng thái hiện tại ở KHO01' : 'Trạng thái lúc lập'}>{st === 'shipped' ? 'Đang chuyển' : KHO_STATUS[st]?.label ?? st}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>)}
        </DocSheetPanel>
        <DocSheetPanel title={t('ketoan:amount.total')}>
          <div className="mh-kv">
            <span>Tiền trước thuế</span><span>{cur ? vnd(cur.totals.beforeTax) || 0 : '—'}</span>
            <span>{t('ketoan:tax.vat')}</span><span>{cur ? vnd(cur.totals.tax) || 0 : '—'}</span>
            <span className="total">Giá trị đơn</span><span className="total">{cur ? vnd(cur.totals.total) || 0 : '—'}</span>
            {(n(d.fee) ?? 0) > 0 && <><span>Phí ship thu khách</span><span>{vnd(n(d.fee))}</span></>}
            {(n(d.cod) ?? 0) > 0 && <><span>Tiền COD</span><span>{vnd(n(d.cod))}</span></>}
          </div>
          {editable && <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>{status === 'open'
            ? 'Máy chủ tính lại tiền khi Ghi; đơn đã gửi giữ nguyên khuyến mại đã áp.'
            : 'Máy chủ tính lại giá, áp khuyến mại đang hiệu lực, tính tiền khi Ghi. Dòng có chiết khấu gõ tay thì không áp chiết khấu chương trình.'}</div>}
        </DocSheetPanel>
      </>}>
      {dups.length > 0 && (
        <div className="card card-body" style={{ marginBottom: 8 }}>
          <b>Trùng đơn livestream (cùng SĐT, cùng mã hàng trong 24 giờ):</b>
          {dups.map((x) => (
            <div key={x.orderId} className="row" style={{ gap: 6 }}>
              {x.orderNo} ({x.skus.join(', ')})
              <button className="btn btn-xs" onClick={() => run.mutate({ act: 'save', onDuplicate: 'merge', mergeInto: x.orderId })}>Gộp vào đơn này</button>
            </div>
          ))}
          <button className="btn btn-xs" onClick={() => run.mutate({ act: 'save', onDuplicate: 'keep' })}>Giữ riêng (lập đơn mới)</button>
        </div>
      )}
      <div className="mh-head">
        <div className="span2"><Field label="Cửa hàng"><BranchPicker value={d.branchCode} onChange={(v) => setD({ ...d, branchCode: v })} disabled={!editable || lockedHead} /></Field></div>
        <Field label="Kho bán" hint="Trống = kho mặc định"><input className="input" value={d.warehouseCode} disabled={!editable || lockedHead} title={lockedHead ? 'Đơn đang giữ hàng — không đổi kho' : ''} onChange={on('warehouseCode')} /></Field>
        <Field label="Ngày đơn"><NgayInput className="input" value={d.orderDate} disabled={!editable} onChange={on('orderDate')} /></Field>
        <Field label="Hiệu lực đến" hint="Báo giá có hạn"><NgayInput className="input" value={d.validUntil} disabled={!editable} onChange={on('validUntil')} /></Field>
        <Field label={t('ketoan:field.source')}>
          <select className="input" value={d.source} disabled={Boolean(cur)} title={cur ? 'Nguồn chọn lúc lập đơn' : ''} onChange={(e) => setD({ ...d, source: e.target.value as Draft['source'] })}>
            <option value="manual">Lập tay</option><option value="livestream">Livestream</option>
          </select>
        </Field>
        <Field label={t('ketoan:trade.channel')} hint="Trống = kênh mặc định (Gần shop). Khuyến mại theo kênh tính khi Ghi">
          <select className="input" value={d.saleChannel} disabled={!editable} title="Chương trình khuyến mại có điều kiện Kênh bán (Chỉ online / Chỉ offline / chọn kênh) áp theo kênh này"
            onChange={(e) => setD({ ...d, saleChannel: e.target.value })}>
            <option value="">— Mặc định (Gần shop) —</option>
            {channels.filter((c) => c.active || c.code === d.saleChannel).map((c) => <option key={c.code} value={c.code}>{c.name} ({c.kind === 'online' ? 'online' : 'offline'}){c.active ? '' : ' (đã ngừng)'}</option>)}
            {d.saleChannel && !channels.some((c) => c.code === d.saleChannel) && <option value={d.saleChannel}>{cur?.saleChannelName ?? d.saleChannel}</option>}
          </select>
        </Field>
        {/* NT-BH-079 §2.1, §2.5: Loại bán — chọn Bán buôn cần quyền phieu-ban:wholesale; đơn Đã gửi (đang giữ hàng) không đổi */}
        <Field label="Loại bán" hint={d.saleType === 'wholesale' ? 'Khuyến mại tính theo loại đơn "bán sỉ"; phiếu bán khi giao là Bán buôn' : 'Khuyến mại tính theo loại đơn "đặt hàng"'}>
          <select className="input" value={d.saleType} disabled={!editable || lockedHead || !canWholesale}
            title={lockedHead ? 'Đơn đang giữ hàng — không đổi loại bán; đóng đơn rồi lập đơn mới' : !canWholesale ? 'Cần quyền Lập phiếu bán buôn (phieu-ban:wholesale) — nhờ quản trị gán ở HT12' : 'Bán lẻ / Bán buôn: khuyến mại "chỉ đơn bán sỉ", lý do xuất bán buôn, ký hiệu hoá đơn bán buôn'}
            onChange={(e) => setD({ ...d, saleType: e.target.value as Draft['saleType'] })}>
            <option value="retail">Bán lẻ</option><option value="wholesale">Bán buôn</option>
          </select>
        </Field>
        <Field label={t('ketoan:partner.customer_code')}><input className="input" value={d.partnerCode} disabled={!editable || lockedHead} title={lockedHead ? 'Đơn đang giữ hàng — không đổi khách' : ''} onChange={on('partnerCode')} /></Field>
        <div className="span2"><Field label="Tên người đặt"><input className="input" value={d.customerName} disabled={!editable} onChange={on('customerName')} /></Field></div>
        <Field label={t('ketoan:sale.buyer.phone')}><input className="input" value={d.phone} disabled={!editable} onChange={on('phone')} /></Field>
        <div className="span2"><Field label={t('ketoan:field.notes')}><input className="input" value={d.note} disabled={!editable} onChange={on('note')} /></Field></div>
      </div>

      <div className="tabs kp-tabs">
        {tabs.map(([k, l]) => <button key={k} type="button" className={`tab ${tab === k ? 'active' : ''}`} data-view-ok onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === 'hang' && (<>
        {editable && (
          <div className="lines-bar">
            <button type="button" className="btn btn-sm btn-primary" onClick={addLine}>{t('ketoan:action.add_line_plus')}</button>
            <span className="muted" style={{ fontSize: 12 }}>Gõ mã hoặc tên ở ô Mã hàng; đơn giá trống = giá cửa hàng (máy chủ tính khi Ghi)</span>
          </div>
        )}
        <div className="kp-lines-box">
          {/* // [2026-11-24 Võ Hoàng] NGHIEM-THU — thử thật BH20 24/11: cột gọn lại + bảng có bề rộng tối thiểu (thiếu chỗ thì cuộn ngang) để cột Tên không bị ép, chữ không đè ô SL (đóng góp) */}
          {/* vf-ngoai-le: lưới dòng chứng từ sửa tại chỗ (thêm / bỏ dòng, ItemPicker, ô SL / giá / CK) — bộ chung chưa có lưới dòng sửa được, chờ VFER-005 (PHASE-047); [2026-12-14 11:55 AM Võ Hoàng] PHASE-047 — S047-5 (đóng góp) */}
          <table className="grid" style={{ minWidth: status === 'open' ? 1040 : 950 }}>
            <thead><tr>
              <th style={{ width: 150 }}>{t('ketoan:item.code')}</th><th style={{ minWidth: 120 }}>{t('pick.name')}</th><th style={{ width: 80 }}>{t('ketoan:item.quantity_short')}</th><th style={{ width: 105 }}>{t('ketoan:amount.unit_price')}</th><th style={{ width: 90 }}>{t('ketoan:amount.discount')}</th>
              <th style={{ width: 46 }}>{t('ketoan:trade.gift')}</th><th style={{ width: 62 }} title={TIP_XUAT_VAT}>{t('ketoan:vat.export')}</th><th style={{ width: 100 }}>{t('ketoan:amount.line')}</th><th style={{ width: 66 }}>Đã giao</th><th style={{ width: 70 }}>Đang giao</th><th style={{ width: 70 }}>Đang giữ</th>
              {status === 'open' && <th style={{ width: 90 }}>Giao lần này</th>}<th style={{ width: 52 }} />
            </tr></thead>
            <tbody>{d.lines.map((l, i) => {
              const s = line(l.lineKey);
              return (
                <tr key={l.lineKey}>
                  <td><ItemPicker value={l.sku} onChange={(v) => setLine(i, { sku: v })} disabled={!editable || Boolean(s?.delivered)} /></td>
                  <td>{s?.name ?? ''}{l.policyRef && <span className="badge badge-info" style={{ marginLeft: 4 }} title={`Khuyến mại: chương trình ${l.policyRef.key} (bản ${l.policyRef.version}) — máy chủ áp khi Ghi; sửa tay giá / chiết khấu / quà thì thành dòng gõ tay`}>{t('ketoan:trade.promotion_short')}</span>}</td>
                  <td><input className="input" value={l.qty} disabled={!editable} onChange={(e) => setLine(i, { qty: e.target.value })} /></td>
                  <td><input className="input" value={l.unitPrice} placeholder="giá cửa hàng" disabled={!editable || l.isGift} title={l.isGift ? 'Dòng quà: giá 0' : ''} onChange={(e) => setLine(i, { unitPrice: e.target.value })} /></td>
                  <td><input className="input" value={l.discount} disabled={!editable || l.isGift} title={l.isGift ? 'Dòng quà: không chiết khấu' : ''} onChange={(e) => setLine(i, { discount: e.target.value })} /></td>
                  <td style={{ textAlign: 'center' }}><input type="checkbox" checked={l.isGift} disabled={!editable} onChange={(e) => setLine(i, { isGift: e.target.checked })} /></td>
                  <td style={{ textAlign: 'center' }}><input type="checkbox" aria-label={t('ketoan:vat.export')} checked={l.xuatVat !== false} disabled={!editable}
                    title={quyenXuatVat ? TIP_XUAT_VAT : `${TIP_XUAT_VAT} ${MSG_XUAT_VAT_KHONG_QUYEN}`}
                    onChange={(e) => { if (!quyenXuatVat) { e.preventDefault(); window.alert(MSG_XUAT_VAT_KHONG_QUYEN); return; } setLine(i, { xuatVat: e.target.checked }); }} /></td>
                  <td style={{ textAlign: 'right' }}>{s ? vnd(s.amountBeforeTax + s.taxAmount) : ''}</td>
                  <td style={{ textAlign: 'right' }}>{s ? vnd(s.delivered) : ''}</td>
                  <td style={{ textAlign: 'right' }}>{s?.shipping ? vnd(s.shipping) : ''}</td>
                  <td style={{ textAlign: 'right' }}>{s ? vnd(s.held) : ''}</td>
                  {status === 'open' && <td><input className="input" value={give[l.lineKey] ?? ''} placeholder={s ? `≤ ${remaining(s)}` : ''} onChange={(e) => setGive({ ...give, [l.lineKey]: e.target.value })} /></td>}
                  <td>{editable && !s?.delivered && <button className="btn btn-xs" onClick={() => setD({ ...d, lines: d.lines.filter((_, k) => k !== i) })}>{t('ketoan:action.remove')}</button>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        {cur && cur.deliveries.length > 0 && (
          <div className="muted" style={{ marginTop: 6 }}>
            Các lần giao: {cur.deliveries.map((x) => `${x.docNo}${x.returned ? ' (đã xoá)' : ''} · ${time(x.at)} · ${x.lines.map((y) => `${y.sku} × ${y.qty}`).join(', ')}`).join(' | ')}
          </div>
        )}
      </>)}

      {tab === 'giao' && (<>
        <div className="muted" style={{ margin: '0 0 6px', fontSize: 12 }}>Thông tin giao — phí ship và COD mặc định cho chuyến giao đầu tiên</div>
        <div className="mh-head">
          <Field label={t('ketoan:person.recipient')}><input className="input" value={d.receiver} disabled={!editable} onChange={on('receiver')} /></Field>
          <Field label="SĐT người nhận"><input className="input" value={d.shipPhone} disabled={!editable} onChange={on('shipPhone')} /></Field>
          <div className="span4"><Field label="Địa chỉ giao"><input className="input" value={d.address} disabled={!editable} onChange={on('address')} /></Field></div>
          <div className="span2"><Field label="Hãng vận chuyển" hint="SELF = tự giao; hoặc mã hãng (GHN, GHTK…)">
            <input className="input" list="phieu-ban-carriers" value={d.carrier} disabled={!editable} onChange={(e) => setD({ ...d, carrier: e.target.value.toUpperCase() })} />
            <datalist id="phieu-ban-carriers"><option value={SELF_CARRIER}>Tự giao</option><option value="GHN" /><option value="GHTK" /><option value="VTP" /></datalist>
          </Field></div>
          <Field label="Mã vận đơn"><input className="input" value={d.trackingNo} disabled={!editable} onChange={on('trackingNo')} /></Field>
          <Field label="Phí ship thu khách"><input className="input" value={d.fee} disabled={!editable} onChange={on('fee')} /></Field>
          <Field label="Tiền COD"><input className="input" value={d.cod} disabled={!editable} onChange={on('cod')} /></Field>
        </div>
        <div style={{ marginTop: 10 }}><b>Chuyến giao</b> <span className="muted">— Đang giao: hàng ở kho KHG (chưa doanh thu); Đã giao: phiếu bán nháp xuất từ KHG</span></div>
        {shipments.length === 0 ? <div className="muted" style={{ marginTop: 4 }}>Chưa có chuyến giao{status === 'open' ? ' — nhập "Giao lần này" ở thẻ Hàng hoá rồi bấm Lập chuyến giao' : ''}.</div> : (
          /* // [2026-12-14 11:55 AM Võ Hoàng] PHASE-047 — S047-5: bảng chuyến giao → DataGrid (R-VF-2); nút chuyển trạng thái giữ nguyên (đóng góp) */
          <div style={{ marginTop: 4 }}>
            <DataGrid
              rows={shipments}
              rowKey={(x) => String(x.id)}
              footerLabel={false}
              columns={[
                { key: 'seq', header: '#', type: 'number', width: 40, noFilter: true },
                { key: 'status', header: 'Trạng thái', value: (x) => SHIP_STATUS[x.status].label, render: (x) => <span className={`badge badge-${SHIP_STATUS[x.status].tone}`}>{SHIP_STATUS[x.status].label}</span> },
                { key: 'lines', header: 'Hàng', value: (x) => x.lines.map((y) => `${y.sku} × ${vnd(y.qty)}`).join(', ') },
                { key: 'carrier', header: 'Hãng / mã vận đơn', value: (x) => `${x.carrier === SELF_CARRIER ? 'Tự giao' : x.carrier}${x.trackingNo ? ` · ${x.trackingNo}` : ''}` },
                { key: 'fee', header: 'Phí ship', type: 'money' },
                { key: 'cod', header: 'COD', type: 'money' },
                { key: 'saleDocNo', header: 'Phiếu bán', type: 'code', value: (x) => x.saleDocNo ?? '' },
                { key: 'log', header: 'Nhật ký', noFilter: true, value: (x) => x.log.map((g) => `${time(g.at)} ${g.byName || g.by}: ${g.from ? `${SHIP_STATUS[g.from].label} → ` : ''}${SHIP_STATUS[g.to].label}${g.docNo ? ` (${g.docNo})` : ''}${g.note ? ` — ${g.note}` : ''}`).join(' | '), render: (x) => <span className="muted">{x.log.map((g) => `${time(g.at)} ${g.byName || g.by}: ${g.from ? `${SHIP_STATUS[g.from].label} → ` : ''}${SHIP_STATUS[g.to].label}${g.docNo ? ` (${g.docNo})` : ''}${g.note ? ` — ${g.note}` : ''}`).join(' | ')}</span> },
                { key: 'act', header: '', noFilter: true, noSort: true, render: (x) => <span style={{ whiteSpace: 'nowrap' }}>{SHIP_NEXT[x.status].map(([to, label, hint]) => (
                  <button key={to} className="btn btn-xs" data-view-ok disabled={!shipSua || run.isPending} title={noShipSua || hint} onClick={() => shipTo(x.id, to, label)}>{label}</button>
                ))}</span> },
              ]}
            />
          </div>
        )}
      </>)}

      {tab === 'history' && cur && (
        history.isLoading ? <Loading /> : history.error ? <ErrorBox error={errorText(history.error)} /> : (
          /* // [2026-12-14 11:55 AM Võ Hoàng] PHASE-047 — S047-5: bảng lịch sử → DataGrid (R-VF-2) (đóng góp) */
          <DataGrid
            rows={history.data?.events ?? []}
            rowKey={(e) => String(e.id)}
            footerLabel={false}
            columns={[
              { key: 'at', header: 'Lúc', value: (e) => e.at, render: (e) => time(e.at) },
              { key: 'actor', header: 'Người', value: (e) => e.actorName || e.actor },
              { key: 'action', header: 'Việc', value: (e) => ACTION[e.action] ?? e.action },
              { key: 'changes', header: 'Thay đổi (cũ → mới)', value: (e) => e.changes.map((c) => `${c.field}: ${fmt(c.from)} → ${fmt(c.to)}`).join('; ') },
              { key: 'note', header: 'Ghi chú', value: (e) => e.note ?? '' },
            ]}
          />
        )
      )}
          {hoi && <HoiGhiChu {...hoi} onClose={() => setHoi(null)} />}
          {lapCk && cur && <LapChuyenKhoDialog order={cur} live={live.data ?? {}} onClose={() => setLapCk(false)}
            onDone={(o, text) => { done(o, text); qc.invalidateQueries({ queryKey: ['phieu-ban', 'order-transfers'] }); }} />}
    </DocSheet>
  );
}

// [2026-11-24 Võ Hoàng] NGHIEM-THU — thử thật BH20 24/11: hộp thoại nhỏ hỏi ghi chú / lý do (và mã vận đơn khi Đi giao) — thay window.prompt (đóng góp)
function HoiGhiChu({ title, noteLabel, required, tracking, ok, onClose }: { title: string; noteLabel: string; required: boolean; tracking: boolean; ok: (note: string, tracking: string) => void; onClose: () => void }) {
  const { t } = useT();
  const [note, setNote] = useState('');
  const [ma, setMa] = useState('');
  const thieu = required && !note.trim();
  const xong = () => { if (thieu) return; ok(note.trim(), ma.trim()); onClose(); };
  return (
    <Modal title={title} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={thieu} title={thieu ? 'Nhập lý do trước' : ''} onClick={xong}>{t('ui.confirm')}</button><button className="btn" onClick={onClose}>{t('ketoan:action.dismiss')}</button></>}>
      <Field label={noteLabel} full><input className="input" autoFocus value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') xong(); }} /></Field>
      {tracking && <Field label="Mã vận đơn (để trống = giữ như chuyến)" full><input className="input" value={ma} onChange={(e) => setMa(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') xong(); }} /></Field>}
    </Modal>
  );
}
