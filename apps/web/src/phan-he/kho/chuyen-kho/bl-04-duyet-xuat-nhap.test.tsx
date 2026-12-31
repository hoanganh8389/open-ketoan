// [2026-12-24 04:56 PM kiennt] BL-04 — nút Duyệt xuất ở phiếu chuyển kho nháp: khoá kèm lý do với người lập, mở với người khác, không kèm ghi (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { installUiKit } from '@/lib/uiKitHost';
import { AuthProvider } from '@/lib/auth';
import { BO_CHU_APP } from '@/i18n/chu';
import { PhieuChuyenKhoForm } from './PhieuChuyenKhoForm';
import { coSuaChuaLuu, type CkDoc } from './api';

installUiKit();
const khong = () => undefined;
const LY_DO = 'Bạn là người lập phiếu này: nhờ người khác duyệt xuất';
const phieu = (x: Partial<CkDoc> = {}): CkDoc => ({ id: '7', docNo: 'CK2600007', docDate: '2026-12-24', fromBranchCode: 'PT', fromWarehouse: 'PT-1', toBranchCode: 'SD', toWarehouse: 'SD-1', note: '', status: 'draft',
  lines: [{ lineKey: 'a', sku: 'SUA', name: 'Sữa', unit: 'hộp', qty: 2 }], totalQty: 2, totalReceived: 0, short: false, ...x });
const ve = (value: CkDoc, quyen: Record<string, boolean> = { approveIssue: true }) => renderToStaticMarkup(
  <MemoryRouter><QueryClientProvider client={new QueryClient()}><I18nProvider initial={BO_CHU_APP}><AuthProvider>
    <PhieuChuyenKhoForm value={value} saving={false} error={null} onSave={khong} onClose={khong} onAction={khong} quyen={quyen} />
  </AuthProvider></I18nProvider></QueryClientProvider></MemoryRouter>);
/** Thẻ mở của nút có đúng chữ `ten`; không có nút thì undefined. */
const nut = (h: string, ten: string) => h.match(new RegExp(`<button([^>]*)>${ten}</button>`))?.[1];

describe('BL-04 — nút Duyệt xuất trên phiếu nháp đã ghi', () => {
  it('người lập: nút khoá, nêu lý do ở nút và trên phiếu', () => {
    const h = ve(phieu({ khongDuyetXuat: LY_DO }));
    expect(nut(h, 'Duyệt xuất')).toMatch(/disabled=""/);
    expect(nut(h, 'Duyệt xuất')).toContain(LY_DO);
    expect(h).toContain(`<div class="alert alert-warn">${LY_DO}.</div>`);
  });
  it('người khác: nút mở ngay ở chế độ xem, không còn "Ghi và duyệt xuất"', () => {
    const h = ve(phieu());
    expect(nut(h, 'Duyệt xuất')).toBeDefined();
    expect(nut(h, 'Duyệt xuất')).not.toMatch(/disabled/);
    expect(h).not.toContain('Ghi và duyệt xuất');
  });
  it('không có quyền duyệt xuất: không có nút, không có dòng nhắc', () => {
    const h = ve(phieu({ khongDuyetXuat: LY_DO }), {});
    expect(nut(h, 'Duyệt xuất')).toBeUndefined();
    expect(h).not.toContain(LY_DO);
  });
  it('phiếu mới vẫn "Ghi và duyệt xuất"', () => {
    const h = ve(phieu({ id: '', docNo: '' }));
    expect(nut(h, 'Ghi và duyệt xuất')).toBeDefined();
    expect(nut(h, 'Duyệt xuất')).toBeUndefined();
  });
  // [2026-12-31 09:29 AM Nguyễn Văn Thủy] MA-Z — Xuất VAT theo mã hàng: dòng mã đuôi Z trên phiếu thường là dòng chưa tách (đóng góp)
  it('còn dòng mã đuôi Z (không xuất VAT) chưa tách: nút khoá', () => {
    expect(nut(ve(phieu({ lines: [{ lineKey: 'a', sku: 'SUAZ', name: 'Sữa', unit: 'hộp', qty: 2 }] })), 'Duyệt xuất')).toMatch(/disabled=""/);
  });
});

describe('BL-04 — coSuaChuaLuu', () => {
  it('mở ra chưa đụng gì, sửa rồi trả về như cũ → không có thay đổi; đổi số lượng, kho, ghi chú → có', () => {
    const p = phieu();
    expect(coSuaChuaLuu(p, { ...p, lines: p.lines.map((l) => ({ ...l, isGift: undefined, lotNo: '' })) })).toBe(false);
    expect(coSuaChuaLuu(p, { ...p, lines: [{ ...p.lines[0]!, qty: 3 }] })).toBe(true);
    expect(coSuaChuaLuu(p, { ...p, toWarehouse: 'SD-2' })).toBe(true);
    expect(coSuaChuaLuu(p, { ...p, note: 'gấp' })).toBe(true);
  });
});
