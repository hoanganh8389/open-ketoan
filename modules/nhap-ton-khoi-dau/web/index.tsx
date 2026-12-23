// [2026-12-21 07:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: khai màn Nhập tồn khởi đầu (TI17), quyền catalog:write như lệnh core.catalog.import (đóng góp)
/** Nhập tồn khởi đầu — phần giao diện (NT-KHO-018): một màn dưới /app/nhap-ton-khoi-dau. Ghi sổ do API Core tự gác quyền (cân tồn, giá vốn đầu kỳ). */
import { defineWebModule } from '@bizcity/module-sdk/web';
import { NhapTonPage } from './screens/NhapTonPage';

export default defineWebModule({
  key: 'nhap-ton-khoi-dau',
  label: 'Nhập tồn khởi đầu',
  menu: [
    { key: 'nhap-ton-khoi-dau', label: 'Nhập tồn khởi đầu', labelKey: 'nhap-ton-khoi-dau:menu.nhap', path: '/app/nhap-ton-khoi-dau', code: 'TI17', permission: 'catalog:write' },
  ],
  routes: [
    { path: '/app/nhap-ton-khoi-dau', component: NhapTonPage, permission: 'catalog:write' },
  ],
});
