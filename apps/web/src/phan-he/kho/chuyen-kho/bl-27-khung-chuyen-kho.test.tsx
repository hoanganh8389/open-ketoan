// [2026-12-27 10:38 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 2: phiếu chuyển kho trong khung chứng từ chung + vùng việc (bước tiếp theo, ai làm được, trao đổi)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { installUiKit } from '@/lib/uiKitHost';
import { AuthProvider } from '@/lib/auth';
import { BO_CHU_APP } from '@/i18n/chu';
import { vungViecKey, type VungViecDuLieu } from '@/components/chung-tu/VungViec';
import { PhieuChuyenKhoForm } from './PhieuChuyenKhoForm';
import type { CkDoc } from './api';

installUiKit();
const khong = () => undefined;
const phieu = (x: Partial<CkDoc> = {}): CkDoc => ({ id: '42', docNo: 'CK2600142', docDate: '2026-12-27', fromBranchCode: 'CN01', fromWarehouse: 'CN01-1', toBranchCode: 'SD', toWarehouse: 'SD-1', note: '', status: 'draft',
  lines: [{ lineKey: 'a', sku: 'SUA27', name: 'Sữa', unit: 'hộp', qty: 5 }], totalQty: 5, totalReceived: 0, short: false, ...x });
const vv = (toiLamDuoc: boolean): VungViecDuLieu => ({
  docRef: 'kho.transfer:42', docNo: 'CK2600142', docType: 'inventory.transfer', status: 'draft', branchCode: 'CN01',
  buocTiep: { viec: 'kho.transfer-pending', ten: 'Phiếu chuyển kho chờ duyệt xuất', quyen: 'kho:transfer-approve-issue', chiNhanh: 'CN01', nguoiLamDuoc: [{ userId: '3', ten: 'Mai' }], toiLamDuoc },
  lienQuan: [], traoDoi: [{ luc: '2026-12-27T15:00:00Z', nguoi: '5', ten: 'Bình', noiDung: '@mai nhờ chị duyệt giúp' }],
});
const ve = (value: CkDoc, quyen: Record<string, boolean>, du?: VungViecDuLieu) => {
  const qc = new QueryClient();
  if (du) qc.setQueryData(vungViecKey(du.docRef), du);
  return renderToStaticMarkup(
    <MemoryRouter><QueryClientProvider client={qc}><I18nProvider initial={BO_CHU_APP}><AuthProvider>
      <PhieuChuyenKhoForm value={value} saving={false} error={null} onSave={khong} onClose={khong} onAction={khong} quyen={quyen} />
    </AuthProvider></I18nProvider></QueryClientProvider></MemoryRouter>);
};
const nut = (h: string, ten: string) => h.match(new RegExp(`<button([^>]*)>${ten}</button>`))?.[1];

