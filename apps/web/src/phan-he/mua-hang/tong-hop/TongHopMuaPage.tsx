/**
 * TỔNG HỢP MUA HÀNG (MH11) — phiếu đã duyệt trong kỳ, gom theo nhà cung cấp / nhãn hàng / ngành hàng / nhóm hàng / mã hàng /
 * chi nhánh: SL mua, SL tặng, tiền hàng trước CK, chiết khấu, giá trị nhập, thuế, hàng trả, chi phí phân bổ, thưởng / CK sau
 * mua, giá trị thuần, giá vốn thực tế / ĐVT (theo mã), còn nợ NCC (phần chưa trả của phiếu nhập chia theo giá trị dòng).
 * Bấm số ở cột "Số phiếu" (hoặc bấm đúp dòng) → danh sách phiếu của dòng, bấm số phiếu mở phiếu ở MH11.
 * Nằm trong MH11 (kiểu xem "Gom theo NCC / chi nhánh / mã…"), kỳ lấy từ bộ lọc bên trái của MH11.
 */
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useInXuatMan } from '@/lib/auth';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { PrintButton } from '@/components/print';
import { buyTemplates } from '../mauIn/baoCaoMua';
import { KIND_LABEL, P, useNames } from '../du-lieu';
import { dmy } from '../chung';
import '../mua-hang.css';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { DateRange } from '@/components/filters';
import { today, num } from '@/lib/format';
import { BangNho, useNutBang } from '@/components/khung';

export type GroupBy = 'partner' | 'brand' | 'industry' | 'group' | 'sku' | 'branch';
interface Row { key: string; label: string; name: string; baseUnit: string; invoiceUnit: string; invoiceQty: number | null; invoiceQtyText: string; buyQty: number; giftQty: number; returnQty: number; gross: number; discount: number; net: number; tax: number; returns: number; cost: number; rebate: number; value: number; unitCost: number | null; openDebt: number; documents: number; docList: { id: string; docNo: string; kind: string; docDate: string }[] }
const GROUPS: [GroupBy, string][] = [['sku', 'Mã hàng'], ['group', 'Nhóm hàng'], ['industry', 'Ngành hàng'], ['brand', 'Nhãn hàng'], ['partner', 'Nhà cung cấp'], ['branch', 'Chi nhánh']];

