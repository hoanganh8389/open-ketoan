// [2026-12-26 11:18 AM Nguyễn Văn Thủy] HT12-CHUAN — trình duyệt chứng từ mua (QT.KS.02) (đóng góp)
// [2026-12-30 02:39 PM Nguyễn Văn Thủy] APPROVAL-FLOW — cấp khai trong code, đơn vị chỉ bật / tắt: cấp kế tiếp, ngưỡng tiền, cấp ghi vết, chạy lại,
//   ai bấm được = có dòng quyền của cấp; Rule Contract approval.lifecycle@1 (đóng góp)
import { describe, expect, it } from 'vitest';
import { buocTiep, canGdcn, coNhieuCap, kiemBuoc, quyTrinh, type CauHinhDuyet } from '../src/phan-he/mua-hang/duyet-nhieu-cap.js';
import { currentRound, pendingLevel, type Flow, type FlowLevel } from '../src/modules/access/approval-flow.js';
import { approvalLifecycleVectors, evaluateApprovalLifecycle } from '../src/modules/system/rule-contracts/approval-lifecycle.js';
import type { AuthContext } from '../src/core/auth.js';

const L = (key: string, label: string, permission: string, minAmount?: number): FlowLevel => ({ key, label, permission, on: true, ...(minAmount ? { minAmount } : {}) });
const MAC: Record<string, { levels: FlowLevel[]; final: Flow['final'] }> = {
  order: { levels: [L('check', 'Kiểm đơn', 'mua-hang:order-check'), L('gdcn', 'GĐCN duyệt thêm', 'mua-hang:order-approve-final', 5_000_000)], final: { label: 'Duyệt cuối', permission: 'mua-hang:order-approve', posts: false } },
  receipt: { levels: [L('confirm', 'Nhận hàng', 'mua-hang:receipt-confirm'), L('invoice', 'Kiểm hoá đơn', 'mua-hang:receipt-invoice-check')], final: { label: 'Duyệt cuối, ghi sổ', permission: 'mua-hang:receipt-post', posts: true } },
  cost: { levels: [], final: { label: 'Duyệt cuối, ghi sổ', permission: 'mua-hang:document-approve', posts: true } },
};
/** Cấu hình một loại: `on` = quy trình bật; `tat` = các cấp tắt; `them` = cấp khai thêm (ghi vết). */
const ch = (kind: string, o: { on?: boolean; tat?: string[]; them?: FlowLevel[] } = {}): CauHinhDuyet => {
  const m = MAC[kind]!;
  const levels = [...m.levels, ...(o.them ?? [])].map((l) => ({ ...l, on: !(o.tat ?? []).includes(l.key) }));
  const flow: Flow = { type: `mua-hang.${kind}`, label: kind, module: 'mua-hang', moduleLabel: 'Mua hàng', defaultOn: true, on: o.on ?? true, saved: false,
    submit: { label: 'Lập', permission: 'mua-hang:document-create' }, levels, final: m.final };
  return { kind, flow, khau: levels, cuoi: m.final };
};
const don = (status: string, total = 100_000) => ({ kind: 'order', status, branchCode: 'CN1', totals: { total }, docNo: 'DH1' });
const nhap = (status: string) => ({ kind: 'receipt', status, branchCode: 'CN1', totals: { total: 0 }, docNo: 'NM1' });
const nguoi = (...quyen: string[]) => ({ permissions: new Set(quyen) }) as unknown as AuthContext;

describe('bật / tắt quy trình', () => {
  it('tắt quy trình ⇒ không cấp nào, Trình duyệt → Duyệt cuối', () => {
    expect(coNhieuCap(don('pending_approval'), ch('order', { on: false }))).toBe(false);
    expect(buocTiep(don('pending_approval'), ch('order', { on: false }))).toBeNull();
  });
  it('ngưỡng tiền khai trong code', () => {
    expect(canGdcn(don('checked', 4_999_999), ch('order'))).toBe(false);
    expect(canGdcn(don('checked', 5_000_000), ch('order'))).toBe(true);
    expect(canGdcn(don('checked', 9_000_000), ch('order', { tat: ['gdcn'] }))).toBe(false);
  });
});

describe('cấp kế tiếp', () => {
  it('đơn đặt: kiểm → duyệt (dưới ngưỡng) hoặc chuyển GĐCN → GĐCN duyệt', () => {
    const c = ch('order');
    expect(buocTiep(don('pending_approval'), c)).toEqual({ buoc: 'order.check', hanhDong: 'check' });
    expect(buocTiep(don('checked'), c)).toEqual({ buoc: 'order.approve', hanhDong: 'approve' });
    expect(buocTiep(don('checked', 9_000_000), c)).toEqual({ buoc: 'order.approve', hanhDong: 'escalate' });
    expect(buocTiep(don('pending_final', 9_000_000), c)).toEqual({ buoc: 'order.final', hanhDong: 'approve' });
    expect(buocTiep(don('approved'), c)).toBeNull();
  });
  it('phiếu nhập: nhận hàng → kiểm hoá đơn → Duyệt cuối; tắt bớt cấp thì nhảy qua', () => {
    const c = ch('receipt');
    expect(buocTiep(nhap('pending_approval'), c)).toEqual({ buoc: 'receipt.confirm', hanhDong: 'confirm' });
    expect(buocTiep(nhap('received'), c)).toEqual({ buoc: 'receipt.invoice', hanhDong: 'invoice-check' });
    expect(buocTiep(nhap('invoice_checked'), c)).toEqual({ buoc: 'receipt.post', hanhDong: 'approve' });
    expect(buocTiep(nhap('pending_approval'), ch('receipt', { tat: ['confirm'] }))).toEqual({ buoc: 'receipt.invoice', hanhDong: 'invoice-check' });
  });
});

