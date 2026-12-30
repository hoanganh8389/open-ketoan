/**
 * Kênh bán hàng (phiếu NT-BH-031, như màn CH18 của phần mềm cũ). Thẻ "Danh mục kênh": mã, tên, loại online / offline, thứ tự, đang dùng —
 * Thêm (pos:sales-channel-create), Sửa / Dùng lại (pos:sales-channel-update), Ngừng dùng (pos:sales-channel-delete; kênh đã dùng không xoá — ECP-13). Máy bán thấy
 * danh sách mới sau khi khởi động lại. Thẻ "Bán hàng theo kênh" (pos:report): kênh × cửa hàng × khoảng ngày — số đơn, doanh thu, khuyến mại,
 * trả hàng, thực thu; tổng online / offline; gồm đơn máy bán và phiếu bán BH10; Excel. Xem danh mục bằng catalog:read.
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: màn Kênh bán hàng + báo cáo bán theo kênh (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState } from 'react';
import { useT, DataGrid, ErrorBox, Field, KpiCards, Loading, Modal, PageHeader, TheDanhSach, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useMutation, useNutBang, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { M, ky } from '../lib';

type Kind = 'online' | 'offline';
type Channel = { code: string; name: string; kind: Kind; sortOrder: number; active: boolean; used: boolean; seeded: boolean; updatedAt: string; updatedByName: string };
type ReportRow = {
  channelCode: string; channelName: string; kind: Kind | ''; active: boolean; branchCode: string;
  orders: number; posOrders: number; phieuBanDocs: number; revenue: number; discount: number; returns: number; net: number;
};
type Sums = { orders: number; revenue: number; discount: number; returns: number; net: number };

const KIND: Record<Kind, string> = { online: 'Online', offline: 'Offline' };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const cols: GridColumn<Channel>[] = [
  { key: 'sortOrder', header: 'Thứ tự', type: 'number', width: 70 },
  { key: 'code', header: 'Mã kênh', type: 'code', width: 150 },
  { key: 'name', header: 'Tên kênh', width: 200 },
  { key: 'kind', header: 'Loại', width: 90, value: (r) => KIND[r.kind] },
  { key: 'active', header: 'Trạng thái', width: 110, value: (r) => (r.active ? 'Đang dùng' : 'Ngừng dùng'),
    render: (r) => <span className={`badge badge-${r.active ? 'ok' : 'gray'}`}>{r.active ? 'Đang dùng' : 'Ngừng dùng'}</span> },
  { key: 'used', header: 'Đã có đơn', width: 90, value: (r) => (r.used ? 'Có' : '') },
  { key: 'updatedByName', header: 'Người sửa', width: 160 },
// [2026-12-07 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4: Lúc sửa kiểu datetime; kỳ trong tiêu đề Excel dd/mm/yyyy (đóng góp)
  { key: 'updatedAt', header: 'Lúc sửa', type: 'datetime', width: 130 },
];

const reportCols: GridColumn<ReportRow>[] = [
  { key: 'channelName', header: 'Kênh', width: 170, render: (r) => (r.active ? r.channelName : `${r.channelName} (ngừng)`) },
  { key: 'kind', header: 'Loại', width: 80, value: (r) => (r.kind ? KIND[r.kind] : '') },
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 100 },
  { key: 'orders', header: 'Số đơn', type: 'number', sum: true, width: 80 },
  { key: 'posOrders', header: 'Đơn máy bán', type: 'number', sum: true, width: 100, hidden: true },
  { key: 'phieuBanDocs', header: 'Phiếu BH10', type: 'number', sum: true, width: 90, hidden: true },
  { key: 'revenue', header: 'Doanh thu', type: 'money', sum: true, width: 130 },
  { key: 'discount', header: 'Khuyến mại', type: 'money', sum: true, width: 120 },
  { key: 'returns', header: 'Trả hàng', type: 'money', sum: true, width: 120 },
  { key: 'net', header: 'Thực thu', type: 'money', sum: true, width: 130 },
];

type Tab = 'danh-muc' | 'bao-cao';
const THE_DS: readonly (readonly [Tab, string])[] = [['danh-muc', 'Danh mục kênh'], ['bao-cao', 'Bán hàng theo kênh']];

export function KenhBanPage() {
  const can = useCan();
  const [tab, setTab] = useState<Tab>('danh-muc');
  const report = can('pos:report');
  return (
    <div>
      <PageHeader helpKey="pos-kenh-ban" title="Kênh bán hàng" subtitle="Danh mục kênh (nguồn bán) máy bán và phiếu bán BH10 chọn; báo cáo bán theo kênh. Kênh là thông tin nội bộ, không lên sổ." />
      {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — thẻ trong khung danh sách (đóng góp) */}
      <div className="card">
        <TheDanhSach ds={report ? THE_DS : THE_DS.slice(0, 1)} chon={tab === 'bao-cao' && report ? 'bao-cao' : 'danh-muc'} onChon={setTab} />
        {tab === 'bao-cao' && report ? <ChannelReport /> : <ChannelList />}
      </div>
    </div>
  );
}

