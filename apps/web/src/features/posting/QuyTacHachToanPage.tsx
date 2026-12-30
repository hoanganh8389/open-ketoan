// [2026-11-15 Nguyễn Văn Thủy] Quy tắc hạch toán (ACC41): một màn thay Tài khoản ngầm định 133 dòng, lý do, TK theo mặt hàng (đóng góp)
/**
 * QUY TẮC HẠCH TOÁN — bên trái các nghiệp vụ; bên phải khung Nợ / Có của nghiệp vụ (bất biến, đúng như bộ định khoản), mỗi dòng sổ
 * ghi tài khoản lấy từ đâu. Đổi được: tài khoản của quy tắc (trong phạm vi đầu số, chỉ tài khoản chi tiết) và mục đích xuất.
 * Nguồn khác (hình thức thanh toán, loại kho, loại thuế) hiện để xem, sửa ở danh mục của nó. Dưới cùng: xem thử bút toán một phiếu.
 * Dữ liệu: GET /api/v1/posting/scheme; đổi TK: PUT /api/v1/posting/scheme/accounts/:key; mục đích: PUT /api/v1/posting/purposes/:code;
 * xem thử: POST /api/v1/posting/scheme/preview.
 * Lý do phiếu kế toán (nguồn "reason", vd Chênh lệch két máy bán): cặp Nợ / Có nằm trên lý do — PUT /api/v1/posting/scheme/reasons/:code.
 * Mở thẳng một nghiệp vụ: ?nghiep-vu=<mã> (vd BH17 → ?nghiep-vu=pos_cash_diff).
 */
// [2026-11-25 11:30 PM Võ Hoàng] NT-BH-042 — C3: nghiệp vụ Chênh lệch két máy bán, khai cặp Nợ / Có của lý do ngay trên màn; ?nghiep-vu= mở thẳng nghiệp vụ (đóng góp)
// [2026-12-04 Nguyễn Văn Thủy] HD — A4: chế độ Gọn chia 3 thẻ Mua vào · Xuất / nhập khác · Nghiệp vụ; mục đích mua vào (vào kho, bước sau, bắt mã hàng / khoản mục) (đóng góp)
import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { nhapLoai } from '@/lib/nhapExcel';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { ErrorBox, Field, Loading, Modal, openNextInEdit, useViewAgain } from '@/components/ui';
import { AccountPicker, ItemPicker } from '@/components/pickers';
import { useBranches } from '@/components/filters';
// [2026-12-15 11:16 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) — ThanhDanhSach thay CatalogToolbar ở cả hai chế độ; Gọn / Chi tiết thành hàng thẻ TheDanhSach;
//   chế độ Gọn: các nút "+ Lý do / Mục đích" vào Thêm ▾, ô Tìm và Mở mọi nhóm vào Bộ lọc, nút Sửa trên dòng thành việc trên dòng đã tích (đóng góp)
import { BangNho, TheDanhSach, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-24 10:50 PM Nguyễn Văn Thủy] BAN-BUON — mục "Hoá đơn bán buôn" ở cột trái: mỗi lý do bán buôn một nhóm (doanh thu, thuế đầu ra, giá vốn, thu tiền),
//   TK ngầm định khai trên chính lý do (phải thu / doanh thu / giá vốn), sửa ở hộp lý do; + Thêm lý do bán buôn điền sẵn theo lý do mẫu (đóng góp)
import { useLyDoBanBuon, type LyDoBanBuon } from '@/phan-he/ban-hang/ban-buon/lyDoBanBuon';

type Source = 'rule' | 'payment' | 'warehouse' | 'tax' | 'purpose' | 'reason';
interface SLine { side: 'debit' | 'credit'; role: string; amount: string; source: Source; key?: string; reason?: string; when?: string }
/** Lý do phiếu kế toán có trên màn: cặp Nợ / Có, phạm vi, trạng thái từng bên (missing = chưa khai, range = ngoài phạm vi). */
interface ReasonRow {
  code: string; label: string; help: string; name: string; exists: boolean; isActive: boolean; debitRange: string[]; creditRange: string[];
  debitAccount: string | null; debitName: string | null; debitStatus: string; creditAccount: string | null; creditName: string | null; creditStatus: string;
}
type QtRow = { kind: 'g'; name: string } | { kind: 'l'; name: string; i: number; l: SLine };
interface Business { code: string; name: string; docType: string; description: string; groups: { name: string; lines: SLine[] }[] }
interface Key { key: string; label: string; range: string[]; help: string; suggest: string; accountCode: string | null; accountName: string | null; status: string }
interface Src { code: string; name: string; accountCode: string | null; accountName: string | null; status: string }
interface Purpose extends Src { direction: string; isActive: boolean; sortOrder: number; toStock?: boolean; followUp?: string; requireItem?: boolean; requireCost?: boolean; stockGroup?: string | null }
interface Scheme {
  businesses: Business[];
  keys: Key[];
  sources: { paymentMethods: (Src & { isReceivable: boolean; partnerCode: string | null })[]; warehouseTypes: (Src & { owned: boolean })[]; taxCodes: (Src & { direction: string; rate: number })[]; purposes: Purpose[] };
  purposeRange: string[];
  /** Phạm vi tài khoản mục đích mua vào (0201). */
  purchaseRange?: string[];
  reasons?: ReasonRow[];
}
interface PreviewLine { accountCode: string; accountName: string; debit: number; credit: number; description: string; sku: string | null }
interface PreviewRes { ok: boolean; error?: string; entries?: { docType: string | null; docNo: string | null; lines: PreviewLine[] }[] }

// [2026-11-15 Nguyễn Văn Thủy] mục đích hiện theo nghiệp vụ: nhập kho khác = tăng kho, xuất kho không bán = giảm kho, mua hàng = quà NQUA / XQUA (đóng góp)
const purposeFor = (biz: string | undefined, p: { code: string; direction: string }) =>
  p.direction !== 'purchase' && (biz === 'purchase' ? p.code === 'NQUA' || p.code === 'XQUA' : biz === 'stock_in' ? p.direction !== 'decrease' : p.direction !== 'increase');
/** Bước sau khi ghi sổ mua (mục đích mua vào). */
const BUOC_SAU: Record<string, string> = { none: '', tool: 'Ghi tăng CCDC', fixed_asset: 'Ghi tăng TSCĐ', prepaid: 'Lập thẻ chi phí chờ phân bổ' };
const CHIEU: Record<string, string> = { decrease: 'Xuất kho', increase: 'Nhập kho', both: 'Xuất và nhập kho', purchase: 'Mua hàng' };
const AMOUNT: Record<string, string> = { goods: 'Tiền hàng', tax: 'Tiền thuế', total: 'Tổng tiền', paid: 'Số đã thu / trả', unpaid: 'Số còn nợ', cost: 'Giá vốn', discount: 'Số chiết khấu' };
const SOURCE: Record<Source, { label: string; tip: string; link?: string }> = {
  rule: { label: 'Tài khoản của quy tắc', tip: 'Đổi ngay ở đây, chỉ trong phạm vi đầu số cho phép' },
  payment: { label: 'Hình thức thanh toán', tip: 'Mỗi hình thức (tiền mặt, chuyển khoản, QR…) một tài khoản; sửa ở danh mục Hình thức thanh toán', link: '/cau-hinh/hinh-thuc-thanh-toan' },
  warehouse: { label: 'Loại kho của phân kho', tip: 'Kho trên dòng thuộc loại nào thì lấy TK kho của loại đó; loại chưa khai TK thì dùng TK dự phòng', link: '/danh-muc/loai-kho' },
  tax: { label: 'Loại thuế của dòng', tip: 'Loại thuế đã khai TK thì dùng TK đó; chưa khai thì dùng TK dự phòng', link: '/danh-muc/loai-thue' },
  purpose: { label: 'Mục đích xuất của phiếu', tip: 'Phiếu ghi mục đích nào thì lấy TK của mục đích đó; không ghi mục đích thì dùng TK dự phòng' },
  reason: { label: 'Lý do phiếu kế toán', tip: 'Dòng phiếu kế toán mang mã lý do; tài khoản Nợ / Có nằm trên lý do — đổi ngay ở đây, trong phạm vi đầu số' },
};
const STATUS_BAD: Record<string, string> = { missing: 'Chưa đặt', unknown: 'Không có trong hệ thống tài khoản', summary: 'Là TK tổng hợp — chọn TK chi tiết', range: 'Ngoài phạm vi đầu số' };
/** Tài khoản của dòng sổ lấy từ lý do. */
const reasonAcc = (l: SLine, reasons: ReasonRow[] | undefined) => {
  const r = reasons?.find((x) => x.code === l.reason);
  return r ? (l.side === 'debit' ? { code: r.debitAccount, name: r.debitName, status: r.debitStatus, r } : { code: r.creditAccount, name: r.creditName, status: r.creditStatus, r }) : null;
};
const fmt = (n: number) => (n ? n.toLocaleString('vi-VN') : '');

// [2026-11-17 10:45 AM kiennt] ACC41 — thứ tự bút toán của một nghiệp vụ: kho / giá vốn (số lượng, giá vốn tính cuối tháng) → doanh thu, giá trị → tiền (đóng góp)
// [2026-11-17 11:00 AM kiennt] ACC41 — sửa: so tên nhóm đã bỏ phần (…), nhận nhóm tiền trước, "kho" phải là một từ (trước: "khoản" bị nhận là kho) (đóng góp)
const thuTuNhom = (tenDu: string) => {
  const ten = tenDu.replace(/\s*\(.*\)$/, '').toLowerCase();
  if (/thu tiền|trả tiền|chiết khấu thanh toán|nơi (chuyển|nhận)/.test(ten)) return 2;
  if (/giá vốn|(^|\s)kho(\s|$)|nhận quà|chi nhánh (xuất|nhận)/.test(ten)) return 0;
  return 1;
};
const xepNhom = <G extends { name: string }>(gs: G[]): G[] => gs.map((g, i) => ({ g, i })).sort((a, b) => thuTuNhom(a.g.name) - thuTuNhom(b.g.name) || a.i - b.i).map((x) => x.g);

