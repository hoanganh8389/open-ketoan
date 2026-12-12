// [2026-11-07 03:34 PM Johnny Chu - Chu Hoàng Anh] PHASE-027 — CK-3: đặt PURCHASE_SEED_PASSWORD cho test (mã không còn mặc định)
// [2026-11-02 04:00 PM Johnny Chu - Chu Hoàng Anh] FIX — test chạy trên CSDL riêng (mặc định ketoan_test), từ chối CSDL không phải CSDL test
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type UserConfig } from 'vitest/config';

/**
 * CSDL của test. Bộ test tạo hàng trăm đơn vị và CỐ Ý để lại sổ lỗi (diagnostics.test.ts dựng EVENT_POSTED_VERSION để kiểm khoá kỳ
 * bị chặn) — sổ chỉ ghi thêm nên không xoá được. Chạy nhầm vào CSDL của bản cài (`ketoan`) thì bản cài mang 300+ đơn vị rác và cảnh
 * báo LedgerIntegrityError bật mãi (gặp thật 2026-11-01, RULE-REVIEW §6 W-12). Vì vậy:
 *   - không đặt DATABASE_URL → dùng ketoan_test trên cùng máy chủ với mặc định của API (global-setup tạo nếu chưa có);
 *   - tên CSDL phải chứa "test", không thì dừng trước khi chạy tệp nào.
 */
const DEFAULT_TEST_DB = 'postgres://ketoan:ketoan@localhost:5434/ketoan_test';
const databaseUrl = process.env.DATABASE_URL || DEFAULT_TEST_DB;
const dbName = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
if (!/^[A-Za-z0-9_]*test[A-Za-z0-9_]*$/i.test(dbName)) {
  throw new Error(
    `Test không chạy trên CSDL "${dbName}": bộ test tạo đơn vị rác và cố ý để lại sổ lỗi. ` +
    'Dùng CSDL riêng có chữ "test" trong tên, vd DATABASE_URL=postgres://ketoan:ketoan@localhost:5434/ketoan_test (bỏ trống DATABASE_URL là dùng sẵn tên này).',
  );
}
process.env.DATABASE_URL = databaseUrl;

// [2026-12-10 10:02 PM Johnny Chu - Chu Hoàng Anh] TEST-DATA-DIR — mỗi lần chạy test một DATA_DIR tạm riêng (trừ khi đã đặt).
// Nhật ký JSONL (DATA_DIR/nhat-ky/<luồng>/<id đơn vị>/, vd. số đếm lượt dùng thư viện) chỉ lọc theo id đơn vị. Dùng chung apps/api/data
// giữa các lần chạy thì CSDL test mới (cấp lại id 1, 2…) đọc cả dòng của lần chạy cũ: bộ đầy đủ 0.5.0 đỏ ai-nhan-dien, thu-vien-module,
// library-bindings với số đếm gấp đôi, chạy riêng lại đạt. Mỗi tệp test tự tạo đơn vị riêng nên không cần nhật ký của lần chạy trước.
const dataDir = process.env.DATA_DIR || mkdtempSync(path.join(tmpdir(), 'ketoan-test-data-'));
process.env.DATA_DIR = dataDir;

// [2026-12-11 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3: bộ test MẶC ĐỊNH chạy đường UAR (createKetoanServer, lõi @bizcity/server).
//   'uar' (tệp này, `npm test`): inject('ketoanRuntime') = 'uar' ⇒ setupTenant() / appForTest() dựng qua createKetoanServer; plugin
//   ketoan-test-uar trỏ `import … from '../src/app.js'` của tệp test về test/app-uar.ts ⇒ ~99 tệp gọi buildApp() trực tiếp cũng chạy UAR.
//   'cu' (vitest.cu.config.ts): đường cũ buildApp(), giữ tới B6-4. Chọn đường bằng tệp cấu hình, không bằng biến môi trường (SC-CON-7).
const TEST_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'test');
const SHIM = path.join(TEST_DIR, 'app-uar.ts');
// [2026-12-12 12:26 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3: uar-assemble.test.ts so CHÍNH buildApp() đường cũ với assembleApp lắp ngoài (B3a) ⇒ giữ buildApp thật; gỡ cùng B6-4
const KHONG_DOI = new Set([SHIM, path.join(TEST_DIR, 'helpers.ts'), path.join(TEST_DIR, 'uar-assemble.test.ts')]); // shim nạp app thật; helpers tự chọn đường (appForTest)

export function ketoanTestConfig(runtime: 'uar' | 'cu'): UserConfig {
  return {
  plugins: runtime === 'uar' ? [{
    name: 'ketoan-test-uar',
    enforce: 'pre' as const,
    resolveId(source: string, importer?: string) {
      if (source !== '../src/app.js' || !importer) return null;
      const from = path.normalize(importer.split('?')[0]!);
      return path.dirname(from) === TEST_DIR && !KHONG_DOI.has(from) ? SHIM : null;
    },
  }] : [],
  // Gói workspace (@bizcity/platform…) nạp thẳng mã nguồn qua điều kiện 'development' của exports — không cần build trước khi chạy test.
  resolve: { conditions: ['development'] },
  ssr: { resolve: { conditions: ['development'] } },
  test: {
    // Kiểm thử chạy trên PostgreSQL thật (CSDL test ở trên), mỗi lần tạo một đơn vị riêng nên các tệp không đụng dữ liệu của nhau.
    // PURCHASE_SEED_PASSWORD: mật khẩu công cụ dữ liệu mẫu chỉ cho test (mã không có giá trị mặc định — SC-SEC-5).
    // [2026-11-22 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10b: mật khẩu tính năng chỉ cho test (mã không còn mặc định — SC-SEC-5)
    env: { NODE_ENV: 'test', DATABASE_URL: databaseUrl, DATA_DIR: dataDir, PURCHASE_SEED_PASSWORD: 'Thuy!@#', CATALOG_WIPE_PASSWORD: 'Thuy!@#', COSTING_FORMULA_PASSWORD: 'Thuy!@#' },
    globalSetup: ['./test/global-setup.ts'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    // Sau mỗi tệp: kiểm bất biến sổ của các đơn vị tệp đó tạo (PHASES 2.2).
    setupFiles: ['./test/setup.ts'],
    provide: { ketoanRuntime: runtime },
  },
  };
}

export default defineConfig(ketoanTestConfig('uar'));
