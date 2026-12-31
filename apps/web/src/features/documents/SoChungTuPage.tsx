// [2026-11-18 Nguyễn Văn Thủy] HT18 Sổ chứng từ: mọi chứng từ nghiệp vụ ở một chỗ, theo trạng thái chuẩn (business_documents, 0156) (đóng góp)
/**
 * HT18 Sổ chứng từ — đọc sổ chứng từ chung business_documents (đầu phiếu mọi chứng từ nghiệp vụ, tự đồng bộ từ phân hệ).
 *   thẻ trạng thái chuẩn: Nháp · Chờ duyệt · Đã duyệt · Hoàn tất · Đã huỷ · Tất cả (kèm số lượng);
 *   lọc ngày, chi nhánh, loại chứng từ, ô tìm số / đối tượng;
 *   bấm một dòng: đầu phiếu + các phiên bản (mỗi lần nội dung đổi) + chứng từ liên quan (lập từ, sự việc kế toán sinh ra) + tệp đính kèm.
 * Chỉ xem: lập / sửa / duyệt vẫn ở màn của từng phân hệ.
 * [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — hai cách xem: Hành trình (cây cha – con thụt lề, mặc định) · Danh sách; kỳ mặc định đầu tháng (đóng góp)
 */
import { useEffect, useState } from 'react';
import { useT } from '@bizcity/web-shell/i18n';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { dateTime, defaultTo, periodFrom } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange } from '@/components/filters';
import { FormTabs } from '@/components/FormBlocks';
import { Empty, ErrorBox, Loading, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { CayChungTu, HanhTrinhChungTu, tenLoai, type Journey } from './HanhTrinhChungTu';
import { BangNho } from '@/components/khung';
// [2026-12-19 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14: thẻ Bút toán trong chi tiết chứng từ, phiên bản đã ghim, lọc nơi nhận
import { DanhSachButToan, useChungTu } from './DinhKhoanChungTu';
// [2026-12-23 02:20 AM Nguyễn Văn Thủy] BL-25 — người tham gia chứng từ + đang chờ ai (đóng góp)
import { NguoiThamGia } from './NguoiThamGia';

type Status = 'draft' | 'pending' | 'approved' | 'in_progress' | 'done' | 'cancelled';
type Tab = Status | 'all';
interface Doc {
  docRef: string; module: string; docType: string; docNo: string; docDate: string | null; branchCode: string; workBranchCode?: string | null; partnerRef: string; partnerName: string;
  // [2026-12-23 10:05 PM Nguyễn Văn Thủy] BL-13 — total null = máy chủ che giá (người không có quyền xem giá, vd thủ kho) (đóng góp)
  title: string; total: number | null; statusRaw: string; status: Status; version: number; meta: Record<string, unknown>; createdBy: string; createdAt: string; updatedAt: string;
  approvedBy: string; approvedAt: string | null;
}
interface Detail {
  document: Doc;
  versions: { version: number; contentHash: string; createdBy: string; createdAt: string }[];
  links: { from: string; to: string; role: string; createdBy: string; createdAt: string; label: string; openable: boolean }[];
  files: { id: string; fileName: string; kind: string; sizeBytes: number; createdBy: string; createdAt: string }[];
  events: SuViec[];
  pinned: { to: string; role: string; version: number; current: number | null }[];
  masked?: string[];
}
interface SuViec { id: string; docKey: string; docNo: string | null; docType: string; docDate: string; status: string; version: number; leg: string | null }
const DAU: Record<string, string> = { out: 'đầu xuất', in: 'đầu nhận' };

const STATUS_TEXT: Record<Status, string> = { draft: 'Nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt', in_progress: 'Đang thực hiện', done: 'Hoàn tất', cancelled: 'Đã huỷ' };
const STATUS_CLASS: Record<Status, string> = { draft: 'muted', pending: 'text-warn', approved: 'text-ok', in_progress: 'text-warn', done: 'text-ok', cancelled: 'text-bad' };
const TYPES: [string, string][] = [
  // [2026-11-19 Nguyễn Văn Thủy] loại <nghiệp vụ>.<loại> theo chứng từ là gì (0166) (đóng góp)
  ['', 'Mọi loại'], ['purchase.', 'Mua hàng (mọi loại)'], ['purchase.contract', 'Hợp đồng mua hàng'], ['purchase.order', 'Đơn đặt hàng'], ['purchase.invoice', 'Hoá đơn NCC'],
  ['pricing.policy', 'Chính sách mua hàng'], ['pricing.price_list', 'Bảng giá mua'], ['inventory.', 'Kho (mọi loại)'], ['stock.receipt', 'Phiếu nhập kho'], ['stock.issue', 'Phiếu xuất kho'], ['inventory.receipt', 'Mua hàng nhập kho'], ['inventory.issue', 'Trả hàng NCC, xuất khác'],
  // [2026-12-31 12:01 PM Nguyễn Văn Thủy] TON-DAU — loại Tồn kho đầu kỳ (0281) (đóng góp)
  ['inventory.opening', 'Tồn kho đầu kỳ'],
  ['inventory.transfer', 'Chuyển kho'], ['finance.', 'Tiền (mọi loại)'], ['finance.payment', 'Thanh toán NCC'], ['finance.payment_request', 'Đề nghị thanh toán'],
  ['contract.', 'Hợp đồng khác (thuê, dịch vụ…)'],
  // [2026-11-19 10:45 AM Võ Hoàng] NT-BH-033 — loại chứng từ bán: đơn máy bán / đơn đặt hàng bán, phiếu bán, phiếu trả, voucher, tích điểm
  ['sales.', 'Bán hàng (mọi loại)'], ['sales.order', 'Đơn bán (máy bán, đơn đặt hàng)'], ['sales.invoice', 'Phiếu bán hàng'], ['sales.return', 'Phiếu trả hàng bán'],
  ['pricing.voucher', 'Chiến dịch voucher'], ['pricing.loyalty', 'Chương trình tích điểm'],
  // [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — 0212 / 0213: thu, chi, chuyển tiền, phiếu kế toán, tài sản vào sổ chứng từ chung (đóng góp)
  ['finance.receipt', 'Phiếu thu'], ['finance.cash_payment', 'Phiếu chi'], ['finance.bank_receipt', 'Thu tiền gửi'], ['finance.bank_payment', 'Uỷ nhiệm chi'],
  ['finance.customer_receipt', 'Thu tiền khách hàng'], ['finance.transfer', 'Chuyển tiền nội bộ'],
  ['accounting.', 'Kế toán tổng hợp (mọi loại)'], ['accounting.journal', 'Phiếu điều chỉnh kế toán'], ['accounting.opening', 'Số dư đầu kỳ'],
  ['asset.', 'Tài sản (mọi loại)'], ['asset.increase', 'Ghi tăng tài sản'], ['asset.decrease', 'Ghi giảm tài sản'], ['asset.transfer', 'Điều chuyển tài sản'],
  ['asset.revalue', 'Đánh giá lại tài sản'], ['asset.count', 'Kiểm kê tài sản'], ['asset.issue', 'Cấp phát tài sản'], ['asset.recall', 'Thu hồi tài sản'],
  ['asset.depreciation', 'Khấu hao, phân bổ'],
];
/** Tên tiếng Việt của thông tin thêm (meta). */
const META_TEXT: Record<string, string> = {
  invoiceNo: 'Số hoá đơn', invoiceDate: 'Ngày hoá đơn', dueDate: 'Hạn thanh toán', totalBeforeTax: 'Tiền hàng', totalTax: 'Tiền thuế', demo: 'Dữ liệu mẫu',
  fromWarehouse: 'Kho xuất', toBranch: 'Chi nhánh nhận', toWarehouse: 'Kho nhận', receivedDate: 'Ngày nhận', receivedBy: 'Người nhận', reason: 'Lý do', method: 'Hình thức', rejectedReason: 'Lý do trả lại',
  approved1By: 'Duyệt cấp 1', kind: 'Loại phiếu mua', name: 'Tên', programKind: 'Loại chương trình', validFrom: 'Áp từ', validTo: 'Áp đến', contractCode: 'Hợp đồng',
  // [2026-11-19 10:45 AM Võ Hoàng] NT-BH-033 — thông tin thêm của chứng từ bán
  docKey: 'Mã chứng từ kế toán', docStatus: 'Trạng thái ghi sổ', cashier: 'Thu ngân', subtotal: 'Tiền hàng', taxTotal: 'Tiền thuế', cancelReason: 'Lý do huỷ',
  refundMethod: 'Hình thức hoàn tiền', refundNet: 'Hoàn chưa thuế', refundTax: 'Thuế hoàn', exchange: 'Đổi hàng', source: 'Nguồn đơn', warehouse: 'Kho',
  validUntil: 'Hiệu lực đến', phone: 'Điện thoại', closeReason: 'Lý do đóng', copiedFrom: 'Copy từ', tracking: 'Mã vận đơn', ledgerStatus: 'Trạng thái sổ',
  ledgerVersion: 'Lần ghi sổ',
  // [2026-12-02 07:30 PM Nguyễn Văn Thủy] HD — tài liệu 33: bảng giá mua có phiên bản (đóng góp)
  lines: 'Số dòng giá', activeLines: 'Dòng đang áp dụng',
  // [2026-11-21 Nguyễn Văn Thủy] 0179: hoá đơn NCC vào sổ, phiếu nhiều hoá đơn (đóng góp)
  // [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — thông tin thêm của thu, chi, chuyển tiền, tài sản (0212 / 0213) (đóng góp)
  description: 'Diễn giải', reasonCode: 'Lý do', toBranchCode: 'Chi nhánh nhận', error: 'Lỗi ghi sổ', cancelRequestedAt: 'Yêu cầu huỷ lúc', assets: 'Tài sản',
  warehouseCode: 'Kho', departmentCode: 'Bộ phận', workBranchCode: 'Chi nhánh đang làm việc',
  invoices: 'Các hoá đơn', form: 'Mẫu số', series: 'Ký hiệu', sellerTaxCode: 'MST người bán', buyerTaxCode: 'MST người mua', order: 'Đơn đặt hàng', voucherKind: 'Loại voucher', issuer: 'Bên phát', faceValue: 'Mệnh giá', issueMode: 'Cách phát', storeId: 'Mã cửa hàng web',
};
/** Giá trị thông tin thêm: số, có / không, mảng (mỗi phần tử có `label` thì lấy label), đối tượng → các giá trị nối lại. */
const metaText = (v: unknown): string => (typeof v === 'number' ? v.toLocaleString('vi-VN') : v === true ? 'Có'
  : Array.isArray(v) ? v.map((x) => (x && typeof x === 'object' ? String((x as { label?: unknown }).label ?? Object.values(x).join(' ')) : metaText(x))).join('; ')
  : v && typeof v === 'object' ? Object.values(v).map(metaText).join(' ') : String(v));
// [2026-12-07 Nguyễn Văn Thủy] VD — bước 6 lộ trình: nút "Bước tiếp" ở chân chi tiết chứng từ — chỉ hiện khi phiếu còn việc phải làm tiếp (đóng góp)
/** Việc tiếp theo của chứng từ: mở màn của phân hệ với phiếu mới lập sẵn từ phiếu này. Chưa có việc thì không có nút. */
function buocTiep(d: Doc, j: Journey | undefined): { text: string; to: string; hint: string }[] {
  if (!j || d.status === 'cancelled' || d.status === 'draft' || d.status === 'pending') return [];
  const id = d.docRef.split(':')[1] ?? '';
  const loai = new Map(j.items.map((x) => [x.docRef, x.docType]));
  /** Đã có chứng từ con loại này nối vào phiếu chưa. */
  const coCon = (docType: string) => j.edges.some((e) => e.parent === d.docRef && loai.get(e.child) === docType);
  /** Phiếu đã nối vào chứng từ cha loại này chưa. */
  const coCha = (docType: string) => j.edges.some((e) => e.child === d.docRef && loai.get(e.parent) === docType);
  const ncc = d.partnerRef ? `&ncc=${encodeURIComponent(d.partnerRef)}` : '';
  const out: { text: string; to: string; hint: string }[] = [];
  if (d.docType === 'purchase.order' && (d.status === 'approved' || d.status === 'in_progress'))
    out.push({ text: 'Nhập kho', to: `/mua-hang/tong-hop?nhan-tu=${id}`, hint: 'Lập phiếu nhập từ phần còn lại của đơn' });
  if (d.docType === 'purchase.invoice' && !coCha('inventory.receipt') && !coCha('purchase.invoice'))
    out.push({ text: 'Lập phiếu nhập', to: `/mua-hang/tong-hop?tu-hoa-don=${id}`, hint: 'Lập phiếu nhập kho theo dòng hàng của hoá đơn' });
  if (d.docType === 'inventory.receipt' && d.status === 'done' && !coCon('finance.payment'))
    out.push({ text: 'Trả tiền NCC', to: `/mua-hang/tong-hop?moi=payment${ncc}`, hint: 'Lập phiếu trả tiền cho nhà cung cấp' });
  return out;
}

// [2026-12-08 kiennt] NT-KHO-009 — xuất ra để màn khác (phiếu kho) mở xem chứng từ nguồn bằng cùng hộp xem của Sổ chứng từ (đóng góp)
/** Bút toán của một sự việc kế toán; chỉ tải khi mở. */
function ButToanSuViec({ s, moSan }: { s: SuViec; moSan: boolean }) {
  const [mo, setMo] = useState(moSan);
  const q = useChungTu(mo ? s.id : null);
  return (
    <details open={moSan} onToggle={(e) => setMo(e.currentTarget.open)}>
      <summary style={{ cursor: 'pointer' }} title={`Mã sự việc ${s.docKey}`}>{s.docNo || s.docKey}{s.leg && DAU[s.leg] ? ` ${DAU[s.leg]}` : ''} <span className="muted">· {s.docDate} · phiên bản {s.version}</span></summary>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : q.data ? <DanhSachButToan d={q.data} /> : null}
    </details>
  );
}

