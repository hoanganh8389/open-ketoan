/** BH14 Phiếu trả hàng máy POS (NT-BH-008 §5 dòng 5): phiếu trả nối đơn gốc, hình thức hoàn, lý do, người duyệt quá hạn; dưới: dòng trả. */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-024: cột Tình trạng / Kho nhận của dòng trả, cột Hàng lỗi của phiếu (đóng góp)
import { useState } from 'react';
import { ChungTuKeToan, DataGrid, ErrorBox, KpiCards, Loading, PageHeader, TheDanhSach, ThanhDanhSach, errorText, useChonDong, useNutBang, type GridColumn } from '@ketoan/ui-kit';
import { Badge, DOC_STATUS, SideInput, kyThang, useLocThanh, usePage, useRange } from '../lib';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030: thẻ Yêu cầu trả quá hạn (duyệt / từ chối); cột cửa hàng bán của đơn gốc (trả khác shop cùng MST) (đóng góp)
import { YeuCauTraQuaHan } from './YeuCauTraQuaHan';

type Line = { lineId: string; sku: string; name?: string; qty?: number; unitQty?: number; refund?: number; refundTotal?: number; condition?: 'good' | 'bad'; warehouseCode?: string };
/** Phiếu trước NT-BH-024 không có tình trạng: coi là nguyên vẹn, về kho bán. */
const conditionText = (l: Line) => (l.condition === 'bad' ? 'Lỗi – hết hạn' : 'Nguyên vẹn');
const warehouseText = (l: Line) => l.warehouseCode ?? 'Kho bán (mặc định)';
const badText = (r: Row) => [...new Set(r.lines.filter((l) => l.condition === 'bad').map((l) => l.warehouseCode ?? ''))].filter(Boolean).join(', ');
type Row = {
  id: string; code: string; orderCode: string; branchCode: string; createdAt: string; refundMethodName: string; refundTotal: number; refundNet: number;
  refundTax: number; reason: string; approvedBy: string; approvalNote: string; exchange: boolean; docStatus: string; cashier: string; lines: Line[];
  orderBranchCode?: string;
  /** NT-BH-104: mã chứng từ nguồn (mở chứng từ kế toán). */
  docKey?: string;
};

const cols: GridColumn<Row>[] = [
  { key: 'code', header: 'Mã phiếu trả', type: 'code', width: 130 },
// [2026-12-07 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4: cột Ngày giờ kiểu datetime (đóng góp)
  { key: 'createdAt', header: 'Ngày giờ', type: 'datetime', width: 130 },
  { key: 'orderCode', header: 'Đơn gốc', type: 'code', width: 130 },
  // [2026-11-29 03:25 PM Võ Hoàng] NGHIEM-THU — NT-BH-070 T4: cột Shop nhận trả / Shop bán gốc / Trả khác shop (đóng góp)
  { key: 'branchCode', header: 'Shop nhận trả', type: 'code', width: 100 },
  { key: 'orderBranchCode', header: 'Shop bán gốc', type: 'code', width: 100, value: (r) => r.orderBranchCode ?? r.branchCode },
  { key: 'crossShop', header: 'Trả khác shop', width: 90, value: (r) => (r.orderBranchCode && r.orderBranchCode !== r.branchCode ? 'Có' : '') },
  { key: 'cashier', header: 'Thu ngân', width: 120 },
  { key: 'kind', header: 'Loại', width: 90, value: (r) => (r.exchange ? 'Đổi hàng' : 'Trả hàng') },
  { key: 'refundMethodName', header: 'Hoàn bằng', width: 110 },
  { key: 'refundTotal', header: 'Tiền hoàn', type: 'money', sum: true, width: 120 },
  { key: 'refundTax', header: 'Thuế giảm', type: 'money', sum: true, width: 100, hidden: true },
  { key: 'reason', header: 'Lý do', width: 200 },
  { key: 'bad', header: 'Hàng lỗi → kho', width: 130, value: (r) => badText(r) },
  { key: 'approvedBy', header: 'Người duyệt (quá hạn)', width: 150, value: (r) => (r.approvedBy ? `${r.approvedBy}${r.approvalNote ? ` — ${r.approvalNote}` : ''}` : '') },
  { key: 'docStatus', header: 'Chứng từ sổ', width: 110, value: (r) => DOC_STATUS[r.docStatus]?.label ?? r.docStatus, render: (r) => <Badge map={DOC_STATUS} value={r.docStatus} /> },
];

