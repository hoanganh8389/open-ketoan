// [2026-12-14 09:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: chữ vi / en cùng khoá, app khoá vi, module dịch qua mặt tiền, màn không đổi
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider, SHELL_CATALOGS, useT as useTLoi } from '@bizcity/web-shell/i18n';
import { provideUiKit, useT, type UiKitImpl } from '@ketoan/ui-kit';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import { installUiKit } from '@/lib/uiKitHost';
import { BO_CHU_APP, CHU_KETOAN, boChu } from './chu';

const ve = (n: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{n}</QueryClientProvider>);
function ManModule() {
  const { t, locale } = useT();
  return <p>{locale}|{t('ketoan:ledger.credit')}|{t('ketoan:account')}|{t('common.save')}|{t('ketoan:khong.co')}</p>;
}

describe('danh mục chữ', () => {
  it('vi và en cùng khoá, cùng tham số, không ô trống', () => {
    const thamSo = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    expect(Object.keys(CHU_KETOAN.en).sort()).toEqual(Object.keys(CHU_KETOAN.vi).sort());
    for (const k of Object.keys(CHU_KETOAN.vi) as (keyof typeof CHU_KETOAN.vi)[]) {
      expect(CHU_KETOAN.en[k].trim(), k).not.toBe('');
      expect(thamSo(CHU_KETOAN.en[k]), k).toEqual(thamSo(CHU_KETOAN.vi[k]));
    }
  });
  // [2026-12-14 11:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-23: không chép chữ của lõi; bảng cụm từ chỉ trỏ tới khoá có thật
  it('không chép lại chữ dùng chung của lõi (cùng chữ vi và cùng chữ en)', () => {
    const { vi, en } = SHELL_CATALOGS as unknown as Record<'vi' | 'en', { shell: Record<string, string> }>;
    const chung = Object.keys(vi.shell).filter((k) => /^(common|ui|state|form|date|period|filter|grid|modal|pick|doc|nav|dock)\./.test(k));
    expect(chung.length).toBeGreaterThan(0);
    const cap = new Map(chung.map((k) => [`${vi.shell[k]}|${en.shell[k]}`, k]));
    const trung = (Object.keys(CHU_KETOAN.vi) as (keyof typeof CHU_KETOAN.vi)[])
      .filter((k) => cap.has(`${CHU_KETOAN.vi[k]}|${CHU_KETOAN.en[k]}`));
    expect(trung).toEqual([]);
  });
  it('bảng cụm từ: khoá nào cũng có thật, khoá nào của ketoan cũng có cụm từ dùng', () => {
    const tep = new URL('../../../../docs/phases/PHASE-047-VIEW-FRAMEWORK/cong-cu/cum-tu.json', import.meta.url);
    const { cum } = JSON.parse(readFileSync(tep, 'utf8')) as { cum: Record<string, string | string[]> };
    const khoa = new Set(Object.values(cum).filter(Array.isArray).flat() as string[]);
    const co = new Set([...Object.keys(CHU_KETOAN.vi).map((k) => `ketoan:${k}`), ...Object.keys((SHELL_CATALOGS.vi as unknown as { shell: Record<string, string> }).shell)]);
    expect([...khoa].filter((k) => !co.has(k))).toEqual([]);
    expect(Object.keys(CHU_KETOAN.vi).filter((k) => !khoa.has(`ketoan:${k}`))).toEqual([]);
  });
  it('app khoá tiếng Việt', () => {
    expect(BO_CHU_APP.locale).toBe('vi');
  });
});

describe('useT ở @ketoan/ui-kit', () => {
  it('khung thật: module lấy chữ vi, đổi bộ chữ thì ra en, khoá lạ trả chính khoá', () => {
    installUiKit();
    expect(ve(<I18nProvider initial={BO_CHU_APP}><ManModule /></I18nProvider>)).toBe('<p>vi|Có|Tài khoản|Lưu|ketoan:khong.co</p>');
    expect(ve(<I18nProvider initial={boChu('en')}><ManModule /></I18nProvider>)).toBe('<p>en|Credit|Account|Save|ketoan:khong.co</p>');
  });
  it('khung chưa cấp useT: trả chính khoá, không vỡ màn', () => {
    provideUiKit({} as UiKitImpl);
    expect(ve(<ManModule />)).toBe('<p>vi|ketoan:ledger.credit|ketoan:account|common.save|ketoan:khong.co</p>');
    installUiKit();
  });
});

describe('màn không đổi', () => {
  it('thành phần chung vẽ giống hệt khi có và không có provider', () => {
    const man = <><Loading /><Empty /><ErrorBox error={new Error('lỗi thử')} /></>;
    expect(ve(<I18nProvider initial={BO_CHU_APP}>{man}</I18nProvider>)).toBe(ve(man));
  });
  it('chữ khung của lõi ở bộ chữ app trùng với mặc định của lõi', () => {
    function Khung() { const { t } = useTLoi(); return <i>{t('common.cancel')}</i>; }
    expect(ve(<I18nProvider initial={BO_CHU_APP}><Khung /></I18nProvider>)).toBe(ve(<Khung />));
  });
});
