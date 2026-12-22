// [2026-12-22 03:55 PM Võ Hoàng] S047-19 — lát A: so kết quả mới (theo mã) với cách tính theo chữ trước khi sửa; dịch nhãn không đổi kết quả (đóng góp)
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { MemoryRouter } from 'react-router-dom';
import { boChu } from '@/i18n/chu';
import { datOLoc, type OLocBc } from './BaoCaoThe';
import { boMucTrung } from './ChinhSachPage';
import { gonTien, phuDaHachToan } from './TongQuanCs';
import { RuleEditor } from './quyTac';
import { lopBadgeHd, tinhTrangHd } from '../du-lieu';
import { boCanhBao } from '../hoa-don/NhapHoaDon';

describe('S047-19 lát A — chính sách mua', () => {
  it('BaoCaoThe: ô lọc ghi vào đúng trường như cách đọc nhãn cũ, nhãn đổi (tiếng Anh) vẫn đúng', () => {
    // cách cũ: suy trường từ nhãn đang hiện
    const cu = (k: string) => (k === 'Tính chất kế toán' ? 'kt' : k === 'Nhóm chính sách' ? 'nhom' : k === 'Tình trạng' ? 'tt' : 'loai');
    const o: [OLocBc, string, string][] = [['kt', 'Tính chất kế toán', 'Accounting nature'], ['nhom', 'Nhóm chính sách', 'Policy group'], ['tt', 'Tình trạng', 'Status'], ['loai', 'Loại chính sách (chi tiết)', 'Policy type (detail)']];
    for (const [khoa, vi, en] of o) {
      expect(datOLoc(khoa, 'X')).toEqual({ [cu(vi)]: 'X' });
      // cách cũ với nhãn tiếng Anh rơi hết vào 'loai' — lỗi mà việc này bỏ
      if (khoa !== 'loai') expect(cu(en)).toBe('loai');
    }
  });

  it('ChinhSachPage: menu ▾ của dòng giống hệt cách lọc theo nhãn cũ ở mọi tổ hợp quyền', () => {
    const cu = <T extends { label: string }>(chinh: { label: string }, them: T[]) => them.filter((x) => x.label !== chinh.label && !(chinh.label === 'Xem' && x.label === 'Xem chi tiết'));
    for (const datDuoc of [true, false]) for (const suaDuoc of [true, false]) for (const them0 of [true, false]) {
      const chinh = datDuoc ? { id: 'dat', label: 'Đặt hàng' } : suaDuoc ? { id: 'sua', label: 'Sửa' } : { id: 'xem', label: 'Xem' };
      const them = [{ id: 'xem', label: 'Xem chi tiết' }, ...(suaDuoc ? [{ id: 'sua', label: 'Sửa' }] : []), ...(them0 ? [{ id: 'nhan-ban', label: 'Nhân bản' }] : []), { id: 'theo-doi', label: 'Theo dõi thực hiện' }];
      expect(boMucTrung(chinh, them).map((x) => x.id), JSON.stringify({ datDuoc, suaDuoc, them0 })).toEqual(cu(chinh, them).map((x) => x.id));
      // nhãn dịch sang tiếng Anh: kết quả theo mã không đổi
      const en = (x: { id: string; label: string }) => ({ ...x, label: `${x.label} (en)` });
      expect(boMucTrung(en(chinh), them.map(en)).map((x) => x.id)).toEqual(cu(chinh, them).map((x) => x.id));
    }
  });

  it('TongQuanCs: dòng phụ ô Đã hạch toán giống hệt cách lọc theo câu cũ', () => {
    const cu = (t: { dk: number; ht: number; htDk: number }, g: (n: number) => string) => [t.dk ? `${Math.round((t.htDk / t.dk) * 100)}% dự kiến` : 'Chưa có dự kiến', t.ht - t.htDk > 0 ? `${g(t.ht - t.htDk)} chưa có dự kiến` : ''].filter((x, i, a) => x && !(i === 1 && a[0] === 'Chưa có dự kiến')).join(' · ');
    for (const dk of [0, 1000, 3_000_000]) for (const ht of [0, 500, 2_000_000, 5_000_000]) for (const htDk of [0, 500, 2_000_000]) {
      if (htDk > ht) continue;
      const t = { dk, ht, htDk };
      expect(phuDaHachToan(t), JSON.stringify(t)).toBe(cu(t, gonTien));
    }
  });

  it('quyTac: ô tiền không lặp đơn vị "đ"; ghi chú chưa VAT theo ngôn ngữ', () => {
    const ve = (locale: 'vi' | 'en', kind: string, rule: Record<string, unknown>) => renderToStaticMarkup(
      h(MemoryRouter, null, h(QueryClientProvider, { client: new QueryClient() }, h(I18nProvider, { locale, initial: boChu(locale) },
        h(RuleEditor, { kind: kind as never, rule, onChange: () => undefined })))));
    const vi = ve('vi', 'trade_support', { cs: 'CS09', amount: 900_000 });
    expect(vi).toContain(', chưa VAT');
    expect(ve('en', 'trade_support', { cs: 'CS09', amount: 900_000 })).toContain(', excl. VAT');
    const ck = ve('vi', 'trade_discount', { amount: 100_000 });
    expect(ck).not.toMatch(/<span class="muted">đ<\/span>/);
  });
});