export function QuyTacHachToanPage() {
  const qmQt = useQuyenMan('he-thong.cn-cau-hinh-quy-tac-hach-toan');
  const canWrite = qmQt.co('update');
  const khoa = qmQt.lyDo('update'); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const q = useQuery({ queryKey: ['posting-scheme'], queryFn: () => api.get<Scheme>('/api/v1/posting/scheme') });
  const [params] = useSearchParams();
  const moThang = params.get('nghiep-vu');
  const [cur, setCur] = useState(moThang || 'sale');
  const [editKey, setEditKey] = useState<Key | null>(null);
  const [editReason, setEditReason] = useState<ReasonRow | null>(null);
  const [editPurpose, setEditPurpose] = useState<(Partial<Purpose> & { isNew?: boolean }) | null>(null);
  const data = q.data;
  const biz = data?.businesses.find((b) => b.code === cur);
  const keys = useMemo(() => new Map((data?.keys ?? []).map((k) => [k.key, k])), [data]);
  const kOf = (l: SLine) => (l.key ? keys.get(l.key) : undefined);
  const missing = (data?.keys ?? []).filter((k) => k.status !== 'ok');
  const sources = useMemo(() => new Set(biz?.groups.flatMap((g) => g.lines.map((l) => l.source)) ?? []), [biz]);
  // [2026-11-17 Nguyễn Văn Thủy] hai chế độ: Gọn (mặc định — Loại · TK Nợ · TK Có · Sửa) và Chi tiết (khung Nợ / Có, nguồn, xem thử) (đóng góp)
  const [chiTiet, setChiTiet] = useState(() => { if (moThang) return true; try { return localStorage.getItem('acc41-xem') === 'chi-tiet'; } catch { return false; } });
  const doiXem = (v: boolean) => { setChiTiet(v); try { localStorage.setItem('acc41-xem', v ? 'chi-tiet' : 'gon'); } catch { /* bỏ qua */ } };
  const nutXem = (
    <TheDanhSach ds={[['gon', 'Gọn'], ['chi-tiet', 'Chi tiết']] as const} chon={chiTiet ? 'chi-tiet' : 'gon'} onChon={(k) => doiXem(k === 'chi-tiet')} />
  );
  if (!chiTiet) return (
    <>
      {/* [2026-11-17 10:45 AM kiennt] ACC41 — nút Gọn / Chi tiết cùng một chỗ ở cả hai chế độ (đóng góp) */}
      {/* [2026-11-17 10:50 AM kiennt] ACC41 — thanh nút như màn danh mục: Gọn / Chi tiết bên trái, Nạp · Xuất · In bên phải (đóng góp) */}
      <PageHeader title="Tài khoản ngầm định" code="ACC41" helpKey="quy-tac-hach-toan" />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading || !data ? <Loading /> : <GonView data={data} canWrite={canWrite} nutXem={nutXem} onRefresh={() => q.refetch()} onPurpose={setEditPurpose} />}
      {editPurpose && data && <PurposeDialog p={editPurpose} range={data.purposeRange} buyRange={data.purchaseRange ?? data.purposeRange} onClose={() => setEditPurpose(null)} />}
    </>
  );

  return (
    <>
      <PageHeader title="Tài khoản ngầm định" code="ACC41" subtitle="Mỗi nghiệp vụ ghi Nợ gì, Có gì, tài khoản lấy từ đâu" helpKey="quy-tac-hach-toan" />
      <div className="card" style={{ marginBottom: 8 }}>{nutXem}<ThanhDanhSach huongDan="quy-tac-hach-toan" lamMoi={() => void q.refetch()} /></div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {missing.length > 0 && (
        <div className="alert alert-warn" style={{ marginBottom: 8 }} title="Chứng từ dùng tới tài khoản chưa đặt sẽ báo lỗi khi ghi sổ">
          Còn {missing.length} tài khoản của quy tắc chưa đúng: {missing.map((k) => k.label).join(', ')}.
        </div>
      )}
      {q.isLoading || !data ? <Loading /> : (
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 12, alignItems: 'start' }}>
          <div className="card" style={{ padding: 0 }}>
            <div className="qt-head" title="Các nghiệp vụ hệ thống tự hạch toán từ chứng từ">Nghiệp vụ</div>
            {data.businesses.map((b) => (
              <button key={b.code} className={`qt-biz ${b.code === cur ? 'on' : ''}`} onClick={() => setCur(b.code)} title={b.description}>
                {b.name}<small title="Loại chứng từ gửi vào cổng nhận chứng từ">{b.docType}</small>
              </button>
            ))}
          </div>
          <div>
            {biz && (
              <div className="card" style={{ padding: 0 }}>
                <div className="qt-head"><b>{biz.name}</b> <span className="muted" title="Loại chứng từ (docType) ở cổng nhận chứng từ">· {biz.docType}</span></div>
                <div className="muted" style={{ padding: '6px 10px' }}>{biz.description}</div>
                {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                <BangNho<QtRow>
                  rows={xepNhom(biz.groups).flatMap((g): QtRow[] => [{ kind: 'g', name: g.name }, ...g.lines.map((l, i): QtRow => ({ kind: 'l', name: g.name, i, l }))])}
                  rowKey={(r) => (r.kind === 'g' ? r.name : `${r.name}-${r.i}`)}
                  rowKind={(r) => (r.kind === 'g' ? 'group' : 'data')}
                  groupLabel={(r) => <span title="Nhóm dòng sổ">{r.name}</span>}
                  columns={[
                    { key: 'side', header: <span title="Nợ hay Có">Bên</span>, title: 'Bên', value: (r) => (r.kind === 'l' ? (r.l.side === 'debit' ? 'Nợ' : 'Có') : ''), render: (r) => (r.kind === 'l' ? <span className={`qt-side ${r.l.side}`} title={r.l.side === 'debit' ? 'Ghi Nợ' : 'Ghi Có'}>{r.l.side === 'debit' ? 'Nợ' : 'Có'}</span> : null) },
                    { key: 'role', header: <span title="Dòng sổ này để làm gì">Dòng sổ</span>, title: 'Dòng sổ', value: (r) => (r.kind === 'l' ? r.l.role : ''), render: (r) => (r.kind === 'l' ? <span title={kOf(r.l)?.help ?? r.l.role}>{r.l.role}</span> : null) },
                    { key: 'amount', header: <span title="Lấy khoản tiền nào của chứng từ">Số tiền</span>, title: 'Số tiền', className: 'muted', value: (r) => (r.kind === 'l' ? AMOUNT[r.l.amount] ?? r.l.amount : ''), render: (r) => (r.kind === 'l' ? <span title="Khoản tiền lấy từ chứng từ">{AMOUNT[r.l.amount] ?? r.l.amount}</span> : null) },
                    { key: 'source', header: <span title="Tài khoản lấy từ nguồn nào">Lấy theo</span>, title: 'Lấy theo', value: (r) => (r.kind === 'l' ? SOURCE[r.l.source].label : ''), render: (r) => (r.kind === 'l' ? <span title={SOURCE[r.l.source].tip}>{SOURCE[r.l.source].label}{r.l.reason ? <span className="muted mono"> {r.l.reason}</span> : null}</span> : null) },
                    { key: 'account', header: <span title="Tài khoản đang dùng">Tài khoản</span>, title: 'Tài khoản', noSort: true, render: (r) => {
                      if (r.kind !== 'l') return null;
                      const l = r.l;
                      const k = kOf(l);
                      const bad = l.source === 'rule' && k && k.status !== 'ok';
                      return <span title={bad ? STATUS_BAD[k!.status] : k?.help}>
                        {l.source === 'reason' ? (() => {
                          const a = reasonAcc(l, data.reasons);
                          const sai = !a || a.status !== 'ok';
                          return <span className={sai ? 'text-danger' : ''} title={sai ? (a?.status === 'missing' ? 'Chưa khai tài khoản' : STATUS_BAD[a?.status ?? 'missing']) : a?.r.help}>
                            <b className="mono">{a?.code ?? '—'}</b> {a?.status === 'missing' ? 'Chưa khai tài khoản' : sai ? STATUS_BAD[a!.status] ?? a?.name : a?.name}
                          </span>;
                        })() : l.source === 'rule' ? (
                          <span className={bad ? 'text-danger' : ''}><b className="mono">{k?.accountCode ?? '—'}</b> {k?.accountName ?? (bad ? STATUS_BAD[k!.status] : '')}</span>
                        ) : (
                          <span className="muted">theo danh sách bên dưới{k ? <> · dự phòng <b className="mono" title={k.label}>{k.accountCode ?? '—'}</b></> : null}</span>
                        )}
                      </span>;
                    } },
                    { key: 'when', header: <span title="Khi nào có dòng này; trống = luôn có">Khi nào</span>, title: 'Khi nào', className: 'muted', value: (r) => (r.kind === 'l' ? r.l.when ?? '' : ''), render: (r) => (r.kind === 'l' ? <span title="Khi nào có dòng này">{r.l.when ?? ''}</span> : null) },
                    { key: 'act', header: '', noSort: true, noFilter: true, noExport: true, render: (r) => {
                      if (r.kind !== 'l') return null;
                      const l = r.l;
                      const k = kOf(l);
                      return <>{l.source === 'rule' && k && <button className="btn btn-sm" disabled={!canWrite} title={`Đổi tài khoản — chỉ chọn trong ${k.range.join(', ')}`} onClick={() => setEditKey(k)}>Đổi</button>}
                        {l.source === 'reason' && reasonAcc(l, data.reasons) && <button className="btn btn-sm" disabled={!!khoa} title={khoa ?? 'Đổi cặp Nợ / Có của lý do'} onClick={() => setEditReason(reasonAcc(l, data.reasons)!.r)}>Đổi</button>}</>;
                    } },
                  ]}
                />
                <div className="muted" style={{ padding: '6px 10px', fontSize: 12 }} title="Khung Nợ / Có là nguyên tắc cố định của phần mềm">
                  Khung Nợ / Có cố định. Chỉ đổi tài khoản, trong phạm vi đầu số; tài khoản phải là tài khoản chi tiết.
                </div>
              </div>
            )}

            {sources.has('payment') && <SourceTable title="Hình thức thanh toán" link={SOURCE.payment.link!} rows={data.sources.paymentMethods.map((m) => ({ ...m, note: m.isReceivable ? 'ghi nợ (không phải tiền)' : m.partnerCode ? `thu hộ, đối tượng ${m.partnerCode}` : '' }))} />}
            {sources.has('warehouse') && <SourceTable title="Loại kho" link={SOURCE.warehouse.link!} rows={data.sources.warehouseTypes.map((w) => ({ ...w, note: w.owned ? '' : 'không tính giá vốn (hàng giữ hộ)' }))} fallback={keys.get('inventory')} />}
            {sources.has('tax') && <SourceTable title="Loại thuế" link={SOURCE.tax.link!} rows={data.sources.taxCodes.filter((t) => (biz?.docType.startsWith('purchase') ? t.direction !== 'output' : t.direction !== 'input')).map((t) => ({ ...t, note: `${t.rate}%` }))} fallback={keys.get(biz?.docType.startsWith('purchase') ? 'tax_input' : 'tax_output')} />}
            {sources.has('purpose') && (
              <div className="card" style={{ padding: 0, marginTop: 12 }}>
                <div className="qt-head" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <b title="Phiếu xuất kho không bán / điều chỉnh kho ghi mục đích nào thì lấy TK của mục đích đó">Mục đích xuất</b>
                  <button className="btn btn-sm btn-primary" style={{ marginLeft: 'auto' }} disabled={!canWrite} onClick={() => setEditPurpose({ isNew: true, direction: biz?.code === 'stock_in' ? 'increase' : 'decrease', isActive: true })} title="Thêm một mục đích xuất">Thêm</button>
                </div>
                <>
                {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                <BangNho rows={data.sources.purposes.filter((p) => purposeFor(biz?.code, p))} rowKey={(p) => String(p.code)} rowClassName={(p) => p.isActive ? '' : 'muted'} columns={[
                  { key: 'code', header: <span title="Mã gửi kèm phiếu (purposeCode)">Mã</span>, title: 'Mã', className: 'mono', render: (p) => <span title="Mã mục đích">{p.code}</span> },
                  { key: 'name', header: <span title="Tên mục đích">Mục đích</span>, title: 'Mục đích', render: (p) => <span title={p.name}>{p.name}</span> },
                  { key: 'direction', header: <span title="Dùng cho phiếu giảm kho, tăng kho hay cả hai">Dùng cho</span>, title: 'Dùng cho', render: (p) => <span title="Chiều phiếu">{p.direction === 'decrease' ? 'Giảm kho' : p.direction === 'increase' ? 'Tăng kho' : 'Cả hai'}</span> },
                  { key: 'accountCode', header: <span title="Tài khoản đối ứng">Tài khoản</span>, title: 'Tài khoản', render: (p) => <span title={STATUS_BAD[p.status] ?? p.accountName ?? ''}><b className="mono">{p.accountCode}</b> {p.accountName}</span> },
                  { key: 'isActive', header: <span title="Đang dùng / ngừng dùng">Trạng thái</span>, title: 'Trạng thái', render: (p) => <span title="Ngừng dùng thì phiếu mới không chọn được">{p.isActive ? 'Đang dùng' : 'Ngừng dùng'}</span> },
                  { key: 'nut', header: '', noFilter: true, noSort: true, noExport: true, render: (p) => <><button className="btn btn-sm" disabled={!canWrite} onClick={() => setEditPurpose(p)} title="Sửa mục đích">Sửa</button></> },
                ]} />
                </>
                <div className="muted" style={{ padding: '6px 10px', fontSize: 12 }}>Không ghi mục đích: giảm kho vào <b className="mono">{keys.get('stock_shortage')?.accountCode}</b>, tăng kho vào <b className="mono">{keys.get('stock_surplus')?.accountCode}</b> (chờ xử lý).</div>
              </div>
            )}

            {sources.has('reason') && <ReasonCard reasons={data.reasons ?? []} codes={biz?.groups.flatMap((g) => g.lines.map((l) => l.reason ?? '')) ?? []} canWrite={canWrite} onEdit={setEditReason} />}

            {biz && !sources.has('reason') && <PreviewCard biz={biz} scheme={data} />}

            <div className="card" style={{ padding: 0, marginTop: 12 }}>
              <div className="qt-head" title="Toàn bộ tài khoản của quy tắc — mỗi khoá dùng ở một hoặc nhiều nghiệp vụ">Tất cả tài khoản của quy tắc</div>
              <>
              {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
              <BangNho rows={data.keys} rowKey={(k) => String(k.key)} columns={[
                { key: 'label', header: <span title="Vai trò">Tài khoản của</span>, title: 'Tài khoản của', render: (k) => <span title={k.help}>{k.label}</span> },
                { key: 'range', header: <span title="Đầu số được chọn">Phạm vi</span>, title: 'Phạm vi', className: 'mono muted', render: (k) => <span title="Chỉ chọn tài khoản chi tiết trong các đầu số này">{k.range.join(', ')}</span> },
                { key: 'accountCode', header: <span title="Tài khoản đang dùng">Tài khoản</span>, title: 'Tài khoản', render: (k) => <span className={k.status !== 'ok' ? 'text-danger' : ''} title={STATUS_BAD[k.status] ?? k.accountName ?? ''}><b className="mono">{k.accountCode ?? '—'}</b> {k.accountName ?? STATUS_BAD[k.status]}</span> },
                { key: 'key', header: <span title="Dùng ở nghiệp vụ nào">Dùng ở</span>, title: 'Dùng ở', className: 'muted', render: (k) => <span title="Nghiệp vụ dùng tài khoản này">{data.businesses.filter((b) => b.groups.some((g) => g.lines.some((l) => l.key === k.key))).map((b) => b.name).join(', ') || 'Màn mua hàng'}</span> },
                { key: 'nut', header: '', noFilter: true, noSort: true, noExport: true, render: (k) => <><button className="btn btn-sm" disabled={!canWrite} onClick={() => setEditKey(k)} title="Đổi tài khoản">Đổi</button></> },
              ]} />
              </>
            </div>
          </div>
        </div>
      )}
      {editKey && <KeyDialog k={editKey} onClose={() => setEditKey(null)} />}
      {editReason && <ReasonDialog r={editReason} onClose={() => setEditReason(null)} />}
      {editPurpose && data && <PurposeDialog p={editPurpose} range={data.purposeRange} buyRange={data.purchaseRange ?? data.purposeRange} onClose={() => setEditPurpose(null)} />}
      <style>{`
        .qt-head { padding: 8px 10px; border-bottom: 1px solid var(--border, #dfe4ec); font-weight: 600; }
        .qt-biz { display: block; width: 100%; text-align: left; background: none; border: 0; border-left: 3px solid transparent; padding: 8px 10px; cursor: pointer; font: inherit; }
        .qt-biz small { display: block; color: var(--muted, #6b7686); font-size: 11px; }
        .qt-biz:hover, .qt-biz.on { background: var(--hover, #eef3fc); }
        .qt-biz.on { border-left-color: var(--nav, #2457B3); font-weight: 600; }
        .qt-grp td { background: var(--subtle, #f4f6fa); font-weight: 600; font-size: 12px; }
        .qt-side { display: inline-block; width: 32px; text-align: center; border-radius: 4px; color: #fff; font-size: 12px; font-weight: 700; }
        .qt-side.debit { background: #c0392b; } .qt-side.credit { background: #1e7a46; }
      `}</style>
    </>
  );
}

/** Dòng nguồn sai tài khoản: không có dự phòng mà tài khoản chưa đặt / không có / tổng hợp. Có dự phòng thì bút toán dùng dự phòng. */
const isBad = (r: Src, fallback?: Key) => !fallback && ['missing', 'unknown', 'summary'].includes(r.status);

