// [2026-12-22 09:05 PM Võ Hoàng] S047-54 — thanh trên màn báo cáo là đúng thanh MH11: cùng khung ThanhTren, cùng thứ tự nút, ô kỳ một nút, Nhóm hàng không lên thanh, Xem báo cáo, Chọn mặt hàng, Xuất / Cột khoá có lý do (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { BO_CHU_APP, boChu } from '@/i18n/chu';
import { AuthProvider } from '@/lib/auth';
import { FilterLayout, oTraiBaoCao, useMoBoLoc } from '@/components/ReportPanel';
import { TienDoTai } from '@/components/TienDoTai';
import { ThanhDanhSach } from './ThanhDanhSach';
import { ThanhTren } from './ThanhTren';
import { useNutBang } from './HopThoaiChung';
import { ItemLedgerPage } from '@/phan-he/kho/inventory/InventoryPages';
import { datConTroBoLoc } from '@/components/ReportPanel';
import { bungGoiYKhiFocus, focusKhongBungGoiY } from '@/components/pickers';

const ve = (n: ReactNode, bo = BO_CHU_APP) => renderToStaticMarkup(<I18nProvider initial={bo}><QueryClientProvider client={new QueryClient()}><AuthProvider><MemoryRouter>{n}</MemoryRouter></AuthProvider></QueryClientProvider></I18nProvider>).replace(/<!-- -->/g, '');
const khong = () => undefined;
const loc = <label className="field"><span>Trạng thái</span><select className="select"><option>Đã duyệt</option></select></label>;

/** Thứ tự nút bên phải thanh, quy về tên ô của khung (tên chữ của hai thanh có thể khác: "In" / "In danh sách"). */
function thuTu(h: string): string[] {
  const dau = h.indexOf('ct-toolbar-phai');
  const cuoi = h.indexOf('<aside', dau);
  const phai = h.slice(dau, cuoi > 0 ? cuoi : undefined);
  const ds: string[] = [];
  for (const m of phai.matchAll(/aria-label="([^"]+)"|rp-bo-ts-nut|data-o="bo-loc-cua-toi"|rp-xem/g)) {
    const x = m[1] ?? m[0];
    const ten = x === 'rp-bo-ts-nut' || x === 'data-o="bo-loc-cua-toi"' ? 'boLocCuaToi' : x === 'rp-xem' ? 'dau' : x === 'Làm mới' ? 'lamMoi' : (x === 'Xuất Excel' || x === 'Xuất') ? 'xuat' : /^In/.test(x) ? 'inDs' : x === 'Bộ lọc' ? 'boLoc' : (x === 'Thiết lập cột' || x === 'Cột') ? 'cot' : x === 'Hướng dẫn' ? 'huongDan' : null;
    if (ten && ds.at(-1) !== ten) ds.push(ten);
  }
  return ds;
}

function BaoCao({ xemBaoCao }: { xemBaoCao?: boolean }) {
  return <FilterLayout filters={loc} boThamSo={{ value: { from: '2026-12-01' }, onApply: khong }} xemBaoCao={xemBaoCao}>NOI-DUNG</FilterLayout>;
}
function DanhSach() {
  const b = useNutBang();
  return <ThanhDanhSach lamMoi={khong} bang={b} boLoc={{ soLoc: 0, onMo: khong, onLoc: khong, onMacDinh: khong, children: null }} />;
}

