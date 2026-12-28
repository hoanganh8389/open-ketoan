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
  it('dựng trong KhungChungTuVo: tiêu đề có số + nhãn trạng thái, không còn hộp thoại cũ', () => {
    const h = ve(phieu(), {}, vv(false));
    expect(h).toContain('mh-sheet-box uxc');
    expect(h).toContain('Phiếu chuyển kho CK2600142');
    expect(h).toMatch(/class="badge badge-gray">[^<]*Nháp/);
    expect(h).not.toContain('bz-modal');
  });
  it('UAT74 Bình: vùng việc nêu đang chờ duyệt xuất và tên Mai, "không làm được"; không có nút Duyệt xuất', () => {
    const h = ve(phieu(), { receive: true }, vv(false));
    expect(h).toContain('kcc-vung-viec');
    expect(h).toContain('Phiếu chuyển kho chờ duyệt xuất');
    expect(h).toContain('Người làm được: Mai');
    expect(h).toContain('Bạn không làm được bước này');
    expect(nut(h, 'Duyệt xuất')).toBeUndefined();
  });
  it('UAT74 Mai: vùng việc "làm được", nút Duyệt xuất mở ở chế độ xem', () => {
    const h = ve(phieu(), { approveIssue: true }, vv(true));
    expect(h).toContain('Bạn làm được bước này');
    expect(nut(h, 'Duyệt xuất')).toBeDefined();
    expect(nut(h, 'Duyệt xuất')).not.toMatch(/disabled/);
  });
  it('UAT76 ngăn trao đổi nằm cạnh phiếu: lời nhắn và ô gửi', () => {
    const h = ve(phieu(), {}, vv(false));
    expect(h).toContain('@mai nhờ chị duyệt giúp');
    expect(nut(h, 'Gửi')).toBeDefined();
  });
  it('đang xem: khoá đầu phiếu và bảng dòng, có Sửa, không có Lưu nháp; phiếu mới không có vùng việc', () => {
    const h = ve(phieu(), { approveIssue: true }, vv(true));
    expect(nut(h, 'Sửa')).toBeDefined();
    expect(nut(h, 'Lưu nháp')).toBeUndefined();
    expect(h).toMatch(/<fieldset class="ph-phan-than" disabled=""/);
    const moi = ve(phieu({ id: '', docNo: '' }), { approveIssue: true });
    expect(moi).not.toContain('kcc-vung-viec');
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