function SourceTable({ title, link, rows, fallback }: { title: string; link: string; rows: (Src & { note?: string })[]; fallback?: Key }) {
  const bad = rows.filter((r) => isBad(r, fallback)).length;
  const [open, setOpen] = useState(bad > 0);
  const accs = [...new Set(rows.map((r) => r.accountCode).filter(Boolean))];
  return (
    <div className="card" style={{ padding: 0, marginTop: 12 }}>
      <div className="qt-head" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <b title={`Tài khoản lấy theo ${title.toLowerCase()} — sửa ở danh mục`}>{title}</b>
        <span className="muted" style={{ fontWeight: 400 }} title="Số dòng và các tài khoản đang dùng">
          {rows.length} dòng · TK {accs.slice(0, 6).join(', ')}{accs.length > 6 ? '…' : ''}{bad ? <span className="text-danger"> · {bad} dòng sai TK</span> : null}
        </span>
        <button className="btn btn-sm btn-ghost" style={{ marginLeft: 'auto' }} onClick={() => setOpen((x) => !x)} title={open ? 'Thu gọn danh sách' : 'Xem từng dòng'}>{open ? 'Thu gọn' : 'Xem'}</button>
        <Link to={link} style={{ fontWeight: 400 }} title="Mở danh mục để sửa">Sửa ở danh mục</Link>
      </div>
      {open && (
        <>
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={rows} rowKey={(r) => r.code} columns={[
            { key: 'code', header: <span title="Mã">Mã</span>, title: 'Mã', className: 'mono', render: (r) => <span title="Mã">{r.code}</span> },
            { key: 'name', header: <span title="Tên">Tên</span>, title: 'Tên', render: (r) => <span title={r.name}>{r.name}</span> },
            { key: 'accountCode', header: <span title="Tài khoản">Tài khoản</span>, title: 'Tài khoản', render: (r) => (
              <span title={STATUS_BAD[r.status] ?? r.accountName ?? ''} className={isBad(r, fallback) ? 'text-danger' : ''}>
                {r.accountCode && r.status === 'ok' ? <><b className="mono">{r.accountCode}</b> {r.accountName}</>
                  : r.accountCode && fallback ? <span className="muted" title="Tài khoản của dòng là tài khoản tổng hợp / không dùng được: bút toán ghi vào tài khoản dự phòng">{r.accountCode} → dự phòng <b className="mono">{fallback.accountCode ?? '—'}</b></span>
                  : r.accountCode ? <><b className="mono">{r.accountCode}</b> {STATUS_BAD[r.status] ?? r.accountName}</>
                  : <span className="muted">dự phòng {fallback?.accountCode ?? '—'}</span>}
              </span>
            ) },
            { key: 'note', header: <span title="Ghi chú">Ghi chú</span>, title: 'Ghi chú', className: 'muted', render: (r) => <span title="Ghi chú">{r.note ?? ''}</span> },
          ]} />
        </>
      )}
    </div>
  );
}

function KeyDialog({ k, onClose }: { k: Key; onClose: () => void }) {
  const qc = useQueryClient();
  const [acc, setAcc] = useState(k.accountCode ?? '');
  const m = useMutation({
    mutationFn: () => api.put(`/api/v1/posting/scheme/accounts/${encodeURIComponent(k.key)}`, { accountCode: acc }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['posting-scheme'] }); onClose(); },
  });
  return (
    <Modal small title={`Tài khoản: ${k.label}`} onClose={onClose} helpKey="quy-tac-hach-toan"
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={!acc || acc === k.accountCode || m.isPending} title={!acc || acc === k.accountCode ? 'Chọn tài khoản khác tài khoản đang dùng rồi bấm Ghi' : m.isPending ? 'Đang ghi…' : 'Ghi tài khoản mới'} onClick={() => m.mutate()}>Ghi</button></>}>
      <ErrorBox error={m.error ? errorText(m.error) : null} />
      <p className="muted" style={{ marginTop: 0 }}>{k.help}</p>
      <Field label="Tài khoản" hint={`Chỉ tài khoản chi tiết trong ${k.range.join(', ')}`}>
        <AccountPicker postingOnly prefixes={k.range} value={acc} onChange={setAcc} />
      </Field>
      <p className="muted" style={{ fontSize: 12 }}>Áp dụng cho chứng từ ghi sổ từ bây giờ và chứng từ ghi lại. Bút toán đã ghi không tự đổi.</p>
    </Modal>
  );
}

/** [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — liên kết khai báo: mục đích mua ↔ NHÓM của danh mục hàng hoá, dịch vụ khai mục đích này (thay Loại hàng — 0222) (đóng góp) */
function useLoaiTheoMucDich() {
  const q = useQuery({ queryKey: ['item-classes', 'group'], staleTime: 60_000, queryFn: () => api.get<{ code: string; name: string; isActive: boolean; purchasePurposeCode?: string | null }[]>('/api/v1/item-classes/group') });
  return useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of q.data ?? []) if (t.isActive && t.purchasePurposeCode) m.set(t.purchasePurposeCode, [...(m.get(t.purchasePurposeCode) ?? []), t.name]);
    return m;
  }, [q.data]);
}
/** Gợi ý mã mục đích mua từ tên: MUA- + chữ đầu mỗi từ (bỏ dấu). */
const goiYMa = (ten: string) => {
  const t = ten.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 8);
  return t ? `MUA-${t}` : '';
};

/** Phân loại mục đích mua: một lựa chọn quyết định nhập kho, hạch toán tiếp, ràng buộc dòng và phạm vi TK Nợ. */
const LOAI_MUA: { k: string; ten: string; tk: string[]; follow: string; stock: boolean; item: boolean; cost: boolean }[] = [
  { k: 'kho', ten: 'Nhập kho (hàng, vật tư, CCDC)', tk: ['15'], follow: 'none', stock: true, item: true, cost: false },
  { k: 'ccdc', ten: 'CCDC dùng ngay (phân bổ dần)', tk: ['242'], follow: 'tool', stock: false, item: false, cost: true },
  { k: 'tscd', ten: 'Tài sản cố định', tk: ['211', '213', '241'], follow: 'fixed_asset', stock: false, item: false, cost: true },
  { k: 'cptt', ten: 'Chi phí chờ phân bổ (phân bổ dần)', tk: ['242'], follow: 'prepaid', stock: false, item: false, cost: true },
  { k: 'cp', ten: 'Chi phí trong kỳ', tk: ['62', '63', '641', '642', '811'], follow: 'none', stock: false, item: false, cost: true },
];
const loaiCua = (toStock?: boolean, followUp?: string) =>
  toStock ? 'kho' : followUp === 'tool' ? 'ccdc' : followUp === 'fixed_asset' ? 'tscd' : followUp === 'prepaid' ? 'cptt' : 'cp';

/**
 * Hộp mục đích. Mua hàng: Mã · Tên · Phân loại · TK Nợ, dòng bút toán ngay dưới để kế toán đối chiếu.
 * Xuất, nhập kho khác: loại phiếu + TK đối ứng.
 * [2026-12-04 05:58 PM Nguyễn Văn Thủy] HD — gọn: bỏ "Hạch toán tiếp" + 3 ô tích, thay bằng một ô Phân loại; hiện bút toán (đóng góp)
 */
