/**
 * [2026-12-22 11:59 PM Nguyễn Văn Thủy] KHUNG-ERP — sổ chức năng phải khớp (đóng góp)
 *
 * Sổ chức năng (modules/phan-quyen/so-chuc-nang/*.json) là nơi khai duy nhất. Kiểm:
 *  1. mỗi tệp đúng khuôn (phân hệ, chức năng có id / tên / loại / đường dẫn, luật việc đủ trường);
 *  2. không trùng chức năng; luật việc trỏ đúng chức năng + thao tác có thật;
 *  3. sổ đăng ký màn (man-hinh.ts) nạp từ sổ: mọi chức năng đang dùng đều có, gác bằng đúng khoá quyền của sổ.
 * Không tự sửa sổ: sai thì người làm tính năng sửa tay theo quy tắc.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { docSo, kiemSo, tatCaChucNang } from '../src/modules/access/so-chuc-nang.js';
import { danhSachManHinh, quyenThaoTac } from '../src/modules/access/man-hinh.js';
import { tatCaVongDoi, vongDoiTuSo } from '../src/modules/access/vong-doi.js';
import { purchaseWorkflow } from '../src/phan-he/mua-hang/service.js';
import { paymentRequestWorkflow } from '../src/phan-he/quy/payment-requests/payment-request.routes.js';

const LOAI = ['chung-tu', 'bao-cao', 'danh-muc', 'tien-ich', 'thiet-lap', 'bieu-do'];

// Khoá quyền module chỉ có sau khi app nạp manifest (kéo theo cần biết khoá).
let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app?.close(); });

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

  it('sổ đăng ký màn nạp từ sổ, khoá quyền đúng như sổ, không trùng', () => {
    expect(kiemSo()).toEqual([]);
    const dung = tatCaChucNang().filter((c) => c.trangThai !== 'ngung');
    expect(danhSachManHinh().length).toBe(dung.length);
    const lech = dung.flatMap((c) => Object.entries(c.thaoTac).filter(([op, t]) => quyenThaoTac(c.id, op) !== t.quyen).map(([op]) => `${c.id}:${op}`));
    expect(lech).toEqual([]);
  });

  it('vòng đời chứng từ khai ở sổ đều nạp được lúc chạy, phân hệ dùng đúng bản ở sổ', () => {
    const ds = tatCaVongDoi();
    expect(ds.length).toBe(tatCaChucNang().filter((c) => c.vongDoi).length);
    expect(ds.find((v) => v.type === 'mua-hang.purchase-document')?.buoc.map((b) => b.ma)).toContain('approve');
    expect(purchaseWorkflow).toBe(vongDoiTuSo('mua-hang.purchase-document'));
    expect(paymentRequestWorkflow).toBe(vongDoiTuSo('quy.payment-request'));
  });
});
