/** Nhân sự (PHASE-044) — phần máy chủ. Mọi action khai ở đây VÀ trong bizcity.module.json (`actions`). */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): đăng ký action B1 (đóng góp)
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };
import danhMucGet from './actions/danh-muc-get.js';
import hopDongDuyet from './actions/hop-dong-duyet.js';
import hopDongHuy from './actions/hop-dong-huy.js';
import hopDongList from './actions/hop-dong-list.js';
import hopDongSave from './actions/hop-dong-save.js';
import nhanVienGet from './actions/nhan-vien-get.js';
import nhanVienList from './actions/nhan-vien-list.js';
import nhanVienNgung from './actions/nhan-vien-ngung.js';
import nhanVienSave from './actions/nhan-vien-save.js';

export default defineModule({
  manifest,
  actions: [danhMucGet, nhanVienList, nhanVienGet, nhanVienSave, nhanVienNgung, hopDongList, hopDongSave, hopDongDuyet, hopDongHuy],
  subscribers: [],
});
