/**
 * [2026-12-22 11:59 PM Nguyễn Văn Thủy] KHUNG-ERP — sổ chức năng phải khớp (đóng góp)
 *
 * Sổ chức năng (src/modules/access/so-chuc-nang/*.json) là nơi khai duy nhất. Kiểm:
 *  1. mỗi tệp đúng khuôn (phân hệ, chức năng có id / tên / loại / đường dẫn, luật việc đủ trường);
 *  2. không trùng chức năng; luật việc trỏ đúng chức năng + thao tác có thật;
 *  3. mọi màn đã đăng ký ở man-hinh.ts đều có trong sổ — thêm màn mà quên khai sổ → đỏ ở đây.
 * Không tự sửa sổ: sai thì người làm tính năng sửa tay theo quy tắc.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { docSo, kiemSo } from '../src/modules/access/so-chuc-nang.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const LOAI = ['chung-tu', 'bao-cao', 'danh-muc', 'tien-ich', 'thiet-lap', 'bieu-do'];

describe('Sổ chức năng', () => {
  it('đúng khuôn từng tệp', () => {
    const loi: string[] = [];
    for (const t of docSo()) {
      if (!t.phanHe?.key || !t.phanHe.ten) loi.push(`tệp thiếu phanHe`);
      // Phân hệ = nhóm menu trái: cần biểu tượng, màu, thứ tự (giao diện dựng menu từ đây)
      if (!t.phanHe.icon || !t.phanHe.mau || !Number.isFinite(t.phanHe.thuTu)) loi.push(`${t.phanHe.key}: phân hệ thiếu icon / mau / thuTu`);
      for (const c of t.chucNang) {
        if (!c.id || !c.ten || !c.duongDan) loi.push(`${t.phanHe.key}: chức năng thiếu id / tên / đường dẫn (${c.id})`);
        if (!LOAI.includes(c.loai)) loi.push(`${c.id}: loại ${c.loai} không hợp lệ`);
        if (c.phanHe !== t.phanHe.key) loi.push(`${c.id}: phanHe ${c.phanHe} khác tệp ${t.phanHe.key}`);
        if (!Number.isFinite(c.thuTu)) loi.push(`${c.id}: thiếu thuTu (chỗ trên menu)`);
        if ([c, ...(c.hienO ?? [])].some((v) => v.khu !== undefined && v.khu !== 'bao-cao')) loi.push(`${c.id}: khu chỉ nhận "bao-cao"`);
      }
      for (const v of t.viec) if (!v.key || !v.ten || (!v.nguon && (!v.chungTu.length || !v.trangThai.length)) || !v.can.includes(':') || !v.moTai) loi.push(`${t.phanHe.key}: luật việc ${v.key} thiếu trường`);
    }
    expect(loi).toEqual([]);
  });

  it('khớp với các màn đã đăng ký và không trùng', async () => {
    let nap = 0;
    for (const f of readdirSync(SRC, { recursive: true, encoding: 'utf8' })) {
      if (!/man-hinh-[a-z-]+\.ts$/.test(f) && !/(phan-bo-chi-phi|hang-shop)\.ts$/.test(f)) continue;
      await import(/* @vite-ignore */ pathToFileURL(path.join(SRC, f)).href);
      nap++;
    }
    expect(nap).toBeGreaterThan(5);
    expect(kiemSo()).toEqual([]);
  });
});
