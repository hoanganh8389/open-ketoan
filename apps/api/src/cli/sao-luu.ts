// @bizcity-layer P cli
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-13 01:35 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-8 lát 3c-2a: sao lưu / kiểm / khôi phục thử bằng hàm của lõi open-silk 0.8.0
/**
 * SAO LƯU bằng bộ của lõi: tệp dump (`pg_dump -Fc`) kèm `.manifest.json` (bộ phát hành, vân lược đồ, số dòng từng bảng, sha256).
 * Đo và dump trên cùng một ảnh chụp CSDL nên app đang ghi vẫn sao lưu được. Chạy bằng kết nối CHỦ SỞ HỮU (đọc được mọi dòng).
 *
 *   node apps/api/dist/cli/sao-luu.js tao [--dir <thư mục>] [--giu 14]
 *   node apps/api/dist/cli/sao-luu.js kiem <tệp.dump> | --moi-nhat [--dir <thư mục>]
 *   node apps/api/dist/cli/sao-luu.js khoi-phuc-thu <tệp.dump> | --moi-nhat [--dir <thư mục>] [--giu-csdl]
 *
 * In một dòng JSON. Mã thoát: 0 đạt · 1 thao tác lỗi · 2 dùng sai. `khoi-phuc-thu` nạp vào CSDL TẠM mới, đối soát rồi xoá
 * (`--giu-csdl` giữ lại để chạy thêm bộ kiểm; người gọi tự xoá). Không chạm CSDL đang chạy.
 * Chưa thay `scripts/sao-luu.sh`: script vẫn tạo `.sql.gz` (lát 3c-2b).
 */
import type { InstancePgTools } from '@bizcity/server';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Gốc repo: `apps/api/{src,dist}/cli` lên bốn cấp (trong ảnh Docker là /app). */
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const TIEN_TO = 'ketoan';
const DUNG_SAI = 2;

export class LoiDungSai extends Error {
  readonly maThoat = DUNG_SAI;
}

export interface ThayCongCu {
  /** Chỉ cho ca kiểm: chạy pg_dump / pg_restore trong container của CSDL. */
  tools?: InstancePgTools;
  /** Tệp ESM xuất mặc định bộ công cụ, cho tiến trình con lúc khôi phục thử. */
  toolsModule?: string;
}

interface ThamSo { lenh: string; tep: string[]; dir: string; giu: number; moiNhat: boolean; giuCsdl: boolean }

export function docThamSo(argv: string[], env: NodeJS.ProcessEnv = process.env): ThamSo {
  const t: ThamSo = { lenh: argv[0] ?? '', tep: [], dir: env.BACKUP_DIR ?? path.join(GOC, 'backups'), giu: Number(env.BACKUP_KEEP ?? 14), moiNhat: false, giuCsdl: false };
  for (let i = 1; i < argv.length; i += 1) {
    const a = argv[i]!;
    if (a === '--moi-nhat') t.moiNhat = true;
    else if (a === '--giu-csdl') t.giuCsdl = true;
    else if (a === '--dir' || a === '--giu') {
      const v = argv[i += 1];
      if (v === undefined || v.startsWith('--')) throw new LoiDungSai(`${a} cần giá trị`);
      if (a === '--dir') t.dir = v; else t.giu = Number(v);
    } else if (a.startsWith('--')) throw new LoiDungSai(`không có cờ ${a}`);
    else t.tep.push(a);
  }
  if (!['tao', 'kiem', 'khoi-phuc-thu'].includes(t.lenh)) throw new LoiDungSai('lệnh: tao | kiem | khoi-phuc-thu');
  if (!Number.isInteger(t.giu) || t.giu < 1) throw new LoiDungSai('--giu / BACKUP_KEEP phải là số nguyên từ 1');
  if (t.lenh === 'tao' ? t.tep.length > 0 || t.moiNhat : t.tep.length !== (t.moiNhat ? 0 : 1)) {
    throw new LoiDungSai(t.lenh === 'tao' ? 'tao không nhận tệp' : `${t.lenh} cần đúng một tệp hoặc --moi-nhat`);
  }
  t.dir = path.resolve(t.dir);
  return t;
}

const docLock = () => {
  const f = path.join(GOC, 'bizcity.lock.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as never : null;
};

export async function chaySaoLuu(argv: string[], thay: ThayCongCu = {}): Promise<Record<string, unknown>> {
  const t = docThamSo(argv);
  // Đếm dưới vai chạy (bị RLS) sẽ lệch với bản dump của chủ sở hữu.
  delete process.env.DB_SET_ROLE;
  const S = await import('@bizcity/server');
  const tep = async () => (t.moiNhat ? S.latestInstanceBackup(t.dir, TIEN_TO) : path.resolve(t.tep[0]!));
  if (t.lenh === 'tao') {
    const r = await S.createBackup({ dir: t.dir, keep: t.giu, prefix: TIEN_TO, lock: docLock(), ...(thay.tools ? { tools: thay.tools } : {}) });
    const dong = Object.values(r.manifest.rows).reduce((a, n) => a + n, 0);
    return { tep: r.file, bang: Object.keys(r.manifest.rows).length, dong, byte: r.manifest.dump.bytes, daXoa: r.removed.length, giu: t.giu };
  }
  if (t.lenh === 'kiem') {
    const r = await S.checkBackup(await tep());
    return { tep: r.file, taoLuc: r.createdAt, bang: r.tables, dong: r.rows, byte: r.bytes, phienBanLuocDo: r.schemaVersion };
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new LoiDungSai('cần DATABASE_URL (vai được CREATE DATABASE)');
  const r = await S.verifyBackup({ file: await tep(), adminUrl: url, lock: docLock(), keepDatabase: t.giuCsdl, ...(thay.toolsModule ? { toolsModule: thay.toolsModule } : {}) });
  return { tep: r.file, bang: r.restoredTables, dong: r.restoredRows, csdlTam: r.database, daXoaCsdlTam: r.dropped };
}

async function main(): Promise<number> {
  const lenh = process.argv[2] ?? null;
  try {
    process.stdout.write(`${JSON.stringify({ ok: true, lenh, ...await chaySaoLuu(process.argv.slice(2)) })}\n`);
    return 0;
  } catch (e) {
    const err = e as { code?: string; message?: string; maThoat?: number };
    process.stdout.write(`${JSON.stringify({ ok: false, lenh, loi: err.code ?? 'SAO_LUU_LOI', thongDiep: String(err.message ?? e) })}\n`);
    return err.maThoat ?? 1;
  } finally {
    await (await import('@bizcity/server')).closeDatabase().catch(() => { /* nuot-loi: đóng pool lúc thoát, kết quả đã in */ });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) process.exitCode = await main();
