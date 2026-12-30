/** Kiểm kê bằng điện thoại + Dashboard kiểm soát nội bộ (NT-KHO-020) — phần máy chủ. Mọi action khai ở đây VÀ trong bizcity.module.json (`actions`). */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — đăng ký action kiểm kê / KSNB (đóng góp)
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };
import canhBao from './actions/canh-bao.js';
import dem from './actions/dem.js';
import ksnb from './actions/ksnb.js';
import nhiemVu from './actions/nhiem-vu.js';

export default defineModule({ manifest, actions: [...nhiemVu, ...dem, ...canhBao, ...ksnb], subscribers: [] });
