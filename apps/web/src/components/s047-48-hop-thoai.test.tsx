// [2026-12-23 10:20 AM Võ Hoàng] S047-48 — Modal của app dùng luật của form-kit lõi 0.9.11: ngăn xếp hộp chung (`data-bz-dialog` + isTopDialog), dò "sửa dở" (isDialogEdit), đóng khi sửa dở (modalCloseAction), phím (modalKey), khoá khi xem (blockInView) (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { BO_CHU_APP } from '@/i18n/chu';
import { laHopTrenCung, laOSuaDo, Modal, xinDong } from './ui';

const loiGoi: string[] = [];
vi.mock('@bizcity/web-shell/form-kit', async (goc) => {
  const m = await goc<typeof import('@bizcity/web-shell/form-kit')>();
  return {
    ...m,
    isDialogEdit: ((t, b) => { loiGoi.push('isDialogEdit'); return m.isDialogEdit(t, b); }) as typeof m.isDialogEdit,
    modalCloseAction: ((d, v, o) => { loiGoi.push('modalCloseAction'); return m.modalCloseAction(d, v, o); }) as typeof m.modalCloseAction,
    isTopDialog: ((e, d) => { loiGoi.push('isTopDialog'); return m.isTopDialog(e, d); }) as typeof m.isTopDialog,
  };
});

/** Phần tử giả: `closest(sel)` khớp khi một bộ chọn đã khai nằm trong danh sách hỏi. */
const phanTu = (khop: Record<string, unknown>) => ({
  closest: (sel: string) => { for (const [k, v] of Object.entries(khop)) if (sel.split(',').map((s) => s.trim()).includes(k)) return v; return null; },
}) as unknown as Element;
const HOP = { ten: 'hộp' } as unknown as Element;
const ve = (n: React.ReactNode) => renderToStaticMarkup(<I18nProvider initial={BO_CHU_APP}><MemoryRouter>{n}</MemoryRouter></I18nProvider>);

describe('S047-48 — Modal của app trong ngăn xếp hộp chung với lõi', () => {
  // [2026-12-23 11:00 AM Võ Hoàng] S047-48 — đợt 3: Modal là hộp của lõi ⇒ lớp nền `.bz-modal-mask` (lõi tự đếm trong ngăn xếp), giữ lớp `modal-mask` cho mã app đang dò (đóng góp)
  it('S047-48 lớp nền hộp app là lớp nền của lõi (lõi đếm được hộp app khi xếp chồng), giữ lớp modal-mask', () => {
    const h = ve(<Modal title="Thử" onClose={() => undefined} footer={<button type="button" className="btn btn-primary">Ghi</button>}><input /></Modal>);
    expect(h).toMatch(/<div class="bz-modal-mask modal-mask">/);
  });
  it('S047-48 hộp trên cùng hỏi isTopDialog của lõi; hộp lõi / hộp app thu nhỏ / khung phiếu đều tính trong ngăn xếp', () => {
    const app = { id: 'app' }, loi = { id: 'loi' }, phieu = { id: 'phieu' };
    const doc = (ds: unknown[]) => ({ querySelectorAll: (sel: string) => { expect(sel).toContain('[data-bz-dialog]:not([data-bz-dialog="min"])'); expect(sel).toContain('.bz-modal-mask:not(.bz-modal-min)'); expect(sel).toContain('.mh-sheet:not(.is-min)'); return ds; } }) as unknown as Document;
    loiGoi.length = 0;
    expect(laHopTrenCung(app as unknown as Element, doc([app]))).toBe(true);
    expect(laHopTrenCung(app as unknown as Element, doc([app, loi]))).toBe(false);
    expect(laHopTrenCung(app as unknown as Element, doc([app, phieu]))).toBe(false);
    expect(laHopTrenCung(null, doc([app]))).toBe(false);
    expect(loiGoi).toContain('isTopDialog');
  });
});

describe('S047-48 — sửa dở và đóng hộp theo form-kit của lõi', () => {
  it('S047-48 laOSuaDo dùng isDialogEdit của lõi: ô của chính hộp là sửa dở; [data-no-dirty] của lõi cũng miễn', () => {
    loiGoi.length = 0;
    expect(laOSuaDo(phanTu({ input: {}, '[role="dialog"]': HOP }), HOP)).toBe(true);
    expect(laOSuaDo(phanTu({ input: {}, '[data-no-dirty]': {}, '[role="dialog"]': HOP }), HOP)).toBe(false);
    expect(loiGoi).toContain('isDialogEdit');
  });
  it('S047-48 ô riêng của app (ô tìm cột, hàng lọc, phễu lọc nhanh, data-khong-sua-do) vẫn không tính là sửa dở', () => {
    for (const loai of ['.o-tim-cot', 'tr.dgrid-filter', '.dgrid-picker', '[data-khong-sua-do]']) expect(laOSuaDo(phanTu({ input: {}, [loai]: {}, '[role="dialog"]': HOP }), HOP), loai).toBe(false);
  });
  it('S047-48 xinDong theo modalCloseAction của lõi: sửa dở thì Esc / bấm nền không đóng', () => {
    loiGoi.length = 0;
    expect(xinDong(false, 'escape')).toBe(true);
    expect(xinDong(true, 'backdrop')).toBe(false);
    expect(loiGoi).toEqual(['modalCloseAction', 'modalCloseAction']);
  });
});
