// [2026-12-21 05:16 PM Võ Hoàng] PHASE-047 — S047-48 đợt 1 (Q008-7): Modal của app theo luật `closeDecision` của lõi —
//   form đang sửa dở thì Esc / bấm nền không đóng; ô tìm / ô lọc / hộp con không làm hộp "sửa dở" (đóng góp)
// [2026-12-23 10:30 AM Võ Hoàng] S047-48 — laOSuaDo theo isDialogEdit của lõi: hộp được nhận ra bằng role="dialog" (phần tử .modal mang role này), phần tử giả khai theo đó (đóng góp)
import { describe, expect, it } from 'vitest';
import { closeDecision } from '@bizcity/web-shell/dialog-model';
import { laOSuaDo, xinDong } from './ui';

/** Phần tử giả: `closest(sel)` khớp khi một trong các bộ chọn đã khai nằm trong danh sách hỏi. */
const phanTu = (khop: Record<string, unknown>) => ({
  closest: (sel: string) => {
    for (const [k, v] of Object.entries(khop)) if (sel.split(',').map((s) => s.trim()).includes(k)) return v;
    return null;
  },
}) as unknown as Element;
const HOP = { ten: 'hộp này' } as unknown as Element;
const HOP_CON = { ten: 'hộp con' } as unknown as Element;

describe('S047-48 đợt 1 — Esc / bấm nền với form đang sửa dở (Q008-7)', () => {
  it('chưa sửa gì: Esc và bấm nền đóng như cũ', () => {
    expect(xinDong(false, 'escape')).toBe(true);
    expect(xinDong(false, 'backdrop')).toBe(true);
  });

  it('đang sửa dở: Esc và bấm nền KHÔNG đóng (mất dữ liệu đang nhập)', () => {
    expect(xinDong(true, 'escape')).toBe(false);
    expect(xinDong(true, 'backdrop')).toBe(false);
  });

  it('cùng luật với lõi: kết quả trùng closeDecision của @bizcity/web-shell', () => {
    for (const suaDo of [false, true]) for (const via of ['escape', 'backdrop'] as const) {
      expect(xinDong(suaDo, via)).toBe(closeDecision({ phase: suaDo ? 'dirty' : 'ready', dirty: suaDo }, via) === 'close');
    }
  });

  it('gõ vào ô nhập / ô chọn / ô nhiều dòng của chính hộp ⇒ đang sửa dở', () => {
    for (const o of ['input', 'select', 'textarea', '[contenteditable="true"]']) {
      expect(laOSuaDo(phanTu({ [o]: {}, '[role="dialog"]': HOP }), HOP)).toBe(true);
    }
  });

  it('ô tìm, ô lọc của bảng, phễu lọc nhanh ⇒ không tính là sửa dở', () => {
    for (const loai of ['[type="search"]', '[role="searchbox"]', '.o-tim-cot', 'tr.dgrid-filter', '.bz-grid-filter', '.dgrid-picker', '.bz-grid-picker', '[data-khong-sua-do]']) {
      expect(laOSuaDo(phanTu({ input: {}, [loai]: {}, '[role="dialog"]': HOP }), HOP)).toBe(false);
    }
  });

  it('ô của hộp con mở chồng (DOM lồng trong hộp cha) ⇒ hộp cha không thành sửa dở', () => {
    expect(laOSuaDo(phanTu({ input: {}, '[role="dialog"]': HOP_CON }), HOP)).toBe(false);
  });

  it('bấm nút, chữ thường trong thân hộp ⇒ không phải ô nhập', () => {
    expect(laOSuaDo(phanTu({ button: {}, '[role="dialog"]': HOP }), HOP)).toBe(false);
    expect(laOSuaDo(null, HOP)).toBe(false);
  });

});
