/**
 * NSU11 thẻ "Tờ khai 05/QTT", phần phụ lục (PHASE-044 G18, NT-NS-012): 05-1/BK-QTT (cư trú có HĐLĐ từ 3 tháng, kèm tổng thu nhập được miễn để xem),
 * 05-2/BK-QTT (vãng lai, không cư trú), 05-3/BK-QTT (người phụ thuộc). Cột đánh số theo mẫu Thông tư 89/2026/TT-BTC; xuất Excel từng bảng.
 * Chỉ xem: số tính lại từ bảng đã ghi sổ như tờ khai chính; có `declarationId` thì là bản lưu lúc ghi nhận nộp. Dòng lương bảo mật không hiện số khi người xem không có quyền.
 */
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G18 / NT-NS-012: phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN (đóng góp)
// [2026-12-21 11:09 AM khanhtd] PHASE-044 — G18 / NT-NS-012: xem phụ lục lưu cùng lần đã nộp (đóng góp)
import { useState } from 'react';
import { DataGrid, TheDanhSach, ThanhDanhSach, errorText, useApi, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, money, type Annex1Row, type Annex2Row, type Annex3Row, type ExemptRow, type QttAnnexes } from '../lib';

type Tab = 'a1' | 'mien' | 'a2' | 'a3';
const lanKhai = (seq: number) => (seq ? `bổ sung lần ${seq}` : 'lần đầu');
const ngay = (d: string) => d.split('-').reverse().join('/');
const dau = (b: boolean) => (b ? 'x' : '');
const ten = (r: { c07: string; masked?: boolean }) => (r.masked ? `${r.c07} (bảo mật)` : r.c07);
const HEAD = [
  { key: 'stt', header: '[06] STT', width: 70, value: (r: { stt: number }) => String(r.stt) },
  { key: 'c07', header: '[07] Họ và tên', width: 180, value: ten },
  { key: 'c08', header: '[08] Mã số thuế', type: 'code' as const, width: 120 },
  { key: 'c09', header: '[09] Số ĐDCN / hộ chiếu', type: 'code' as const, width: 140 },
];
const A1: GridColumn<Annex1Row>[] = [
  ...HEAD,
  { key: 'c10', header: '[10] Uỷ quyền quyết toán thay', width: 120, value: (r) => dau(r.c10) },
  { key: 'c12', header: '[12] Tổng thu nhập chịu thuế', type: 'money', sum: true, width: 140 },
  { key: 'c15', header: '[15] Số người phụ thuộc', type: 'number', width: 100 },
  { key: 'c16', header: '[16] Giảm trừ gia cảnh', type: 'money', sum: true, width: 130 },
  { key: 'c18', header: '[18] Bảo hiểm được trừ', type: 'money', sum: true, width: 130 },
  { key: 'c20', header: '[20] Thu nhập tính thuế', type: 'money', sum: true, width: 140 },
  { key: 'c21', header: '[21] Thuế đã khấu trừ', type: 'money', sum: true, bold: true, width: 130 },
  { key: 'c22', header: '[22] Thuế phải nộp', type: 'money', sum: true, width: 130, value: (r) => r.c22 ?? '' },
  { key: 'c23', header: '[23] Đã nộp thừa', type: 'money', sum: true, width: 120, value: (r) => r.c23 ?? '' },
  { key: 'c24', header: '[24] Còn phải nộp', type: 'money', sum: true, width: 120, value: (r) => r.c24 ?? '' },
  { key: 'c25', header: '[25] Được miễn (≤ 50.000 đ)', width: 130, value: (r) => (r.small ? 'xem xét' : '') },
];
const MIEN: GridColumn<ExemptRow>[] = [
  ...HEAD,
  { key: 'amount', header: 'Thu nhập được miễn trong năm', type: 'money', sum: true, bold: true, width: 180 },
];
const A2: GridColumn<Annex2Row>[] = [
  ...HEAD,
  { key: 'c10', header: '[10] Không cư trú', width: 110, value: (r) => dau(r.c10) },
  { key: 'c11', header: '[11] Tổng thu nhập chịu thuế', type: 'money', sum: true, width: 150 },
  { key: 'c15', header: '[15] Bảo hiểm được trừ', type: 'money', sum: true, width: 130 },
  { key: 'c20', header: '[20] Thuế đã khấu trừ', type: 'money', sum: true, bold: true, width: 130 },
];
const A3: GridColumn<Annex3Row>[] = [
  { key: 'stt', header: '[06] STT', width: 70, value: (r) => String(r.stt) },
  { key: 'c07', header: '[07] Họ tên người nộp thuế', width: 180 },
  { key: 'c08', header: '[08] MST người nộp thuế', type: 'code', width: 130 },
  { key: 'c09', header: '[09] Họ tên người phụ thuộc', width: 180 },
  { key: 'c10', header: '[10] Ngày sinh', type: 'date', width: 110, value: (r) => r.c10 ?? '' },
  { key: 'c11', header: '[11] MST người phụ thuộc', type: 'code', width: 130 },
  { key: 'c12', header: '[12] Loại giấy tờ', width: 120 },
  { key: 'c13', header: '[13] Số giấy tờ', type: 'code', width: 130 },
  { key: 'c14', header: '[14] Quan hệ', width: 120 },
  { key: 'c15', header: '[15] Từ tháng', width: 90 },
  { key: 'c16', header: '[16] Đến tháng', width: 90 },
];