function ChannelList() {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['pos-kenh-ban'], queryFn: () => api.get<{ defaultCode: string; items: Channel[] }>(`${M}/channels`) });
  const [form, setForm] = useState<{ edit: Channel | null } | null>(null);
  const [msg, setMsg] = useState('');
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g): cột ô tích + thanh "Đã chọn N" — Sửa (một kênh), Ngừng dùng / Dùng lại (nhiều kênh, gọi lần lượt); bấm đúp = Sửa (đóng góp)
  const rows = q.data?.items ?? [];
  const ch = useChonDong(rows, (r) => r.code);
  const refresh = (m: string) => { setMsg(m); ch.boChon(); void qc.invalidateQueries({ queryKey: ['pos-kenh-ban'] }); };
  const toggle = useMutation({
    mutationFn: async (ds: Channel[]) => { for (const c of ds) await api.post(`${M}/channels/${encodeURIComponent(c.code)}/${c.active ? 'stop' : 'resume'}`, {}); return ds; },
    onSuccess: (ds) => {
      const c = ds.length === 1 ? ds[0]! : null;
      const dung = ds[0]?.active;
      refresh(c ? (c.active ? `Đã ngừng dùng kênh ${c.name} — máy bán không chọn được sau khi khởi động lại; đơn cũ vẫn giữ kênh.` : `Đã dùng lại kênh ${c.name}.`)
        : dung ? `Đã ngừng dùng ${ds.length} kênh — máy bán không chọn được sau khi khởi động lại; đơn cũ vẫn giữ kênh.` : `Đã dùng lại ${ds.length} kênh.`);
    },
    onError: () => void qc.invalidateQueries({ queryKey: ['pos-kenh-ban'] }),
  });
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const dangDung = ch.daChon.filter((c) => c.active);
  const daNgung = ch.daChon.filter((c) => !c.active);
  const sua = (c: Channel) => { if (can('pos:sales-channel-update')) setForm({ edit: c }); };
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Thêm · Sửa · Ngừng / Dùng lại trên thanh (đóng góp)
  const nb = useNutBang();
  const themKenh = { key: 'kenh', label: 'Thêm kênh bán hàng', onClick: () => setForm({ edit: null }) };
  return (
    <div>
      <ThanhDanhSach huongDan="pos-kenh-ban" lamMoi={() => void q.refetch()} bang={nb}
        {...(can('pos:sales-channel-create') ? { them: { chinh: themKenh, luaChon: [] } } : {})}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: (
          <>
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!khoa('pos:sales-channel-update')} title={khoa('pos:sales-channel-update') ?? (mot ? 'Sửa kênh đã chọn (hoặc bấm đúp dòng)' : 'Chọn một kênh để sửa')} onClick={() => mot && setForm({ edit: mot })}>{t('modal.edit')}</button>
            <button type="button" className="btn btn-sm" disabled={(!dangDung.length || toggle.isPending) || !!khoa('pos:sales-channel-delete')}
              title={khoa('pos:sales-channel-delete') ?? "Không xoá kênh: kênh đã dùng chỉ ngừng dùng. Máy bán lấy danh sách kênh đang dùng khi khởi động."} onClick={() => toggle.mutate(dangDung)}>Ngừng dùng{dangDung.length ? ` (${dangDung.length})` : ''}</button>
            <button title={khoa('pos:sales-channel-update')} type="button" className="btn btn-sm" disabled={(!daNgung.length || toggle.isPending) || !!khoa('pos:sales-channel-update')} onClick={() => toggle.mutate(daNgung)}>Dùng lại{daNgung.length ? ` (${daNgung.length})` : ''}</button>
          </>
        ) }} />
      {msg && <div className="alert alert-ok" style={{ margin: '0 12px 6px' }}>{msg}</div>}
      {toggle.error && <ErrorBox error={errorText(toggle.error)} />}
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(r) => r.code} storageKey="pos.kenh-ban" onRowDoubleClick={sua}
          emptyText="Chưa có kênh" exportName="kenh-ban-hang" exportTitle="Kênh bán hàng" />
      )}
      {form && <ChannelForm edit={form.edit} onClose={() => setForm(null)} onDone={(m) => { setForm(null); refresh(m); }} />}
    </div>
  );
}