// [2026-12-19 12:47 AM Võ Hoàng] PHASE-047 — rà soát MH11 nhóm A: `bang` ⇒ lưới gọn, Xuất / Cột nằm trên thanh MH11 của báo cáo (MH23B/C); MH11 kiểu Gom không truyền ⇒ như cũ (đóng góp)
export function TongHopTheoNhom({ from, to, gomBanDau = 'sku', anThe, chiThe, bang }: { from: string; to: string; bang?: ReturnType<typeof useNutBang>; /** Chỉ hiện các thẻ gom này (báo cáo riêng theo ngành / nhãn / nhóm). */ chiThe?: GroupBy[]; /** Cách gom khi mở. */ gomBanDau?: GroupBy; /** Báo cáo riêng một cách gom (vd theo chi nhánh): ẩn hàng thẻ. */ anThe?: boolean }) {
  const { khoaXuat } = useInXuatMan(); // [2026-12-29 06:39 PM Nguyễn Văn Thủy] VFER-G4 — nút Xuất Excel tự vẽ theo mã export của màn đang mở (MH23B / MH23C) (đóng góp)
  const names = useNames();
  const [groupBy, setGroupBy] = useState<GroupBy>(gomBanDau);
  const exportRef = useRef<(() => void) | null>(null);
  const [sel, setSel] = useState<Row | null>(null);
  const q = useQuery({ queryKey: ['mua-hang', 'summary', groupBy, from, to], queryFn: () => api.get<{ rows: Row[] }>(`${P}/summary`, { ...(from ? { from } : {}), ...(to ? { to } : {}), groupBy }) });
  // Mã và tên tách hai cột (mã hàng / nhóm / ngành / nhãn: tên từ máy chủ; NCC, chi nhánh: tên từ danh mục).
  const nameOf = (r: Row) => (groupBy === 'partner' ? names.partnerName(r.key) : groupBy === 'branch' ? names.branchName(r.key) : r.name);
  const label = (r: Row) => [r.key, nameOf(r)].filter(Boolean).join(' — ');
  const what = GROUPS.find((g) => g[0] === groupBy)![1].toLowerCase();
  const columns: Column<Row>[] = [
    { key: 'key', header: groupBy === 'sku' ? 'Mã hàng' : `Mã ${what}`, type: 'code', width: 110, value: (r) => r.key },
    { key: 'name', header: groupBy === 'sku' ? 'Tên hàng' : `Tên ${what}`, width: 260, value: nameOf },
    { key: 'baseUnit', header: 'ĐVT nhỏ nhất', width: 80, title: 'ĐVT nhỏ nhất của mặt hàng (tỉ lệ 1) — các cột SL tính theo ĐVT này' },
    { key: 'buyQty', header: 'SL mua', type: 'qty', width: 80, sum: groupBy === 'sku', title: 'SL mua quy về ĐVT nhỏ nhất' },
    { key: 'giftQty', header: 'SL tặng', type: 'qty', width: 80, sum: groupBy === 'sku', title: 'SL hàng tặng quy về ĐVT nhỏ nhất' },
    { key: 'returnQty', header: 'SL trả', type: 'qty', width: 70, sum: groupBy === 'sku', title: 'SL trả NCC quy về ĐVT nhỏ nhất' },
    { key: 'invoiceUnit', header: 'ĐVT trên hoá đơn', width: 100, title: 'ĐVT ghi trên phiếu / hoá đơn NCC (nhiều ĐVT thì liệt kê)' },
    { key: 'invoiceQty', header: 'SL mua theo hoá đơn', type: 'qty', width: 120, value: (r) => r.invoiceQty ?? r.invoiceQtyText, render: (r) => (r.invoiceQty !== null ? num(r.invoiceQty, 4) : <span title="Mua theo nhiều ĐVT">{r.invoiceQtyText}</span>), title: 'SL mua đúng như trên hoá đơn (theo ĐVT trên hoá đơn)' },
    { key: 'gross', header: 'Tiền hàng trước CK', type: 'money', width: 130, sum: true },
    { key: 'discount', header: 'Chiết khấu', type: 'money', width: 110, sum: true },
    { key: 'net', header: 'Giá trị nhập', type: 'money', width: 130, sum: true },
    { key: 'tax', header: 'Thuế GTGT', type: 'money', width: 110, sum: true },
    { key: 'returns', header: 'Hàng trả lại', type: 'money', width: 110, sum: true },
    { key: 'cost', header: '+ Chi phí phân bổ', type: 'money', width: 120, sum: true },
    { key: 'rebate', header: '− Thưởng / CK sau mua', type: 'money', width: 130, sum: true },
    { key: 'value', header: 'Giá trị thuần', type: 'money', width: 130, sum: true, bold: true },
    ...(groupBy === 'sku' ? [{ key: 'unitCost', header: 'Giá vốn TT / ĐVT', type: 'price', width: 120 } as Column<Row>] : []),
    { key: 'openDebt', header: 'Còn nợ NCC', type: 'money', width: 120, sum: true },
    { key: 'documents', header: 'Số chứng từ', type: 'number', width: 70, render: (r) => <button type="button" className="btn btn-xs" title="Xem các phiếu của dòng này" onClick={() => setSel(r)}>{r.documents}</button> },
  ];
  return (
    <>
        {!anThe && <div className="tabs" style={{ marginBottom: 0 }}>{GROUPS.filter(([k]) => !chiThe || chiThe.includes(k)).map(([k, l]) => <button key={k} className={`tab ${groupBy === k ? 'active' : ''}`} onClick={() => setGroupBy(k)}>Theo {l.toLowerCase()}</button>)}</div>}
        <div className="filters">
          {!bang && <button className="btn btn-sm" disabled={!!khoaXuat} title={khoaXuat} onClick={() => exportRef.current?.()}>Xuất Excel</button>}
          <PrintButton small screen="MH11" templates={buyTemplates(groupBy)} disabled={!q.data}
            getDocs={() => (q.data ? [{ from, to, groupBy, groupLabel: GROUPS.find((g) => g[0] === groupBy)![1], rows: q.data.rows.map((r) => ({ ...r, label: label(r) })) }] : [])} />
          <span className="muted" style={{ fontSize: 12 }}>Chỉ phiếu đã duyệt (đã vào sổ), kỳ theo Từ ngày / Đến ngày bên trái (bộ lọc NCC, chi nhánh, trạng thái không áp cho kiểu này). Tiền trước thuế.</span>
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid storageKey={`mh-tong-hop-${groupBy}`} exportName={`tong-hop-mua-hang-${groupBy}`} exportRef={bang?.xuat ?? exportRef} columnsRef={bang?.cot} gon={!!bang} rows={q.data?.rows ?? []} rowKey={(r) => r.key} columns={columns} footerLabel="Cộng" emptyText="Không có phiếu đã duyệt trong kỳ" onRowDoubleClick={(r) => setSel(r)} />
        )}
        {sel && (
          <div className="mh-panel" style={{ margin: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0 }}>Phiếu của: {label(sel)} — {sel.docList.length} phiếu</h4>
              <button className="btn btn-sm" onClick={() => setSel(null)}>Đóng</button>
            </div>
            <div style={{ marginTop: 6 }}>
            {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={sel.docList} rowKey={(d) => d.id} columns={[
              { key: 'docDate', header: 'Ngày', render: (d) => dmy(d.docDate) },
              { key: 'docNo', header: 'Số chứng từ', className: 'mono', render: (d) => <Link to={`/mua-hang/chung-tu?mo=${encodeURIComponent(d.id)}`} title="Mở phiếu">{d.docNo}</Link> },
              { key: 'kind', header: 'Loại', value: (d) => KIND_LABEL[d.kind as keyof typeof KIND_LABEL] ?? d.kind },
            ]} />
            </div>
          </div>
        )}
    </>
  );
}