export function ChiTiet({ docRef, onClose, onOpen }: { docRef: string; onClose: () => void; onOpen: (ref: string) => void }) {
  const q = useQuery({ queryKey: ['business-document', docRef], queryFn: () => api.get<Detail>('/api/v1/business-documents/detail', { docRef }) });
  const d = q.data?.document;
  // cùng khoá với cây Chứng từ liên quan — một lần gọi
  const jq = useQuery({ queryKey: ['business-documents-journey', { docRef }], queryFn: () => api.get<Journey>('/api/v1/business-documents/journey', { docRef, limit: 300 }) });
  return (
    <Modal wide title={d ? `${tenLoai(d)} ${d.docNo}` : docRef} onClose={onClose} footer={<>{d ? buocTiep(d, jq.data).map((b) => <Link key={b.to} className="btn btn-primary" to={b.to} onClick={onClose} title={b.hint}>{b.text}</Link>) : null}<button onClick={onClose}>Đóng</button></>}>
      <style>{SCT_CSS}</style>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading || !q.data || !d ? <Loading /> : (
        <div className="full" style={{ display: 'grid', gap: 14 }}>
          <div className="sct-head" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 24px' }}>
            <div title="Định danh chứng từ (không đổi)">Mã chứng từ: <b className="mono">{d.docRef}</b></div>
            <div title="Trạng thái chuẩn và trạng thái riêng của phân hệ">Trạng thái: <b className={STATUS_CLASS[d.status]}>{STATUS_TEXT[d.status]}</b> <span className="muted">({d.statusRaw})</span></div>
            <div>Loại: <b>{tenLoai(d)}</b> <span className="muted mono">{d.docType}</span></div>
            <div>Ngày: <b>{d.docDate ?? '—'}</b> · Chi nhánh lập chứng từ: <b>{d.branchCode || '—'}</b>{d.workBranchCode && d.workBranchCode !== d.branchCode ? <> · Chi nhánh đang làm việc: <b>{d.workBranchCode}</b></> : null}</div>
            <div>Đối tượng: <b>{d.partnerRef || '—'}</b>{d.partnerName ? ` ${d.partnerName}` : ''}</div>
            {d.total !== null && <div>Tổng tiền: <b>{d.total.toLocaleString('vi-VN')}</b></div>}
            <div title="Người lập, thời gian lập; cập nhật gần nhất">Lập: <b>{d.createdBy || '—'}</b> lúc {dateTime(d.createdAt)} · Cập nhật {dateTime(d.updatedAt)}</div>
            <div title="Người duyệt cấp cuối, thời điểm duyệt">Duyệt: <b>{d.approvedBy || '—'}</b>{d.approvedAt ? ` lúc ${dateTime(d.approvedAt)}` : ''}</div>
            {Object.entries(d.meta).filter(([, v]) => v !== null).map(([k, v]) => <div key={k} title="Thông tin thêm của chứng từ">{META_TEXT[k] ?? k}: <b>{metaText(v)}</b></div>)}
          </div>

          <NguoiThamGia docRef={d.docRef} />

          <section>
            <h3 style={{ margin: '0 0 6px', fontSize: 14 }} title="Cả họ chứng từ: phiếu nguồn ở trên, phiếu lập tiếp thụt vào dưới; bấm dòng để mở">Chứng từ liên quan</h3>
            <CayChungTu docRef={d.docRef} onOpen={onOpen} />
            {q.data.links.some((l) => !l.openable) ? (
              <div className="muted" style={{ marginTop: 4 }} title="Sự việc kế toán / bút toán sinh từ chứng từ">
                Sự việc kế toán: {q.data.links.filter((l) => !l.openable).map((l) => l.label).join(' · ')}
              </div>
            ) : null}
            {q.data.pinned.map((p) => (
              <div key={`${p.role}|${p.to}`} className={p.current !== null && p.current > p.version ? 'text-warn' : 'muted'} style={{ marginTop: 4 }}
                title="Phiên bản của chứng từ kia lúc hai chứng từ được nối">
                Nối với {q.data.links.find((l) => l.to === p.to)?.label ?? p.to} ở phiên bản {p.version}{p.current !== null && p.current > p.version ? ` — nay đã là phiên bản ${p.current}` : ''}
              </div>
            ))}
          </section>

          <section>
            <h3 style={{ margin: '0 0 6px', fontSize: 14 }} title="Bút toán đã ghi từ chứng từ này, kể cả bút toán đã đảo">Bút toán ({q.data.events.length} sự việc kế toán)</h3>
            {!q.data.events.length ? <div className="muted">Chứng từ này chưa sinh sự việc kế toán.</div>
              : q.data.events.map((s) => <ButToanSuViec key={s.id} s={s} moSan={q.data.events.length === 1} />)}
          </section>

          <section>
            <h3 style={{ margin: '0 0 6px', fontSize: 14 }} title="Tệp đính kèm chung của chứng từ">Đính kèm ({q.data.files.length})</h3>
            {!q.data.files.length ? <div className="muted">Chưa có tệp.</div> : (
              <ul style={{ margin: 0, paddingLeft: 18 }}>{q.data.files.map((f) => <li key={f.id}><a href={`/api/v1/document-attachments/${f.id}/file`}>{f.fileName}</a> <span className="muted">· {f.kind} · {(f.sizeBytes / 1024).toFixed(0)} KB · {f.createdBy}</span></li>)}</ul>
            )}
          </section>
          <details>
            <summary style={{ fontSize: 14, cursor: 'pointer' }} title="Mỗi lần nội dung chứng từ đổi lưu một ảnh chụp; đổi trạng thái không tính">Phiên bản ({q.data.versions.length})</summary>
            {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={q.data.versions} rowKey={(v) => String(v.version)} columns={[
              { key: 'version', header: 'Bản', title: 'Số phiên bản' },
              { key: 'createdBy', header: 'Người lưu', title: 'Người lưu phiên bản' },
              { key: 'createdAt', header: 'Lúc', title: 'Thời điểm lưu', render: (v) => dateTime(v.createdAt) },
              { key: 'contentHash', header: 'Băm nội dung', title: 'Băm nội dung — đổi một chữ là đổi băm', className: 'mono muted', render: (v) => `${v.contentHash.slice(0, 12)}…` },
            ]} />
          </details>
        </div>
      )}
    </Modal>
  );
}