function ChannelForm({ edit, onClose, onDone }: { edit: Channel | null; onClose: () => void; onDone: (m: string) => void }) {
  const { t } = useT();
  const api = useApi();
  const [f, setF] = useState({ code: edit?.code ?? '', name: edit?.name ?? '', kind: (edit?.kind ?? 'online') as Kind, sortOrder: edit ? String(edit.sortOrder) : '' });
  const save = useMutation({
    mutationFn: () => {
      const body = { name: f.name.trim(), kind: f.kind, ...(f.sortOrder.trim() ? { sortOrder: Number(f.sortOrder) } : {}) };
      return edit ? api.put(`${M}/channels/${encodeURIComponent(edit.code)}`, body) : api.post(`${M}/channels`, { ...body, code: f.code.trim().toUpperCase() });
    },
    onSuccess: () => onDone(edit ? `Đã sửa kênh ${f.name}.` : `Đã thêm kênh ${f.name} — máy bán thấy sau khi khởi động lại.`),
  });
  return (
    <Modal title={edit ? `Sửa kênh ${edit.code}` : 'Thêm kênh bán hàng'} onClose={onClose} footer={<div className="row" style={{ gap: 8 }}>
      <button type="button" className="btn btn-primary" disabled={save.isPending || !f.name.trim() || (!edit && !f.code.trim())} onClick={() => save.mutate()}>{t('common.save')}</button>
      <button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button></div>}>
      <Field label="Mã kênh (*)" hint="Chữ in hoa không dấu, số, gạch dưới — vd TMDT_TIKTOK. Không đổi sau khi tạo.">
        <input className="input" value={f.code} disabled={Boolean(edit)} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
      </Field>
      <Field label="Tên kênh (*)"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label={t('ketoan:field.type')}>
        <select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Kind })}>
          <option value="online">Online</option><option value="offline">Offline</option>
        </select>
      </Field>
      <Field label={t('ketoan:field.sort_order')} hint="Nhỏ hiện trước trên máy bán; trống = cuối danh sách"><input className="input" type="number" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: e.target.value })} /></Field>
      {save.error && <div style={{ gridColumn: '1 / -1' }}><ErrorBox error={errorText(save.error)} /></div>}
    </Modal>
  );
}

/** Lọc nhóm / loại khách của báo cáo theo kênh (ngăn Bộ lọc) — mặc định không lọc. */
const LOC_KHACH = { groups: '', member: '', ctype: '', newOld: '', tiers: '' };

