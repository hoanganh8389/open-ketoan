// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — thêm action hồ sơ ngoại lệ (mở, danh sách, chi tiết, làm một bước) và thực thể tra-cuu.ho-so cho việc của lõi
/** Tra cứu — phần máy chủ. Các màn chỉ đọc gọi API của phân hệ sẵn có (TC01 → GET /api/v1/purchase/policy-lookup); hồ sơ ngoại lệ (BL-05) có bảng riêng mod_tra_cuu. */
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };
import { hoSoActions } from './actions/ho-so.js';
import { HoSoEntity } from './ho-so.js';

export default defineModule({ manifest, actions: hoSoActions, subscribers: [], entities: [HoSoEntity] });
