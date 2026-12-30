// [2026-12-26 11:18 AM Nguyễn Văn Thủy] HT12-CHUAN — trình duyệt chứng từ mua (QT.KS.02): khâu kế tiếp theo cài đặt, ngưỡng GĐCN chung / riêng chi nhánh,
//   ai bấm được = ai có quyền của khâu (từ vai trò nền hay biến thể đều được), tắt hết = như cũ (đóng góp)
// [2026-12-30 12:25 PM Nguyễn Văn Thủy] VONG-DOI — luật duyệt đọc từ vòng đời chung: khâu mặc định từ cài đặt cũ, đổi tên khâu, khâu tự thêm theo vết,
//   ngưỡng tiền, Gửi lại trình duyệt tính lại khâu tự thêm; Rule Contract approval.lifecycle@1 (đóng góp)
import { describe, expect, it } from 'vitest';
import { buocTiep, caiDatDuyet, canGdcn, coNhieuCap, khauMacDinh, kiemBuoc, quyTrinh, type CauHinhDuyet } from '../src/phan-he/mua-hang/duyet-nhieu-cap.js';
import { hopKhau, khauDangCho, vetLanNay, type Khau } from '../src/modules/access/vong-doi.js';
import { approvalLifecycle, approvalLifecycleVectors, evaluateApprovalLifecycle } from '../src/modules/system/rule-contracts/approval-lifecycle.js';
import type { AuthContext } from '../src/core/auth.js';

const bat = caiDatDuyet({ order: { check: true, final: 'over', finalFrom: 5_000_000, finalFromByBranch: { CN2: 1_000_000 } }, receipt: { confirm: true, invoiceCheck: true } });
const tat = caiDatDuyet(undefined);
const CUOI = { order: { label: 'Duyệt cuối', permission: 'mua-hang:order-approve', ghiSo: false }, khac: { label: 'Duyệt cuối, ghi sổ', permission: 'mua-hang:receipt-post', ghiSo: true } };
const ch = (kind: string, c = bat, cn = 'CN1', them: Khau[] = []): CauHinhDuyet => ({ kind, khau: [...khauMacDinh(kind, c, cn), ...them], cuoi: kind === 'order' ? CUOI.order : CUOI.khac });
const don = (status: string, total = 100_000, branchCode = 'CN1') => ({ kind: 'order', status, branchCode, totals: { total }, docNo: 'DH1' });
const nhap = (status: string) => ({ kind: 'receipt', status, branchCode: 'CN1', totals: { total: 0 }, docNo: 'NM1' });
const nguoi = (...quyen: string[]) => ({ permissions: new Set(quyen) }) as unknown as AuthContext;

describe('cài đặt trình duyệt', () => {
  it('thiếu cài đặt ⇒ tắt hết, như cũ', () => {
    expect(tat).toEqual({ order: { check: false, final: 'off', finalFrom: 0, finalFromByBranch: {} }, receipt: { confirm: false, invoiceCheck: false } });
    expect(coNhieuCap(don('pending_approval'), ch('order', tat))).toBe(false);
    expect(buocTiep(don('pending_approval'), ch('order', tat))).toBeNull();
  });
  it('ngưỡng GĐCN: chung, riêng chi nhánh, mọi đơn', () => {
    expect(canGdcn(don('checked', 4_999_999), ch('order'))).toBe(false);
    expect(canGdcn(don('checked', 5_000_000), ch('order'))).toBe(true);
    expect(canGdcn(don('checked', 1_000_000, 'CN2'), ch('order', bat, 'CN2'))).toBe(true);
    expect(canGdcn(don('checked', 1), ch('order', caiDatDuyet({ order: { final: 'all' } })))).toBe(true);
  });
});

describe('khâu kế tiếp', () => {
  it('đơn đặt: kiểm → duyệt (dưới ngưỡng) hoặc chuyển GĐCN → GĐCN duyệt', () => {
    const c = ch('order');
    expect(buocTiep(don('pending_approval'), c)).toEqual({ buoc: 'order.check', hanhDong: 'check' });
    expect(buocTiep(don('checked'), c)).toEqual({ buoc: 'order.approve', hanhDong: 'approve' });
    expect(buocTiep(don('checked', 9_000_000), c)).toEqual({ buoc: 'order.approve', hanhDong: 'escalate' });
    expect(buocTiep(don('pending_final', 9_000_000), c)).toEqual({ buoc: 'order.final', hanhDong: 'approve' });
    expect(buocTiep(don('approved'), c)).toBeNull();
  });
  it('phiếu nhập: nhận hàng → kiểm hoá đơn → ghi sổ; tắt bớt khâu thì nhảy qua', () => {
    const c = ch('receipt');
    expect(buocTiep(nhap('pending_approval'), c)).toEqual({ buoc: 'receipt.confirm', hanhDong: 'confirm' });
    expect(buocTiep(nhap('received'), c)).toEqual({ buoc: 'receipt.invoice', hanhDong: 'invoice-check' });
    expect(buocTiep(nhap('invoice_checked'), c)).toEqual({ buoc: 'receipt.post', hanhDong: 'approve' });
    expect(buocTiep(nhap('pending_approval'), ch('receipt', caiDatDuyet({ receipt: { invoiceCheck: true } })))).toEqual({ buoc: 'receipt.invoice', hanhDong: 'invoice-check' });
  });
});

