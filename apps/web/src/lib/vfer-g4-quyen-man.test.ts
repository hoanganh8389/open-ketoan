// [2026-12-29 06:10 PM Nguyễn Văn Thủy] VFER-G4 — nút theo khai báo màn: quyenCuaMan + hàng rào chống tái phát (đóng góp)
/**
 * 1) quyenCuaMan trên khai báo màn thật: đủ quyền → bấm được; thiếu → khoá kèm một câu lý do chung; nút màn không khai → để máy chủ quyết.
 * 2) Hàng rào: mọi `useQuyenMan('<mã màn>')` trong mã nguồn trỏ tới màn có thật, và mọi nút nó hỏi (`lyDo` / `co` / `quyen`) đã khai ở màn đó
 *    — gõ sai tên màn / tên nút sẽ lặng lẽ mở nút cho mọi người (nút không khai = được bấm), nên phải chặn ở đây.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { quyenCuaMan } from './auth';
import { screenById } from '../screens';

const t = (k: string, v?: Record<string, string>) => `${k}|${v?.ten ?? ''}|${v?.ma ?? ''}`;
const nutCua = (id: string) => screenById(id)?.actions ?? {};

describe('quyenCuaMan', () => {
  it('MH12 Lưu cài đặt: thiếu mua-hang:setting-update → khoá kèm lý do; có quyền → bấm được', () => {
    const thieu = quyenCuaMan(nutCua('mua-hang.cai-dat'), (p) => p === 'mua-hang:setting-read', t);
    expect(thieu.co('update')).toBe(false);
    expect(thieu.lyDo('update')).toBe('bang:khoa.thieu_quyen|Lưu cài đặt|mua-hang:setting-update');
    const du = quyenCuaMan(nutCua('mua-hang.cai-dat'), () => true, t);
    expect(du.co('update')).toBe(true);
    expect(du.lyDo('update')).toBeUndefined();
  });
  it('MH22 Nhận hoá đơn vào phiếu nhập cần document-approve, không phải quyền sửa hoá đơn', () => {
    const q = quyenCuaMan(nutCua('mua-hang.hoa-don-ncc'), (p) => p === 'mua-hang:supplier-invoice-update', t);
    expect(q.co('update')).toBe(true);
    expect(q.quyen('attachInvoice')).toBe('mua-hang:document-approve');
    expect(q.lyDo('attachInvoice')).toContain('mua-hang:document-approve');
  });
  it('nút màn không khai → không khoá (máy chủ vẫn chặn)', () => {
    const q = quyenCuaMan({}, () => false, t);
    expect(q.co('khongCo')).toBe(true);
    expect(q.lyDo('khongCo')).toBeUndefined();
  });
});

describe('hàng rào: useQuyenMan(mã màn) chỉ hỏi nút đã khai', () => {
  const goc = join(__dirname, '..');
  const tep: string[] = [];
  const di = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== 'node_modules') di(p); } else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) tep.push(p); } };
  di(goc);
  it('mọi lời gọi có mã màn trỏ tới màn thật và nút đã khai', () => {
    const loi: string[] = [];
    let soLoiGoi = 0;
    for (const p of tep) {
      const s = readFileSync(p, 'utf8');
      const man = [...s.matchAll(/useQuyenMan\('([^']+)'\)/g)].map((m) => m[1]!);
      if (!man.length) continue;
      soLoiGoi += man.length;
      for (const id of man) if (!screenById(id)) loi.push(`${p.slice(goc.length)}: màn '${id}' không có`);
      // Tệp hỏi đúng một màn: mọi nút hỏi trong tệp phải có ở màn đó (tệp hỏi nhiều màn: nút phải có ở ít nhất một màn).
      const nut = [...s.matchAll(/\.(?:lyDo|co|quyen)\('([^']+)'\)/g)].map((m) => m[1]!);
      for (const n of nut) if (!man.some((id) => n in nutCua(id))) loi.push(`${p.slice(goc.length)}: nút '${n}' chưa khai ở ${man.join(', ')}`);
    }
    expect(soLoiGoi).toBeGreaterThan(0);
    expect(loi).toEqual([]);
  });
});
