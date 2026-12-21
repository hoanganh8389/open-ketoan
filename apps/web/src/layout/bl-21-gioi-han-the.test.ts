// [2026-12-21 01:20 PM Võ Hoàng] BL-21 — test UAT72: mở thẻ thứ 21 thì hỏi, 20 thẻ cũ và mọi phiếu dở còn nguyên (đóng góp)
import { describe, expect, it, vi } from 'vitest';

// Bộ nhớ trình duyệt và cửa sổ cấp trên cùng giả (môi trường test là node).
vi.hoisted(() => {
  const m = new Map<string, string>();
  const kho = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) };
  const g = globalThis as Record<string, unknown>;
  g.localStorage = kho;
  g.sessionStorage = kho;
  const win: Record<string, unknown> = { addEventListener: () => undefined, removeEventListener: () => undefined, location: { pathname: '/' } };
  win.parent = win;
  g.window = win;
  g.document = { addEventListener: () => undefined, visibilityState: 'visible' };
});

import { datChuMay } from '@/lib/auth';
import { coPhieuDo, datGiu } from './WindowDock';
import { dongDeMo, moTheMoi } from './TabWorkspace';

const the = (n: number) => Array.from({ length: n }, (_, i) => ({ pathname: `/thu-${i}`, search: '' }));
const moi = { pathname: '/thu-20', search: '' };

describe('BL-21 — quá 20 thẻ thì hỏi, không tự đóng thẻ', () => {
  it('UAT72 mở thẻ thứ 21: phần mềm hỏi (không trả danh sách mới), 20 thẻ cũ còn nguyên', () => {
    const cu = the(20);
    const truoc = cu.map((t) => t.pathname);
    expect(moTheMoi(cu, moi)).toBeNull();
    expect(cu.map((t) => t.pathname)).toEqual(truoc);
  });

  it('UAT72 chưa đủ 20 thẻ: mở thêm bình thường, không hỏi', () => {
    expect(moTheMoi(the(19), moi)?.map((t) => t.pathname)).toEqual([...the(19).map((t) => t.pathname), '/thu-20']);
  });

  it('UAT72 người dùng chọn thẻ để đóng: chỉ đóng đúng thẻ đó, thẻ khác giữ thứ tự, màn mới mở ở cuối', () => {
    const sau = dongDeMo(the(20), '/thu-5', moi).map((t) => t.pathname);
    expect(sau).toHaveLength(20);
    expect(sau).not.toContain('/thu-5');
    expect(sau.at(-1)).toBe('/thu-20');
    expect(sau.slice(0, -1)).toEqual(the(20).map((t) => t.pathname).filter((p) => p !== '/thu-5'));
  });

  it('UAT72 hộp hỏi đánh dấu được thẻ đang có phiếu dở', () => {
    datChuMay('t-1:u-an');
    datGiu({ key: 'mh:1', kind: 'mh', tab: '/thu-0?moi=order', label: 'Phiếu mua', dirty: true, minimized: true, draft: {}, at: 1 });
    expect(coPhieuDo('/thu-0')).toBe(true);
    expect(coPhieuDo('/thu-1')).toBe(false);
  });
});
