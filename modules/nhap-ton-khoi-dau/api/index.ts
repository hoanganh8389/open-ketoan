// [2026-12-21 07:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: module chỉ có giao diện (đóng góp)
/** Nhập tồn khởi đầu — phần máy chủ. Module chỉ có giao diện: không action, không bảng; mọi việc đi qua API Core (core.item-class.upsert, core.catalog.import, mua-hang.stock.init-reconcile-import, core.inventory.costing-run). */
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };

export default defineModule({ manifest, actions: [], subscribers: [] });
