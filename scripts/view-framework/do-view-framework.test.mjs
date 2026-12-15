// [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: test thuần của công cụ đo View Framework (không cần CSDL, không cần npm install) (đóng góp)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doTatCa, doTep, khuCua, laMan } from './do-view-framework.mjs';

test('khu: phân theo components / phan-he / features / modules / ui-kit; bỏ test và .d.ts', () => {
  assert.equal(khuCua('apps/web/src/components/DataGrid.tsx'), 'apps/web/components');
  assert.equal(khuCua('apps/web/src/phan-he/mua-hang/chung-tu/PhieuMuaForm.tsx'), 'apps/web/phan-he/mua-hang');
  assert.equal(khuCua('apps/web/src/features/catalog/Partners.tsx'), 'apps/web/features/catalog');
  assert.equal(khuCua('modules/pos/web/screens/A.tsx'), 'modules/pos/web');
  assert.equal(khuCua('packages/ui-kit/src/index.tsx'), 'packages/ui-kit');
  assert.equal(khuCua('modules/pos/api/index.ts'), null, 'API không thuộc phạm vi');
  assert.equal(khuCua('apps/web/src/components/ui-loi.test.tsx'), null);
  assert.equal(khuCua('apps/web/src/vite-env.d.ts'), null);
});

test('hộp thoại tự dựng: lớp modal / modal-mask / overlay đứng riêng, role=dialog; không tính modal-viewing', () => {
  const f = 'apps/web/src/phan-he/x/A.tsx';
  assert.equal(doTep(f, '<div className="modal-mask"><div className="modal wide">').modal, 1, 'đếm theo dòng, như SC-UI-4');
  assert.equal(doTep(f, '<div className="modal-mask">\n<div className="modal wide">').modal, 2);
  assert.equal(doTep(f, '<div role="dialog">').modal, 1);
  assert.equal(doTep(f, '<span className="badge modal-viewing">').modal, 0);
  assert.equal(doTep(f, '<Modal title="x">').modal, 0, 'dùng <Modal> chung không phải bản trùng');
});

test('tệp canon không bị tính là bản trùng; import nội bộ chỉ tính ở modules', () => {
  assert.equal(doTep('apps/web/src/components/ui.tsx', '<div className="modal-mask"><table>').modal, 0);
  assert.equal(doTep('apps/web/src/components/DataGrid.tsx', '<table>').table, 0);
  const s = "import { X } from '../../../apps/web/src/components/ui';";
  assert.equal(doTep('modules/a/web/A.tsx', s).noibo, 1);
  assert.equal(doTep('apps/web/src/phan-he/a/A.tsx', s).noibo, 0);
});

test('màn sạch = màn không modal tự dựng, không <table> thô, không import nội bộ', () => {
  const man = 'export default function A() { return (<div/>); }';
  assert.ok(laMan('modules/a/web/A.tsx', man));
  assert.ok(!laMan('apps/web/src/components/A.tsx', man), 'components là thư viện, không phải màn');
  const kq = doTatCa(['modules/a/web/A.tsx', 'modules/a/web/B.tsx'], (f) => (f.endsWith('A.tsx') ? man : man.replace('<div/>', '<table/>')));
  assert.equal(kq.tong.man, 2);
  assert.equal(kq.tong.manSach, 1);
  assert.equal(kq.tong.tepTable, 1);
});

// [2026-12-14 12:00 PM Võ Hoàng] PHASE-047 — S047-5: ngoại lệ vf-ngoai-le: như SC-UI-4 (đóng góp)
test('ngoại lệ vf-ngoai-le: trên cùng dòng hoặc dòng ngay trên thì không tính', () => {
  const f = 'modules/a/web/A.tsx';
  assert.equal(doTep(f, '{/* vf-ngoai-le: mẫu in */}\n<table>').table, 0);
  assert.equal(doTep(f, '<table>{/* vf-ngoai-le: mẫu in */}').table, 0);
  assert.equal(doTep(f, '{/* vf-ngoai-le: mẫu in */}\n<div/>\n<table>').table, 1, 'cách một dòng thì không còn là ngoại lệ');
  // [2026-12-14 12:02 PM Võ Hoàng] PHASE-047 — S047-13 (đóng góp)
  assert.equal(doTep(f, '{/* vf-ngoai-le: */}\n<table>').table, 1, 'ghi chú không lý do thì không phải ngoại lệ');
});