// [2026-11-25 Nguyễn Văn Thủy] #54 tab Test: báo cáo riêng Tổng hợp mua hàng theo chi nhánh (MH23B) — trước mượn kiểu Gom của MH11 nên tưởng mở nhầm màn (đóng góp)
/** MH23B Tổng hợp mua hàng theo chi nhánh: mỗi chi nhánh một dòng — SL mua, tặng, trả, tiền hàng, chiết khấu, giá trị mua (phiếu đã duyệt). */
export function TongHopTheoChiNhanhPage() {
  const [ky, setKy] = useState(() => ({ from: `${today().slice(0, 7)}-01`, to: today() }));
  const nb = useNutBang(); // [2026-12-19 12:47 AM Võ Hoàng] PHASE-047 — rà soát MH11 nhóm A (đóng góp)
  return (
    <>
      <PageHeader title="Tổng hợp mua hàng theo chi nhánh" code="MH23B" helpKey="mua-hang-bao-cao" subtitle="Giá trị mua, chiết khấu, trả lại của từng chi nhánh trong kỳ — theo phiếu đã duyệt" />
      <FilterLayout bang={nb} filters={<DateRange from={ky.from} to={ky.to} onChange={(from, to) => setKy({ from, to })} />}>
        <div className="card"><TongHopTheoNhom from={ky.from} to={ky.to} gomBanDau="branch" anThe bang={nb} /></div>
      </FilterLayout>
    </>
  );
}

// [2026-11-27 08:40 AM Nguyễn Văn Thủy] #65 tab Test: báo cáo riêng Tổng hợp mua hàng theo ngành / nhãn / nhóm hàng (MH23C) — trước chỉ có trong kiểu Gom của MH11, khó tìm (đóng góp)
/** MH23C Tổng hợp mua hàng theo ngành hàng, nhãn hàng, nhóm hàng: SL mua, tặng, trả, tiền hàng, chiết khấu, giá trị mua (phiếu đã duyệt). */
export function TongHopTheoHangPage() {
  const [ky, setKy] = useState(() => ({ from: `${today().slice(0, 7)}-01`, to: today() }));
  const nb = useNutBang(); // [2026-12-19 12:47 AM Võ Hoàng] PHASE-047 — rà soát MH11 nhóm A (đóng góp)
  return (
    <>
      <PageHeader title="Tổng hợp mua hàng theo ngành, nhãn, nhóm hàng" code="MH23C" helpKey="mua-hang-bao-cao" subtitle="Giá trị mua, chiết khấu, trả lại theo ngành hàng / nhãn hàng / nhóm hàng trong kỳ — theo phiếu đã duyệt" />
      <FilterLayout bang={nb} filters={<DateRange from={ky.from} to={ky.to} onChange={(from, to) => setKy({ from, to })} />}>
        <div className="card"><TongHopTheoNhom from={ky.from} to={ky.to} gomBanDau="brand" chiThe={['industry', 'brand', 'group']} bang={nb} /></div>
      </FilterLayout>
    </>
  );
}
