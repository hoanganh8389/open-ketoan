// [2026-12-23 01:36 PM Võ Hoàng] S047-52 — test thuần của phép đo Framework Adoption (bốn chỉ số SUC-08), không cần CSDL / mạng (đóng góp)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doAdoption, docNumstat, trangThaiKyHieu, docImport, SO_DO } from './framework-adoption.mjs';

/** Kho giả: tệp → nội dung. */
function kho(t) {
  return { tep: Object.keys(t), doc: (f) => t[f] };
}

const SO_DO_THU = [
  { nhom: 'GRID', loi: ['data-grid'], kyHieu: [{ ten: 'DataGrid', tep: 'apps/web/src/components/DataGrid.tsx' }, { ten: 'BangNho', tep: 'apps/web/src/components/khung/BangNho.tsx' }] },
  { nhom: 'DIALOG', loi: ['dialog-host', 'form-kit'], kyHieu: [{ ten: 'Modal', tep: 'apps/web/src/components/ui.tsx' }, { ten: 'NumInput', tep: 'apps/web/src/components/ui.tsx' }] },
];

const NEN = {
  'apps/web/src/components/DataGrid.tsx': "import { LuoiLoi } from './bang-luoi/LuoiLoi';\nexport function DataGrid(p) {\n  return <LuoiLoi {...p} />;\n}\n",
  'apps/web/src/components/bang-luoi/LuoiLoi.tsx': "import { DataGrid as L } from '@bizcity/web-shell/data-grid';\nexport function LuoiLoi(p) {\n  return <L {...p} />;\n}\n",
  'apps/web/src/components/khung/BangNho.tsx': "import { DataGrid } from '@/components/DataGrid';\nexport function BangNho(p) {\n  return <DataGrid {...p} gon />;\n}\n",
  'apps/web/src/components/khung/index.ts': "export * from './BangNho';\n",
  'apps/web/src/components/ui.tsx': "import { modalKey } from '@bizcity/web-shell/form-kit';\nexport function Modal(p) {\n  const k = modalKey;\n  return <div className=\"modal\" />;\n}\nexport function NumInput(p) {\n  return <input />;\n}\n",
  'packages/ui-kit/src/index.tsx': "export const Modal = (p) => createElement(kit().Modal, p);\n",
};

test('S047-52 import: đọc tên gốc, bí danh, type, import nhiều dòng', () => {
  const im = docImport("import { A, B as C,\n  type D } from './x';\nimport E from \"y\";\nimport * as N from 'z';\n");
  assert.deepEqual(im.find((x) => x.tu === './x').ten, [{ goc: 'A', ten: 'A' }, { goc: 'B', ten: 'C' }, { goc: 'D', ten: 'D' }]);
  assert.deepEqual(im.find((x) => x.tu === 'y').ten, [{ goc: 'default', ten: 'E' }]);
  assert.deepEqual(im.find((x) => x.tu === 'z').ten, [{ goc: '*', ten: 'N' }]);
});

test('S047-52 trạng thái ký hiệu: bộ chuyển mỏng qua tệp trung gian = lõi; ký hiệu không chạm lõi = bản riêng', () => {
  const k = kho(NEN);
  const tt = (ten, tep, nhom) => trangThaiKyHieu({ ten, tep }, SO_DO_THU.find((x) => x.nhom === nhom), k).trangThai;
  assert.equal(tt('DataGrid', 'apps/web/src/components/DataGrid.tsx', 'GRID'), 'loi-mong', 'DataGrid → LuoiLoi → data-grid');
  assert.equal(tt('BangNho', 'apps/web/src/components/khung/BangNho.tsx', 'GRID'), 'loi-mong', 'BangNho bọc DataGrid, đi tiếp tới lõi');
  assert.equal(tt('NumInput', 'apps/web/src/components/ui.tsx', 'DIALOG'), 'ban-rieng', 'cùng tệp ui.tsx có import lõi nhưng thân NumInput không dùng — không tính theo tệp');
});

test('S047-52 trạng thái ký hiệu: thân dùng lõi nhưng dài quá ngưỡng = bộ chuyển dày, không tính phủ', () => {
  const dai = "import { modalKey } from '@bizcity/web-shell/form-kit';\nexport function Modal(p) {\n" + '  const x = modalKey;\n'.repeat(60) + '}\n';
  const k = kho({ ...NEN, 'apps/web/src/components/ui.tsx': dai });
  const r = trangThaiKyHieu({ ten: 'Modal', tep: 'apps/web/src/components/ui.tsx' }, SO_DO_THU[1], k);
  assert.equal(r.trangThai, 'loi-day');
  assert.ok(r.dong > 40);
});