function ChannelReport() {
  const { t } = useT();
  const api = useApi();
  const d = today();
  // [2026-11-29 11:59 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: lọc nhóm / loại khách (NK4) — nhóm DM08, thành viên / vãng lai, cá nhân / DN, mới / cũ, hạng lúc mua (đóng góp)
  const [f, setF] = useState({ from: `${d.slice(0, 8)}01`, to: d, branchCodes: '', groups: '', member: '', ctype: '', newOld: '', tiers: '' });
  const q = useQuery({
    queryKey: ['pos-kenh-ban', 'bao-cao', f],
    queryFn: () => api.getPage<ReportRow[]>(`${M}/reports/channels`, Object.fromEntries(Object.entries(f).filter(([, v]) => v))) as Promise<{ data: ReportRow[]; meta?: { byKind?: Record<'online' | 'offline' | 'all', Sums>; phieuBan?: string; customerFilter?: boolean } }>,
  });
  const k = q.data?.meta?.byKind;
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Kỳ / Cửa hàng trên thanh (lọc ngay), lọc khách ở ngăn Bộ lọc thay nút Xem (đóng góp)
  const nb = useNutBang();
  const bl = useBoLoc({ groups: f.groups, member: f.member, ctype: f.ctype, newOld: f.newOld, tiers: f.tiers }, (v) => setF((o) => ({ ...o, ...v })), LOC_KHACH);
  const draft = bl.nhap;
  return (
    <div>
      <ThanhDanhSach huongDan="pos-kenh-ban" lamMoi={() => void q.refetch()} bang={nb}
        ky={{ from: f.from, to: f.to, onChange: (from, to) => setF((o) => ({ ...o, from, to })) }}
        chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => setF((o) => ({ ...o, branchCodes })) }}
        boLoc={bl.boLoc(<>
          <Field label="Nhóm khách (mã DM08)" hint="Cách nhau dấu phẩy; - = chưa phân nhóm">
            <input className="input" value={draft.groups} placeholder="KLE,KBUON" onChange={(e) => bl.dat('groups', e.target.value)} />
          </Field>
          <Field label="Thành viên / Vãng lai">
            <select className="input" value={draft.member} onChange={(e) => bl.dat('member', e.target.value)}>
              <option value="">{t('ketoan:choice.all')}</option><option value="member">Thành viên (có chọn khách)</option><option value="guest">Vãng lai (không chọn khách)</option>
            </select>
          </Field>
          <Field label="Cá nhân / DN">
            <select className="input" value={draft.ctype} onChange={(e) => bl.dat('ctype', e.target.value)}>
              <option value="">{t('ketoan:choice.all')}</option><option value="personal">Cá nhân</option><option value="business">Doanh nghiệp</option>
            </select>
          </Field>
          <Field label="Khách mới / cũ">
            <select className="input" value={draft.newOld} onChange={(e) => bl.dat('newOld', e.target.value)}>
              <option value="">{t('ketoan:choice.all')}</option><option value="new">Mới (mua lần đầu trong kỳ)</option><option value="old">Cũ</option>
            </select>
          </Field>
          <Field label="Hạng lúc mua" hint="Tên hạng, cách nhau dấu phẩy"><input className="input" value={draft.tiers} placeholder="Vàng" onChange={(e) => bl.dat('tiers', e.target.value)} /></Field>
        </>)} />
      {k && (
        <KpiCards items={[
          { key: 'all', label: 'Thực thu (tất cả)', value: k.all.net, tone: 'ok' },
          { key: 'on', label: `Online · ${k.online.orders} đơn`, value: k.online.net, tone: 'info' },
          { key: 'off', label: `Offline · ${k.offline.orders} đơn`, value: k.offline.net },
          { key: 'ret', label: 'Trả hàng', value: k.all.returns, tone: 'warn' },
        ]} />
      )}
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={q.data?.data ?? []} columns={reportCols} rowKey={(r) => `${r.channelCode}|${r.branchCode}`} storageKey="pos.kenh-ban.bao-cao"
          emptyText="Không có đơn / phiếu trong kỳ" exportName="ban-hang-theo-kenh" exportTitle={`Bán hàng theo kênh ${ky(f.from, f.to)}`} />
      )}
      <p className="muted">
        Doanh thu = tiền khách phải trả sau khuyến mại (gồm thuế) của đơn máy bán đã hoàn tất và phiếu bán BH10 đã duyệt; Khuyến mại = tiền giảm theo
        chương trình + voucher (tham khảo, đã trừ trong doanh thu); Trả hàng tính theo ngày trả, kênh của đơn / phiếu gốc; Thực thu = Doanh thu − Trả hàng.
        Đơn / phiếu không mang kênh tính vào kênh mặc định (Gần shop).
        {q.data?.meta?.customerFilter && ' Đang lọc theo nhóm / loại khách: chỉ cộng các đơn / phiếu của khách thoả điều kiện (khách Mới = mua lần đầu trên toàn hệ thống trong kỳ; hạng lúc mua theo đơn).'}
        {q.data?.meta?.phieuBan === 'unavailable' && <b> Chưa gồm phiếu BH10 (module Phiếu bán nhập tay chưa bật hoặc bạn chưa có quyền xem phiếu bán).</b>}
      </p>
    </div>
  );
}