describe('ai bấm được khâu', () => {
  it('có quyền của khâu là bấm được — không cần vai trò nền', () => {
    expect(kiemBuoc(nguoi('mua-hang:order-check'), don('pending_approval'), 'check', ch('order'))).toBe('order.check');
  });
  it('thiếu quyền của khâu ⇒ 403; sai khâu ⇒ 409; nháp ⇒ 409', () => {
    const c = ch('order');
    expect(() => kiemBuoc(nguoi('mua-hang:order-approve'), don('pending_approval'), 'check', c)).toThrow(/cần quyền mua-hang:order-check/);
    expect(() => kiemBuoc(nguoi('mua-hang:order-approve'), don('pending_approval'), 'approve', c)).toThrow(/đang chờ khâu "Kiểm đơn"/);
    expect(() => kiemBuoc(nguoi('mua-hang:order-approve'), don('checked', 9_000_000), 'approve', c)).toThrow(/đang chờ khâu "Duyệt đơn"/);
    expect(() => kiemBuoc(nguoi('mua-hang:order-check'), don('draft'), 'check', c)).toThrow(/Trình duyệt trước/);
  });
  it('không khâu nào áp: Duyệt cuối như cũ, bấm khâu bị từ chối', () => {
    expect(kiemBuoc(nguoi(), nhap('pending_approval'), 'approve', ch('receipt', tat))).toBeNull();
    expect(() => kiemBuoc(nguoi('mua-hang:receipt-confirm'), nhap('pending_approval'), 'confirm', ch('receipt', tat))).toThrow(/không có khâu duyệt nào đang áp/);
  });
});

// [2026-12-30 10:45 AM Nguyễn Văn Thủy] VFER-D1 — trình duyệt hiện toàn bộ quy trình: bước đã xong / đang chờ / chưa tới, khâu cuối chỉ tới sau mọi khâu (đóng góp)
describe('toàn bộ quy trình của phiếu', () => {
  const tt = (d: Parameters<typeof quyTrinh>[0], c: CauHinhDuyet, vet: { buoc: string }[] = []) => quyTrinh(d, c, vet).map((b) => `${b.buoc}:${b.trangThai}${b.hanhDong ? `:${b.hanhDong}` : ''}`);
  it('phiếu nhập đi đủ: lập → nhận hàng → kiểm hoá đơn → ghi sổ', () => {
    const c = ch('receipt');
    expect(tt(nhap('draft'), c)).toEqual(['submit:dang', 'receipt.confirm:cho', 'receipt.invoice:cho', 'receipt.post:cho']);
    expect(tt(nhap('received'), c)).toEqual(['submit:xong', 'receipt.confirm:xong', 'receipt.invoice:dang:invoice-check', 'receipt.post:cho']);
    expect(tt(nhap('invoice_checked'), c)).toEqual(['submit:xong', 'receipt.confirm:xong', 'receipt.invoice:xong', 'receipt.post:dang:approve']);
    expect(tt(nhap('approved'), c)).toEqual(['submit:xong', 'receipt.confirm:xong', 'receipt.invoice:xong', 'receipt.post:xong']);
  });
  it('đơn trên ngưỡng có bước GĐCN; tắt hết khâu thì còn lập → duyệt', () => {
    expect(tt(don('checked', 9_000_000), ch('order'))).toEqual(['submit:xong', 'order.check:xong', 'order.approve:dang:escalate', 'order.final:cho']);
    expect(tt(don('pending_approval'), ch('order', tat))).toEqual(['submit:xong', 'order.approve:dang:approve']);
    expect(quyTrinh(don('checked', 9_000_000), ch('order'))[2]!.ten).toBe('Duyệt đơn, chuyển GĐCN');
    expect(quyTrinh(don('checked'), ch('order'))[2]!.ten).toBe('Duyệt cuối');
  });
  it('phiếu huỷ: các bước sau bước lập là đã huỷ', () => {
    expect(tt(nhap('cancelled'), ch('receipt'))).toEqual(['submit:xong', 'receipt.confirm:huy', 'receipt.invoice:huy', 'receipt.post:huy']);
  });
});