export function PurposeDialog({ p, range, buyRange, onClose }: { p: Partial<Purpose> & { isNew?: boolean }; range: string[]; buyRange: string[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({
    code: p.code ?? '', name: p.name ?? '', direction: p.direction ?? 'decrease', accountCode: p.accountCode ?? '', isActive: p.isActive ?? true,
    loai: loaiCua(p.toStock, p.followUp), stockGroup: p.stockGroup ?? (p.isNew ? '15' : ''),
  });
  const [thu, setThu] = useState(false);
  const [maTay, setMaTay] = useState(!p.isNew);
  const set = (x: Partial<typeof v>) => setV((o) => ({ ...o, ...x }));
  const buy = v.direction === 'purchase';
  const loaiDung = useLoaiTheoMucDich().get(v.code.trim().toUpperCase()) ?? [];
  const L = LOAI_MUA.find((x) => x.k === v.loai) ?? LOAI_MUA[LOAI_MUA.length - 1]!;
  const tkMua = L.tk.filter((t) => buyRange.some((r) => t.startsWith(r) || r.startsWith(t)));
  const canBlank = buy && L.stock;
  const m = useMutation({
    mutationFn: () => api.put(`/api/v1/posting/purposes/${encodeURIComponent(v.code.trim().toUpperCase())}`, {
      name: v.name, direction: v.direction, accountCode: canBlank ? null : v.accountCode || null, isActive: v.isActive,
      ...(buy ? { toStock: L.stock, followUp: L.follow, requireItem: L.item, requireCost: L.cost, stockGroup: L.stock ? v.stockGroup.trim() || null : null } : {}),
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['posting-scheme'] }); void qc.invalidateQueries({ queryKey: ['posting-purposes'] }); onClose(); },
  });
  const loi = { code: !v.code.trim() ? 'Nhập mã' : null, name: !v.name.trim() ? 'Nhập tên' : null, accountCode: !v.accountCode && !canBlank ? 'Chọn tài khoản' : null, stockGroup: canBlank && !v.stockGroup ? 'Chọn nhóm TK kho' : null };
  const ghi = () => { setThu(true); if (!loi.code && !loi.name && !loi.accountCode && !loi.stockGroup) m.mutate(); };
  const doiLoai = (k: string) => {
    const n = LOAI_MUA.find((x) => x.k === k)!;
    set({ loai: k, accountCode: n.tk.some((t) => v.accountCode.startsWith(t)) ? v.accountCode : '' });
  };
  const buSau = BUOC_SAU[L.follow];
  return (
    <Modal small title={p.isNew ? (buy ? 'Thêm mục đích mua hàng' : 'Thêm mục đích xuất, nhập kho') : `Mục đích ${p.code}`} onClose={onClose} viewFirst={!p.isNew} helpKey="quy-tac-hach-toan"
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={m.isPending} title={m.isPending ? 'Đang ghi…' : 'Ghi'} onClick={ghi}>Ghi</button></>}>
      <ErrorBox error={m.error ? errorText(m.error) : null} />
      <Field label="Mã (*)" error={thu ? loi.code : null} truong="code">
        <input className="input" value={v.code} disabled={!p.isNew} title={p.isNew ? 'Mã mục đích' : 'Mã đã phát sinh không đổi được'} onChange={(e) => { setMaTay(true); set({ code: e.target.value.toUpperCase() }); }} placeholder={buy ? 'Tự gợi ý theo tên' : 'HUY'} />
      </Field>
      <Field label="Tên mục đích (*)" error={thu ? loi.name : null} truong="name">
        <input className="input" value={v.name} onChange={(e) => set({ name: e.target.value, ...(p.isNew && buy && !maTay ? { code: goiYMa(e.target.value) } : {}) })} placeholder={buy ? 'Mua CCDC sử dụng ngay' : 'Hủy hàng hỏng'} />
      </Field>
      {buy ? (
        <Field label="Phân loại">
          <select className="input" value={v.loai} onChange={(e) => doiLoai(e.target.value)}>
            {LOAI_MUA.map((x) => <option key={x.k} value={x.k}>{x.ten}</option>)}
          </select>
        </Field>
      ) : (
        <Field label="Loại phiếu">
          <select className="input" value={v.direction} onChange={(e) => set({ direction: e.target.value })}>
            <option value="decrease">Xuất kho</option><option value="increase">Nhập kho</option><option value="both">Xuất và nhập kho</option>
          </select>
        </Field>
      )}
      {/* [2026-12-05 02:00 PM Nguyễn Văn Thủy] HD — mục đích nhập kho: nhóm TK kho (0210) — phân kho của phiếu phải thuộc nhóm (đóng góp) */}
      {canBlank && (
        <Field label="Nhóm TK kho (*)" error={thu ? loi.stockGroup : null} truong="stockGroup" hint="TK kho của hàng mua theo mục đích này. Kho không quyết định TK: ghi sổ theo TK kho của Quy tắc hạch toán — nhóm khác TK đó thì phiếu mua báo chặn">
          <select className="input" value={v.stockGroup} onChange={(e) => set({ stockGroup: e.target.value })}>
            {!v.stockGroup && <option value="">— Chọn —</option>}<option value="156">156 · Hàng hoá</option><option value="152,1532">152, 1532 · Nguyên vật liệu, bao bì</option><option value="1531">1531 · Công cụ dụng cụ</option>
            {v.stockGroup && !['156', '152,1532', '1531'].includes(v.stockGroup) && <option value={v.stockGroup}>{v.stockGroup}</option>}
          </select>
        </Field>
      )}
      {!canBlank && (
        <Field label={buy ? 'TK Nợ (*)' : 'TK đối ứng (*)'} error={thu ? loi.accountCode : null} truong="accountCode">
          <AccountPicker postingOnly prefixes={buy ? (tkMua.length ? tkMua : buyRange) : range} value={v.accountCode} onChange={(c) => set({ accountCode: c })} />
        </Field>
      )}
      {buy && (
        <div className="full muted" style={{ paddingTop: 2 }}>
          Bút toán: Nợ {canBlank ? `TK kho (nhóm ${v.stockGroup || '156'})` : v.accountCode || L.tk.join('/')}, 1331 / Có 331{buSau ? ` · ${buSau}` : ''}
        </div>
      )}
      {buy && (
        <div className="full muted" title="Nhóm hàng (DM11) khai mục đích này: phiếu nhập chọn mục đích khác với nhóm thì Trợ lý nhắc">
          Nhóm hàng dùng: {loaiDung.length ? loaiDung.join(', ') : 'chưa có'} · <Link to="/danh-muc/phan-loai-hang">Danh mục hàng hoá, dịch vụ ›</Link>
        </div>
      )}
      {!p.isNew && (
        <label className="full row" style={{ gap: 6 }} title="Ngừng dùng: chứng từ mới không chọn được">
          <input type="checkbox" checked={v.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Đang dùng
        </label>
      )}
    </Modal>
  );
}

/** Xem thử: dựng một chứng từ mẫu của nghiệp vụ, gửi xem thử (không lưu), hiện bút toán. */
function PreviewCard({ biz, scheme }: { biz: Business; scheme: Scheme }) {
  const branches = useBranches().data ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const isPurchase = biz.docType.startsWith('purchase');
  const taxes = scheme.sources.taxCodes.filter((t) => (isPurchase ? t.direction !== 'output' : t.direction !== 'input'));
  const methods = scheme.sources.paymentMethods;
  const purposes = scheme.sources.purposes.filter((p) => p.isActive && purposeFor(biz.code, p));
  const [f, setF] = useState({ branch: '', sku: '', amount: 100000, tax: '', cost: 70000, method: '', paid: 0, purpose: '', gift: false });
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  const branch = f.branch || branches[0]?.code || '';
  const tax = taxes.find((t) => t.code === f.tax) ?? taxes.find((t) => t.rate > 0) ?? taxes[0];
  const taxAmount = Math.round(f.amount * (tax?.rate ?? 0) / 100);
  const supported = ['sale', 'sale_return', 'purchase', 'purchase_return', 'stock_out', 'stock_in', 'customer_payment', 'supplier_payment'].includes(biz.code);
  const m = useMutation({
    mutationFn: () => {
      const base = { docKey: 'xem-thu', version: 1, branchCode: branch, docNo: 'XEM-THU', docDate: today };
      const line = { lineKey: '1', sku: f.sku, name: f.sku, unit: '', qty: 1 };
      const method = f.method || methods.find((x) => !x.isReceivable)?.code || '';
      const pays = f.paid > 0 && method ? [{ methodCode: method, amount: f.paid }] : [];
      let doc: Record<string, unknown>;
      if (biz.code === 'stock_out' || biz.code === 'stock_in') {
        doc = { ...base, docType: 'stock_adjustment', direction: biz.code === 'stock_in' ? 'increase' : 'decrease', ...(f.purpose ? { purposeCode: f.purpose } : {}), lines: [{ ...line, amount: f.cost }], totals: { total: f.cost } };
      } else if (biz.code === 'customer_payment' || biz.code === 'supplier_payment') {
        doc = { ...base, docType: biz.code, methodCode: method, lines: [], totals: { total: f.amount } };
      } else {
        doc = { ...base, docType: biz.docType, lines: [{ ...line, amountBeforeTax: f.amount, taxCode: tax?.code ?? '', taxAmount, ...(f.gift ? { isGift: true } : {}), ...(biz.docType === 'sale' ? { cost: f.cost } : {}) }],
          payments: pays, totals: { beforeTax: f.amount, tax: taxAmount, total: f.amount + taxAmount }, ...(biz.docType.endsWith('_return') ? { originalDocKey: 'xem-thu-goc' } : {}) };
      }
      return api.post<PreviewRes>('/api/v1/posting/scheme/preview', { document: doc });
    },
  });
  const r = m.data;
  return (
    <div className="card" style={{ padding: 0, marginTop: 12 }}>
      <div className="qt-head" title="Gửi thử một phiếu mẫu theo quy tắc hiện tại — không lưu, không ghi sổ">Xem thử bút toán</div>
      {!supported ? <div className="muted" style={{ padding: 10 }}>Nghiệp vụ này cần hai chi nhánh: xem bút toán ở chứng từ thật (Định khoản tự động — xem trước).</div> : (
        <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 12, padding: 10 }}>
          <div>
            <Field label="Chi nhánh"><select className="input" value={branch} onChange={(e) => set({ branch: e.target.value })}>{branches.map((b) => <option key={b.code} value={b.code}>{b.code} - {b.name}</option>)}</select></Field>
            {!['customer_payment', 'supplier_payment'].includes(biz.code) && <Field label="Mã hàng"><ItemPicker value={f.sku} onChange={(c) => set({ sku: c })} /></Field>}
            {['stock_out', 'stock_in'].includes(biz.code) ? (
              <>
                <Field label="Mục đích"><select className="input" value={f.purpose} onChange={(e) => set({ purpose: e.target.value })}><option value="">(không ghi — chờ xử lý)</option>{purposes.map((p) => <option key={p.code} value={p.code}>{p.code} - {p.name}</option>)}</select></Field>
                <Field label="Giá trị (giá vốn)"><input className="input" type="number" value={f.cost} onChange={(e) => set({ cost: Number(e.target.value) })} /></Field>
              </>
            ) : ['customer_payment', 'supplier_payment'].includes(biz.code) ? (
              <>
                <Field label="Hình thức"><select className="input" value={f.method} onChange={(e) => set({ method: e.target.value })}>{methods.filter((x) => !x.isReceivable).map((x) => <option key={x.code} value={x.code}>{x.code} - {x.name}</option>)}</select></Field>
                <Field label="Số tiền"><input className="input" type="number" value={f.amount} onChange={(e) => set({ amount: Number(e.target.value) })} /></Field>
              </>
            ) : (
              <>
                <Field label="Tiền hàng"><input className="input" type="number" value={f.amount} onChange={(e) => set({ amount: Number(e.target.value) })} /></Field>
                <Field label="Loại thuế"><select className="input" value={tax?.code ?? ''} onChange={(e) => set({ tax: e.target.value })}>{taxes.map((t) => <option key={t.code} value={t.code}>{t.code} - {t.name}</option>)}</select></Field>
                {biz.docType === 'sale' && <><Field label="Giá vốn"><input className="input" type="number" value={f.cost} onChange={(e) => set({ cost: Number(e.target.value) })} /></Field>
                  <label className="row" style={{ gap: 6, marginBottom: 6 }}><input type="checkbox" checked={f.gift} onChange={(e) => set({ gift: e.target.checked })} /> Dòng hàng tặng</label></>}
                <Field label={isPurchase ? 'Trả ngay' : biz.docType === 'sale' ? 'Thu ngay' : 'Trả lại tiền'} hint="0 = ghi công nợ"><input className="input" type="number" value={f.paid} onChange={(e) => set({ paid: Number(e.target.value) })} /></Field>
                {f.paid > 0 && <Field label="Hình thức"><select className="input" value={f.method} onChange={(e) => set({ method: e.target.value })}>{methods.filter((x) => !x.isReceivable).map((x) => <option key={x.code} value={x.code}>{x.code} - {x.name}</option>)}</select></Field>}
              </>
            )}
            <button className="btn btn-primary" disabled={m.isPending || !branch || (!f.sku && !['customer_payment', 'supplier_payment'].includes(biz.code))} onClick={() => m.mutate()} title="Chạy thử định khoản, không lưu gì">Xem thử</button>
          </div>
          <div>
            <ErrorBox error={m.error ? errorText(m.error) : r && !r.ok ? r.error ?? 'Không xem thử được' : null} />
            {r?.ok && r.entries?.map((e, i) => {
              const no = e.lines.reduce((s, l) => s + l.debit, 0); const co = e.lines.reduce((s, l) => s + l.credit, 0);
              return (
                <div key={i} style={{ marginBottom: 8 }}>
                  {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                  <div title="Bút toán sẽ ghi" style={{ fontWeight: 600, margin: '2px 0 4px' }}>{e.docType === 'customer_payment' || e.docType === 'supplier_payment' ? 'Phiếu thu / chi kèm' : 'Bút toán'}</div>
                  <BangNho rows={e.lines} rowKey={(l, j) => String(j)} footerLabel={false} columns={[
                    { key: 'accountCode', header: <span title="Tài khoản">Tài khoản</span>, title: 'Tài khoản', render: (l) => <span title={l.accountName}><b className="mono">{l.accountCode}</b> {l.accountName}</span>,
                      footer: () => <span className={no === co ? 'text-success' : 'text-danger'} title="Tổng Nợ phải bằng tổng Có">{no === co ? 'Cân' : 'Lệch'}</span> },
                    { key: 'description', header: <span title="Diễn giải">Diễn giải</span>, title: 'Diễn giải', className: 'muted', render: (l) => <span title={l.description}>{l.description}</span> },
                    { key: 'debit', header: <span title="Nợ">Nợ</span>, title: 'Nợ', className: 'num', render: (l) => fmt(l.debit), footer: () => <b>{fmt(no)}</b> },
                    { key: 'credit', header: <span title="Có">Có</span>, title: 'Có', className: 'num', render: (l) => fmt(l.credit), footer: () => <b>{fmt(co)}</b> },
                  ]} />
                </div>
              );
            })}
            {r?.ok && !r.entries?.length && <div className="muted">Không có bút toán (chứng từ 0 đồng, hoặc giá vốn chờ tính cuối tháng).</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * CHẾ ĐỘ GỌN — trái: nhóm nghiệp vụ; phải: bảng Nghiệp vụ · TK Nợ · TK Có dạng cây. Dòng cha chỉ để nhóm (không ghi sổ),
 * mặc định thu gọn; dòng con là nhóm dòng sổ của nghiệp vụ, mục đích hoặc lý do — bấm đúp sửa tài khoản trong hộp nhỏ.
 * Cách nhóm bám bảng nghiệp vụ của kế toán (tài liệu quy trình mua – bán – kho): Kho = Nhập kho · Xuất kho · Điều chỉnh, kiểm kê · HO – BO.
 * [2026-12-04 Nguyễn Văn Thủy] HD — cây nghiệp vụ, cột "Nghiệp vụ", nút "Thêm mục đích", tìm cả dòng con (đóng góp)
 */
// [2026-12-07 07:00 PM Nguyễn Văn Thủy] HT — ACC41 làm lại (tài liệu 45): mỗi thành phần hạch toán một dòng Nợ / Có (không gộp "a; b"), cột Trạng thái
// riêng (không chèn chữ vào tên), bấm tên xem — nút Sửa sửa nhanh, MỘT form chung cho quy tắc / mục đích / lý do; phạm vi TK do lõi giữ, chỉ hiện (đóng góp)
type GonKind = 'nhom' | 'pair' | 'purpose' | 'reason' | 'asset' | 'bb';
/** Nhóm, loại tài sản (ACC37) — TK khấu hao / phân bổ khai ở đó, ACC41 chỉ hiện và sửa đúng bản ghi ấy (không cấu hình thêm). */
interface TsLoai { code: string; name: string; kind: 'fixed_asset' | 'tool' | 'prepaid'; assetAccount: string | null; depreciationAccount: string; expenseAccount: string; usefulLifeMonths: number | null; parentCode: string | null; isActive: boolean }
type TrangThai = 'ok' | 'missing' | 'confirm' | 'off';
const TRANG_THAI: Record<TrangThai, { text: string; cls: string; tip: string }> = {
  ok: { text: 'Đang dùng', cls: '', tip: 'Đã có tài khoản, chứng từ tự điền' },
  missing: { text: 'Chưa thiết lập', cls: 'text-danger', tip: 'Chưa có tài khoản — chứng từ phải chọn tay, hoặc ghi sổ báo thiếu' },
  confirm: { text: 'Chờ xác nhận', cls: 'text-warn', tip: 'Tài khoản là TK tổng hợp, ngoài phạm vi hoặc chưa có trong hệ thống tài khoản — kế toán xác nhận lại' },
  off: { text: 'Ngừng dùng', cls: 'muted', tip: 'Không hiện ở chứng từ mới; chứng từ cũ giữ nguyên' },
};
interface GonRow {
  id: string; title: string; no: string; co: string; kind: GonKind; cha?: string; soCon?: number; tt: TrangThai;
  /** Thành phần của quy tắc: dòng Nợ / dòng Có (một bên có thể trống). */
  noLine?: SLine; coLine?: SLine; when?: string; docType?: string;
  /** Lọc TK: các đầu TK được chọn ở chứng từ (do lõi giữ). */
  locNo?: string; locCo?: string;
  purpose?: Purpose; reason?: ReasonRow; muted?: boolean; ts?: TsLoai;
  /** BAN-BUON: dòng của một lý do bán buôn (mục Hoá đơn bán buôn). */
  bb?: LyDoBanBuon;
}
const LOAI_CT: Record<string, string> = {
  purchase: 'Phiếu nhập mua', purchase_return: 'Phiếu trả hàng nhà cung cấp', sale: 'Phiếu bán', sale_return: 'Phiếu khách trả hàng', stock_adjustment: 'Phiếu nhập / xuất kho',
  stock_in: 'Phiếu nhập kho', stock_out: 'Phiếu xuất kho', transfer: 'Phiếu chuyển kho', customer_payment: 'Phiếu thu', supplier_payment: 'Phiếu chi', cash_transfer: 'Phiếu chuyển tiền', manual_journal: 'Phiếu điều chỉnh kế toán',
};
const loaiCtCua = (biz?: Business) => (biz ? LOAI_CT[biz.code] ?? LOAI_CT[biz.docType] ?? biz.name : '');
/** Tách khung một nhóm dòng sổ thành các cặp Nợ / Có: 1 Nợ – n Có, n Nợ – 1 Có, còn lại ghép theo số tiền. */
function tachCap(lines: SLine[]): { no?: SLine; co?: SLine; role: string }[] {
  const d = lines.filter((l) => l.side === 'debit'); const c = lines.filter((l) => l.side === 'credit');
  if (d.length === 1 && c.length) return c.map((x) => ({ no: d[0], co: x, role: x.role }));
  if (c.length === 1 && d.length) return d.map((x) => ({ no: x, co: c[0], role: x.role }));
  const out: { no?: SLine; co?: SLine; role: string }[] = []; const dung = new Set<number>();
  for (const x of d) { const j = c.findIndex((y, i) => !dung.has(i) && y.amount === x.amount); if (j >= 0) { dung.add(j); out.push({ no: x, co: c[j], role: x.role }); } else out.push({ no: x, role: x.role }); }
  c.forEach((y, i) => { if (!dung.has(i)) out.push({ co: y, role: y.role }); });
  return out;
}
/** Trạng thái một bên: TK của quy tắc (kể cả TK kho, TK thuế ngầm định) theo trạng thái khoá; bên theo danh mục khác coi như đã có. */
const ttBen = (l: SLine | undefined, keys: Map<string, Key>): TrangThai => {
  if (!l || !l.key || !['rule', 'warehouse', 'tax'].includes(l.source)) return 'ok';
  const st = keys.get(l.key)?.status;
  return !st || st === 'ok' || st === 'fallback' ? 'ok' : st === 'missing' ? 'missing' : 'confirm';
};
/** Nhóm cho thêm lý do (nghiệp vụ mở rộng) và phạm vi tự suy: nhập / xuất kho khác dùng mục đích tăng / giảm kho, mua dùng mục đích mua vào. */
const THEM_O: Record<string, { direction: 'increase' | 'decrease' | 'purchase'; toStock?: boolean }> = {
  'Nhập kho khác': { direction: 'increase' }, 'Xuất kho khác': { direction: 'decrease' },
  'Mua vào theo mục đích': { direction: 'purchase', toStock: false },
};
/** Tên bên của nhóm dòng sổ (chuyển kho, chuyển tiền): ghi rõ kho gửi / kho nhận, nơi chuyển / nơi nhận tiền. */
const TEN_BEN: Record<string, string> = { 'Chi nhánh xuất': 'Kho gửi', 'Chi nhánh nhận (khi xác nhận nhận hàng)': 'Kho nhận', 'Nơi chuyển': 'Nơi chuyển tiền', 'Nơi nhận': 'Nơi nhận tiền' };
const TS_LOC_CP = '154;241;627;632;641;642;811';
// [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — nút thêm mỗi nhóm một tên riêng (trước đây hai nút cùng ghi "Mục đích mua") (đóng góp)
const NHAN_THEM: Record<string, string> = { 'Mua vào theo mục đích': 'Mục đích mua', 'Nhập kho khác': 'Lý do nhập', 'Xuất kho khác': 'Lý do xuất' };
const xauHon = (a: TrangThai, b: TrangThai): TrangThai => (['off', 'missing', 'confirm', 'ok'].find((x) => x === a || x === b) as TrangThai);
type NhomId = 'mua' | 'ban' | 'bb' | 'kho' | 'tien' | 'ts';
/** Nguồn một dòng con: nhóm dòng sổ của nghiệp vụ (mã + tên nhóm bắt đầu bằng), mục đích (lọc), lý do của nghiệp vụ, khoá tài khoản. */
type Nguon = { ts: TsLoai['kind'] } | { biz: string; grp?: string; boKhoChung?: true } | { md: (p: Purpose) => boolean } | { lyDo: string } | { khoa: string; ten: string; side: 'debit' | 'credit' };
/** Mục đích thuộc "Điều chỉnh, kiểm kê" (thừa / thiếu đã xác định cách xử lý); mục đích nhận quà NCC thuộc nhóm Mua hàng. */
const MD_KIEM_KE = new Set(['MAT', 'THUA-TN', 'THIEU-BT', 'THIEU-CP']);
const MD_NHAN_QUA = new Set(['NQUA']);
const CAY: Record<NhomId, { ten: string; nguon: Nguon[] }[]> = {
  mua: [
    // [2026-12-08 02:30 PM Nguyễn Văn Thủy] HT — mục đích mua (một mục đích ở đầu phiếu mua, cùng form mua hàng) chia 3 nhóm như ô chọn trên phiếu:
    //   nhập kho (Nợ TK kho, bắt buộc phân kho) · không qua kho (CCDC dùng ngay, TSCĐ, chờ phân bổ) · dịch vụ, chi phí — hai nhóm sau Nợ TK của
    //   mục đích là gợi ý, kế toán sửa được từng dòng trên phiếu (đóng góp)
    // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — một nhóm "Mua vào theo mục đích": đúng các mục đích hiện ở ô Mục đích mua của phiếu (đang dùng);
    //   mục đích ngừng dùng ẩn; thêm mục đích ở đây là phiếu mua, MH22 có ngay (đóng góp)
    { ten: 'Mua vào theo mục đích', nguon: [{ md: (p) => p.direction === 'purchase' && p.isActive }, { biz: 'purchase', grp: 'Hàng vào kho', boKhoChung: true }] },
    { ten: 'Nhận hàng tặng nhà cung cấp', nguon: [{ biz: 'purchase', grp: 'Nhận quà' }, { md: (p) => MD_NHAN_QUA.has(p.code) }] },
    { ten: 'Thanh toán ngay', nguon: [{ biz: 'purchase', grp: 'Trả tiền ngay' }] },
    { ten: 'Trả hàng nhà cung cấp', nguon: [{ biz: 'purchase_return', grp: 'Hàng ra kho' }, { biz: 'purchase_return', grp: 'Chênh lệch' }] },
    { ten: 'Chiết khấu, thưởng cuối kỳ', nguon: [{ biz: 'purchase_return', grp: 'Thưởng' }] },
  ],
  ban: [
    { ten: 'Bán hàng', nguon: [{ biz: 'sale' }] },
    { ten: 'Hàng bán trả lại', nguon: [{ biz: 'sale_return' }] },
  ],
  bb: [], // BAN-BUON: nhóm sinh theo lý do bán buôn (nhomBb)
  kho: [
    { ten: 'Nhập kho khác', nguon: [{ biz: 'stock_in' }, { md: (p) => (p.direction === 'increase' || p.direction === 'both') && !MD_KIEM_KE.has(p.code) && !MD_NHAN_QUA.has(p.code) }] },
    { ten: 'Xuất kho khác', nguon: [{ biz: 'stock_out' }, { md: (p) => p.direction === 'decrease' && !MD_KIEM_KE.has(p.code) }] },
    { ten: 'Điều chỉnh, kiểm kê', nguon: [
      { khoa: 'stock_shortage', ten: 'Hàng thiếu chưa rõ nguyên nhân', side: 'debit' },
      { khoa: 'stock_surplus', ten: 'Hàng thừa chưa rõ nguyên nhân', side: 'credit' },
      { md: (p) => MD_KIEM_KE.has(p.code) },
    ] },
    { ten: 'Điều chuyển kho, HO – BO', nguon: [{ biz: 'transfer' }] },
  ],
  ts: [
    { ten: 'Khấu hao TSCĐ', nguon: [{ ts: 'fixed_asset' }] },
    { ten: 'Phân bổ CCDC', nguon: [{ ts: 'tool' }] },
    { ten: 'Phân bổ chi phí chờ phân bổ', nguon: [{ ts: 'prepaid' }] },
  ],
  tien: [
    { ten: 'Thu tiền khách hàng', nguon: [{ biz: 'customer_payment' }] },
    { ten: 'Trả tiền nhà cung cấp', nguon: [{ biz: 'supplier_payment' }] },
    { ten: 'Chuyển tiền', nguon: [{ biz: 'cash_transfer' }] },
    { ten: 'Chênh lệch két máy bán', nguon: [{ lyDo: 'pos_cash_diff' }] },
  ],
};
const NHOM: { id: NhomId; label: string }[] = [
  { id: 'mua', label: 'Mua hàng' }, { id: 'ban', label: 'Bán hàng' }, { id: 'bb', label: 'Hoá đơn bán buôn' }, { id: 'kho', label: 'Kho' }, { id: 'tien', label: 'Tiền và công nợ' }, { id: 'ts', label: 'CCDC, TSCĐ' },
];
const NGUON_NGAN: Record<Source, string> = { rule: '', payment: '111/112', warehouse: 'theo loại kho', tax: 'theo loại thuế', purpose: 'theo mục đích', reason: 'theo lý do' };
// [2026-12-07 Nguyễn Văn Thủy] HT — kho không quyết định TK (tài liệu 45): chỗ nào trước ghi "theo loại kho" nay hiện thẳng TK kho của quy tắc (đóng góp)
const tkCua = (l: SLine, keys: Map<string, Key>) => ((l.source === 'rule' || l.source === 'tax') && l.key && keys.get(l.key)?.accountCode ? keys.get(l.key)!.accountCode! : l.source === 'warehouse' ? keys.get('inventory')?.accountCode ?? '' : NGUON_NGAN[l.source]);
const locCua = (l: SLine | undefined, keys: Map<string, Key>) => (!l ? '' : l.source === 'payment' ? '111;112;113'
  : (keys.get(l.source === 'warehouse' ? 'inventory' : l.key ?? '')?.range ?? []).join(';'));
const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];
const boDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

function GonView({ data, canWrite, nutXem, onRefresh, onPurpose }: { data: Scheme; canWrite: boolean; nutXem: React.ReactNode; onRefresh: () => unknown; onPurpose: (p: Partial<Purpose> & { isNew?: boolean }) => void }) {
  const khoa = useQuyenMan('he-thong.cn-cau-hinh-quy-tac-hach-toan').lyDo('update'); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, khoá kèm lý do (đóng góp)
  const { t } = useT();
  const exportRef = useRef<(() => void) | null>(null);
  const nb = useNutBang();
  const [nhapExcel, setNhapExcel] = useState(false);
  const [nhom, setNhom] = useState<NhomId>(() => { try { return (localStorage.getItem('acc41-nhom') as NhomId) || 'mua'; } catch { return 'mua'; } });
  const chonNhom = (n: NhomId) => { setNhom(n); setMo(new Set()); try { localStorage.setItem('acc41-nhom', n); } catch { /* nuot-loi: trình duyệt chặn lưu thì chỉ không nhớ nhóm */ } };
  const [mo, setMo] = useState<Set<string>>(new Set());
  const [moHet, setMoHet] = useState(false);
  const [tim, setTim] = useState('');
  const keys = useMemo(() => new Map(data.keys.map((k) => [k.key, k])), [data]);
  const tsQ = useQuery({ queryKey: ['asset-categories'], queryFn: () => api.get<TsLoai[]>('/api/v1/asset-categories'), staleTime: 60_000 });
  const bbQ = useLyDoBanBuon();
  /** BAN-BUON: hộp lý do bán buôn — null đóng, {} thêm mới, lý do = sửa. */
  const [themBb, setThemBb] = useState<LyDoBanBuon | Record<string, never> | null>(null);
  const payable = keys.get('payable')?.accountCode ?? '';
  const kho = keys.get('inventory')?.accountCode ?? '';
  const locKho = (keys.get('inventory')?.range ?? []).join(';');
  // TK động theo hình thức thanh toán: bảng hiện "Theo HTTT", hộp xem liệt kê từng hình thức → TK đang khai
  const hien = (l?: SLine) => (!l ? '' : l.source === 'payment' ? 'Theo HTTT' : tkCua(l, keys));
  const locPay = (keys.get('payable')?.range ?? []).join(';');
  const locMd = (p: Purpose) => ((p.direction === 'purchase' ? data.purchaseRange ?? data.purposeRange : data.purposeRange) ?? []).join(';');

  /** Dòng con của một nhóm cha (theo nguồn), không trùng: mỗi thành phần hạch toán một dòng. */
  const conCua = (cha: string, nguon: Nguon[]): GonRow[] => {
    const out: GonRow[] = [];
    const seen = new Set<string>();
    const add = (r: GonRow) => { if (!seen.has(r.id)) { seen.add(r.id); out.push(r); } };
    const capRow = (id: string, title: string, no: SLine | undefined, co: SLine | undefined, docType: string, when?: string): GonRow => ({
      id, cha, title, kind: 'pair', noLine: no, coLine: co, when, docType,
      no: hien(no), co: hien(co), locNo: locCua(no, keys), locCo: locCua(co, keys), tt: xauHon(ttBen(no, keys), ttBen(co, keys)) });
    for (const n of nguon) {
      if ('ts' in n) {
        for (const c of (tsQ.data ?? []).filter((x) => x.kind === n.ts && !(tsQ.data ?? []).some((y) => y.parentCode === x.code))) {
          add({ id: `ts|${c.code}`, cha, title: c.name, kind: 'asset', ts: c, muted: !c.isActive, docType: n.ts === 'fixed_asset' ? 'Bảng tính khấu hao' : 'Bảng phân bổ',
            no: c.expenseAccount, co: c.depreciationAccount, locNo: TS_LOC_CP, locCo: n.ts === 'fixed_asset' ? '214' : '242',
            tt: !c.isActive ? 'off' : !c.expenseAccount || !c.depreciationAccount ? 'missing' : 'ok' });
        }
        continue;
      }
      if ('biz' in n) {
        const b = data.businesses.find((x) => x.code === n.biz);
        if (!b) continue;
        for (const g of xepNhom(b.groups)) {
          if (n.grp && !g.name.startsWith(n.grp)) continue;
          if (g.lines.some((l) => l.source === 'reason')) continue;
          const tieuDe = g.name.replace(/\s*\(.*\)$/, '');
          const caps = tachCap(g.lines);
          // dòng TK theo mục đích đã có ở dòng mục đích — không lặp (VD quà NCC)
          const nhan = TEN_BEN[g.name];
          caps.filter((c) => c.no?.source !== 'purpose' && c.co?.source !== 'purpose')
            // mua nhập kho: dòng TK kho chung trùng bản chất với từng mục đích mua nhập kho (cùng Nợ TK kho / Có phải trả) — chỉ hiện ở mục đích
            // [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: dấu boKhoChung ở dòng khai nguồn, không so tên nhóm
            .filter((c) => !(n.boKhoChung && c.no?.source === 'warehouse'))
            .forEach((c, i) => add(capRow(`${b.code}|${g.name}|${i}`, caps.length === 1 ? (nhan ?? tieuDe) : nhan ? `${nhan}: ${c.role.toLowerCase()}` : c.role, c.no, c.co, loaiCtCua(b), c.no?.when ?? c.co?.when)));
        }
      } else if ('md' in n) {
        for (const p of data.sources.purposes.filter(n.md)) {
          // mục đích nhập kho đòi nhóm TK kho khác TK kho của quy tắc (152 / 153): phiếu mua đang chặn → không hiện ở màn Gọn
          if (!p.accountCode && p.toStock && p.stockGroup && !p.stockGroup.split(',').some((g) => kho.startsWith(g.trim()))) continue;
          const tk = p.direction === 'purchase' && p.toStock !== false ? kho : p.accountCode ?? (p.toStock ? kho : '');
          const tt: TrangThai = !p.isActive ? 'off' : !tk ? 'missing' : p.status !== 'ok' && p.status !== 'fallback' && p.accountCode ? 'confirm' : 'ok';
          add({ id: `md|${p.code}`, cha, title: p.name, kind: 'purpose', purpose: p, muted: !p.isActive, tt,
            docType: p.direction === 'purchase' ? 'Phiếu nhập mua / hoá đơn mua' : p.direction === 'increase' ? 'Phiếu nhập kho' : 'Phiếu xuất kho',
            no: p.direction === 'increase' ? kho : tk, co: p.direction === 'purchase' ? payable : p.direction === 'increase' ? tk : kho,
            locNo: p.direction === 'increase' || (p.direction === 'purchase' && p.toStock !== false) ? locKho : p.toStock ? locKho : locMd(p), locCo: p.direction === 'purchase' ? locPay : p.direction === 'increase' ? locMd(p) : locKho });
        }
      } else if ('lyDo' in n) {
        const b = data.businesses.find((x) => x.code === n.lyDo);
        for (const r of (data.reasons ?? []).filter((x) => b?.groups.some((g) => g.lines.some((l) => l.reason === x.code)))) {
          const tt: TrangThai = r.debitStatus === 'missing' || r.creditStatus === 'missing' ? 'missing' : r.debitStatus !== 'ok' || r.creditStatus !== 'ok' ? 'confirm' : 'ok';
          add({ id: `ly-do|${r.code}`, cha, title: r.label, no: r.debitAccount ?? '', co: r.creditAccount ?? '', locNo: r.debitRange.join(';'), locCo: r.creditRange.join(';'), kind: 'reason', reason: r, tt, docType: 'Phiếu kế toán' });
        }
      } else {
        const k = keys.get(n.khoa);
        if (!k) continue;
        const ben: SLine = { side: n.side, role: n.ten, amount: 'cost', source: 'rule', key: n.khoa };
        const khoLine: SLine = { side: n.side === 'debit' ? 'credit' : 'debit', role: 'Hàng trong kho', amount: 'cost', source: 'warehouse', key: 'inventory' };
        add(capRow(`khoa|${n.khoa}`, n.ten, n.side === 'debit' ? ben : khoLine, n.side === 'credit' ? ben : khoLine, 'Phiếu kiểm kê'));
      }
    }
    return out;
  };
  /** BAN-BUON: mỗi lý do bán buôn một nhóm — dòng doanh thu, thuế đầu ra, giá vốn, thu tiền; TK phải thu / doanh thu / giá vốn là TK của chính lý do. */
  const nhomBb = (): { ten: string; con: GonRow[] }[] => (bbQ.data ?? []).map((r) => {
    const ten = `${r.name} (${r.code})`;
    const thue = keys.get('tax_output')?.accountCode ?? 'theo loại thuế';
    const ct = 'Chứng từ bán buôn (BH32)';
    const dong = (id: string, title: string, no: string | undefined, co: string | undefined, can: boolean[]): GonRow => ({
      id: `bb|${r.code}|${id}`, cha: ten, title, kind: 'bb', bb: r, no: no ?? '', co: co ?? '', docType: ct, muted: !r.isActive,
      tt: !r.isActive ? 'off' : can.some((x) => !x) ? 'missing' : 'ok' });
    return { ten, con: [
      dong('dt', `Doanh thu${r.noiBo ? ' nội bộ' : ''}`, r.tk.debit, r.tk.revenue, [Boolean(r.tk.debit), Boolean(r.tk.revenue)]),
      dong('thue', 'Thuế GTGT đầu ra', r.tk.debit, thue, [Boolean(r.tk.debit)]),
      dong('gv', `Giá vốn hàng bán${r.noiBo ? ' (bằng tiền hàng, ghi ngay)' : ''}`, r.tk.cogs, kho, [Boolean(r.tk.cogs)]),
      dong('tt', 'Thu tiền / phải thu', 'Theo HTTT', r.tk.debit, [Boolean(r.tk.debit)]),
    ] };
  });
  const nhomCua = (id: NhomId) => (id === 'bb' ? nhomBb() : CAY[id].map((g) => ({ ten: g.ten, con: conCua(g.ten, g.nguon) })));
  const cay = useMemo(() => nhomCua(nhom), [data, nhom, keys, tsQ.data, bbQ.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const dem = useMemo(() => Object.fromEntries(NHOM.map((g) => [g.id, nhomCua(g.id).reduce((t, x) => t + x.con.length, 0)])), [data, keys, tsQ.data, bbQ.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = boDau(tim.trim());
  const khop = (r: GonRow) => !q || boDau(`${r.title} ${r.no} ${r.co} ${r.cha ?? ''}`).includes(q);
  const rows: GonRow[] = cay.flatMap((g) => {
    const con = g.con.filter(khop);
    if (q && !con.length && !boDau(g.ten).includes(q)) return [];
    const dangMo = moHet || Boolean(q) || mo.has(g.ten);
    const cha: GonRow = { id: `nhom|${g.ten}`, title: g.ten, no: '', co: '', kind: 'nhom', soCon: g.con.length, tt: g.con.reduce<TrangThai>((t, x) => (x.tt === 'off' ? t : xauHon(t, x.tt)), 'ok') };
    return [cha, ...(dangMo ? (q ? con : g.con) : [])];
  });
  const doiMo = (ten: string) => setMo((s) => { const n = new Set(s); if (n.has(ten)) n.delete(ten); else n.add(ten); return n; });
  const [xem, setXem] = useState<GonRow | null>(null);
  const moDong = (r: GonRow, sua = false) => { if (r.kind === 'nhom') return; if (r.kind === 'bb') { setThemBb(r.bb ?? null); return; } if (sua) openNextInEdit(); setXem(r); };
  const cols: Column<GonRow>[] = [
    { key: 'title', header: 'Nghiệp vụ / mục đích', width: 420, render: (r) => (
      <button type="button" className={`acc41-ten${r.muted ? ' muted' : ''}`} onClick={() => moDong(r)} title="Xem">{r.title}</button>) },
    { key: 'no', header: 'TK Nợ', type: 'code', width: 150 },
    { key: 'co', header: 'TK Có', type: 'code', width: 150 },
    { key: 'tt', header: 'Trạng thái', width: 120, value: (r) => (r.kind === 'nhom' ? '' : TRANG_THAI[r.tt].text),
      render: (r) => (r.kind === 'nhom' ? null : <span className={TRANG_THAI[r.tt].cls} title={TRANG_THAI[r.tt].tip}>{TRANG_THAI[r.tt].text}</span>) },
  ];
  const ch = useChonDong(useMemo(() => rows.filter((r) => r.kind !== 'nhom'), [rows]), (r) => r.id);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ tim, moHet }, (v) => { setTim(v.tim); setMoHet(v.moHet); setMo(new Set()); ch.boChon(); }, { tim: '', moHet: false });
  const [themMd, setThemMd] = useState<GonRow | null>(null);
  /** Thêm lý do ngay ở nhóm đang xem: phạm vi (chiều, nhập kho hay không) tự theo nhóm — người dùng không chọn lại. */
  const themLyDo = (ten: string) => {
    const o = THEM_O[ten];
    if (!o) return;
    if (o.direction === 'purchase') {
      // cùng một hộp với Sửa: mua nhập kho → Nợ TK kho của quy tắc; mua không qua kho → chọn TK Nợ
      setThemMd({ id: 'moi', cha: ten, title: '', kind: 'purpose', tt: 'ok', no: o.toStock ? kho : '', co: payable, docType: 'Phiếu nhập mua / hoá đơn mua',
        locNo: o.toStock ? locKho : locMd({ direction: 'purchase' } as Purpose), locCo: locPay,
        purpose: { code: '', name: '', direction: 'purchase', isActive: true, sortOrder: 0, accountCode: null, accountName: null, status: 'missing', toStock: o.toStock, requireItem: o.toStock, followUp: 'none', isNew: true } as Purpose & { isNew: boolean } });
      return;
    }
    setThemMd({ id: 'moi', cha: ten, title: '', kind: 'purpose', tt: 'ok', no: '', co: '', docType: o.direction === 'increase' ? 'Phiếu nhập kho' : 'Phiếu xuất kho',
      locNo: o.direction === 'increase' ? locKho : (data.purposeRange ?? []).join(';'), locCo: o.direction === 'increase' ? (data.purposeRange ?? []).join(';') : locKho,
      purpose: { code: '', name: '', direction: o.direction, isActive: true, sortOrder: 0, accountCode: null, accountName: null, status: 'missing', isNew: true } as Purpose & { isNew: boolean } });
  };
  const xuat = () => { const cu = moHet; setMoHet(true); setTimeout(() => { exportRef.current?.(); setMoHet(cu); }, 60); };
  // Xuất Excel: mở mọi nhóm trước rồi mới xuất (như nút Xuất cũ); Thiết lập cột nối thẳng với bảng
  const xuatNut = useRef<(() => void) | null>(null);
  xuatNut.current = xuat;
  const bang = { xuat: xuatNut, cot: nb.cot };
  const luaChonThem = canWrite ? [...CAY[nhom].filter((g) => THEM_O[g.ten]).map((g) => ({ key: g.ten, label: NHAN_THEM[g.ten] ?? g.ten, onClick: () => themLyDo(g.ten) })),
    ...(nhom === 'bb' ? [{ key: 'ly-do-ban-buon', label: 'Lý do bán buôn', onClick: () => setThemBb({}) }] : [])] : [];
  return (
    <div className="acc41-gon">
      <div className="card acc41-nhom">
        {NHOM.map((g) => (
          <button key={g.id} className={g.id === nhom ? 'on' : ''} onClick={() => chonNhom(g.id)} title={g.label}>{g.label}<span>{dem[g.id]}</span></button>
        ))}
      </div>
      <div className="card acc41-md">
        {nutXem}
        <ThanhDanhSach huongDan="quy-tac-hach-toan"
          them={luaChonThem.length ? { luaChon: luaChonThem } : undefined}
          lamMoi={() => void onRefresh()}
          nhapExcel={() => setNhapExcel(true)}
          bang={bang}
          boLoc={bl.boLoc(<>
            <Field label={t('ketoan:action.search')}><input className="input" value={bl.nhap.tim} onChange={(e) => bl.dat('tim', e.target.value)} placeholder="Tìm chứng từ, tài khoản…" /></Field>
            <label className="checkbox"><input type="checkbox" checked={bl.nhap.moHet} onChange={(e) => bl.dat('moHet', e.target.checked)} /> Mở mọi nhóm</label>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!khoa} title={khoa ?? (t('ketoan:hint.select_row'))} onClick={() => mot && moDong(mot, true)}>{t('modal.edit')}</button>
          </> }} />
        <DataGrid compact columnsRef={nb.cot} storageKey="acc41-gon-v5" exportName="tai-khoan-ngam-dinh" exportRef={exportRef} rows={rows} rowKey={(r) => r.id} columns={[ch.cot, ...cols]}
          rowKind={(r) => (r.kind === 'nhom' ? 'group' : 'data')}
          groupLabel={(r) => {
            const dangMo = moHet || Boolean(q) || mo.has(r.title);
            return <button type="button" className={`acc41-cha${r.tt === 'missing' ? ' text-danger' : ''}`} onClick={() => doiMo(r.title)} title={dangMo ? 'Thu gọn' : 'Mở'}>
              <span className="acc41-mui">{dangMo ? '▾' : '▸'}</span>{r.title}<span className="muted"> ({r.soCon})</span></button>;
          }}
          onRowDoubleClick={(r) => moDong(r)} footerLabel={false} emptyText={q ? 'Không có nghiệp vụ, tài khoản khớp từ tìm' : undefined} />
      </div>
      {xem && xem.kind === 'asset' && <FormTaiSan row={xem} onClose={() => setXem(null)} />}
      {xem && xem.kind !== 'asset' && <FormNghiepVu row={xem} phanHe={NHOM.find((g) => g.id === nhom)?.label ?? ''} keys={keys} data={data} onClose={() => setXem(null)} />}
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('tai-khoan-ngam-dinh')!} onClose={() => setNhapExcel(false)} />}
      {themBb && <FormLyDoBanBuon lyDo={'code' in themBb ? (themBb as LyDoBanBuon) : undefined} daCo={bbQ.data ?? []} onClose={() => setThemBb(null)} />}
      {themMd && <FormNghiepVu row={themMd} phanHe={NHOM.find((g) => g.id === nhom)?.label ?? ''} keys={keys} data={data} onClose={() => setThemMd(null)} />}
      {/* [2026-12-19 09:28 AM Võ Hoàng] PHASE-047 — S047-45 đợt 3: cỡ chữ lưới thu gọn áp cả lưới lõi (.bz-grid.bz-grid-compact) (đóng góp) */}
      {/* [2026-12-21 04:49 PM Võ Hoàng] PHASE-047 — S047-45 đợt 4: bỏ nhánh .dgrid.compact của lưới app đã gỡ (đóng góp) */}
      <style>{`
        .acc41-gon { display: grid; grid-template-columns: 190px minmax(0, 1fr); gap: 10px; align-items: start; }
        .acc41-nhom { padding: 4px 0; }
        .acc41-nhom button { display: flex; width: 100%; justify-content: space-between; background: none; border: 0; border-left: 3px solid transparent; padding: 8px 12px; cursor: pointer; font: inherit; text-align: left; }
        .acc41-nhom button span { color: var(--muted, #6b7686); font-size: 12px; }
        .acc41-nhom button:hover, .acc41-nhom button.on { background: var(--hover, #eef3fc); }
        .acc41-nhom button.on { border-left-color: var(--nav, #2457B3); font-weight: 600; }
        .acc41-nhom hr { border: 0; border-top: 1px solid var(--border, #dfe4ec); margin: 4px 0; }
        .acc41-nhom a { display: block; padding: 8px 12px; font-size: 13px; }
        .acc41-md .bz-grid.bz-grid-compact table.bz-grid-table td { font-size: 13.5px; padding: 5px 10px; line-height: 20px; }
        .acc41-md .bz-grid.bz-grid-compact table.bz-grid-table thead th { font-size: 13px; padding: 6px 10px; }
        .acc41-cha { background: none; border: 0; padding: 0; font: inherit; font-weight: 600; cursor: pointer; text-align: left; width: 100%; }
        .acc41-mui { display: inline-block; width: 18px; color: var(--muted, #6b7686); }
        .acc41-ten { background: none; border: 0; padding: 0 0 0 22px; font: inherit; color: inherit; cursor: pointer; text-align: left; }
        .acc41-ten:hover { color: var(--nav, #2457B3); text-decoration: underline; }
        .text-warn { color: #b26a00; }
        .acc41-loc { display: block; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      `}</style>
    </div>
  );
}

/**
 * [2026-12-07 10:30 PM Nguyễn Văn Thủy] HT — CCDC, TSCĐ trong ACC41: đọc và sửa thẳng nhóm / loại tài sản ACC37 (không cấu hình trùng), cùng kiểu hộp
 * Tên cột · Lọc TK · TK ngầm định. TSCĐ: TK nguyên giá + TK khấu hao (214); CCDC, chi phí chờ phân bổ: TK chờ phân bổ (242) (đóng góp)
 */
function FormTaiSan({ row, onClose }: { row: GonRow; onClose: () => void }) {
  const qc = useQueryClient();
  const viewAgain = useViewAgain();
  const c = row.ts!;
  const tscd = c.kind === 'fixed_asset';
  const [v, setV] = useState({ assetAccount: c.assetAccount ?? '', depreciationAccount: c.depreciationAccount, expenseAccount: c.expenseAccount });
  const [thu, setThu] = useState(false);
  const loi = { assetAccount: tscd && !v.assetAccount ? 'Chọn TK nguyên giá' : null, depreciationAccount: !v.depreciationAccount ? 'Chọn tài khoản' : null, expenseAccount: !v.expenseAccount ? 'Chọn TK chi phí' : null };
  const m = useMutation({
    mutationFn: () => api.patch(`/api/v1/asset-categories/${encodeURIComponent(c.code)}`, { code: c.code, name: c.name, kind: c.kind, assetAccount: tscd ? v.assetAccount || null : null,
      depreciationAccount: v.depreciationAccount, expenseAccount: v.expenseAccount, usefulLifeMonths: c.usefulLifeMonths || null, parentCode: c.parentCode || null, isActive: c.isActive }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['asset-categories'] }); viewAgain[1](); },
  });
  const ghi = () => { setThu(true); if (!Object.values(loi).some(Boolean)) m.mutate(); };
  const dong = (ten: string, loc: string, k: keyof typeof v) => (
    <tr><td>{ten}</td><td className="mono">{loc}</td><td><Field label={ten} error={thu ? loi[k] : null} truong={k}><AccountPicker postingOnly prefixes={loc.split(';')} value={v[k]} onChange={(a) => setV((o) => ({ ...o, [k]: a }))} /></Field></td></tr>);
  return (
    <Modal small viewFirst viewAgain={viewAgain} title={`${row.cha} – ${row.title}`} onClose={onClose} helpKey="quy-tac-hach-toan"
      footer={<><button className="btn btn-primary" disabled={m.isPending} title={m.isPending ? 'Đang ghi…' : 'Ghi'} onClick={ghi}>Ghi</button><button className="btn" onClick={onClose}>Đóng</button></>}>
      <ErrorBox error={m.error ? errorText(m.error) : null} />
      <div className="acc41-form">
        <div className="acc41-dau">
          <Field label="Loại chứng từ"><input className="input" readOnly value={row.docType ?? ''} /></Field>
          <Field label={tscd ? 'Loại tài sản' : 'Loại'}><input className="input" readOnly value={c.name} /></Field>
        </div>
        {/* vf-ngoai-le: bảng nhập — ô TK ngầm định là ô chọn tài khoản sửa tại chỗ, chờ lưới nhập chung (VFER-005) (đóng góp) */}
        <table className="grid full acc41-bang">
          <thead><tr><th style={{ width: 170 }}>Tên cột</th><th>Lọc tài khoản</th><th style={{ width: 240 }}>TK ngầm định</th></tr></thead>
          <tbody>
            {tscd && dong('TK nguyên giá', '211;213', 'assetAccount')}
            {dong(tscd ? 'TK Nợ chi phí khấu hao' : 'TK Nợ chi phí phân bổ', TS_LOC_CP, 'expenseAccount')}
            {dong(tscd ? 'TK Có khấu hao' : 'TK Có chờ phân bổ', tscd ? '214' : '242', 'depreciationAccount')}
          </tbody>
        </table>
        <Link to="/danh-muc/loai-tai-san" target="_blank">Thời gian sử dụng, nhóm cha – con: Nhóm, loại tài sản (ACC37) ›</Link>
      </div>
      <style>{`.acc41-form { grid-column: 1 / -1; width: 100%; display: flex; flex-direction: column; gap: 10px; } .acc41-dau { display: grid; grid-template-columns: 1fr 2fr; gap: 10px; } .acc41-bang td { vertical-align: middle; } .acc41-bang td .field { margin: 0; } .acc41-bang td .field > label { display: none; }`}</style>
    </Modal>
  );
}

/**
 * [2026-12-07 07:00 PM Nguyễn Văn Thủy] HT — MỘT FORM cho mọi dòng ACC41 (thành phần quy tắc, mục đích nhập xuất, lý do phiếu kế toán): mở ở chế độ xem,
 * bấm Sửa mới sửa. Phân hệ, loại chứng từ, điều kiện áp dụng, phạm vi TK chỉ để xem (lõi giữ). Bên theo danh mục khác (hình thức thanh toán,
 * mã thuế) chỉ xem, có đường sang danh mục. TK để trống được ở mục đích mới khi chưa có TK phù hợp? Không — ghi sổ cần TK; trống thì báo tại ô (đóng góp)
 */
function FormNghiepVu({ row, phanHe, keys, data, onClose }: { row: GonRow; phanHe: string; keys: Map<string, Key>; data: Scheme; onClose: () => void }) {
  const qc = useQueryClient();
  const viewAgain = useViewAgain();
  const p = row.purpose as (Purpose & { isNew?: boolean }) | undefined;
  const moi = Boolean(p?.isNew);
  const r = row.reason;
  // bên sửa được của thành phần quy tắc: TK của khoá (quy tắc, TK kho, TK thuế ngầm định)
  const khoaCua = (l?: SLine) => (l?.key && ['rule', 'warehouse', 'tax'].includes(l.source) && keys.get(l.key) ? keys.get(l.key)! : undefined);
  const kNo = row.kind === 'pair' ? khoaCua(row.noLine) : undefined;
  const kCo = row.kind === 'pair' ? khoaCua(row.coLine) : undefined;
  const pRange = p?.direction === 'purchase' ? data.purchaseRange ?? data.purposeRange : data.purposeRange;
  const [v, setV] = useState({
    code: p?.code ?? '', name: p?.name ?? '', isActive: p?.isActive ?? true,
    no: row.kind === 'reason' ? r?.debitAccount ?? '' : kNo?.accountCode ?? '',
    co: row.kind === 'reason' ? r?.creditAccount ?? '' : kCo?.accountCode ?? '',
    md: p?.accountCode ?? '',
  });
  const set = (x: Partial<typeof v>) => setV((o) => ({ ...o, ...x }));
  const [thu, setThu] = useState(false);
  const mdBen = p ? (p.direction === 'increase' ? 'co' : 'no') : null; // bên của TK mục đích (bên kia là TK kho)
  const mdBatBuoc = Boolean(p) && !(p!.direction === 'purchase' && p!.toStock);
  const loi = {
    code: moi && !v.code.trim() ? 'Nhập mã' : moi && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(v.code.trim()) ? 'Mã chỉ gồm chữ, số, - _' : null,
    name: p && !v.name.trim() ? 'Nhập tên lý do' : null,
    md: mdBatBuoc && !v.md ? 'Chọn tài khoản' : null,
    no: row.kind === 'reason' && !v.no ? 'Chọn TK Nợ' : null,
    co: row.kind === 'reason' && !v.co ? 'Chọn TK Có' : null,
  };
  const coLoi = Object.values(loi).some(Boolean);
  const m = useMutation({
    mutationFn: async () => {
      if (row.kind === 'pair') {
        for (const [k, a] of [[kNo, v.no], [kCo, v.co]] as const) if (k && a && a !== (k.accountCode ?? '')) await api.put(`/api/v1/posting/scheme/accounts/${encodeURIComponent(k.key)}`, { accountCode: a });
      } else if (row.kind === 'reason' && r) {
        await api.put(`/api/v1/posting/scheme/reasons/${encodeURIComponent(r.code)}`, { debitAccount: v.no, creditAccount: v.co, expected: { debitAccount: r.debitAccount, creditAccount: r.creditAccount } });
      } else if (p) {
        await api.put(`/api/v1/posting/purposes/${encodeURIComponent((moi ? v.code : p.code).trim().toUpperCase())}`, {
          name: v.name.trim(), direction: p.direction, accountCode: v.md || null, isActive: v.isActive, ...(p.sortOrder ? { sortOrder: p.sortOrder } : {}),
          toStock: p.toStock ?? false, followUp: p.followUp ?? 'none', requireItem: p.requireItem ?? false, requireCost: p.requireCost ?? false, ...(p.stockGroup !== undefined ? { stockGroup: p.stockGroup } : {}),
        });
      }
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['posting-scheme'] }); void qc.invalidateQueries({ queryKey: ['posting-purposes'] }); if (moi) onClose(); else viewAgain[1](); },
  });
  const ghi = () => { setThu(true); if (!coLoi) m.mutate(); };
  const benXem = (l?: SLine) => {
    if (!l) return <span className="muted">—</span>;
    const link = SOURCE[l.source]?.link;
    const tk = tkCua(l, keys);
    return <span title={SOURCE[l.source]?.tip}><b className="mono">{tk}</b>{l.source === 'payment' || l.source === 'purpose' ? <>{' · '}{link ? <Link to={link} target="_blank">{SOURCE[l.source].label}</Link> : SOURCE[l.source].label}</> : null}</span>;
  };
  const tieuDe = moi ? `Thêm — ${row.cha}` : row.cha ? `${row.cha} – ${row.title}` : row.title;
  const o = (x: string | undefined) => <input className="input mono" readOnly value={x ?? ''} />;
  const chon = (val: string, loc: string | undefined, f: (c: string) => void) => <AccountPicker postingOnly prefixes={loc ? loc.split(';') : undefined} value={val} onChange={f} />;
  const mdLoc = mdBen === 'no' ? row.locNo : row.locCo;
  const ben = (b: 'no' | 'co') => {
    const nhan = b === 'no' ? 'TK Nợ ngầm định' : 'TK Có ngầm định';
    const loc = b === 'no' ? row.locNo : row.locCo;
    if (row.kind === 'reason') return <Field label={`${nhan} (*)`} error={thu ? loi[b] : null} truong={b}>{chon(v[b], loc, (c) => set({ [b]: c }))}</Field>;
    if (p) return b === mdBen && mdBatBuoc ? <Field label={`${nhan} (*)`} error={thu ? loi.md : null} truong="md">{chon(v.md, mdLoc, (c) => set({ md: c }))}</Field>
      : <Field label={nhan}>{o(b === 'no' ? row.no : row.co)}</Field>;
    const k = b === 'no' ? kNo : kCo;
    return <Field label={nhan} truong={b}>{k ? chon(v[b], loc, (c) => set({ [b]: c })) : o(b === 'no' ? row.no : row.co)}</Field>;
  };
  return (
    <Modal small viewFirst={!moi} viewAgain={viewAgain} title={tieuDe} onClose={onClose} helpKey="quy-tac-hach-toan"
      footer={<><button className="btn btn-primary" disabled={m.isPending} title={m.isPending ? 'Đang ghi…' : 'Ghi'} onClick={ghi}>Ghi</button><button className="btn" onClick={onClose}>Đóng</button></>}>
      <ErrorBox error={m.error ? errorText(m.error) : null} />
      <div className="acc41-form">
        <div className="acc41-dau">
          <Field label="Loại chứng từ">{o(row.docType)}</Field>
          {p && moi && <Field label="Mã (*)" error={thu ? loi.code : null} truong="code"><input className="input mono" value={v.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} /></Field>}
          {p ? <Field label="Tên (*)" error={thu ? loi.name : null} truong="name"><input className="input" value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            : <Field label="Nghiệp vụ">{o(row.title)}</Field>}
        </div>
        {/* vf-ngoai-le: bảng nhập — ô TK ngầm định là ô chọn tài khoản sửa tại chỗ, chờ lưới nhập chung (VFER-005) (đóng góp) */}
        <table className="grid full acc41-bang">
          <thead><tr><th style={{ width: 110 }}>Tên cột</th><th>Lọc tài khoản</th><th style={{ width: 240 }}>TK ngầm định</th></tr></thead>
          <tbody>
            <tr><td>TK Nợ</td><td className="mono" title={row.locNo}>{row.locNo}</td><td>{ben('no')}</td></tr>
            <tr><td>TK Có</td><td className="mono" title={row.locCo}>{row.locCo}</td><td>{ben('co')}</td></tr>
          </tbody>
        </table>
        {(row.noLine?.source === 'payment' || row.coLine?.source === 'payment') && (
          <div>
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={data.sources.paymentMethods.filter((m) => !m.isReceivable)} rowKey={(m) => m.code} columns={[
              { key: 'name', header: 'Hình thức thanh toán' },
              { key: 'accountCode', header: 'TK tiền', width: 240, className: 'mono', render: (m) => m.accountCode ?? '' },
            ]} />
            <div style={{ padding: '4px 0' }}><Link to="/cau-hinh/hinh-thuc-thanh-toan" target="_blank">Sửa ở Hình thức thanh toán ›</Link></div>
          </div>)}
        {p && <label className="checkbox" title="Bỏ tích = ngừng dùng"><input type="checkbox" checked={v.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Đang dùng</label>}
      </div>
      <style>{`
        .acc41-form { grid-column: 1 / -1; width: 100%; display: flex; flex-direction: column; gap: 10px; }
        .acc41-dau { display: grid; grid-template-columns: 1fr 2fr; gap: 10px; }
        .acc41-dau:has(> :nth-child(3)) { grid-template-columns: 1fr 1fr 2fr; }
        .acc41-bang td { vertical-align: middle; }
        .acc41-bang td .field { margin: 0; }
        .acc41-bang td .field > label { display: none; }
      `}</style>
    </Modal>
  );
}

