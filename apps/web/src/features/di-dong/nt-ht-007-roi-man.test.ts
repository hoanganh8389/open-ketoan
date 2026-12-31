// [2026-12-30 04:38 PM kiennt] NT-HT-007 — hỏi trước khi thoát: mốc trên lịch sử trình duyệt, vuốt lùi không mất phần đang nhập (đóng góp)
import { describe, expect, it } from 'vitest';
import { taoMoc } from './roiMan';

/** Lịch sử giả: đứng ở màn nhập, phía trước là danh sách. */
function lichSu() {
  const ds: unknown[] = [{ idx: 0, man: 'danh-sach' }, { idx: 1, man: 'nhap' }];
  let i = 1;
  const nghe: ((s: unknown) => void)[] = [];
  return {
    get state() { return ds[i]; },
    pushState(s: unknown) { ds.splice(i + 1); ds.push(s); i += 1; },
    back() { i -= 1; nghe.forEach((f) => f(ds[i])); },
    forward() { i += 1; nghe.forEach((f) => f(ds[i])); },
    nghe, dai: () => ds.length, o: () => i,
  };
}

describe('NT-HT-007 — hỏi trước khi thoát', () => {
  it('có phần chưa lưu ⇒ vuốt lùi vẫn ở màn nhập và hỏi; Ở lại đặt lại mốc, vuốt lần nữa lại hỏi', () => {
    const ls = lichSu(); const m = taoMoc(ls); const ra: unknown[] = [];
    ls.nghe.push((s) => ra.push(m.khiLui(s, true)));
    m.dat(); m.dat();
    expect(ls.dai()).toBe(3); // gọi nhiều lần chỉ một mốc
    expect(ls.state).toMatchObject({ idx: 1, man: 'nhap', ddChan: true });
    ls.back();
    expect([ls.o(), ra]).toEqual([1, ['hoi']]);
    m.dat(); ls.back();
    expect([ls.o(), ra]).toEqual([1, ['hoi', 'hoi']]);
  });
  it('đã lưu hết ⇒ vuốt lùi một lần là về màn trước, không hỏi', () => {
    const ls = lichSu(); const m = taoMoc(ls); const ra: unknown[] = [];
    ls.nghe.push((s) => { const x = m.khiLui(s, false); ra.push(x); if (x === 'lui') ls.back(); });
    m.dat(); ls.back();
    expect([ls.o(), ra]).toEqual([0, ['lui', null]]);
  });
  it('chưa có mốc ⇒ không can thiệp', () => {
    const ls = lichSu(); const m = taoMoc(ls);
    expect(m.khiLui({ idx: 0 }, true)).toBeNull();
  });
  it('lưu xong chuyển trang ⇒ gỡ mốc trước rồi mới chuyển, đúng một lần, không hỏi', () => {
    const ls = lichSu(); const m = taoMoc(ls); const ra: unknown[] = []; const di: number[] = [];
    ls.nghe.push((s) => ra.push(m.khiLui(s, true)));
    m.dat(); m.rut(() => di.push(ls.o()));
    expect([di, ra]).toEqual([[1], [null]]);
    m.rut(() => di.push(9));
    expect(di).toEqual([1, 9]);
  });
  it('tải lại trang hoặc đi tới lại đúng mốc ⇒ vẫn nhận ra mốc', () => {
    const ls = lichSu(); taoMoc(ls).dat();
    const m = taoMoc(ls); const ra: unknown[] = [];
    ls.nghe.push((s) => ra.push(m.khiLui(s, true)));
    ls.back(); ls.forward(); ls.back();
    expect(ra).toEqual(['hoi', null, 'hoi']);
  });
});