test('S047-52 độ phủ dùng lại: chỗ dùng = tệp tiêu thụ × ký hiệu; tệp khung / facade không tính; đi qua barrel và facade ui-kit', () => {
  const k = kho({
    ...NEN,
    'apps/web/src/phan-he/a/A.tsx': "import { DataGrid } from '@/components/DataGrid';\nimport { Modal, NumInput } from '@/components/ui';\n",
    'apps/web/src/phan-he/a/B.tsx': "import { BangNho } from '@/components/khung';\n",
    'modules/m/web/C.tsx': "import { Modal } from '@ketoan/ui-kit';\n",
    'apps/web/src/phan-he/a/D.tsx': "import { confirmDialog } from '@bizcity/web-shell/dialog-host';\n",
    'apps/web/src/phan-he/a/E.test.tsx': "import { NumInput } from '@/components/ui';\n",
  });
  const r = doAdoption({ ...k, soDo: SO_DO_THU, loiCo: new Set(['data-grid', 'dialog-host', 'form-kit']) });
  const g = r.phu.nhom.GRID;
  assert.deepEqual([g.cho, g.loi], [2, 2], 'A dùng DataGrid, B dùng BangNho qua barrel — cả hai tới lõi');
  const d = r.phu.nhom.DIALOG;
  // A: Modal (ban-rieng? không — ngắn, dùng modalKey ⇒ loi-mong), NumInput (ban-rieng); C: Modal qua facade; D: dialog-host trực tiếp
  assert.deepEqual([d.cho, d.loi, d.trucTiep], [4, 3, 1]);
  assert.equal(r.phu.tong.cho, 6);
  assert.equal(r.phu.tong.loi, 5);
  assert.ok(!r.phu.chiTiet.some((x) => x.f.endsWith('.test.tsx')), 'test không phải chỗ dùng');
  assert.ok(!r.phu.chiTiet.some((x) => x.f === 'apps/web/src/components/khung/BangNho.tsx'), 'tệp khung không phải chỗ dùng');
});

test('S047-52 độ phủ: phân hệ lõi chưa phát hành (không có trong bản ghim) thì nhóm đó UNKNOWN, không tính 0 hay 100', () => {
  const r = doAdoption({ ...kho({ ...NEN, 'apps/web/src/phan-he/a/A.tsx': "import { DataGrid } from '@/components/DataGrid';\n" }), soDo: SO_DO_THU, loiCo: new Set(['dialog-host', 'form-kit']) });
  assert.equal(r.phu.nhom.GRID.tyLe, 'UNKNOWN');
  assert.equal(r.phu.nhom.GRID.phatHanh, false);
});

test('S047-52 bản trùng: đếm ký hiệu tự hiện thực (không chạm lõi, không bọc ký hiệu khác) và bản thứ hai cùng tên', () => {
  const k = kho({
    ...NEN,
    'packages/ui-kit/src/thanh-ds.tsx': 'export function NumInput(p) {\n  return <input />;\n}\n',
  });
  const r = doAdoption({ ...k, soDo: SO_DO_THU, loiCo: new Set(['data-grid', 'dialog-host', 'form-kit']) });
  assert.deepEqual(r.trung.banRieng.map((x) => x.ten), ['NumInput']);
  assert.deepEqual(r.trung.banThuHai.map((x) => x.f), ['packages/ui-kit/src/thanh-ds.tsx']);
  assert.deepEqual(r.trung.nhomCoBanRieng, ['DIALOG']);
  assert.equal(r.trung.tong, 2);
  assert.ok(!r.trung.banThuHai.some((x) => x.f === 'packages/ui-kit/src/index.tsx'), 'facade gọi kit() là uỷ quyền, không phải bản thứ hai');
});

test('S047-52 độ lệch bản chép: cộng dòng thêm + xoá từ numstat; tệp nhị phân "-" không tính', () => {
  const r = docNumstat('10\t2\tapps/web/src/components/DataGrid.tsx\n0\t5\tapps/web/src/lib/format.ts\n-\t-\tapps/web/src/x.png\n');
  assert.deepEqual(r.tep.map((x) => [x.f, x.them, x.xoa]), [['apps/web/src/components/DataGrid.tsx', 10, 2], ['apps/web/src/lib/format.ts', 0, 5]]);
  assert.equal(r.tong, 17);
  const t = docNumstat('5\t0\tapps/web/src/layout/a.test.ts\n3\t1\tapps/web/src/layout/SideNav.tsx\n');
  assert.deepEqual(t.tep.map((x) => x.f), ['apps/web/src/layout/SideNav.tsx'], 'tệp test trong thư mục chép không phải bản chép');
});

test('S047-52 độ nặng adapter: dòng mã (bỏ dòng trống / chú thích) và số trách nhiệm tự định nghĩa của tệp facade', () => {
  const k = kho({ ...NEN, 'apps/web/src/lib/uiKitHost.ts': "// chú thích\n\nimport { Modal } from '@/components/ui';\nexport const uiKitHost = { Modal };\nexport function caiKit() {\n  return 1;\n}\nexport { X } from './x';\n" });
  const r = doAdoption({ ...k, soDo: SO_DO_THU, loiCo: new Set(['data-grid', 'dialog-host', 'form-kit']) });
  const h = r.adapter.tep.find((x) => x.f === 'apps/web/src/lib/uiKitHost.ts');
  assert.equal(h.dong, 6);
  assert.equal(h.trachNhiem, 2, 're-export không phải trách nhiệm của tệp');
  assert.ok(r.adapter.tep.some((x) => x.f === 'apps/web/src/components/bang-luoi/LuoiLoi.tsx'), 'tệp import lõi đứng sau ký hiệu là adapter');
});

test('S047-52 sơ đồ thật: mỗi ký hiệu có nhóm, tệp hiện thực trong apps/web hoặc packages/ui-kit, nhóm có phân hệ lõi', () => {
  assert.ok(SO_DO.length >= 8);
  for (const n of SO_DO) {
    assert.ok(n.loi.length > 0, n.nhom);
    for (const k of n.kyHieu) assert.match(k.tep, /^(apps\/web\/src|packages\/ui-kit\/src)\//, `${n.nhom}.${k.ten}`);
  }
});
