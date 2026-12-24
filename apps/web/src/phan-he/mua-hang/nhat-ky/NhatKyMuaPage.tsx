/**
 * NHẬT KÝ MUA HÀNG (MH10) — dòng thời gian sự kiện của phân hệ: cảnh báo giá / hạn mức / hoá đơn / lô, chính sách đã áp,
 * duyệt ngoại lệ, điều chuyển hạn mức, chạy tính thưởng. Máy chủ ghi mỗi sự kiện một dòng JSON vào
 * DATA_DIR/mua-hang/<tenant>/<yyyy-mm>.jsonl (không cần bảng); nút "Tải file nhật ký" xuất đúng khuôn đó.
 */
import { Fragment, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { PrintButton } from '@/components/print';
import { LOG_TEMPLATES } from '../mauIn/baoCaoMua';
import { P, toJsonl, today, type LogRow } from '../du-lieu';
import '../mua-hang.css';
// [2026-12-15 02:15 AM Võ Hoàng] PHASE-047 S047-32 — bố cục chung như MH11: thanh ThanhDanhSach (Kỳ | Tải file nhật ký · Làm mới · Bộ lọc sự kiện), giữ bảng nhật ký có dòng mở rộng (ngoại lệ đã ghi) (đóng góp)
import { ThanhDanhSach, useBoLoc, useChonDong } from '@/components/khung';
import { BangO, DongO } from '@/components/khung';
import { num } from '@/lib/format';

export const EVENT: Record<string, [string, string]> = {
  // [2026-12-20 07:45 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — tên sự kiện điều chỉnh / thay hoá đơn / xoá và lý do huỷ, theo quy tắc lịch sử điều chỉnh của Silk accounting.document-adjustment
  doc_adjusted: ['Đã được điều chỉnh', 'badge-warn'], doc_renumbered: ['Đổi số phiếu', 'badge-gray'], doc_deleted: ['Xoá phiếu', 'badge-gray'], invoice_replaced: ['Thay / điều chỉnh hoá đơn', 'badge-warn'],
  price_check: ['Lệch giá mua', 'badge-warn'], limit_check: ['Kiểm hạn mức', 'badge-warn'], invoice_mismatch: ['Đối soát hoá đơn', 'badge-warn'], lot_check: ['Lô / hạn dùng', 'badge-warn'], gift_check: ['Đối chiếu quà', 'badge-warn'],
  variants_saved: ['Cấu hình biến thể', 'badge-info'], units_thung: ['ĐVT Thùng đặt hàng', 'badge-info'], units_thung_cleanup: ['Dọn dòng Thùng trống', 'badge-warn'], policy_applied: ['Chính sách đã áp', 'badge-info'], override_approved: ['Duyệt ngoại lệ', 'badge-bad'], outside_order_approved: ['Nhập ngoài đơn', 'badge-warn'], outside_order_reviewed: ['Rà soát nhập ngoài đơn', 'badge-ok'], limit_transfer: ['Điều chuyển hạn mức', 'badge-info'], rebate_run: ['Tính thưởng', 'badge-ok'],
  cost_allocated: ['Phân bổ chi phí', 'badge-ok'], gift_received: ['Nhận quà', 'badge-ok'], policy_changed: ['Sửa chính sách', 'badge-info'],
  doc_saved: ['Ghi phiếu', 'badge-gray'], doc_submitted: ['Gửi duyệt', 'badge-gray'], doc_approved: ['Duyệt phiếu', 'badge-ok'], doc_unapproved: ['Bỏ duyệt', 'badge-gray'], doc_adjust_started: ['Lập điều chỉnh', 'badge-warn'], doc_adjust_cancelled: ['Huỷ điều chỉnh', 'badge-gray'], doc_cancelled: ['Huỷ phiếu', 'badge-gray'], demo_seeded: ['Nạp dữ liệu mẫu', 'badge-gray'], demo_cleared: ['Xoá dữ liệu mẫu', 'badge-gray'], demo_warehouses: ['Thêm kho chi nhánh mẫu', 'badge-gray'],
  invoice_created: ['Thêm hoá đơn NCC', 'badge-info'], invoice_updated: ['Sửa hoá đơn NCC', 'badge-info'], invoice_cancelled: ['Huỷ hoá đơn NCC', 'badge-gray'], invoice_imported: ['Nhập hoá đơn NCC', 'badge-info'],
  invoice_scanned: ['Quét hoá đơn (AI)', 'badge-info'], alias_learned: ['Học mã hàng NCC', 'badge-ok'], alias_deleted: ['Xoá mã đã học', 'badge-gray'],
  // [2026-12-23 05:15 PM Nguyễn Văn Thủy] LOI-HDSD-#68 — tên tiếng Việt cho các sự kiện còn hiện mã kỹ thuật (đóng góp)
  invoice_attached: ['Gắn hoá đơn vào phiếu', 'badge-info'], invoice_added: ['Thêm hoá đơn vào phiếu', 'badge-info'], invoice_removed: ['Gỡ hoá đơn khỏi phiếu', 'badge-gray'], doc_created: ['Lập phiếu', 'badge-gray'],
  policy_created: ['Thêm chính sách', 'badge-info'], policy_approved: ['Duyệt chính sách', 'badge-ok'], policy_step_approved: ['Duyệt một cấp chính sách', 'badge-ok'], policy_unapproved: ['Bỏ duyệt chính sách', 'badge-gray'], policy_deleted: ['Xoá chính sách', 'badge-gray'],
  luu_loi: ['Lưu phiếu lỗi', 'badge-warn'],
};
const money = (v: unknown) => num(Number(v ?? 0));
const daDao = (d: Record<string, any>) => (Array.isArray(d.cancelled) && d.cancelled.length ? ` (đã đảo bút toán ${d.cancelled.join(', ')})` : '');
/** Mỗi sự kiện thành một câu tiếng Việt cho kế toán đọc. */
export function brief(r: LogRow): string {
  const d = r.data as Record<string, any>;
  switch (r.event) {
    case 'doc_saved': return `Ghi phiếu — số tiền ${money(d.payable)}${d.errors || d.warnings ? `, còn ${d.errors ?? 0} lỗi, ${d.warnings ?? 0} cảnh báo` : ''}`;
    case 'doc_submitted': return `Gửi duyệt — số tiền ${money(d.payable)}`;
    case 'doc_approved': return `Duyệt phiếu, đã ghi sổ — số tiền ${money(d.payable)}${Array.isArray(d.ledger) && d.ledger.length ? ` (${d.ledger.join(', ')})` : ''}`;
    case 'doc_unapproved': return `Bỏ duyệt phiếu, huỷ chứng từ kế toán ${Array.isArray(d.cancelled) ? d.cancelled.join(', ') : ''}`;
    case 'doc_adjust_started': return d.adjustDocNo ? `Lập phiếu điều chỉnh ${d.adjustDocNo} — lý do: ${d.reason ?? ''} (phiếu này còn hiệu lực tới khi ghi sổ phiếu ${d.adjustDocNo})`
      : `Lập điều chỉnh phiếu đã ghi sổ — lý do: ${d.reason ?? ''} (sổ giữ ${Array.isArray(d.ledger) ? d.ledger.join(', ') : 'bản cũ'} tới khi duyệt bản điều chỉnh)`;
    case 'doc_adjusted': return `Được điều chỉnh bởi phiếu ${d.by ?? ''} — lý do: ${d.reason ?? ''}${daDao(d)}`;
    case 'doc_renumbered': return `Đổi số phiếu ${d.from ?? ''} → ${d.to ?? ''}`;
    case 'doc_deleted': return `Xoá phiếu chưa ghi sổ — số tiền ${money(d.total)}`;
    case 'invoice_replaced': return `Hoá đơn ${d.invoice ?? ''} ${d.quanHe === 'dieu_chinh' ? 'điều chỉnh' : 'thay thế'} cho hoá đơn ${d.goc ?? ''}`;
    case 'doc_adjust_cancelled': return `Huỷ điều chỉnh, phiếu về bản đã duyệt — lý do lúc lập: ${d.reason ?? ''}`;
    case 'doc_cancelled': return `Huỷ phiếu${d.reason ? ` — lý do: ${d.reason}` : ''}${daDao(d)}`;
    case 'outside_order_approved': return `Duyệt phiếu nhập NGOÀI ĐƠN (không theo đơn đặt) — lý do: ${d.reason ?? ''} · ${money(d.payable)}`;
    case 'outside_order_reviewed': return `Kế toán rà soát phiếu nhập ngoài đơn${d.note ? ` — ${d.note}` : ''} (lý do nhập: ${d.reason ?? ''})`;
    case 'override_approved': return `Duyệt ngoại lệ — lý do: ${d.reason ?? ''}${Array.isArray(d.credit) ? ` (${d.credit.map((c: any) => `${c.scope} vượt ${money(c.exceeded)}`).join('; ')})` : ''}`;
    case 'limit_check': return d.text ?? `${String(d.scope ?? '')}: nợ sau phiếu ${money(d.after)} / hạn mức ${money(d.limit)}, còn ${money(d.remaining)}`;
    case 'units_thung_cleanup': return `Xoá vĩnh viễn ${d.count ?? 0} dòng Thùng trống giá thừa ở Mặt hàng & giá mua của NCC (MH27)`;
    case 'units_thung': return `ĐVT Thùng (MH27): thêm Thùng ${d.added ?? 0} mã · đặt mua theo thùng ${d.defaulted ?? 0} mã${d.manual?.length ? ` · ${d.manual.length} mã sửa tay tỉ lệ` : ''}`;
    case 'variants_saved': return `Biến thể tách riêng khi phân tích đặt hàng: ${(d.before ?? []).join(', ') || '(không)'} → ${(d.after ?? []).join(', ') || '(không)'}`;
    case 'limit_transfer': return `Chuyển hạn mức nhãn ${d.brand}: ${d.from} → ${d.to}, ${money(d.amount)}`;
    case 'rebate_run': return `Tính thưởng ${d.policy}: doanh số ${money(d.base)} → ${d.rate ? `${d.rate}%` : 'theo giai đoạn'} = ${money(d.amount)}`;
    case 'cost_allocated': return `Phân bổ chi phí ${money(d.amount)} vào phiếu ${d.target} theo ${d.basis === 'qty' ? 'số lượng' : 'giá trị'}`;
    case 'gift_received': return `Nhận ${d.qty} ${d.sku === 'QT-THUNG-SUAZ' ? 'thùng sữa' : d.sku} quà ${d.source === 'ncc_extra' ? 'ngoài hợp đồng' : 'theo chương trình'}`;
    case 'policy_changed': return `Lưu chính sách ${d.code} — ${d.name ?? ''}`;
    case 'invoice_created': case 'invoice_updated': return `${r.event === 'invoice_created' ? 'Thêm' : 'Sửa'} hoá đơn NCC ${d.partnerCode} · ${money(d.total)} · ${d.lines} dòng${d.unmatched ? `, ${d.unmatched} chưa nhận diện mã` : ''}`;
    case 'invoice_cancelled': return `Huỷ hoá đơn NCC ${d.partnerCode} — lý do: ${d.reason ?? ''}`;
    case 'invoice_imported': return `Nhập hoá đơn NCC ${d.partnerCode} (${d.source}): ghi ${Array.isArray(d.saved) ? d.saved.length : 0}${Array.isArray(d.skipped) && d.skipped.length ? `, bỏ qua ${d.skipped.length}` : ''}`;
    case 'invoice_scanned': return `Quét ${d.fileName}: đọc được ${d.invoices} hoá đơn, ${d.lines} dòng`;
    case 'alias_learned': return `Học ${d.count} cách ghi mã hàng của NCC ${d.partnerCode}${Array.isArray(d.lines) ? `: ${d.lines.slice(0, 3).map((x: any) => `${x.nccName || x.nccSku} → ${x.sku}`).join('; ')}` : ''}`;
    case 'alias_deleted': return `Xoá cách ghi "${d.nccName || d.nccSku}" (${d.nccUnit}) → ${d.sku} của NCC ${d.partnerCode}`;
    case 'demo_seeded': return `Nạp ${d.documents} chứng từ mẫu (${d.errors} lỗi)`;
    case 'demo_cleared': return `Xoá ${d.documents} chứng từ mẫu`;
    case 'demo_warehouses': return `Thêm kho mặc định: ${(d.created as string[]).join(', ')}`;
    default: return d.text ?? '';
  }
}
export function NhatKyMuaPage() {
  // Lọc theo khoảng ngày (máy chủ lọc theo giờ Việt Nam); để trống = toàn bộ.
  // [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: §3g — kỳ mặc định tháng hiện tại (trước: trống = toàn bộ) (đóng góp)
  const [from, setFrom] = useState(`${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today());
  const q = useQuery({ queryKey: ['mua-hang', 'log', from, to], queryFn: () => api.get<LogRow[]>(`${P}/logs`, { from: from || undefined, to: to || undefined }) });
  const [event, setEvent] = useState('');
  const bl = useBoLoc({ event }, (v) => setEvent(v.event), { event: '' });
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => (q.data ?? []).filter((r) => !event || r.event === event).map((r, i) => ({ ...r, id: `${r.ts}-${i}` })), [q.data, event]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([toJsonl(rows)], { type: 'application/x-ndjson' }));
    const a = document.createElement('a'); a.href = url; a.download = `mua-hang-${from || to ? `${from || 'dau'}_${to || 'nay'}` : new Date().toISOString().slice(0, 7)}.jsonl`; a.click(); URL.revokeObjectURL(url);
  };
  const events = [...new Set((q.data ?? []).map((r) => r.event))];
  const ch = useChonDong(rows, (r) => r.id);
  return (
    <>
      <PageHeader title="Nhật ký mua hàng" code="MH10" helpKey="mua-hang-nhat-ky"
        subtitle="Ai làm gì, lúc nào: cảnh báo, chính sách đã áp, duyệt ngoại lệ, chuyển hạn mức, tính thưởng — tra lại được" />
      <div className="card">
        {/* [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: §3g — Tải file nhật ký vào mũi tên Thêm; In theo mẫu (trước ở đầu trang, bị ẩn cùng dòng tiêu đề) lên thanh "Đã chọn" cho các dòng đã tích; dòng đếm xuống dưới bảng (đóng góp) */}
        <ThanhDanhSach huongDan="mua-hang-nhat-ky" lamMoi={() => void q.refetch()} inDs={false}
          ky={{ from, to, onChange: (a, b) => { setFrom(a); setTo(b); } }}
          them={{ luaChon: [{ key: 'tai', label: 'Tải file nhật ký', onClick: download }] }}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <PrintButton small screen="MH10" templates={LOG_TEMPLATES}
            getDocs={() => [{ from, to, eventLabel: event ? EVENT[event]?.[0] ?? event : '', rows: ch.daChon.map((r) => ({ ts: r.ts, eventLabel: EVENT[r.event]?.[0] ?? r.event, docNo: r.docNo, user: r.user, text: brief(r) })) }]} /> }}
          boLoc={bl.boLoc(<select className="select input" style={{ width: 220 }} value={bl.nhap.event} onChange={(e) => bl.dat('event', e.target.value)}><option value="">Mọi sự kiện</option>{events.map((e) => <option key={e} value={e}>{EVENT[e]?.[0] ?? e}</option>)}</select>)} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          /* vf-ngoai-le: nhật ký có dòng mở rộng xem chi tiết tại chỗ — bảng chung chưa có dòng mở rộng — [2026-12-14 08:30 PM Võ Hoàng] PHASE-047 S047-16 (đóng góp) */
          <div className="table-wrap"><table className="grid"><thead><tr><th style={{ width: 34 }}>{ch.cot.header}</th><th style={{ width: 150 }}>Thời điểm</th><th style={{ width: 150 }}>Sự kiện</th><th style={{ width: 110 }}>Chứng từ</th><th style={{ width: 120 }}>Người</th><th>Nội dung</th></tr></thead><tbody>
            {rows.map((r) => (<Fragment key={r.id}>
              <tr onClick={() => setOpen(open === r.id ? null : r.id)} style={{ cursor: 'pointer' }}>
                <td>{ch.cot.render?.(r)}</td><td>{new Date(r.ts).toLocaleString('vi-VN')}</td><td><span className={`badge ${EVENT[r.event]?.[1] ?? 'badge-gray'}`}>{EVENT[r.event]?.[0] ?? r.event}</span></td>
                <td className="mono">{r.docNo}</td><td>{r.user}</td><td style={{ fontSize: 12.5 }}>{brief(r)}</td>
              </tr>
              {open === r.id && <tr><td colSpan={6}><Detail r={r} /></td></tr>}
            </Fragment>))}
          </tbody></table>
          <div className="muted" style={{ fontSize: 12, padding: '4px 8px' }}>{rows.length} dòng · bấm một dòng để xem chi tiết</div></div>
        )}
      </div>
    </>
  );
}

const LABEL: Record<string, string> = {
  kind: 'Loại phiếu', status: 'Trạng thái', payable: 'Số tiền', errors: 'Số lỗi', warnings: 'Số cảnh báo', level: 'Mức', text: 'Nội dung', policy: 'Chính sách',
  amount: 'Số tiền', scope: 'Phạm vi', after: 'Nợ sau phiếu', limit: 'Hạn mức', remaining: 'Còn lại', brand: 'Nhãn', from: 'Từ', to: 'Sang', reason: 'Lý do',
  base: 'Doanh số', rate: 'Mức thưởng (%)', period: 'Kỳ', basis: 'Tiêu thức', target: 'Phiếu nhập', sku: 'Mã hàng', qty: 'Số lượng', source: 'Nguồn', code: 'Mã',
};
const SKIP = new Set(['lineKey', 'kind', 'before', 'after_', 'detail', 'allocation', 'rule', 'override', 'level', 'code']);
function Detail({ r }: { r: LogRow }) {
  const d = r.data as Record<string, unknown>;
  const rows = Object.entries(d).filter(([k, v]) => !SKIP.has(k) && v !== undefined && v !== null && typeof v !== 'object');
  const ov = d.override as { by?: string; reason?: string } | undefined;
  return (
    // [2026-12-14 08:30 PM Võ Hoàng] PHASE-047 — S047-16: bảng nhãn / giá trị thô → BangO / DongO của bộ khung chung (R-VF-2) (đóng góp)
    <div style={{ maxWidth: 640 }}>
      <BangO>
        <DongO label="Thời điểm">{new Date(r.ts).toLocaleString('vi-VN')}</DongO>
        <DongO label="Người thực hiện">{r.user}</DongO>
        {r.docNo && <DongO label="Chứng từ">{r.docNo}</DongO>}
        {ov && <DongO label="Duyệt ngoại lệ">{ov.by} — {ov.reason}</DongO>}
        {rows.map(([k, v]) => <DongO key={k} label={LABEL[k] ?? k}>{typeof v === 'number' && Math.abs(v) >= 1000 ? num(v) : String(v)}</DongO>)}
        {Array.isArray(d.detail) && <DongO label="Cách tính">{(d.detail as string[]).join(' · ')}</DongO>}
      </BangO>
    </div>
  );
}
