/**
 * BH23 Báo cáo khách hàng (phiếu NT-BH-034 §2 B): mỗi khách × kỳ × cửa hàng — số đơn, tiền hàng, giảm giá, thực trả, trả hàng, voucher, điểm
 * tích / đổi, quà (số lượng, giá trị theo giá bán), cửa hàng đã mua. Bấm khách → từng lần mua (mặt hàng, đơn giá, SL, khuyến mại, voucher,
 * điểm, quà). Gồm đơn máy bán và phiếu bán BH10; lọc nhiều cửa hàng, kênh; xuất Excel. Quyền xem pos:report.
 */
// [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: màn Báo cáo khách hàng (đóng góp)
// [2026-11-29 11:57 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: thẻ Theo khách thêm quà 3 loại, mới / cũ, đơn TB, lần đầu / gần nhất, số ngày chưa mua, điểm cuối kỳ,
//   hạng, voucher 4 cột, tên cửa hàng, cửa hàng / kênh mua nhiều nhất, gộp cửa hàng; thẻ mới Khách × mặt hàng; lọc nhóm / loại khách; nối Quyết toán quà (đóng góp)
import { useState, type ReactNode } from 'react';
import { DataGrid, ErrorBox, KpiCards, Loading, PageHeader, TheDanhSach, ThanhDanhSach, errorText, useApi, useCan, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
// [2026-12-07 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4: kỳ trong tiêu đề Excel dd/mm/yyyy (đóng góp)
import { GoiY, M, ky, kyThang, useLocThanh, useRange } from '../lib';
import { TungLanMua } from './lich-su-mua';

type Row = {
  customerCode: string; customerName: string; phone: string; branchCode: string; period: string; orders: number; posOrders: number; phieuBanDocs: number;
  goods: number; discount: number; net: number; returns: number; netAfterReturns: number; voucherCount: number; voucherAmount: number;
  pointsEarned: number; pointsRedeemed: number; giftQty: number; giftValue: number; shops: string;
  giftPromoQty: number; giftPromoValue: number; giftPointsQty: number; giftPointsValue: number; giftZeroQty: number; giftZeroValue: number;
  customerKind: 'member' | 'guest'; groupCode: string; customerType: '' | 'personal' | 'business'; newOld: '' | 'Mới' | 'Cũ';
  firstPurchase: string | null; lastPurchase: string | null; daysSinceLast: number | null; avgOrder: number; tierEnd: string; pointsEnd: number | null;
  vouchersIssued: number; vouchersIssuedValue: number; vouchersActive: number; vouchersActiveValue: number; vouchersExpired: number; vouchersExpiredValue: number;
  voucherNextExpiry: string | null; shopNames: string; topShop: string; topChannel: string;
};
type ItemRow = {
  customerCode: string; customerName: string; phone: string; sku: string; name: string; unit: string; qty: number; goods: number; discount: number; amount: number;
  avgPrice: number; minPrice: number; maxPrice: number; times: number; lastDate: string; shops: string;
};
type Meta = { totals?: Record<string, number>; phieuBan?: string; voucher?: string; loyalty?: string; firstLast?: string; points?: string; vouchers?: string; tiers?: string[]; asOf?: string };

/** Chú thích rê chuột của cột (title của DataGrid Core; tên cột vẫn là chữ để xuất Excel đúng tên). */
const tip = <T,>(c: GridColumn<T>, title: string) => ({ ...c, title }) as GridColumn<T>;
const KIND = { member: 'Thành viên', guest: 'Vãng lai' } as const;
const CTYPE = { personal: 'Cá nhân', business: 'Doanh nghiệp' } as const;
const daysTone = (n: number | null) => (n === null ? undefined : n > 90 ? '#b91c1c' : n > 30 ? '#b45309' : undefined);

const cols: GridColumn<Row>[] = [
  { key: 'customerCode', header: 'Mã khách', type: 'code', width: 110 }, { key: 'customerName', header: 'Tên khách', width: 180 },
  { key: 'phone', header: 'SĐT', width: 100 },
  tip({ key: 'customerKind', header: 'Thành viên / Vãng lai', width: 100, value: (r) => KIND[r.customerKind] }, 'Thành viên = đơn có chọn khách; Vãng lai = đơn không chọn khách (gộp dòng Khách lẻ)'),
  tip({ key: 'groupCode', header: 'Nhóm khách', type: 'code', width: 90 }, 'Nhóm đối tượng (DM08) của hồ sơ khách; trống = chưa phân nhóm'),
  tip({ key: 'customerType', header: 'Cá nhân / DN', width: 100, hidden: true, value: (r) => (r.customerType ? CTYPE[r.customerType] : '') }, 'Theo ô Loại khách của hồ sơ; ô trống thì có MST = Doanh nghiệp'),
  tip({ key: 'tierEnd', header: 'Hạng (cuối kỳ)', width: 100 }, 'Hạng thành viên tới cuối kỳ (theo tổng điểm đã tích, bảng hạng chính sách tích điểm mới nhất)'),
  tip({ key: 'newOld', header: 'Mới / Cũ', width: 70 }, 'Mới = lần mua đầu tiên của khách trên toàn hệ thống (mọi cửa hàng, kênh) rơi vào kỳ của dòng'),
  tip({ key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 80 }, 'Cửa hàng của dòng; trống khi chọn "Gộp mọi cửa hàng"'),
  { key: 'period', header: 'Kỳ', width: 150 },
  { key: 'orders', header: 'Số đơn', type: 'number', sum: true, width: 70 },
  tip({ key: 'goods', header: 'Tiền hàng', type: 'money', sum: true, width: 110 }, 'Đơn giá × SL của dòng hàng (không gồm quà), gồm thuế'),
  tip({ key: 'discount', header: 'Giảm giá', type: 'money', sum: true, width: 100 }, 'Tiền hàng − thành tiền dòng hàng: khuyến mại, voucher TGS, giảm khác'),
  tip({ key: 'net', header: 'Thực trả', type: 'money', sum: true, width: 110 }, 'Tiền khách phải trả (gồm thuế)'),
  tip({ key: 'avgOrder', header: 'Đơn trung bình', type: 'money', width: 100 }, 'Thực trả ÷ số đơn của dòng'),
  tip({ key: 'returns', header: 'Trả hàng', type: 'money', sum: true, width: 100 }, 'Tiền trả lại khách theo ngày trả'),
  tip({ key: 'netAfterReturns', header: 'Thực thu', type: 'money', sum: true, width: 110 }, 'Thực trả − Trả hàng'),
  tip({ key: 'giftPromoQty', header: 'Quà KM (SL)', type: 'qty', sum: true, width: 80 }, 'Quà theo chương trình khuyến mại (dòng quà có chương trình)'),
  tip({ key: 'giftPromoValue', header: 'Quà KM (giá bán)', type: 'money', sum: true, width: 110 }, 'Giá bán hiện hành của cửa hàng × SL quà KM. Giá vốn quà: BH25 Quyết toán quà'),
  tip({ key: 'giftPointsQty', header: 'Quà đổi điểm (SL)', type: 'qty', sum: true, width: 90 }, 'Quà khách đổi bằng điểm thành viên'),
  tip({ key: 'giftPointsValue', header: 'Quà đổi điểm (giá bán)', type: 'money', sum: true, width: 120 }, 'Giá bán hiện hành × SL quà đổi điểm'),
  tip({ key: 'giftZeroQty', header: 'Hàng 0đ khác (SL)', type: 'qty', sum: true, width: 90 }, 'Dòng 0đ không có chương trình: hàng bill Z, hàng nội bộ'),
  tip({ key: 'giftZeroValue', header: 'Hàng 0đ khác (giá bán)', type: 'money', sum: true, width: 120 }, 'Giá bán hiện hành × SL hàng 0đ khác'),
  tip({ key: 'giftQty', header: 'Quà (SL)', type: 'qty', sum: true, width: 70, hidden: true }, 'Tổng ba loại quà'),
  tip({ key: 'giftValue', header: 'Giá trị quà (giá bán)', type: 'money', sum: true, width: 120, hidden: true }, 'Tổng giá trị ba loại quà theo giá bán'),
  tip({ key: 'pointsEarned', header: 'Điểm tích', type: 'qty', sum: true, width: 80 }, 'Điểm tích của đơn máy bán trong kỳ (sổ điểm)'),
  tip({ key: 'pointsRedeemed', header: 'Điểm đổi', type: 'qty', sum: true, width: 80 }, 'Điểm đổi quà / voucher ở đơn máy bán trong kỳ'),
  tip({ key: 'pointsEnd', header: 'Số dư điểm cuối kỳ', type: 'qty', width: 100 }, 'Số dư sổ điểm tới hết ngày cuối kỳ (mọi cửa hàng)'),
  tip({ key: 'vouchersIssued', header: 'Voucher được phát', type: 'number', width: 90 }, 'Số mã phát cho khách trong kỳ (module Voucher theo mã khách / SĐT + voucher đổi điểm)'),
  tip({ key: 'vouchersIssuedValue', header: 'Mệnh giá được phát', type: 'money', width: 110 }, 'Mệnh giá các mã được phát; mã giảm % lấy trần giảm'),
  tip({ key: 'voucherCount', header: 'Voucher đã dùng', type: 'number', sum: true, width: 80 }, 'Số mã đã dùng ở các lần mua của dòng (gồm voucher đổi điểm)'),
  tip({ key: 'voucherAmount', header: 'Tiền voucher đã dùng', type: 'money', sum: true, width: 110 }, 'Tiền thực trừ của các mã đã dùng'),
  tip({ key: 'vouchersActive', header: 'Voucher còn hạn', type: 'number', width: 80 }, 'Mã chưa dùng, còn hạn tới cuối kỳ (kỳ chưa hết: tới hôm nay)'),
  tip({ key: 'vouchersActiveValue', header: 'Mệnh giá còn hạn', type: 'money', width: 110 }, 'Mệnh giá các mã còn hạn chưa dùng'),
  tip({ key: 'vouchersExpired', header: 'Hết hạn chưa dùng', type: 'number', width: 90 }, 'Mã có hạn rơi vào kỳ mà khách chưa dùng'),
  tip({ key: 'vouchersExpiredValue', header: 'Mệnh giá hết hạn', type: 'money', width: 110 }, 'Mệnh giá các mã hết hạn chưa dùng'),
  tip({ key: 'voucherNextExpiry', header: 'Hạn voucher gần nhất', type: 'date', width: 100, hidden: true }, 'Hạn gần nhất trong các mã còn hạn'),
  tip({ key: 'firstPurchase', header: 'Mua lần đầu', type: 'date', width: 95 }, 'Ngày mua đầu tiên trên toàn hệ thống (đơn máy bán + phiếu BH10)'),
  tip({ key: 'lastPurchase', header: 'Mua gần nhất', type: 'date', width: 95 }, 'Ngày mua gần nhất tới hết kỳ, toàn hệ thống'),
  tip({ key: 'daysSinceLast', header: 'Số ngày chưa mua', type: 'number', width: 90,
    render: (r) => (r.daysSinceLast === null ? null : <span style={{ color: daysTone(r.daysSinceLast), fontWeight: (r.daysSinceLast ?? 0) > 30 ? 600 : undefined }}>{r.daysSinceLast}</span>) },
  'Từ lần mua gần nhất tới cuối kỳ (kỳ chưa hết: tới hôm nay). Cam > 30 ngày, đỏ > 90 ngày'),
  tip({ key: 'shopNames', header: 'Cửa hàng đã mua', width: 200 }, 'Các cửa hàng khách đã mua trong kỳ (theo bộ lọc)'),
  tip({ key: 'topShop', header: 'Mua nhiều nhất ở', width: 160 }, 'Cửa hàng có nhiều đơn nhất trong kỳ; bằng nhau thì thực trả lớn hơn'),
  tip({ key: 'topChannel', header: 'Kênh mua nhiều nhất', width: 140 }, 'Kênh có nhiều đơn nhất trong kỳ; bằng nhau thì thực trả lớn hơn'),
];

const itemCols: GridColumn<ItemRow>[] = [
  { key: 'customerCode', header: 'Mã khách', type: 'code', width: 110 }, { key: 'customerName', header: 'Tên khách', width: 170 }, { key: 'phone', header: 'SĐT', width: 100 },
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 100 }, { key: 'name', header: 'Tên hàng', width: 200 }, { key: 'unit', header: 'ĐVT', width: 60 },
  { key: 'qty', header: 'SL', type: 'qty', sum: true, width: 70 },
  tip({ key: 'goods', header: 'Tiền hàng', type: 'money', sum: true, width: 110 }, 'Đơn giá × SL, gồm thuế'),
  { key: 'discount', header: 'Giảm', type: 'money', sum: true, width: 100 },
  tip({ key: 'amount', header: 'Thành tiền', type: 'money', sum: true, width: 110 }, 'Tiền khách trả cho mặt hàng (sau giảm, gồm thuế)'),
  tip({ key: 'avgPrice', header: 'Đơn giá bình quân', type: 'money', width: 110 }, 'Thành tiền ÷ SL'),
  tip({ key: 'minPrice', header: 'Đơn giá thấp nhất', type: 'money', width: 110 }, 'Thấp nhất trong các lần mua (thành tiền dòng ÷ SL dòng)'),
  tip({ key: 'maxPrice', header: 'Đơn giá cao nhất', type: 'money', width: 110 }, 'Cao nhất trong các lần mua'),
  tip({ key: 'times', header: 'Số lần mua', type: 'number', width: 80 }, 'Số đơn / phiếu có mặt hàng này'),
  { key: 'lastDate', header: 'Mua gần nhất', type: 'date', width: 95 }, { key: 'shops', header: 'Cửa hàng', width: 120 },
];

