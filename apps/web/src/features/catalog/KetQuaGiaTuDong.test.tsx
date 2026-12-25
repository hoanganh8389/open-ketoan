// [2026-12-16 09:30 AM Võ Hoàng] NGHIEM-THU — NT-DM-028 (góp ý 16/12): hộp kết quả giá bán tự động — gom cảnh báo theo mã lý do, vẽ tĩnh hộp
//   (tóm tắt, bảng từng bảng giá, nhóm cảnh báo, chữ chênh giá NCC, không còn chữ lý do thô của máy chủ) (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { installUiKit } from '@/lib/uiKitHost';
import { BO_CHU_APP } from '@/i18n/chu';
import { KetQuaGiaTuDong, gomCanhBao, type CanhBaoGia, type KetQuaGia } from './KetQuaGiaTuDong';

const cb = (sku: string, code: CanhBaoGia['code'], extra: Partial<CanhBaoGia> = {}): CanhBaoGia =>
  ({ sku, unit: 'Lon', code, reason: `LÝ-DO-THÔ-${sku}`, keptPrice: null, ...extra });

const KET_QUA: KetQuaGia = {
  saved: 12, removed: 1, scope: 'branch',
  national: { code: 'TU-DONG', saved: 4, removed: 1 },
  lists: [{ code: 'TU-DONG-HN28', branchCode: 'HN28', name: 'Chi nhánh Hà Nội', saved: 8, removed: 0 }],
  warnings: [
    cb('R1Q', 'thieu-goc'), cb('R2Q', 'thieu-goc', { branchCode: 'HN28', list: 'TU-DONG-HN28' }),
    cb('D28-A', 'chenh-ncc', { name: 'Hàng D28-A', branchCode: 'HN28', list: 'TU-DONG-HN28', spread: { pct: 20, min: 250000, max: 300000, level: 'chi nhánh' } }),
    cb('X9', 'lai-am', { keptPrice: 45000 }),
  ],
};

describe('gomCanhBao', () => {
  it('đếm theo mã, giữ thứ tự chặn ghi trước nhắc kiểm sau', () => {
    expect(gomCanhBao(KET_QUA.warnings!)).toEqual([{ code: 'thieu-goc', n: 2 }, { code: 'lai-am', n: 1 }, { code: 'chenh-ncc', n: 1 }]);
    expect(gomCanhBao([])).toEqual([]);
  });
});

describe('KetQuaGiaTuDong — hộp kết quả', () => {
  installUiKit();
  const ve = (k: KetQuaGia) => renderToStaticMarkup(
    <MemoryRouter><QueryClientProvider client={new QueryClient()}><I18nProvider initial={BO_CHU_APP}>
      <KetQuaGiaTuDong ketQua={k} tieuDe="Đã đổi phạm vi giá bán tự động" onClose={() => undefined} />
    </I18nProvider></QueryClientProvider></MemoryRouter>);

  it('tóm tắt, từng bảng giá, nhóm cảnh báo theo mã, chữ chênh giá NCC; không in lý do thô', () => {
    const h = ve(KET_QUA);
    expect(h).toContain('Đã đổi phạm vi giá bán tự động');
    expect(h).toContain('Giá theo đơn vị');
    expect(h).toContain('TU-DONG-HN28');
    expect(h).toContain('Chi nhánh Hà Nội');
    expect(h).toContain('Toàn công ty');
    expect(h).toMatch(/Tất cả \(<!-- -->4<!-- -->\)|Tất cả \(4\)/);
    expect(h).toContain('20%');
    expect(h).toContain('Xuất Excel');
    expect(h).not.toContain('LÝ-DO-THÔ');
  });
  it('không có cảnh báo thì báo xanh, không có nút xuất', () => {
    const h = ve({ saved: 3, removed: 0, national: { code: 'TU-DONG', saved: 3, removed: 0 }, warnings: [] });
    expect(h).toContain('Không có cảnh báo');
    expect(h).not.toContain('Xuất Excel');
  });
});