describe('vòng đời chung: đổi tên, khâu tự thêm, ngưỡng, chạy lại', () => {
  const ktt: Khau = { key: 'ktt', label: 'Kế toán trưởng xem', permission: 'ke-toan:journal-voucher-approve', enabled: true };
  const lon: Khau = { key: 'tgd', label: 'Tổng giám đốc duyệt', permission: 'mua-hang:order-approve-final', enabled: true, minAmount: 100_000_000 };
  it('khâu tự thêm chạy ngay trước Duyệt cuối, theo vết; tới hạn mức mới kích hoạt', () => {
    const c = ch('receipt', tat, 'CN1', [ktt, lon]);
    expect(buocTiep(nhap('pending_approval'), c)).toEqual({ buoc: 'khau:ktt', hanhDong: 'khau' });
    expect(buocTiep(nhap('pending_approval'), c, [{ buoc: 'trinh' }, { buoc: 'khau:ktt' }])).toEqual({ buoc: 'receipt.post', hanhDong: 'approve' });
    const to = { ...nhap('pending_approval'), totals: { total: 200_000_000 } };
    expect(buocTiep(to, c, [{ buoc: 'trinh' }, { buoc: 'khau:ktt' }])).toEqual({ buoc: 'khau:tgd', hanhDong: 'khau' });
    expect(quyTrinh(to, c, [{ buoc: 'trinh' }, { buoc: 'khau:ktt' }]).map((b) => `${b.ten}:${b.trangThai}`))
      .toEqual(['Ghi nháp & trình duyệt:xong', 'Kế toán trưởng xem:xong', 'Tổng giám đốc duyệt:dang', 'Duyệt cuối, ghi sổ:cho']);
  });
  it('khâu tự thêm cần đúng mã quyền của khâu; sửa phiếu / trình lại thì làm lại từ đầu', () => {
    const c = ch('cost', tat, 'CN1', [ktt]);
    const cp = { kind: 'cost', status: 'pending_approval', branchCode: 'CN1', totals: { total: 1 }, docNo: 'CP1' };
    expect(() => kiemBuoc(nguoi('mua-hang:document-approve'), cp, 'approve', c)).toThrow(/đang chờ khâu "Kế toán trưởng xem"/);
    expect(() => kiemBuoc(nguoi('mua-hang:document-approve'), cp, 'khau', c)).toThrow(/cần quyền ke-toan:journal-voucher-approve/);
    expect(kiemBuoc(nguoi('ke-toan:journal-voucher-approve'), cp, 'khau', c)).toBe('khau:ktt');
    expect(buocTiep(cp, c, [{ buoc: 'khau:ktt' }, { buoc: 'sua' }, { buoc: 'trinh' }])).toEqual({ buoc: 'khau:ktt', hanhDong: 'khau' });
  });
  it('đổi tên khâu có sẵn; khâu có sẵn giữ mã quyền của phân hệ, chưa có trong bản phát hành thì giữ mặc định', () => {
    const md = khauMacDinh('order', bat, 'CN1');
    const hop = hopKhau(md, [{ key: 'check', label: 'KTCN kiểm giá', permission: 'quy:payment-voucher-approve', enabled: true }, ktt]);
    expect(hop.map((k) => `${k.key}:${k.label}:${k.permission}`)).toEqual([
      'check:KTCN kiểm giá:mua-hang:order-check', 'ktt:Kế toán trưởng xem:ke-toan:journal-voucher-approve', 'gdcn:GĐCN duyệt thêm:mua-hang:order-approve-final',
    ]);
    expect(quyTrinh(don('pending_approval'), { kind: 'order', khau: hop, cuoi: CUOI.order })[1]!.ten).toBe('KTCN kiểm giá');
  });
  it('bộ chạy theo vết: khâu đang chờ tính từ lần trình / sửa gần nhất', () => {
    expect(vetLanNay([{ buoc: 'a' }, { buoc: 'trinh' }, { buoc: 'b' }])).toEqual([{ buoc: 'b' }]);
    expect(khauDangCho([ktt, lon], [{ buoc: 'ktt' }])?.key).toBe('tgd');
    expect(khauDangCho([ktt], [{ buoc: 'ktt' }])).toBeNull();
  });
  it('approval.lifecycle@1: bộ ca chuẩn + kiểm trùng mã khâu', () => {
    for (const v of approvalLifecycleVectors) expect(evaluateApprovalLifecycle(v.params, v.input), v.name).toEqual(v.output);
    expect(approvalLifecycle.publishChecks({ steps: [ktt, ktt] })).toHaveLength(1);
  });
});
