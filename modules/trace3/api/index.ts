/** Trace 3 (NT-KHO-019) — phần máy chủ. Mọi action khai ở đây VÀ trong bizcity.module.json (`actions`). */
// [2026-12-27 07:58 PM khanhtd] NGHIEM-THU — NT-KHO-019: đăng ký action (đóng góp)
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };
import { readActions } from './actions/read.js';
import { writeActions } from './actions/write.js';

export default defineModule({ manifest, actions: [...readActions, ...writeActions], subscribers: [] });