describe('ai bấm được cấp', () => {
  it('được giao dòng quyền của cấp là bấm được', () => {
    expect(kiemBuoc(nguoi('mua-hang:order-check'), don('pending_approval'), 'check', ch('order'))).toBe('order.check');
  });
  it('chưa được giao ⇒ 403; sai cấp ⇒ 409; nháp ⇒ 409', () => {
    const c = ch('order');
    expect(() => kiemBuoc(nguoi('mua-hang:order-approve'), don('pending_approval'), 'check', c)).toThrow(/chưa được giao "Kiểm đơn"/);
    expect(() => kiemBuoc(nguoi('mua-hang:order-approve'), don('pending_approval'), 'approve', c)).toThrow(/đang chờ khâu "Kiểm đơn"/);
    expect(() => kiemBuoc(nguoi('mua-hang:order-check'), don('draft'), 'check', c)).toThrow(/Trình duyệt trước/);
  });
  it('không cấp nào áp: Duyệt cuối như cũ, bấm cấp bị từ chối', () => {
    expect(kiemBuoc(nguoi(), nhap('pending_approval'), 'approve', ch('receipt', { on: false }))).toBeNull();
    expect(() => kiemBuoc(nguoi('mua-hang:receipt-confirm'), nhap('pending_approval'), 'confirm', ch('receipt', { on: false }))).toThrow(/không có cấp duyệt nào/);
  });
});

describe('toàn bộ quy trình của phiếu', () => {
  const tt = (d: Parameters<typeof quyTrinh>[0], c: CauHinhDuyet, vet: { buoc: string }[] = []) => quyTrinh(d, c, vet).map((b) => `${b.buoc}:${b.trangThai}${b.hanhDong ? `:${b.hanhDong}` : ''}`);
  it('phiếu nhập đi đủ', () => {
    const c = ch('receipt');
    expect(tt(nhap('draft'), c)).toEqual(['submit:dang', 'receipt.confirm:cho', 'receipt.invoice:cho', 'receipt.post:cho']);
    expect(tt(nhap('received'), c)).toEqual(['submit:xong', 'receipt.confirm:xong', 'receipt.invoice:dang:invoice-check', 'receipt.post:cho']);
    expect(tt(nhap('approved'), c)).toEqual(['submit:xong', 'receipt.confirm:xong', 'receipt.invoice:xong', 'receipt.post:xong']);
  });
  it('tắt quy trình thì còn lập → duyệt', () => {
    expect(tt(don('pending_approval'), ch('order', { on: false }))).toEqual(['submit:xong', 'order.approve:dang:approve']);
  });
});

describe('cấp ghi vết (không có trạng thái riêng)', () => {
  const ktt = L('ktt', 'Kế toán trưởng xem', 'ke-toan:journal-voucher-approve');
  const lon = L('tgd', 'Tổng giám đốc duyệt', 'mua-hang:order-approve-final', 100_000_000);
  it('chạy ngay trước Duyệt cuối, theo vết; tới ngưỡng mới cần', () => {
    const c = ch('receipt', { tat: ['confirm', 'invoice'], them: [ktt, lon] });
    expect(buocTiep(nhap('pending_approval'), c)).toEqual({ buoc: 'khau:ktt', hanhDong: 'khau' });
    expect(buocTiep(nhap('pending_approval'), c, [{ buoc: 'trinh' }, { buoc: 'khau:ktt' }])).toEqual({ buoc: 'receipt.post', hanhDong: 'approve' });
    const to = { ...nhap('pending_approval'), totals: { total: 200_000_000 } };
    expect(buocTiep(to, c, [{ buoc: 'trinh' }, { buoc: 'khau:ktt' }])).toEqual({ buoc: 'khau:tgd', hanhDong: 'khau' });
  });
  it('sửa phiếu / trình lại thì làm lại từ đầu', () => {
    const c = ch('cost', { them: [ktt] });
    const cp = { kind: 'cost', status: 'pending_approval', branchCode: 'CN1', totals: { total: 1 }, docNo: 'CP1' };
    expect(() => kiemBuoc(nguoi('ke-toan:journal-voucher-approve'), cp, 'approve', c)).toThrow(/đang chờ khâu "Kế toán trưởng xem"/);
    expect(kiemBuoc(nguoi('ke-toan:journal-voucher-approve'), cp, 'khau', c)).toBe('khau:ktt');
    expect(buocTiep(cp, c, [{ buoc: 'khau:ktt' }, { buoc: 'sua' }, { buoc: 'trinh' }])).toEqual({ buoc: 'khau:ktt', hanhDong: 'khau' });
  });
  it('bộ chạy theo vết', () => {
    expect(currentRound([{ step: 'a' }, { step: 'submit' }, { step: 'b' }])).toEqual([{ step: 'b' }]);
    expect(pendingLevel([ktt, lon], [{ step: 'ktt' }])?.key).toBe('tgd');
    expect(pendingLevel([ktt], [{ step: 'ktt' }])).toBeNull();
  });
  it('approval.lifecycle@1: bộ ca chuẩn', () => {
    for (const v of approvalLifecycleVectors) expect(evaluateApprovalLifecycle(v.params, v.input), v.name).toEqual(v.output);
  });
});