function Detail({ row, range }: { row: Row; range: { from: string; to: string; branchCodes: string; channels: string } }) {
  return (
    <div className="card" style={{ marginTop: 8, padding: 8 }}>
      <b>Từng lần mua · {row.customerName || 'Khách lẻ'} {row.customerCode ? `(${row.customerCode})` : ''}</b>
      <TungLanMua customerCode={row.customerCode} customerName={row.customerName} range={range} storageKey="pos.khach-hang.chi-tiet" />
    </div>
  );
}

type Group = { code: string; name: string };
const EXTRA = { channels: '', groupBy: 'range', byBranch: '1', groups: '', member: '', ctype: '', newOld: '', tiers: '', q: '', minDaysSince: '', voucherExpiringDays: '', skus: '', itemGroups: '', itemQ: '' };
const CUST_KEYS = ['groups', 'member', 'ctype', 'newOld', 'tiers', 'q'] as const;
const pick = (a: Record<string, string | undefined>, keys: readonly string[]): Record<string, string> => Object.fromEntries(keys.map((k) => [k, a[k] ?? '']).filter(([, v]) => v));

function Sel({ label, value, onChange, options, title }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; title?: string }) {
  return (
    <label className="rp-field" title={title}>
      <span>{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </label>
  );
}
function Inp({ label, value, onChange, placeholder, title, list, type }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; title?: string; list?: string; type?: string }) {
  return (
    <label className="rp-field" title={title}>
      <span>{label}</span>
      <input className="input" value={value} placeholder={placeholder} list={list} type={type} min={type === 'number' ? 0 : undefined} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

const THE_DS = [['khach', 'Theo khách'], ['mat-hang', 'Khách × mặt hàng']] as const;

export function KhachHangPage() {
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: kỳ mặc định tháng hiện tại (trước: hôm nay) (đóng góp)
  const r = useRange({ ...kyThang(), ...EXTRA });
  const api = useApi();
  const can = useCan();
  const [tab, setTab] = useState<'khach' | 'mat-hang'>('khach');
  const [pickRow, setPickRow] = useState<Row | null>(null);
  const a = r.applied;
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Kỳ / Chi nhánh trên thanh, ô lọc khác ở ngăn Bộ lọc (bấm Lọc mới áp) (đóng góp)
  const tl = useLocThanh(r, EXTRA);
  const nb = useNutBang();
  const d = tl.bl.nhap;
  const set = (k: keyof typeof EXTRA) => (v: string) => tl.bl.dat(k, v);
  const base = { from: a.from, to: a.to, branchCodes: a.branches, channels: a.channels ?? '' };
  const query = { ...base, groupBy: a.groupBy ?? 'range', ...(a.byBranch === '0' ? { byBranch: '0' } : {}), ...pick(a, [...CUST_KEYS, 'minDaysSince', 'voucherExpiringDays']) };
  const itemQuery = { ...base, ...pick(a, [...CUST_KEYS, 'skus', 'itemGroups', 'itemQ']) };
  const q = useQuery({
    queryKey: ['pos-admin', 'customers', query],
    queryFn: () => api.getPage<Row[]>(`${M}/reports/customers`, Object.fromEntries(Object.entries(query).filter(([, v]) => v))) as Promise<{ data: Row[]; meta?: Meta }>,
    enabled: tab === 'khach',
  });
  const qi = useQuery({
    queryKey: ['pos-admin', 'customer-items', itemQuery],
    queryFn: () => api.getPage<ItemRow[]>(`${M}/reports/customer-items`, Object.fromEntries(Object.entries(itemQuery).filter(([, v]) => v))) as Promise<{ data: ItemRow[] }>,
    enabled: tab === 'mat-hang',
  });
  // Gợi ý mã nhóm khách (DM08) — cần quyền xem danh mục; không có thì gõ mã.
  const groupsQ = useQuery({ queryKey: ['partner-groups'], queryFn: () => api.get<Group[]>('/api/v1/partner-groups'), enabled: can('catalog:read'), staleTime: 60_000 });
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g): cột ô tích + thanh "Đã chọn N" ở thẻ Theo khách — Từng lần mua (một dòng); bấm đúp cũng mở (đóng góp)
  const rows = q.data?.data ?? [];
  const ch = useChonDong(rows, (x) => `${x.customerCode}|${x.branchCode}|${x.period}`);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const t = q.data?.meta?.totals;
  const meta = q.data?.meta;
  const filters: ReactNode = (
    <>
      <Inp label="Kênh (mã, cách nhau dấu phẩy)" value={d.channels ?? ''} placeholder="ZALO,GAN_SHOP" onChange={set('channels')} />
      {tab === 'khach' && (
        <>
          <Sel label="Kỳ" value={d.groupBy ?? 'range'} onChange={set('groupBy')} options={[['range', 'Cả khoảng ngày'], ['month', 'Theo tháng']]} />
          <Sel label="Cửa hàng trên dòng" value={d.byBranch ?? '1'} onChange={set('byBranch')} options={[['1', 'Tách theo cửa hàng'], ['0', 'Gộp mọi cửa hàng']]}
            title="Gộp mọi cửa hàng: một dòng mỗi khách × kỳ" />
        </>
      )}
      <Inp label="Nhóm khách (mã DM08)" value={d.groups ?? ''} placeholder="KLE,KBUON; - = chưa phân nhóm" onChange={set('groups')} list="pos-khach-nhom"
        title="Mã nhóm đối tượng, cách nhau dấu phẩy; dấu - là khách chưa phân nhóm" />
      <datalist id="pos-khach-nhom">{(groupsQ.data ?? []).map((g) => <option key={g.code} value={g.code}>{g.name}</option>)}</datalist>
      <Sel label="Thành viên / Vãng lai" value={d.member ?? ''} onChange={set('member')} options={[['', 'Tất cả'], ['member', 'Thành viên (có chọn khách)'], ['guest', 'Vãng lai (không chọn khách)']]} />
      <Sel label="Cá nhân / Doanh nghiệp" value={d.ctype ?? ''} onChange={set('ctype')} options={[['', 'Tất cả'], ['personal', 'Cá nhân'], ['business', 'Doanh nghiệp']]} />
      <Sel label="Khách mới / cũ" value={d.newOld ?? ''} onChange={set('newOld')} options={[['', 'Tất cả'], ['new', 'Mới (mua lần đầu trong kỳ)'], ['old', 'Cũ']]} />
      <Inp label="Hạng lúc mua" value={d.tiers ?? ''} placeholder="Vàng,Bạc" onChange={set('tiers')} list="pos-khach-hang-tier"
        title="Tên hạng, cách nhau dấu phẩy. Đơn máy bán theo hạng ghi trên đơn; phiếu BH10 theo hạng hiện tại" />
      <datalist id="pos-khach-hang-tier">{(meta?.tiers ?? []).map((x) => <option key={x} value={x} />)}</datalist>
      <Inp label="Tìm khách" value={d.q ?? ''} placeholder="Tên / SĐT / mã" onChange={set('q')} />
      {tab === 'khach' ? (
        <>
          <Inp label="Số ngày chưa mua ≥" value={d.minDaysSince ?? ''} type="number" onChange={set('minDaysSince')} title="Lọc khách lâu chưa quay lại (tính tới cuối kỳ)" />
          <Inp label="Còn voucher hết hạn trong (ngày)" value={d.voucherExpiringDays ?? ''} type="number" onChange={set('voucherExpiringDays')}
            title="Lọc khách đang giữ voucher còn hạn mà hết hạn trong N ngày tới (tính từ cuối kỳ)" />
        </>
      ) : (
        <>
          <Inp label="Mã hàng (cách nhau dấu phẩy)" value={d.skus ?? ''} onChange={set('skus')} />
          <Inp label="Nhóm hàng (mã)" value={d.itemGroups ?? ''} onChange={set('itemGroups')} />
          <Inp label="Tìm hàng" value={d.itemQ ?? ''} placeholder="Tên / mã hàng" onChange={set('itemQ')} />
        </>
      )}
    </>
  );
  return (
    <div>
      <PageHeader helpKey="pos-bao-cao-khach" title="Báo cáo khách hàng" code="BH23" subtitle="Mỗi khách: đơn, tiền, quà (khuyến mại / đổi điểm / hàng 0đ), voucher (phát / dùng / còn / hết hạn), điểm, hạng, mới / cũ, nơi mua — gồm đơn máy bán và phiếu bán BH10. Bấm khách để xem từng lần mua." />
      <div className="card">
        <TheDanhSach ds={THE_DS} chon={tab} onChon={setTab} />
        <ThanhDanhSach huongDan="pos-bao-cao-khach" lamMoi={() => void (tab === 'khach' ? q.refetch() : qi.refetch())} bang={nb} ky={tl.ky} chiNhanh={tl.chiNhanh} boLoc={tl.bl.boLoc(filters)}
          {...(tab === 'khach' ? { chon: { so: ch.so, boChon: ch.boChon, thaoTac: (
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? 'Từng lần mua của khách đã chọn trong kỳ (hoặc bấm đúp dòng)' : 'Chọn một dòng'} onClick={() => mot && setPickRow(mot)}>Từng lần mua</button>
          ) } } : {})} />
        {tab === 'khach' ? (
          <>
            {t && (
              <KpiCards items={[
                { key: 'c', label: `Số khách (mới ${t.newCustomers ?? 0} · cũ ${t.oldCustomers ?? 0})`, value: t.customers ?? 0 }, { key: 'o', label: 'Số đơn', value: t.orders ?? 0 },
                { key: 'n', label: 'Thực trả', value: t.net ?? 0, tone: 'info' }, { key: 'r', label: 'Trả hàng', value: t.returns ?? 0, tone: 'warn' },
                { key: 'gk', label: `Quà KM (${t.giftPromoQty ?? 0})`, value: t.giftPromoValue ?? 0 }, { key: 'gd', label: `Quà đổi điểm (${t.giftPointsQty ?? 0})`, value: t.giftPointsValue ?? 0 },
                { key: 'gz', label: `Hàng 0đ khác (${t.giftZeroQty ?? 0})`, value: t.giftZeroValue ?? 0 },
                { key: 'va', label: `Voucher còn hạn (${t.vouchersActive ?? 0} mã)`, value: t.vouchersActiveValue ?? 0 },
              ]} />
            )}
            {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
              <>
                <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(x) => `${x.customerCode}|${x.branchCode}|${x.period}`} storageKey="pos.khach-hang"
                  onRowClick={setPickRow} onRowDoubleClick={setPickRow} rowClassName={(x) => (pickRow && x.customerCode === pickRow.customerCode ? 'selected' : '')} maxHeight="44vh"
                  emptyText="Không có khách mua trong kỳ" exportName="bao-cao-khach-hang" exportTitle={`Báo cáo khách hàng ${ky(query.from, query.to)}`} />
                {pickRow && <Detail row={pickRow} range={base} />}
              </>
            )}
          </>
        ) : qi.isLoading ? <Loading /> : qi.error ? <ErrorBox error={errorText(qi.error)} /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={qi.data?.data ?? []} columns={itemCols} rowKey={(x) => `${x.customerCode}|${x.sku}|${x.unit}`} storageKey="pos.khach-hang.mat-hang" maxHeight="56vh"
            emptyText="Không có khách mua mặt hàng trong kỳ" exportName="khach-x-mat-hang" exportTitle={`Khách × mặt hàng ${ky(itemQuery.from, itemQuery.to)}`} />
        )}
        <div className="muted" style={{ fontSize: 12 }}>
          {/* NT-BH-099 B8 (5): bớt chữ — cách tính ở chú thích rê chuột; còn hiện các dòng báo thiếu dữ liệu */}
          <GoiY text={`Tiền gồm thuế. Tiền hàng = đơn giá × số lượng của dòng hàng (không gồm quà); Giảm giá = khuyến mại + voucher TGS + giảm khác; Thực trả = tiền khách phải trả; trả hàng tính theo ngày trả. Quà: KM = dòng quà có chương trình khuyến mại; Đổi điểm = quà khách lấy bằng điểm; Hàng 0đ khác = dòng 0đ không chương trình (bill Z, hàng nội bộ); giá trị theo giá bán hiện hành của cửa hàng. Giá vốn quà theo khách xem ở BH25 Quyết toán quà. Khách Mới = lần mua đầu tiên trên toàn hệ thống rơi vào kỳ. Voucher, điểm cuối kỳ, hạng là của khách (mọi cửa hàng), tính tới ${meta?.asOf ?? 'cuối kỳ'}.${tab === 'mat-hang' ? ' Khách × mặt hàng: chỉ dòng hàng có tiền, chưa trừ hàng trả; kỳ tối đa 92 ngày.' : ''}`} />
          {meta?.phieuBan === 'unavailable' && <b> Chưa gồm phiếu BH10 (module Phiếu bán nhập tay chưa bật hoặc bạn chưa có quyền xem).</b>}
          {meta?.voucher === 'unavailable' && <b> Voucher theo bản chụp đơn (chưa đọc được module Voucher).</b>}
          {meta?.loyalty === 'unavailable' && <b> Điểm theo bản chụp đơn (chưa đọc được module Điểm thành viên).</b>}
          {meta?.vouchers === 'unavailable' && <b> Chưa có cột voucher được phát / còn hạn / hết hạn (chưa đọc được module Voucher hoặc Điểm thành viên).</b>}
          {meta?.points === 'unavailable' && <b> Chưa có số dư điểm cuối kỳ, hạng (chưa đọc được module Điểm thành viên).</b>}
        </div>
      </div>
    </div>
  );
}
