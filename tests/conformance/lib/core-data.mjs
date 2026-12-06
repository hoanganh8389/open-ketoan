// [2026-12-01 09:44 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — §8: dữ liệu lõi đã tách cho bộ kiểm chuẩn: sau khi đổi nguồn, danh mục kế toán (mã lỗi, lý do, phát hiện cửa nạp,
//   thư viện phát hiện, gợi ý) nằm trong gói @ketoan/contracts đã cài (chỉ có dist/) — kiểm NHẬP dữ liệu thật thay vì đọc văn bản nguồn.
//   Còn nền riêng (packages/contracts) ⇒ trả null: kiểm giữ đường đọc văn bản cũ (không đổi kết quả trên nhánh chưa đổi nguồn).
//   Khuôn VĂN BẢN của tệp danh mục (một mục một dòng…) là việc của bộ kiểm open-silk, nơi giữ mã nguồn.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const cache = new Map();

/** Mô-đun @ketoan/contracts (đủ danh mục chung + kế toán) của repo đã đổi nguồn; null nếu repo còn nền riêng hoặc chưa cài. */
export async function coreContracts(root) {
  if (existsSync(path.join(root, 'packages', 'contracts'))) return null;
  if (!cache.has(root)) {
    cache.set(root, (async () => {
      // gói chỉ khai exports điều kiện "import" ⇒ require.resolve không dùng được: đọc package.json lấy tệp vào
      try {
        // [2026-12-02 11:30 PM Nguyễn Văn Thủy] FLOW — HOOK-NEN: worktree tạm (hook so với dev / main) không có node_modules → đọc gói đã cài ở repo
        // chính (BIZCITY_CORE_NODE_MODULES, hook đặt). Trước đây trả null ⇒ kiểm dữ liệu lõi (SC-ERR-2…) coi nhánh gốc là đạt, đỏ của nhánh gốc
        // bị tính thành "đỏ mới" của mọi nhánh đẩy lên. Chỉ đọc, không tạo liên kết node_modules trong worktree (đóng góp)
        // [2026-12-07 12:50 AM Nguyễn Văn Thủy] FLOW — SO-CHUAN: @ketoan/contracts là gói workspace (packages/accounting-contracts) ⇒ đọc gói của CHÍNH bản
        //   đang kiểm. Đi qua node_modules của repo chính thì worktree tạm (bản main của hook) đọc nhầm danh mục của nhánh đang đẩy (đóng góp)
        const own = path.join(root, 'packages', 'accounting-contracts');
        const laGoiNay = (d) => { try { return JSON.parse(readFileSync(path.join(d, 'package.json'), 'utf8')).name === '@ketoan/contracts'; } catch { return false; } };
        const nm = existsSync(path.join(root, 'node_modules', '@ketoan', 'contracts')) ? path.join(root, 'node_modules') : (process.env.BIZCITY_CORE_NODE_MODULES || path.join(root, 'node_modules'));
        const dir = laGoiNay(own) ? own : path.join(nm, '@ketoan', 'contracts');
        const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
        const entry = pkg.exports?.['.']?.import ?? pkg.exports?.['.']?.default ?? pkg.module ?? pkg.main ?? './dist/index.js';
        return await import(pathToFileURL(path.join(dir, entry)).href);
      } catch { return null; }
    })());
  }
  return cache.get(root);
}

/** Tên đối tượng → danh sách khoá (object) hoặc mã (mảng có .code / cặp [mã, …]). */
export const codesOf = (x) => (Array.isArray(x) ? x.map((e) => (Array.isArray(e) ? e[0] : e?.code)).filter(Boolean) : Object.keys(x ?? {}));