export function QttPhuLuc({ year, declarationId, onBack }: { year: number; declarationId?: string | null; onBack: () => void }) {
  const api = useApi();
  const [tab, setTab] = useState<Tab>('a1');
  const nb = useNutBang();
  const q = useQuery({ queryKey: ['nhan-su', 'to-khai-qtt', 'phu-luc', year, declarationId ?? ''],
    queryFn: () => api.get<QttAnnexes>(`${M}/thue-tncn/quyet-toan-qtt/phu-luc`, { year, ...(declarationId ? { declarationId } : {}) }) });
  const v = q.data;
  const chung = { gon: true, maxHeight: 'none' as const, exportRef: nb.xuat, columnsRef: nb.cot };
  const hidden = [...(v?.a1 ?? []), ...(v?.a2 ?? []), ...(v?.exempt ?? [])].some((r) => r.masked);
  return (
    <div className="card-body" style={{ display: 'grid', gap: 6 }}>
      <b>Phụ lục kèm tờ khai</b>
      {q.error && <div className="alert alert-bad" role="alert">{errorText(q.error)}</div>}
      {declarationId && <div className="alert alert-warn" role="status">
        {v?.filed && <>Đang xem phụ lục <b>lưu lúc ghi nhận nộp {lanKhai(v.filed.seq)}</b> (ngày nộp {ngay(v.filed.submittedDate)}{v.filed.status === 'cancelled' ? ', đã huỷ ghi nhận' : ''}), không đổi theo hồ sơ. </>}
        <button type="button" className="btn btn-sm" onClick={onBack}>Xem số hiện nay</button>
      </div>}
      <TheDanhSach<Tab> chon={tab} onChon={setTab} ds={[
        ['a1', <span title="Cá nhân cư trú có HĐLĐ từ 3 tháng trở lên">05-1/BK-QTT</span>],
        ['mien', <span title="Phần làm thêm, làm đêm được miễn thuế; chỉ để xem, không ghi vào [57]">Thu nhập được miễn (chỉ xem)</span>],
        ['a2', <span title="Cá nhân cư trú không HĐLĐ hoặc HĐ dưới 3 tháng, cá nhân không cư trú">05-2/BK-QTT</span>],
        ['a3', <span title="Người phụ thuộc giảm trừ gia cảnh trong năm">05-3/BK-QTT</span>],
      ]} />
      <ThanhDanhSach lamMoi={() => void q.refetch()} bang={nb} />
      {tab === 'a1' && <DataGrid<Annex1Row> {...chung} rows={v?.a1 ?? []} columns={A1} rowKey={(r) => r.employeeId} storageKey="nhan-su-qtt-05-1" exportName={`05-1-BK-QTT-TNCN-${year}`}
        exportTitle={`Phụ lục 05-1/BK-QTT-TNCN — năm ${year}`} rowClassName={(r) => (r.small ? 'ct-cho' : '')} emptyText="Không có cá nhân cư trú có HĐLĐ từ 3 tháng trong năm." />}
      {tab === 'mien' && <DataGrid<ExemptRow> {...chung} rows={v?.exempt ?? []} columns={MIEN} rowKey={(r) => r.employeeId} storageKey="nhan-su-qtt-05-1-mien" exportName={`thu-nhap-duoc-mien-${year}`}
        exportTitle={`Thu nhập được miễn thuế — năm ${year}`} emptyText="Không có thu nhập được miễn trong năm." />}
      {tab === 'a2' && <DataGrid<Annex2Row> {...chung} rows={v?.a2 ?? []} columns={A2} rowKey={(r) => String(r.stt)} storageKey="nhan-su-qtt-05-2" exportName={`05-2-BK-QTT-TNCN-${year}`}
        exportTitle={`Phụ lục 05-2/BK-QTT-TNCN — năm ${year}`} emptyText="Không có cá nhân vãng lai hoặc không cư trú trong năm." />}
      {tab === 'a3' && <DataGrid<Annex3Row> {...chung} rows={v?.a3 ?? []} columns={A3} rowKey={(r) => String(r.stt)} storageKey="nhan-su-qtt-05-3" exportName={`05-3-BK-QTT-TNCN-${year}`}
        exportTitle={`Phụ lục 05-3/BK-QTT-TNCN — năm ${year}`} emptyText="Không có người phụ thuộc có tháng giảm trừ trong năm." />}
      {v?.checks.map((c) => <div key={c.key} style={{ color: c.ok ? '#165C35' : '#8C1D18' }}>{c.ok ? '✓' : '✗'} {c.label}: {money(c.left)}{c.ok ? '' : ` ≠ ${money(c.right)}`}</div>)}
      {v?.findings.map((f) => <div key={f.code} style={{ color: '#5C3B00' }}>⚠ {f.title}</div>)}
      <div className="muted">
        Cách điền theo NT-NS-012, kế toán soát 21/12/2026. Cột chưa có dữ liệu nguồn (Hiệp định, dầu khí, từ thiện, hưu trí tự nguyện, công nghệ số) không hiện, khai tay nếu có. [57] để trống, thu nhập được miễn xem ở thẻ riêng. Người uỷ quyền quyết toán chỉ có ở 05-1. 05-3 chỉ kê tháng làm ở công ty. [25] phần mềm không tự miễn, dòng vàng là người còn phải nộp từ 50.000 đ trở xuống.
        {hidden && ' Dòng nhóm lương bảo mật không hiện số; phần đối chiếu vẫn tính đủ, tổng cuối bảng không gồm các dòng đó.'}
      </div>
    </div>
  );
}