describe('S047-19 lát B — màn dùng mã máy chủ gửi', () => {
  type Hd = { status: 'draft' | 'pending' | 'active' | 'liquidated' | 'cancelled'; endDate: string | null };
  const hom = '2026-12-22';
  const chuCu = (c: Hd) => (c.status === 'draft' ? 'Nháp' : c.status === 'pending' ? 'Chờ duyệt' : c.status === 'cancelled' ? 'Đã huỷ' : c.status === 'liquidated' ? 'Đã thanh lý' : c.endDate && c.endDate < hom ? 'Hết hiệu lực' : 'Đang hiệu lực');
  const MAU: Hd[] = (['draft', 'pending', 'active', 'liquidated', 'cancelled'] as const).flatMap((status) => [null, '2026-12-21', hom, '2027-01-01'].map((endDate) => ({ status, endDate })));
  it('HopDongPage / PhieuMuaForm: màu nhãn, dòng hết hiệu lực, cảnh báo hợp đồng giống hệt cách so chữ cũ', () => {
    for (const c of MAU) {
      const statusText = chuCu(c);
      const badgeCu = statusText === 'Đang hiệu lực' ? 'badge-ok' : statusText === 'Hết hiệu lực' || c.status === 'pending' ? 'badge-warn' : c.status === 'cancelled' ? 'badge-bad' : 'badge-gray';
      // có mã từ máy chủ (statusKey) và bản cũ thiếu mã: cùng kết quả
      for (const statusKey of [undefined, tinhTrangHd(c, hom)]) {
        const k = tinhTrangHd({ ...c, statusKey }, hom);
        expect(lopBadgeHd(k), JSON.stringify(c)).toBe(badgeCu);
        expect(k === 'expired', JSON.stringify(c)).toBe(statusText === 'Hết hiệu lực');
        expect(k !== 'active', JSON.stringify(c)).toBe(statusText !== 'Đang hiệu lực');
      }
    }
  });
  it('NhapHoaDon: nhập ngày thì bỏ đúng cảnh báo thiếu ngày theo mã, chữ đã dịch vẫn bỏ được', () => {
    const x = { warnings: ['Thiếu số hoá đơn', 'Thiếu ngày hoá đơn', 'Cộng dòng 1 khác'], warningCodes: ['thieu-so', 'thieu-ngay', 'lech-tien-hang'] };
    const cu = x.warnings.filter((w) => w !== 'Thiếu ngày hoá đơn');
    expect(boCanhBao(x, 'thieu-ngay')).toEqual({ warnings: cu, warningCodes: ['thieu-so', 'lech-tien-hang'] });
    const en = { ...x, warnings: ['Missing invoice number', 'Missing invoice date', 'Line total differs'] };
    expect(boCanhBao(en, 'thieu-ngay').warnings).toEqual(['Missing invoice number', 'Line total differs']);
    // máy chủ cũ chưa gửi mã: giữ nguyên, không đoán theo chữ
    expect(boCanhBao({ warnings: x.warnings }, 'thieu-ngay').warnings).toEqual(x.warnings);
  });
});