/**
 * [2026-12-24 10:50 PM Nguyễn Văn Thủy] BAN-BUON — hộp Lý do bán buôn (ACC41 › Hoá đơn bán buôn): mã, tên, Bán nội bộ, TK ngầm định của lý do
 * (phải thu / doanh thu / giá vốn — chọn TK chi tiết bất kỳ), Đang dùng. Thêm mới: TK điền sẵn theo lý do mẫu (XBBUON thường, XCN nội bộ).
 * TK này điền sẵn lên dòng chứng từ Bán buôn; sổ theo TK trên dòng (đóng góp)
 */
function FormLyDoBanBuon({ lyDo, daCo, onClose }: { lyDo?: LyDoBanBuon; daCo: LyDoBanBuon[]; onClose: () => void }) {
  const qc = useQueryClient();
  const mau = (noiBo: boolean) => daCo.find((x) => x.code === (noiBo ? 'XCN' : 'XBBUON'))?.tk ?? {};
  const [v, setV] = useState(() => ({ code: lyDo?.code ?? '', name: lyDo?.name ?? '', noiBo: lyDo?.noiBo ?? false, isActive: lyDo?.isActive ?? true, tk: { ...(lyDo ? lyDo.tk : mau(false)) } }));
  const [thu, setThu] = useState(false);
  const ma = v.code.trim().toUpperCase();
  const loi = {
    code: !ma ? 'Nhập mã' : !/^[A-Z0-9][A-Z0-9._-]{0,31}$/.test(ma) ? 'Mã chỉ gồm chữ, số, . - _' : !lyDo && daCo.some((x) => x.code === ma) ? 'Mã đã có' : null,
    name: v.name.trim().length < 2 ? 'Nhập tên lý do' : null,
    debit: v.tk.debit ? null : 'Chọn TK phải thu', revenue: v.tk.revenue ? null : 'Chọn TK doanh thu', cogs: v.tk.cogs ? null : 'Chọn TK giá vốn',
  };
  const doiNoiBo = (noiBo: boolean) => setV((x) => {
    // lý do mới: TK chưa sửa (đang bằng lý do mẫu cũ) theo lý do mẫu mới
    if (lyDo) return { ...x, noiBo };
    const cu = mau(x.noiBo); const moi = mau(noiBo);
    const tk = { ...x.tk };
    for (const k of ['debit', 'revenue', 'cogs'] as const) if (!tk[k] || tk[k] === cu[k]) tk[k] = moi[k];
    return { ...x, noiBo, tk };
  });
  const m = useMutation({
    mutationFn: () => {
      const flags: Record<string, unknown> = { ...(lyDo?.flags ?? {}), wholesale: true };
      if (v.noiBo) flags.costAtSalePrice = true; else delete flags.costAtSalePrice;
      return api.put(`/api/v1/posting/reasons/${encodeURIComponent(ma)}`, { name: v.name.trim(), kind: 'out', counterAccount: v.tk.debit, revenueAccount: v.tk.revenue,
        expenseAccount: v.tk.cogs, ...(lyDo?.cashflowCode ? { cashflowCode: lyDo.cashflowCode } : {}), flags, isActive: v.isActive });
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['reasons'] }); void qc.invalidateQueries({ queryKey: ['posting-scheme'] }); onClose(); },
  });
  const ghi = () => { setThu(true); if (!Object.values(loi).some(Boolean)) m.mutate(); };
  const oTk = (k: 'debit' | 'revenue' | 'cogs', nhan: string, goiY: string) => (
    <Field label={`${nhan} (*)`} error={thu ? loi[k] : null} truong={k} hint={goiY}>
      <AccountPicker postingOnly value={v.tk[k] ?? ''} onChange={(c) => setV((x) => ({ ...x, tk: { ...x.tk, [k]: c || undefined } }))} />
    </Field>);
  return (
    <Modal small title={`${lyDo ? 'Sửa' : 'Thêm'} — Lý do bán buôn`} onClose={onClose} helpKey="ban-buon"
      footer={<><button className="btn btn-primary" disabled={m.isPending} onClick={ghi}>Ghi</button><button className="btn" onClick={onClose}>Đóng</button></>}>
      <ErrorBox error={m.error ? errorText(m.error) : null} />
      <Field label="Mã (*)" error={thu ? loi.code : null} truong="code"><input className="input mono" value={v.code} readOnly={Boolean(lyDo)} title={lyDo ? 'Mã đã dùng trên chứng từ — không đổi' : undefined} onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase() })} /></Field>
      <Field label="Tên (*)" error={thu ? loi.name : null} truong="name"><input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <label className="checkbox" title="Bán / trả hàng cho chi nhánh khác MST: giá vốn ghi ngay bằng tiền hàng, không vào giá vốn bình quân tháng">
        <input type="checkbox" checked={v.noiBo} onChange={(e) => doiNoiBo(e.target.checked)} /> Bán nội bộ (chi nhánh khác MST)</label>
      {oTk('debit', 'TK phải thu (Nợ)', 'Nợ tiền hàng + thuế; Có khi thu tiền')}
      {oTk('revenue', 'TK doanh thu (Có)', 'Có tiền hàng trước thuế')}
      {oTk('cogs', 'TK giá vốn (Nợ)', 'Có TK kho theo loại kho; thuế đầu ra theo loại thuế')}
      <label className="checkbox"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Đang dùng</label>
      <div className="muted" style={{ fontSize: 12 }}>TK ngầm định: điền sẵn lên dòng chứng từ Bán buôn, kế toán sửa được từng dòng.</div>
    </Modal>
  );
}

