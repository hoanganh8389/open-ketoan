// @bizcity-layer P apps/api
import './ketoan-legacy-nap.js'; // đổi nguồn lõi 0.7 — nạp trước mọi import khác
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-11-01 04:13 PM Johnny Chu - Chu Hoàng Anh] ADR-0010 — OpenTelemetry từ lõi (PHASE-018 W5): span ở khớp nối Platform + cổng Kernel, lọc thuộc tính, traceparent qua outbox
// [2026-11-21 03:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B1 (S038-4, S038-11): bắt lỗi tiến trình trước mọi import; lỗi khởi động ghi fatal đồng bộ vào logs/api-loi.log (evt bizcity.system.start_failed)
/**
 * Điểm khởi động API. Cấu trúc DB do job db-migrate lo (AUTO_MIGRATE=0, Docker): ở đây chỉ kiểm còn migration chưa áp
 * thì dừng, báo rõ. Chạy dev (AUTO_MIGRATE=1, mặc định): tự áp như cũ.
 *
 * Nhật ký lỗi (PHASE-038): import TĨNH duy nhất là logger (không đọc env.ts). Phần còn lại nạp ĐỘNG trong start() để lỗi lúc nạp
 * — kể cả cấu hình môi trường sai, CSDL không tới được — đi vào cùng một dòng fatal có reason + hint, ghi tệp trước khi thoát.
 */
import { installProcessHandlers, logStartFailure } from '@bizcity/platform/core/logger';

const SERVICE = 'api';
installProcessHandlers({ service: SERVICE });

async function start(): Promise<void> {
  const { env } = await import('./config/env.js');
  const { buildApp } = await import('./app.js');
  const { closeDb } = await import('./db/client.js');
  const { pendingMigrations, runMigrations } = await import('./db/migrate.js');
  const { startEventRuntime } = await import('./core/events.js');
  // [2026-11-22 11:04 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B2c: khởi động (nạp module, registry, thiết lập) chạy trong ngữ cảnh site ngầm định — chế độ multi không truy vấn ngoài ngữ cảnh site
  const { DEFAULT_SITE_ID, withSite } = await import('@bizcity/platform/db/site');
  const { initTracing, shutdownTracing } = await import('./core/tracing.js');
  // Truy vết (ADR-0010) bật trước mọi việc: span lấy tracer qua proxy nên module đã nạp trước vẫn ghi đúng. Không đặt
  // OTEL_EXPORTER_OTLP_ENDPOINT thì không gửi đi đâu; OTEL_SDK_DISABLED=true thì tắt hẳn.
  initTracing();
  if (env.AUTO_MIGRATE === '1') {
    await runMigrations((m) => console.log(m));
  } else {
    const pending = await pendingMigrations();
    if (pending.length) throw new Error(`Cơ sở dữ liệu chưa nâng cấp (${pending.length} migration chưa áp, mới nhất ${pending[pending.length - 1]}): chạy job db-migrate trước (docker compose up db-migrate).`);
  }
  const app = await withSite(DEFAULT_SITE_ID, () => buildApp());
  // Dispatcher sự kiện + đồng hồ (bizcity_event@1): chạy nhiều bản API cùng lúc vẫn đúng nhờ SKIP LOCKED + khoá chống trùng.
  const stopEvents = startEventRuntime(app.log);
  // [2026-11-27 12:05 PM Nguyễn Văn Thủy] SO-DU — sửa phiếu số dư cũ ghi phần lệch vào TK thật → TK trung gian 999 (chạy nền, lỗi không chặn khởi động) (đóng góp)
  void import('./phan-he/ke-toan/sua-so-du-cu.js')
    .then(({ suaSoDuDauKyCu }) => withSite(DEFAULT_SITE_ID, () => suaSoDuDauKyCu({ info: (m) => app.log.info(m), warn: (m) => app.log.warn(m) })))
    .catch((e) => app.log.warn(`Sửa số dư đầu kỳ cũ: ${(e as Error).message}`));

  const shutdown = async (signal: string) => {
    app.log.info(`Nhận ${signal}, đang dừng…`);
    await stopEvents();
    await app.close();
    await shutdownTracing();
    await closeDb();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.PORT, host: env.HOST });
}

start().catch((err) => {
  logStartFailure(err, { service: SERVICE });
  process.exit(1);
});