/** Giá trị trễ `ms` sau lần đổi cuối (ô tìm trên sổ lớn). */
function useDebounced<T>(v: T, ms: number): T {
  const [d, setD] = useState(v);
  useEffect(() => { const h = setTimeout(() => setD(v), ms); return () => clearTimeout(h); }, [v, ms]);
  return d;
}

const SCT_CSS = '.sct-head > div { flex: 1 1 300px; min-width: 0; }';

export function SoChungTuPage() {
  // [2026-12-07 03:00 AM Nguyễn Văn Thủy] VD — mở từ số việc dở của trang Quy trình: ?loai=<các loại>&trang-thai=<trạng thái>&xem=danh-sach;
  //   việc dở có thể lập từ lâu nên bỏ giới hạn kỳ (từ 01/01/2000) (đóng góp)
  const [sp] = useSearchParams();
  // [2026-12-07 08:00 PM Nguyễn Văn Thủy] VD — ?mat-hang= / ?lo= / ?q= (mở từ phiếu kho, dòng hàng): tra mọi chứng từ có mặt hàng / lô đó (docs/nghiep-vu/44 §8) (đóng góp)
  const tuQuyTrinh = Boolean(sp.get('loai') || sp.get('mat-hang') || sp.get('lo') || sp.get('q') || sp.get('co-cau') || sp.get('nguoi'));
  const { t } = useT();
  const [tab, setTab] = useState<Tab>(() => { const t = sp.get('trang-thai') as Tab | null; return t && (t === 'all' || t in STATUS_TEXT) ? t : 'all'; });
  // [2026-12-17 09:40 PM Nguyễn Văn Thủy] DM16-GON — ?co-cau=u:MÃ (mở từ Xem dữ liệu phát sinh): mọi kỳ, kể cả chứng từ ngày sau hôm nay (đóng góp)
  const coCauDau = sp.get('co-cau') ?? '';
  const [f, setF] = useState({ coCau: coCauDau, from: tuQuyTrinh ? '2000-01-01' : periodFrom(), to: coCauDau ? '2099-12-31' : defaultTo(), branchCode: '', toBranchCode: '', docType: sp.get('loai') ?? '', q: sp.get('q') ?? '', item: sp.get('mat-hang') ?? '', lot: sp.get('lo') ?? '', nguoi: sp.get('nguoi') ?? '' });
  // [2026-12-23 04:10 AM Nguyễn Văn Thủy] BL-25 — sổ rất lớn: gõ xong mới tìm (0,4 giây), không gọi máy chủ mỗi phím (đóng góp)
  const fq = useDebounced(f, 400);
  const [xem, setXem] = useState<'hanh-trinh' | 'danh-sach'>(sp.get('xem') === 'danh-sach' ? 'danh-sach' : 'hanh-trinh');
  const [open, setOpen] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  const itemParams = { ...(fq.item.trim() ? { item: fq.item.trim() } : {}), ...(fq.lot.trim() ? { lot: fq.lot.trim() } : {}), ...(fq.nguoi.trim() ? { nguoi: fq.nguoi.trim() } : {}), ...(fq.toBranchCode ? { toBranchCode: fq.toBranchCode } : {}), ...(fq.coCau ? { coCau: fq.coCau } : {}) };
  const q = useQuery({
    queryKey: ['business-documents', fq, tab],
    queryFn: () => api.get<{ items: Doc[]; counts: Partial<Record<Status, number>>; itemSkus?: string[]; masked?: string[] }>('/api/v1/business-documents', {
      from: fq.from, to: fq.to, ...(fq.branchCode ? { branchCode: fq.branchCode } : {}), ...(fq.docType ? { docType: fq.docType } : {}),
      ...(fq.q.trim() ? { q: fq.q.trim() } : {}), ...(tab !== 'all' ? { status: tab } : {}), ...itemParams, limit: 1000,
    }),
    placeholderData: keepPreviousData,
  });
  const rows = q.data?.items ?? [];
  const skus = new Set(q.data?.itemSkus ?? []);
  /** Số lượng của mặt hàng đang tra trên phiếu kho (dòng sổ kho trong meta.lines); chứng từ khác để trống — mở chứng từ để xem dòng. */
  const slKhop = (r: Doc) => {
    const ls = (r.meta as { lines?: { sku: string; qty: number }[] } | undefined)?.lines;
    if (!skus.size || !Array.isArray(ls) || !r.docType.startsWith('stock.')) return null;
    return ls.filter((l) => skus.has(l.sku)).reduce((s, l) => s + Number(l.qty || 0), 0);
  };
  const counts = q.data?.counts ?? {};
  const all = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0);
  const tabText = (s: Status) => `${STATUS_TEXT[s]} (${counts[s] ?? 0})`;

  const columns: Column<Doc>[] = [
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', title: 'Ngày chứng từ' },
    { key: 'docNo', header: 'Số', type: 'code', title: 'Số chứng từ', render: (r) => <>{r.docNo || '—'}{r.version > 1 ? <span className="muted" title="Số phiên bản nội dung"> (v{r.version})</span> : null}</> },
    { key: 'title', header: 'Loại chứng từ', title: 'Loại chứng từ', value: (r) => tenLoai(r) },
    { key: 'branchCode', header: 'Chi nhánh lập chứng từ', type: 'code', title: 'Chi nhánh lập chứng từ / chi nhánh xuất' },
    // [2026-11-21 Nguyễn Văn Thủy] chi nhánh đang làm việc của người lập (nút chi nhánh trên cùng lúc lập) (đóng góp)
    { key: 'workBranchCode', header: 'Chi nhánh đang làm việc', type: 'code', title: 'Chi nhánh người lập đang làm việc lúc lập chứng từ (chứng từ cũ: bằng chi nhánh lập chứng từ)', value: (r) => r.workBranchCode ?? r.branchCode },
    { key: 'partnerRef', header: 'Mã đối tượng', type: 'code', title: 'Mã nhà cung cấp / khách hàng / đối tượng' },
    { key: 'partnerName', header: 'Tên đối tượng', title: 'Tên nhà cung cấp / khách hàng / đối tượng' },
    ...(skus.size ? [{ key: 'slKhop', header: 'SL mặt hàng', type: 'qty' as const, title: 'Số lượng thực nhập / thực xuất của mặt hàng đang tra trên phiếu kho (theo sổ kho)', value: (r: Doc) => slKhop(r) ?? '' }] : []),
    // BL-13: người không có quyền xem giá — bỏ cột Tổng tiền (cả dòng tổng và tệp xuất), không hiện 0
    ...(q.data?.masked?.length ? [] : [{ key: 'total', header: 'Tổng tiền', type: 'money' as const, sum: true, title: 'Tổng tiền của chứng từ' }]),
    { key: 'status', header: 'Trạng thái', title: 'Trạng thái chuẩn (trong ngoặc: trạng thái riêng của phân hệ)', value: (r) => STATUS_TEXT[r.status],
      render: (r) => <span className={STATUS_CLASS[r.status]} title={r.statusRaw}>{STATUS_TEXT[r.status]}</span> },
    { key: 'createdBy', header: 'Người lập', title: 'Người lập chứng từ' },
    { key: 'approvedBy', header: 'Người duyệt', title: 'Người duyệt cấp cuối (trống = chưa duyệt / không có bước duyệt)' },
    { key: 'updatedAt', header: 'Cập nhật', title: 'Thời điểm cập nhật gần nhất', value: (r) => dateTime(r.updatedAt) },
  ];

  return (
    <>
      <PageHeader title="Sổ chứng từ" code="HT18" helpKey="so-chung-tu"
        subtitle="Mọi chứng từ ở một chỗ theo vòng đời; Hành trình: chứng từ con thụt vào dưới chứng từ cha (lập từ, sinh từ, thanh toán cho…)" />
      <FilterLayout
        filters={
          <>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
            <BranchSelect multiple={false} value={f.branchCode} onChange={(branchCode) => set({ branchCode })} />
            <BranchSelect multiple={false} label="Nơi nhận" value={f.toBranchCode} onChange={(toBranchCode) => set({ toBranchCode })} />
            <label className="field" title="Loại chứng từ">Loại chứng từ
              <select value={f.docType} onChange={(e) => set({ docType: e.target.value })}>
                {f.docType && !TYPES.some(([v]) => v === f.docType) && <option value={f.docType}>{f.docType.split(',').map((t) => TYPES.find(([v]) => v === t)?.[1] ?? t).join(', ')}</option>}
                {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="field" title="Tìm theo số chứng từ hoặc mã đối tượng">Tìm số / đối tượng
              <input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="vd DDH-2026, NCC001" />
            </label>
            <label className="field" title="Mã hàng, mã vạch, tên hàng hoặc mã tài sản / CCDC: mọi chứng từ có dòng mặt hàng đó (mua, nhập, xuất, chuyển kho, bán, trả, kiểm kê…)">Mặt hàng
              <input value={f.item} onChange={(e) => set({ item: e.target.value })} placeholder="Mã, mã vạch, tên hàng" />
            </label>
            <label className="field" title="Số lô: các phiếu nhập / xuất kho có lô này">Lô
              <input value={f.lot} onChange={(e) => set({ lot: e.target.value })} placeholder="Số lô" />
            </label>
            <label className="field" title={t('ketoan:sct.nguoi_title')}>{t('ketoan:sct.nguoi')}
              <input value={f.nguoi} onChange={(e) => set({ nguoi: e.target.value })} placeholder={t('ketoan:sct.nguoi_ph')} />
            </label>
          </>
        }
      >
        <div className="card">
          <FormTabs<Tab>
            tabs={[['all', `Tất cả (${all})`], ['draft', tabText('draft')], ['pending', tabText('pending')], ['approved', tabText('approved')], ['in_progress', tabText('in_progress')], ['done', tabText('done')], ['cancelled', tabText('cancelled')]]}
            value={tab} onChange={setTab}
          />
          <div className="row" style={{ gap: 6, padding: '8px 10px 0' }}>
            <button type="button" className={`btn btn-sm${xem === 'hanh-trinh' ? ' btn-primary' : ''}`} onClick={() => setXem('hanh-trinh')}
              title="Cây cha – con: chứng từ nào lập từ / sinh ra / thanh toán cho chứng từ nào">Hành trình</button>
            <button type="button" className={`btn btn-sm${xem === 'danh-sach' ? ' btn-primary' : ''}`} onClick={() => setXem('danh-sach')}
              title="Bảng phẳng mọi chứng từ, xuất Excel được">Danh sách</button>
            {f.coCau && <button type="button" className="btn btn-sm" title="Bỏ lọc này" onClick={() => set({ coCau: '' })}>{f.coCau[0] === 'w' ? 'Phân kho' : f.coCau[0] === 'd' ? 'Bộ phận' : 'Đơn vị'}: <b>{f.coCau.slice(2)}</b> ✕</button>}
          </div>
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {xem === 'hanh-trinh' ? (
            <HanhTrinhChungTu onOpen={setOpen} params={{ from: fq.from, to: fq.to, ...(fq.branchCode ? { branchCode: fq.branchCode } : {}), ...(fq.docType ? { docType: fq.docType } : {}),
              ...(fq.q.trim() ? { q: fq.q.trim() } : {}), ...(tab !== 'all' ? { status: tab } : {}), ...itemParams, limit: 300 }} />
          ) : q.isLoading ? <Loading /> : !rows.length ? <Empty text="Không có chứng từ nào trong kỳ theo bộ lọc này" /> : (
            <DataGrid storageKey="ht18-so-chung-tu" rows={rows} rowKey={(r) => r.docRef} onRowClick={(r) => setOpen(r.docRef)} columns={columns} exportName={`HT18-so-chung-tu-${f.from}-${f.to}`} />
          )}
        </div>
      </FilterLayout>
      {open && <ChiTiet key={open} docRef={open} onClose={() => setOpen(null)} onOpen={setOpen} />}
    </>
  );
}