const lineCols: GridColumn<Line>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 260 },
  { key: 'qty', header: 'SL trả', type: 'qty', width: 70, value: (l) => l.qty ?? l.unitQty ?? 0 },
  { key: 'refund', header: 'Tiền hoàn', type: 'money', sum: true, width: 110, value: (l) => l.refund ?? l.refundTotal ?? 0 },
  { key: 'condition', header: 'Tình trạng', width: 110, value: conditionText },
  { key: 'warehouseCode', header: 'Kho nhận', type: 'code', width: 140, value: warehouseText },
];

type Origin = { orderBranchCode: string; branchCode: string; crossShop: boolean; returns: number; refundTotal: number; refundTax: number };
const originCols: GridColumn<Origin>[] = [
  { key: 'orderBranchCode', header: 'Shop bán gốc', type: 'code', width: 110 },
  { key: 'branchCode', header: 'Shop nhận trả', type: 'code', width: 110 },
  { key: 'crossShop', header: 'Trả khác shop', width: 100, value: (o) => (o.crossShop ? 'Có' : '') },
  { key: 'returns', header: 'Số phiếu', type: 'number', sum: true, width: 90 },
  { key: 'refundTotal', header: 'Tiền hoàn', type: 'money', sum: true, width: 130 },
  { key: 'refundTax', header: 'Thuế giảm', type: 'money', sum: true, width: 110 },
];

const THE_DS = [
  ['returns', 'Phiếu trả'],
  ['origin', <span title="Gom phiếu trả theo shop bán gốc × shop nhận — chấm doanh số theo shop bán">Theo shop bán gốc</span>],
  ['approvals', <span title="Yêu cầu trả quá hạn và yêu cầu trả / đổi khác shop chờ kế toán trưởng duyệt">Yêu cầu cần duyệt</span>],
] as const;
/** Ô lọc riêng của thẻ Phiếu trả (ngăn Bộ lọc) và giá trị mặc định. */
const LOC_MAC_DINH = { q: '', orderBranches: '', crossOnly: '' };

export function TraHangPage() {
  const [tab, setTab] = useState<'returns' | 'origin' | 'approvals'>('returns');
  return (
    <div>
      <PageHeader helpKey="pos-tra-hang" title="Phiếu trả hàng máy POS" code="BH14" subtitle="Phiếu trả / đổi hàng tại quầy, nối về đơn gốc (trả được ở cửa hàng cùng MST nếu Cài đặt bán hàng BH17 cho phép). Sổ ghi ở shop nhận trả; thẻ Theo shop bán gốc để chấm doanh số theo shop bán. Quá hạn thì máy bán gửi yêu cầu, duyệt ở thẻ Yêu cầu trả quá hạn." />
      {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — thẻ trong khung danh sách (đóng góp) */}
      <div className="card">
        <TheDanhSach ds={THE_DS} chon={tab} onChon={setTab} />
        {tab === 'approvals' ? <YeuCauTraQuaHan /> : <PhieuTra byOrigin={tab === 'origin'} />}
      </div>
    </div>
  );
}

