// [2026-12-27 11:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 3: UAT73 ba loại chứng từ (chuyển kho, mua MH11, thu chi) dùng cùng khung chứng từ chung, có trạng thái và nút chính, có vùng việc
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { installUiKit } from '@/lib/uiKitHost';
import { AuthProvider } from '@/lib/auth';
import { BO_CHU_APP } from '@/i18n/chu';
import { vungViecKey, type VungViecDuLieu } from '@/components/chung-tu/VungViec';
import { PhieuChuyenKhoForm } from '@/phan-he/kho/chuyen-kho/PhieuChuyenKhoForm';
import type { CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { CashVoucherForm } from './CashVoucherForm';
import type { ExistingVoucher } from './VoucherForm';

installUiKit();
const khong = () => undefined;
const vv = (docRef: string, ten: string | null): VungViecDuLieu => ({
  docRef, docNo: null, docType: 'x', status: 'draft', branchCode: 'SD', lienQuan: [], traoDoi: [],
  buocTiep: ten ? { viec: 'x', ten, quyen: 'x', chiNhanh: 'SD', nguoiLamDuoc: [{ userId: '1', ten: 'Mai' }], toiLamDuoc: true } : null,
});
const ve = (n: ReactNode, du?: VungViecDuLieu) => {
  const qc = new QueryClient();
  if (du) qc.setQueryData(vungViecKey(du.docRef), du);
  return renderToStaticMarkup(<MemoryRouter><QueryClientProvider client={qc}><I18nProvider initial={BO_CHU_APP}><AuthProvider>{n}</AuthProvider></I18nProvider></QueryClientProvider></MemoryRouter>);
};
/** Phần của khung chung trong HTML: hộp, hàng tiêu đề, chỗ gắn vùng việc, chân. */
const KHUNG = ['class="mh-sheet-box uxc" role="dialog"', 'class="mh-sheet-head"', 'class="kcc-vung-viec" role="region"', 'class="mh-sheet-foot'];
const nutChinh = (h: string) => h.match(/<button class="btn btn-primary"[^>]*>([^<]+)<\/button>/)?.[1];

const ck: CkDoc = { id: '42', docNo: 'CK2600142', docDate: '2026-12-27', fromBranchCode: 'CN01', fromWarehouse: 'CN01-1', toBranchCode: 'SD', toWarehouse: 'SD-1', note: '', status: 'shipped',
  lines: [{ lineKey: 'a', sku: 'SUA27', name: 'Sữa', unit: 'hộp', qty: 5 }], totalQty: 5, totalReceived: 0, short: false };
const pt = { id: '88', docKey: 'k88', docNo: 'PT2600088', status: 'draft', version: 1, canModify: true,
  payload: { type: 'receipt', docDate: '2026-12-27', description: 'Thu tiền khách', lines: [{ debitAccount: '1111', creditAccount: '131', amount: 1000, description: 'Thu tiền khách' }] } } as unknown as ExistingVoucher;

describe('BL-27 UAT73 — ba loại chứng từ cùng một khung', () => {
  it('phiếu chuyển kho: khung chung, nhãn trạng thái, nút chính Nhận hàng, vùng việc', () => {
    const h = ve(<PhieuChuyenKhoForm value={ck} saving={false} error={null} onSave={khong} onClose={khong} onAction={khong} onReceive={khong} quyen={{ receive: true }} />, vv('kho.transfer:42', 'Phiếu chuyển kho chờ nhận'));
    for (const k of KHUNG) expect(h).toContain(k);
    expect(h).toMatch(/<span class="badge badge-warn">[^<]+<\/span>/);
    expect(nutChinh(h)).toBe('Nhận hàng');
    expect(h).toContain('Phiếu chuyển kho chờ nhận');
  });
  it('phiếu thu (thu chi): khung chung qua VoucherModal, nhãn trạng thái, nút chính Ghi sổ, vùng việc theo quy.receipt:<id>', () => {
    const h = ve(<CashVoucherForm type="receipt" existing={pt} onClose={khong} onSaved={khong} />, vv('quy.receipt:88', null));
    for (const k of KHUNG) expect(h).toContain(k);
    expect(h).toMatch(/class="ct-chip[^"]*">[^<]+/);
    expect(h).toContain('Không còn bước chờ');
    const moi = ve(<CashVoucherForm type="receipt" onClose={khong} onSaved={khong} />);
    expect(moi).toContain('class="mh-sheet-box uxc" role="dialog"');
    expect(nutChinh(moi)).toBe('Ghi sổ');
    expect(moi).not.toContain('kcc-vung-viec');
  });
  it('phiếu mua MH11: cùng vỏ KhungChungTuVo, gắn vùng việc theo mua-hang.document:<id>, có nhãn trạng thái và nút chính ở chân', () => {
    // MH11 không dựng được bằng SSR (useSyncExternalStore không có bản máy chủ), môi trường test không có DOM ⇒ kiểm mã nguồn như test S047-49 lát 3.
    const src = fs.readFileSync(path.resolve(__dirname, '../../phan-he/mua-hang/chung-tu/PhieuMuaForm.tsx'), 'utf8');
    expect(src).toMatch(/<KhungChungTuVo sheetRef=\{gocSheet\}/);
    expect(src).toMatch(/vungViec=\{[^}]*<VungViec docRef=\{`mua-hang\.document:\$\{value\.id\}`\} \/>/);
    expect(src).toMatch(/<ChungTuChan/);
    expect(src).toMatch(/btn btn-primary/);
  });
  it('vỏ dùng chung: cả ba đi qua KhungChungTuVo (chuyển kho qua KhungChungTu, thu chi qua VoucherModal, MH11 dùng thẳng)', () => {
    const doc = (p: string) => fs.readFileSync(path.resolve(__dirname, p), 'utf8');
    expect(doc('../../phan-he/kho/chuyen-kho/PhieuChuyenKhoForm.tsx')).toMatch(/<KhungChungTu title=/);
    expect(doc('../../components/voucher/VoucherModal.tsx')).toMatch(/if \(chan\) return \(\n\s*<KhungChungTuVo /);
    expect(doc('../../components/chung-tu/KhungChungTu.tsx')).toMatch(/<KhungChungTuVo sheetRef=\{sheet\}/);
  });
});