describe('S047-54 — thanh báo cáo và thanh MH11 là một', () => {
  // [2026-12-30 11:04 AM Nguyễn Văn Thủy] VFER-D1 — thanh báo cáo y hệt thanh Mua hàng: bỏ nút ★ Bộ lọc / Bộ tham số; bộ tham số dựng ẩn (áp bộ mặc định) (đóng góp)
  it('cùng thứ tự nút bên phải: Làm mới · Xuất · In · Lọc · Cột; không còn nút ★', () => {
    expect(thuTu(ve(<DanhSach />))).toEqual(['lamMoi', 'xuat', 'inDs', 'boLoc', 'cot']);
    expect(thuTu(ve(<BaoCao />))).toEqual(['lamMoi', 'xuat', 'inDs', 'boLoc', 'cot']);
  });
  it('báo cáo không còn nút ★; bộ tham số vẫn dựng ẩn; nút Lọc có chữ như MH11, không còn biểu tượng thanh trượt', () => {
    const h = ve(<BaoCao />);
    expect(h).not.toContain('rp-bo-ts-nut');
    expect(h).toMatch(/<div hidden[^>]*>[\s\S]*bo-tham-so/);
    expect(h).toMatch(/ct-pheu rp-mo-loc[^>]*>[^<]*<svg[^>]*lucide-filter[\s\S]*?nut-chu">Lọc/);
    expect(h).not.toContain('lucide-sliders-horizontal');
  });
  it('ngăn Bộ lọc kiểu MH11: đầu "Bộ lọc", ô lọc, chân nút "Lọc"; không còn nút Tìm kiếm trong ngăn', () => {
    const h = ve(<BaoCao />);
    const ngan = h.slice(h.indexOf('rp-ngan-loc'));
    expect(ngan).toMatch(/ct-ngan-dau[\s\S]*<b>Bộ lọc<\/b>[\s\S]*Trạng thái[\s\S]*ct-nut-loc">Lọc<\/button>/);
    expect(h).not.toContain('Tìm kiếm');
  });
  // [2026-12-30 11:02 AM Nguyễn Văn Thủy] VFER-D1 — kỳ là một nút gọn "01/12/2026 – 22/12/2026 ▾" (bấm mở kỳ nhanh + Từ ngày / Đến ngày) để thanh không rớt hàng (đóng góp)
  it('ô trái: Chi nhánh và một nút kỳ gọn (từ – đến); Nhóm hàng không lên thanh', () => {
    const h = ve(<ThanhTren o={oTraiBaoCao({
      cn: { value: '', onChange: khong },
      ky: { from: '2026-12-01', to: '2026-12-22', onChange: khong },
      nhom: { value: '', onChange: khong },
    })} />);
    expect(h).toContain('class="ct-chi-nhanh"');
    expect(h).toContain('ct-ky-nut');
    expect(h).toContain('01/12/2026 – 22/12/2026');
    expect(h).not.toContain('tlc-ky');
    expect(h).not.toContain('Nhóm hàng');
  });
  it('báo cáo tại một ngày: nút kỳ chỉ ghi Đến ngày', () => {
    const h = ve(<ThanhTren o={oTraiBaoCao({ ky: { from: '', to: '2026-12-22', onChange: khong, chiDen: true } })} />);
    expect(h).toContain('Đến ngày 22/12/2026');
    expect(h).not.toContain('Từ ngày');
    expect(h).not.toContain('tlc-ky');
  });
});

describe('S047-54 — báo cáo chạy khi bấm, Xuất / Cột luôn hiện', () => {
  it('`xemBaoCao`: nút chữ "Xem báo cáo" đứng đầu nhóm phải', () => {
    const h = ve(<BaoCao xemBaoCao />);
    expect(thuTu(h)[0]).toBe('dau');
    expect(h).toContain('>Xem báo cáo</button>');
    expect(ve(<BaoCao />)).not.toContain('Xem báo cáo');
  });
  it('lời nhắc khi chưa chạy nói đúng nút "Xem báo cáo" (không còn "Tìm kiếm")', () => {
    const h = ve(<TienDoTai chuaTim dangTai={false} />);
    expect(h).toContain('&quot;Xem báo cáo&quot;');
    expect(h).not.toContain('Tìm kiếm');
    expect(ve(<TienDoTai chuaTim dangTai={false} />, boChu('en'))).toContain('&quot;View report&quot;');
  });
  it('chưa có số liệu: Xuất Excel và Thiết lập cột vẫn hiện, khoá, có lý do', () => {
    const h = ve(<BaoCao />);
    expect(h).toMatch(/aria-label="Xuất" disabled="" title="Chưa có số liệu/);
    expect(h).toMatch(/aria-label="Cột" disabled="" title="Chưa có số liệu/);
  });
  it('Xuất riêng của báo cáo đang khoá (`xuat.disabled`): nút vẫn hiện, khoá, có lý do', () => {
    const h = ve(<FilterLayout filters={loc} xuat={{ onClick: khong, disabled: true }}>X</FilterLayout>);
    expect(h).toMatch(/aria-label="Xuất" disabled="" title="Chưa có số liệu/);
  });
});

describe('S047-54 — ACC82 / KHO06 chưa chọn mặt hàng', () => {
  function ChuaChon() {
    const mo = useMoBoLoc();
    return <button type="button" className="rp-chon-hang" data-co={mo ? 'co' : 'khong'}>x</button>;
  }
  it('trong thân báo cáo có đường mở ngăn Bộ lọc (nút "Chọn mặt hàng" dùng); ngoài khung báo cáo thì không', () => {
    expect(ve(<FilterLayout filters={loc}><ChuaChon /></FilterLayout>)).toContain('data-co="co"');
    expect(ve(<ChuaChon />)).toContain('data-co="khong"');
  });
  it('ACC82 và KHO06 chưa chọn hàng: vùng trống có nút "Chọn mặt hàng"; ô Mã hàng trong ngăn có lớp để đưa con trỏ tới', () => {
    for (const theKho of [false, true]) {
      const h = ve(<ItemLedgerPage theKho={theKho} />);
      expect(h).toContain('Chưa chọn mặt hàng');
      expect(h).toMatch(/class="btn btn-primary rp-chon-hang"[^>]*>Chọn mặt hàng<\/button>/);
      expect(h).toContain('field rp-o-ma-hang');
      expect(h).not.toContain('ô Mã hàng ở trên');
    }
  });
});

// [2026-12-22 11:04 PM Võ Hoàng] S047-54 — lượt 2: nút ★ ghi "★ Bộ lọc ▾" như MH11; "Chọn mặt hàng" đưa con trỏ tới ô Mã hàng mà không bung gợi ý, Esc một lần đóng ngăn (đóng góp)
describe('S047-54 — hai chỗ còn lệch MH11', () => {
  it('thanh báo cáo không còn nút ★ Bộ lọc (vi / en)', () => {
    expect(ve(<BaoCao />)).not.toContain('★ Bộ lọc');
    expect(ve(<BaoCao />, boChu('en'))).not.toContain('★ Filters');
    expect(ve(<BaoCao />)).not.toContain('Bộ lọc của tôi');
  });
  /** Ô giả: focus() gọi onFocus đồng bộ như trình duyệt; ghi lại lần focus đó ô chọn có bung danh sách gợi ý không. */
  const oGia = () => {
    const lan: boolean[] = [];
    const el = { dataset: {} as DOMStringMap, focus() { lan.push(bungGoiYKhiFocus(el)); } };
    return { el, lan };
  };
  it('"Chọn mặt hàng" (ACC82 / KHO06) đưa con trỏ tới ô Mã hàng nhưng không bung gợi ý ⇒ Esc đầu tiên tới thẳng ngăn Bộ lọc (MH11: mở ngăn, Esc một lần là đóng)', () => {
    const { el, lan } = oGia();
    const goc = { querySelector: (chon: string) => (chon === '.rp-o-ma-hang input' ? el : null) };
    datConTroBoLoc(goc as unknown as ParentNode, '.rp-o-ma-hang input');
    expect(lan).toEqual([false]);
    expect(el.dataset.khongBungGoiY).toBeUndefined();
  });
  it('người dùng tự bấm / Tab vào ô chọn thì vẫn bung gợi ý như mọi ô chọn (gợi ý đang mở: Esc đầu đóng gợi ý — MH11 cũng vậy)', () => {
    const { el, lan } = oGia();
    focusKhongBungGoiY(el as unknown as HTMLElement);
    el.focus();
    expect(lan).toEqual([false, true]);
    expect(() => datConTroBoLoc(null, '.rp-o-ma-hang input')).not.toThrow();
  });
});