/** Khối "Lý do phiếu kế toán": mỗi lý do một dòng Nợ / Có, trạng thái, nút Đổi (chỉ người có quyền ghi cấu hình thấy nút). */
function ReasonCard({ reasons, codes, canWrite, onEdit }: { reasons: ReasonRow[]; codes?: string[]; canWrite: boolean; onEdit: (r: ReasonRow) => void }) {
  const rows = codes ? reasons.filter((r) => codes.includes(r.code)) : reasons;
  const acc = (code: string | null, name: string | null, st: string) => (st === 'missing' ? <span className="text-danger">Chưa khai tài khoản</span>
    : <span className={st !== 'ok' ? 'text-danger' : ''} title={STATUS_BAD[st] ?? name ?? ''}><b className="mono">{code}</b> {st !== 'ok' ? STATUS_BAD[st] : name}</span>);
  return (
    <div className="card" style={{ padding: 0, marginTop: 12 }}>
      <div className="qt-head" title="Phiếu kế toán phân hệ lập (vd chốt ca máy bán lệch két): mỗi dòng mang mã lý do, tài khoản nằm trên lý do">Lý do phiếu kế toán — Chênh lệch két máy bán</div>
      <>
      {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={rows} rowKey={(r) => String(r.code)} columns={[
        { key: 'code', header: <span title="Mã lý do dòng phiếu mang">Mã lý do</span>, title: 'Mã lý do', className: 'mono', render: (r) => <span title="Mã lý do">{r.code}</span> },
        { key: 'name', header: <span title="Tên lý do">Lý do</span>, title: 'Lý do', render: (r) => <span title={r.help}>{r.name}</span> },
        { key: 'debitAccount', header: <span title="Tài khoản ghi Nợ">TK Nợ</span>, title: 'TK Nợ', render: (r) => acc(r.debitAccount, r.debitName, r.debitStatus) },
        { key: 'creditAccount', header: <span title="Tài khoản ghi Có">TK Có</span>, title: 'TK Có', render: (r) => acc(r.creditAccount, r.creditName, r.creditStatus) },
        { key: 'debitRange', header: <span title="Đầu số được chọn">Phạm vi</span>, title: 'Phạm vi', className: 'mono muted', render: (r) => <span title="Nợ trong … / Có trong …">Nợ {r.debitRange.join(', ')} · Có {r.creditRange.join(', ')}</span> },
        { key: 'exists', header: '', noFilter: true, noSort: true, noExport: true, render: (r) => <button className="btn btn-sm" disabled={!canWrite} onClick={() => onEdit(r)} title={canWrite ? 'Đổi cặp Nợ / Có' : 'Cần quyền sửa quy tắc hạch toán (ACC41)'}>{r.exists ? 'Đổi' : 'Khai'}</button> },
      ]} />
      </>
      <div className="muted" style={{ padding: '6px 10px', fontSize: 12 }}>Đổi tài khoản chỉ áp cho phiếu lập sau; phiếu đã ghi giữ nguyên (muốn sửa: đảo rồi lập lại ở Sổ ca bán).</div>
    </div>
  );
}

/** Đổi cặp Nợ / Có của một lý do: hai ô chọn tài khoản chi tiết trong phạm vi; lỗi máy chủ tô đỏ đúng ô (error.fields). */
function ReasonDialog({ r, onClose }: { r: ReasonRow; onClose: () => void }) {
  const qc = useQueryClient();
  const [debit, setDebit] = useState(r.debitAccount ?? '');
  const [credit, setCredit] = useState(r.creditAccount ?? '');
  const same = debit === (r.debitAccount ?? '') && credit === (r.creditAccount ?? '');
  const m = useMutation({
    mutationFn: () => api.put(`/api/v1/posting/scheme/reasons/${encodeURIComponent(r.code)}`, {
      debitAccount: debit, creditAccount: credit, expected: { debitAccount: r.debitAccount, creditAccount: r.creditAccount },
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['posting-scheme'] }); void qc.invalidateQueries({ queryKey: ['reasons'] }); onClose(); },
  });
  return (
    <Modal small title={`Lý do ${r.code}: ${r.label}`} onClose={onClose} helpKey="quy-tac-hach-toan"
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={!debit || !credit || same || m.isPending} title={!debit || !credit ? 'Chọn đủ TK Nợ và TK Có' : same ? 'Cặp tài khoản chưa đổi' : m.isPending ? 'Đang ghi…' : 'Ghi cặp tài khoản mới'} onClick={() => m.mutate()}>Ghi</button></>}>
      <ErrorBox error={m.error ? errorText(m.error) : null} />
      <p className="muted" style={{ marginTop: 0 }}>{r.help}</p>
      <Field label="TK Nợ" truong="debitAccount" hint={`Chỉ tài khoản chi tiết trong ${r.debitRange.join(', ')}`}>
        <AccountPicker postingOnly prefixes={r.debitRange} value={debit} onChange={setDebit} />
      </Field>
      <Field label="TK Có" truong="creditAccount" hint={`Chỉ tài khoản chi tiết trong ${r.creditRange.join(', ')}`}>
        <AccountPicker postingOnly prefixes={r.creditRange} value={credit} onChange={setCredit} />
      </Field>
      <p className="muted" style={{ fontSize: 12 }}>Áp cho phiếu chênh lệch két lập từ bây giờ (kể cả "Lập lại phiếu" ở Sổ ca). Phiếu đã ghi không tự đổi.</p>
    </Modal>
  );
}

