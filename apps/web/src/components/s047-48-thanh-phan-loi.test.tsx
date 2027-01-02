// [2026-12-23 11:00 AM Võ Hoàng] S047-48 — đợt 3: Modal / Field / Money của app là bản của form-kit lõi 0.9.11, NumInput dùng phép tính của lõi (lớp bz-* của lõi + lớp cũ của app cho CSS / mã đang dò) (đóng góp)
// [2027-01-02 09:10 AM Võ Hoàng] S047-48 — ca NumInput chia nhánh theo O_SO_LOI: lõi ≥ 0.9.19 (open-backend #1183) ô không nút là ô lõi `bz-num-input input num`; lõi cũ giữ `input num` của app
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { BO_CHU_APP } from '@/i18n/chu';
import { Field, Modal, Money, NumInput, O_SO_LOI } from './ui';
import { kiemBatBuoc, ganLoiMayChu } from './kiemLoi';

const ve = (n: React.ReactNode) => renderToStaticMarkup(<I18nProvider initial={BO_CHU_APP}><MemoryRouter>{n}</MemoryRouter></I18nProvider>);
const ghi = <><button type="button" className="btn btn-primary">Ghi</button><button type="button" className="btn" data-view-ok>In</button></>;

describe('S047-48 đợt 3 — Modal của app là Modal của form-kit lõi', () => {
  it('S047-48 khung hộp do lõi vẽ (bz-modal-*), giữ lớp cũ của app trên lớp nền / hộp / thân / chân', () => {
    const h = ve(<Modal title="Thêm khách" onClose={() => undefined} footer={ghi}><input /></Modal>);
    expect(h).toMatch(/class="bz-modal-mask modal-mask"/);
    expect(h).toMatch(/class="bz-modal modal"/);
    expect(h).toMatch(/class="bz-modal-head"/);
    expect(h).toMatch(/class="bz-modal-body modal-body"/);
    expect(h).toMatch(/class="bz-modal-foot modal-foot"/);
    expect(h).toContain('? Hướng dẫn');
  });
  it('S047-48 cỡ hộp: wide / small / chứng từ ⇒ lớp lõi + lớp cũ (wide, small, chung-tu); chứng từ giữ dòng phím F9 của app', () => {
    expect(ve(<Modal title="A" wide onClose={() => undefined} footer={ghi}>{null}</Modal>)).toMatch(/class="bz-modal bz-modal-wide modal wide"/);
    expect(ve(<Modal title="A" small onClose={() => undefined} footer={ghi}>{null}</Modal>)).toMatch(/class="bz-modal bz-modal-small modal small"/);
    const ct = ve(<Modal title="Phiếu chi" voucher={{ total: 1500000 }} onClose={() => undefined} footer={ghi}>{null}</Modal>);
    expect(ct).toMatch(/class="bz-modal bz-modal-wide bz-modal-voucher modal wide chung-tu"/);
    expect(ct).toContain('F9 - Thêm nhanh');
    expect(ct).toContain('1.500.000');
  });
  it('S047-48 chế độ xem: nút Sửa / Thoát mang lớp nút của app, nút footer data-view-ok vẫn hiện', () => {
    const h = ve(<Modal title="Khách — KH01" viewFirst onClose={() => undefined} footer={ghi}><input /></Modal>);
    expect(h).toMatch(/bz-modal-locked/);
    expect(h).toMatch(/<button type="button" class="btn btn-primary"[^>]*>Sửa<\/button>/);
    expect(h).toMatch(/<button type="button" class="btn">Thoát<\/button>/);
    expect(h).toContain('>In</button>');
    expect(h).not.toContain('>Ghi</button>');
  });
});

describe('S047-48 đợt 3 — Field / NumInput / Money của lõi', () => {
  it('S047-48 Field: lớp bz-field, dấu sao bz-req, dấu ? của lõi, tên trường gửi máy chủ ở data-field', () => {
    const h = ve(<Field label="Mã khách (*)" truong="code" tip="Mã duy nhất"><input /></Field>);
    expect(h).toMatch(/class="bz-field"/);
    expect(h).toContain('data-field="code"');
    expect(h).toMatch(/class="bz-req"/);
    expect(h).toMatch(/bz-mark-help/);
    const loi = ve(<Field label="Số tiền" error="Phải lớn hơn 0" full><input /></Field>);
    expect(loi).toMatch(/class="bz-field bz-field-full bz-invalid"/);
    expect(loi).toContain('Phải lớn hơn 0');
  });
  it('S047-48 NumInput: ô không nút theo lõi đang ghim (có chỗ cắm ⇒ ô lõi bz-num-input + lớp app; chưa có ⇒ ô app input num), ô có step giữ num-step của app, chữ hiện / nút ▲▼ theo phép tính và chữ của lõi', () => {
    const o = ve(<NumInput value={506018.52} onChange={() => undefined} />);
    if (O_SO_LOI) expect(o).toMatch(/class="bz-num-input input num"[^>]*value="506.018,52"/);
    else {
      expect(o).toMatch(/class="input num"[^>]*value="506.018,52"/);
      expect(o).not.toContain('bz-num-input');
    }
    expect(ve(<NumInput value={0} onChange={() => undefined} />)).toMatch(/value=""/);
    const st = ve(<NumInput value={3} onChange={() => undefined} step={1} decimals={0} />);
    expect(st).toMatch(/class="num-step"/);
    expect(st).toContain('Tăng 1 (Ctrl + ↑)');
  });
  it('S047-48 Money: số âm lớp bz-neg, đậm bz-strong, 0 để trống', () => {
    expect(ve(<Money value={-1234567} />)).toBe('<span class="bz-neg">-1.234.567</span>');
    expect(ve(<Money value={1500000} bold />)).toBe('<span class="bz-strong">1.500.000</span>');
    expect(ve(<Money value={0} />)).toBe('<span></span>');
  });
});

describe('S047-48 đợt 3 — báo lỗi tại ô nhận ô của lõi', () => {
  /** Gốc giả: ghi lại bộ chọn được hỏi. */
  const goc = () => { const hoi: string[] = []; return { hoi, root: { querySelectorAll: (s: string) => { hoi.push(s); return []; }, querySelector: (s: string) => { hoi.push(s); return null; } } as unknown as HTMLElement }; };
  it('S047-48 rà ô bắt buộc tìm cả .bz-field (Field của lõi)', () => {
    const g = goc();
    kiemBatBuoc(g.root);
    expect(g.hoi.some((s) => s.split(',').map((x) => x.trim()).includes('.bz-field'))).toBe(true);
  });
  it('S047-48 lỗi máy chủ theo trường khớp cả data-field (Field của lõi) lẫn data-truong (ô cũ)', () => {
    (globalThis as { CSS?: unknown }).CSS ??= { escape: (s: string) => s };
    const g = goc();
    ganLoiMayChu(g.root, ['Mã: trùng'], [{ path: 'code', message: 'Mã: trùng' }]);
    expect(g.hoi.some((s) => s.includes('[data-field="code"]'))).toBe(true);
    expect(g.hoi.some((s) => s.includes('[data-truong="code"]'))).toBe(true);
  });
});