describe('BL-27 — phiếu chuyển kho trong khung chứng từ chung', () => {
  // [2027-01-02 03:40 PM Nguyễn Văn Thủy] CK-2DAU — bỏ vùng việc (bước tiếp theo · trao đổi) ở đầu phiếu; tiêu đề kiêm xuất / kiêm nhập, hai thẻ Xuất / Nhập, gợi ý chuyển bù (đóng góp)
  it('dựng trong KhungChungTuVo: tiêu đề kiêm xuất kho + số + nhãn trạng thái, không còn hộp thoại cũ, không còn vùng việc', () => {
    const h = ve(phieu(), {}, vv(false));
    expect(h).toContain('mh-sheet-box uxc');
    expect(h).toContain('Phiếu chuyển kho (kiêm xuất kho) CK2600142');
    expect(h).toMatch(/class="badge badge-gray">[^<]*Nháp/);
    expect(h).not.toContain('bz-modal');
    expect(h).not.toContain('kcc-vung-viec');
    expect(h).not.toContain('@mai nhờ chị duyệt giúp');
  });
  it('không có quyền duyệt xuất: không có nút Duyệt xuất; có quyền: nút Duyệt xuất mở ở chế độ xem', () => {
    expect(nut(ve(phieu(), { receive: true }), 'Duyệt xuất')).toBeUndefined();
    const h = ve(phieu(), { approveIssue: true });
    expect(nut(h, 'Duyệt xuất')).toBeDefined();
    expect(nut(h, 'Duyệt xuất')).not.toMatch(/disabled/);
  });
  it('chưa chọn chi nhánh làm việc (chi nhánh tổng): hai thẻ Xuất / Nhập; lưới không còn cột Quà, có Thực nhận, Đơn giá, Thành tiền', () => {
    const h = ve(phieu(), {});
    expect(h).toContain('Xuất · CN01');
    expect(h).toContain('Nhập · SD');
    expect(h).not.toMatch(/>Quà</);
    expect(h).toContain('Thực <span class="th-dong-cuoi">nhận');
    expect(h).toContain('Đơn <span class="th-dong-cuoi">giá');
    expect(h).toContain('Thành <span class="th-dong-cuoi">tiền');
  });
  it('Xuất VAT theo mã, không can thiệp: mã thường tích sẵn, mã đuôi Z không tích; không có ô bấm được', () => {
    const h = ve(phieu({ lines: [{ lineKey: 'a', sku: 'SUA27', name: 'Sữa', unit: 'hộp', qty: 5 }, { lineKey: 'b', sku: 'SUA27Z', name: 'Sữa Z', unit: 'hộp', qty: 1 }] }), {});
    const o = [...h.matchAll(/role="checkbox" aria-checked="(true|false)" aria-disabled="true"/g)].map((m) => m[1]);
    expect(o).toEqual(['true', 'false']);
  });
  it('đã nhận, thực nhận lệch: nút Tiện ích tô vàng (gợi ý lập phiếu chuyển bù); đã lập bù thì không vàng', () => {
    const daNhan = phieu({ status: 'received', lines: [{ lineKey: 'a', sku: 'SUA27', name: 'Sữa', unit: 'hộp', qty: 5, receivedQty: 5, actualQty: 3 }],
      goiYBu: { thieu: [{ lineKey: 'a', sku: 'SUA27', qty: 2 }], thua: [], daLap: [], dung: true } });
    const h = ve(daNhan, { receive: true });
    expect(h).toContain('ck-tien-ich-vang');
    expect(h).toContain('Tiện ích');
    const xong = ve({ ...daNhan, goiYBu: { thieu: [{ lineKey: 'a', sku: 'SUA27', qty: 2 }], thua: [], daLap: [{ id: '43', docNo: 'CK2600143', kind: 'thieu' }], dung: false } }, { receive: true });
    expect(xong).not.toContain('ck-tien-ich-vang');
  });
  it('đang xem: khoá đầu phiếu và bảng dòng, có Sửa, không có Lưu nháp; phiếu mới không có vùng việc', () => {
    const h = ve(phieu(), { approveIssue: true }, vv(true));
    expect(nut(h, 'Sửa')).toBeDefined();
    expect(nut(h, 'Lưu nháp')).toBeUndefined();
    expect(h).toMatch(/<fieldset class="ph-phan-than" disabled=""/);
    const moi = ve(phieu({ id: '', docNo: '' }), { approveIssue: true });
    expect(nut(moi, 'Lưu nháp')).toBeDefined();
    expect(nut(moi, 'Ghi và duyệt xuất')).toBeDefined();
  });
  it('mở bằng nút Sửa (batDauSua): vào thẳng chế độ sửa', () => {
    const qc = new QueryClient();
    const h = renderToStaticMarkup(
      <MemoryRouter><QueryClientProvider client={qc}><I18nProvider initial={BO_CHU_APP}><AuthProvider>
        <PhieuChuyenKhoForm value={phieu()} saving={false} error={null} onSave={khong} onClose={khong} onAction={khong} batDauSua quyen={{ approveIssue: true }} />
      </AuthProvider></I18nProvider></QueryClientProvider></MemoryRouter>);
    expect(nut(h, 'Lưu nháp')).toBeDefined();
    expect(nut(h, 'Sửa')).toBeUndefined();
  });
});