// [2026-11-26 05:20 PM Nguyễn Văn Thủy] HT — lỗi ghi sổ vì TK ở Quy tắc hạch toán (khoá "…") là TK tổng hợp / chưa đặt: mở thẳng hộp sửa đúng khoá đó
// ngay trên phiếu đang làm (không rời phiếu), sửa xong duyệt lại (đóng góp)
/** Khoá cài đặt ACC41 nhắc trong câu lỗi (… khoá "inventory") — không có thì null. */
export const khoaAcc41 = (text: string | null | undefined): string | null => /khoá "([A-Za-z0-9_]+)"/.exec(text ?? '')?.[1] ?? null;

/** Nút "Sửa tài khoản (ACC41)" mở hộp sửa đúng khoá trong câu lỗi; câu lỗi không nhắc khoá thì không hiện gì. */
export function NutSuaAcc41({ text, className = 'btn btn-xs' }: { text: string | null | undefined; className?: string }) {
  const khoa = khoaAcc41(text);
  const [mo, setMo] = useState(false);
  const q = useQuery({ queryKey: ['posting-scheme'], queryFn: () => api.get<Scheme>('/api/v1/posting/scheme'), enabled: Boolean(khoa) && mo });
  if (!khoa) return null;
  const k = q.data?.keys.find((x) => x.key === khoa);
  return (
    <>
      <button type="button" className={className} style={{ marginLeft: 6 }} title="Mở hộp sửa tài khoản này ở Quy tắc hạch toán (ACC41) ngay tại đây — sửa xong bấm Duyệt lại" onClick={(e) => { e.stopPropagation(); setMo(true); }}>Sửa tài khoản (ACC41)</button>
      {mo && (q.isLoading ? <Modal title="Tài khoản ngầm định" onClose={() => setMo(false)} footer={<button className="btn" onClick={() => setMo(false)}>Đóng</button>}><Loading /></Modal>
        : k ? <KeyDialog k={k} onClose={() => setMo(false)} />
        : <Modal title="Tài khoản ngầm định" onClose={() => setMo(false)} footer={<button className="btn" onClick={() => setMo(false)}>Đóng</button>}><ErrorBox error={q.error ? errorText(q.error) : `Không thấy khoá "${khoa}" ở Quy tắc hạch toán — mở ACC41 để sửa`} /></Modal>)}
    </>
  );
}
