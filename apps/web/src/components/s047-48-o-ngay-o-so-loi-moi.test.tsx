// [2026-12-29 03:04 PM Johnny Chu - Chu Hoàng Anh] S047-48 — mô phỏng dist lõi có chỗ cắm (open-backend #1183): NgayInput / NumInput chuyển sang ô của lõi, lớp và thuộc tính của app tới đúng chỗ
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { BO_CHU_APP } from '@/i18n/chu';

// Lõi 0.9.17 chưa có `inputClassName` nên ô lõi ở đây là bản ghi lại đúng cách #1183 đặt thuộc tính: className + style lên khung, inputClassName lên ô.
vi.mock('@bizcity/web-shell/filter-kit', async (goc) => {
  const m = await goc<typeof import('@bizcity/web-shell/filter-kit')>();
  const O = (kind: string) => ({ className, inputClassName, style, value, onChange: _o, onValueChange: _v, ...rest }: Record<string, unknown>) => (
    <span className={`bz-date bz-date-${kind} ${String(className ?? '')}`} style={style as object}>
      <input {...(rest as object)} className={inputClassName as string} data-kind={kind} defaultValue={value as string} />
    </span>
  );
  return { ...m, FILTER_KIT_CSS: `${m.FILTER_KIT_CSS}:where(.bz-date input){width:100%}`, DateInput: O('date'), TimeInput: O('time'), DateTimeInput: O('datetime') };
});
vi.mock('@bizcity/web-shell/form-kit', async (goc) => {
  const m = await goc<typeof import('@bizcity/web-shell/form-kit')>();
  return { ...m, FORM_KIT_CSS: `${m.FORM_KIT_CSS}:where(.bz-num-input){height:1px}` };
});

const { NgayInput, GioInput, NgayGioInput, O_NGAY_LOI } = await import('./NgayInput');
const { NumInput, O_SO_LOI } = await import('./ui');
const ve = (n: ReactNode) => renderToStaticMarkup(<I18nProvider initial={BO_CHU_APP}>{n}</I18nProvider>);
const khong = () => undefined;

describe('S047-48 — lõi có chỗ cắm ⇒ ô ngày / ô số của lõi', () => {
  it('cờ bật theo chuỗi CSS của lõi', () => {
    expect(O_NGAY_LOI).toBe(true);
    expect(O_SO_LOI).toBe(true);
  });

  it('ô ngày: lớp của màn + o-tg + data-o-tg lên chính ô; khung mang o-tg-boc', () => {
    const h = ve(<NgayInput className="input w-md" value="2026-12-29" onChange={khong} title="Ngày hạch toán" />);
    expect(h).toMatch(/^<span class="bz-date bz-date-date o-tg-boc">/);
    expect(h).toMatch(/<input[^>]*class="input w-md o-tg"/);
    expect(h).toContain('data-o-tg="date"');
    expect(h).toContain('title="Ngày hạch toán"');
  });

  it('style có độ rộng ⇒ style lên khung, ô thêm o-tg-rong; style không độ rộng thì không', () => {
    const a = ve(<NgayInput className="input" style={{ width: 140 }} value="" onChange={khong} />);
    expect(a).toMatch(/<span[^>]*o-tg-boc[^>]*style="width:140px"/);
    expect(a).toMatch(/<input[^>]*class="input o-tg o-tg-rong"/);
    const b = ve(<NgayInput className="input" style={{ fontWeight: 700 }} value="" onChange={khong} />);
    expect(b).toMatch(/<input[^>]*class="input o-tg"/);
  });

  it('ô giờ / ngày giờ cũng sang lõi, đúng data-o-tg', () => {
    expect(ve(<GioInput className="input" value="08:30" onChange={khong} />)).toContain('data-o-tg="time"');
    expect(ve(<NgayGioInput className="input" value="2026-12-29T08:30" onChange={khong} />)).toContain('data-o-tg="datetime-local"');
  });

  it('ô số không nút ▲▼ ⇒ NumInput của lõi (bz-num-input + lớp của app); có step ⇒ giữ DOM app', () => {
    const a = ve(<NumInput value={1234.5} onChange={khong} />);
    expect(a).toMatch(/^<input[^>]*class="bz-num-input input num"/);
    const b = ve(<NumInput value={1} onChange={khong} step={1} />);
    expect(b).toMatch(/^<span class="num-step">/);
    expect(b).not.toContain('bz-num-input');
  });
});