function PhieuTra({ byOrigin = false }: { byOrigin?: boolean }) {
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: kỳ mặc định tháng hiện tại (trước: hôm nay) (đóng góp)
  const r = useRange({ ...kyThang(), ...LOC_MAC_DINH });
  const [pick, setPick] = useState<Row | null>(null);
  const [keToan, setKeToan] = useState<Row | null>(null);
  const q = usePage<Row[]>('returns', '/admin/returns', { ...r.applied, pageSize: 500 });
  const sums = q.data?.meta?.sums ?? {};
  const origin = ((q.data?.meta as { byOrigin?: Origin[] } | undefined)?.byOrigin) ?? [];
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Kỳ / Chi nhánh trên thanh, ô lọc khác ở ngăn Bộ lọc (đóng góp)
  const t = useLocThanh(r, LOC_MAC_DINH);
  const nb = useNutBang();
  // [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g): cột ô tích + thanh "Đã chọn N" (Chứng từ kế toán khi chọn một phiếu) ở thẻ Phiếu trả (đóng góp)
  const rows = q.data?.data ?? [];
  const ch = useChonDong(rows, (x) => x.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const n = t.bl.nhap;
  // NT-BH-070 T4: lọc theo shop bán gốc (mã, cách nhau dấu phẩy) và chỉ phiếu trả khác shop.
  const more = (
    <>
      <SideInput label="Mã phiếu / đơn gốc" value={n.q} onChange={(v) => t.bl.dat('q', v)} placeholder="TH…, HD…" />
      <SideInput label="Shop bán gốc" value={n.orderBranches} onChange={(v) => t.bl.dat('orderBranches', v)} placeholder="CN01, CN02…" />
      <label className="row" style={{ gap: 6, alignItems: 'center' }} title="Chỉ phiếu trả lập ở cửa hàng khác cửa hàng đã bán">
        <input type="checkbox" checked={n.crossOnly === '1'} onChange={(e) => t.bl.dat('crossOnly', e.target.checked ? '1' : '')} />
        <span>Chỉ phiếu trả khác shop</span>
      </label>
    </>
  );
  return (
    <div>
      <ThanhDanhSach huongDan="pos-tra-hang" lamMoi={() => void q.refetch()} bang={nb} ky={t.ky} chiNhanh={t.chiNhanh} boLoc={t.bl.boLoc(more)}
        {...(byOrigin ? {} : { chon: { so: ch.so, boChon: ch.boChon, thaoTac: (
          <button type="button" className="btn btn-sm" disabled={!mot?.docKey} title={mot ? (mot.docKey ? 'Chứng từ · Bút toán · Nhật ký định khoản của phiếu (hoặc bấm đúp dòng)' : 'Phiếu chưa có chứng từ sổ') : 'Chọn một phiếu'}
            onClick={() => mot?.docKey && setKeToan(mot)}>Chứng từ kế toán</button>
        ) } })} />
      <KpiCards items={[
        { key: 'n', label: 'Số phiếu trả', value: sums.returns }, { key: 't', label: 'Tiền hoàn', value: sums.refundTotal, tone: 'warn' },
        { key: 'x', label: 'Trả khác shop', value: sums.crossShop, tone: 'info' },
      ]} />
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : byOrigin ? (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={origin} columns={originCols} rowKey={(o) => `${o.orderBranchCode}>${o.branchCode}`} storageKey="pos.tra-hang.shop-goc"
          emptyText="Không có phiếu trả trong kỳ" maxHeight="60vh" exportName="tra-hang-theo-shop-ban-goc" exportTitle="Phiếu trả máy POS theo shop bán gốc" />
      ) : (
        <>
          {/* [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: bấm đúp mở chứng từ kế toán như BH01 (Chứng từ · Bút toán · Nhật ký định khoản) (đóng góp) */}
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={[ch.cot, ...cols]} rowKey={(x) => x.id} storageKey="pos.tra-hang" onRowClick={setPick} onRowDoubleClick={(x) => x.docKey && setKeToan(x)}
            rowClassName={(x) => (x.id === pick?.id ? 'selected' : '')} emptyText="Không có phiếu trả trong kỳ" maxHeight="46vh"
            exportName="phieu-tra-may-pos" exportTitle="Phiếu trả hàng máy POS" />
          <div className="card" style={{ marginTop: 8, padding: 8 }}>
            <b>Chi tiết · {pick ? `${pick.code} ← ${pick.orderCode}` : 'bấm một phiếu ở trên'}</b>
            {pick && <DataGrid rows={pick.lines} columns={lineCols} rowKey={(l) => l.lineId} storageKey="pos.tra-hang.dong" maxHeight="28vh" />}
          </div>
        </>
      )}
      {keToan?.docKey && <ChungTuKeToan docKey={keToan.docKey} title={`Phiếu trả ${keToan.code}`} onClose={() => setKeToan(null)} />}
    </div>
  );
}
