// [2026-12-28 07:45 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — ô Ký duyệt của màn Tài khoản (HT12): vai nào đang được ký duyệt, sau khi Lưu thì gán / thu hồi lần gán ký duyệt nào
import { describe, expect, it } from 'vitest';
import { keHoachKyDuyet, vaiKyDuyet, type PhanCong } from '../../../../modules/phan-quyen/web/screens/SuaTaiKhoan';

const pc = (id: string, ma: string, scopeType: string, scopeId: string | null, kyDuyetId: string | null = null): PhanCong =>
  ({ id, ma, ten: ma, tenantRoleId: null, scopeType, scopeId, noi: null, den: null, kyDuyetId });
const maVai = (p: PhanCong) => p.ma;

describe('BA-G3-1 ký duyệt — màn Tài khoản', () => {
  it('vai được ký duyệt khi mọi nơi làm việc của vai đều có lần gán ký duyệt', () => {
    const ds = [pc('1', 'cua-hang-truong', 'branch', '2', '11'), pc('2', 'cua-hang-truong', 'branch', '3', '12'), pc('3', 'thu-ngan', 'branch', '2'),
      pc('4', 'kho', 'branch', '2', '14'), pc('5', 'kho', 'branch', '3')];
    expect([...vaiKyDuyet(ds, maVai)]).toEqual(['cua-hang-truong']);
  });

  it('tick Ký duyệt: gán ký duyệt đúng những nơi còn thiếu, cùng vai, cùng nơi (cả đơn vị không kèm id)', () => {
    const ds = [pc('1', 'cua-hang-truong', 'branch', '2', '11'), pc('2', 'cua-hang-truong', 'branch', '3'), pc('3', 'cua-hang-truong', 'tenant', null)];
    expect(keHoachKyDuyet(ds, maVai, new Set(['cua-hang-truong']))).toEqual({
      gan: [{ role: 'cua-hang-truong', scope: { type: 'branch', id: '3' } }, { role: 'cua-hang-truong', scope: { type: 'tenant' } }],
      thuHoi: [],
    });
  });

  it('bỏ tick Ký duyệt: thu hồi lần gán ký duyệt, giữ lần gán làm việc', () => {
    const ds = [pc('1', 'cua-hang-truong', 'branch', '2', '11'), pc('2', 'thu-ngan', 'branch', '2')];
    expect(keHoachKyDuyet(ds, maVai, new Set())).toEqual({ gan: [], thuHoi: ['11'] });
  });

  it('Toàn quyền và Quyền riêng không có ô Ký duyệt — không gán thêm', () => {
    const ds = [pc('1', 'owner', 'tenant', null), pc('2', 'r-rieng-7', 'tenant', null)];
    expect(keHoachKyDuyet(ds, maVai, new Set(['owner', 'r-rieng-7']))).toEqual({ gan: [], thuHoi: [] });
  });
});
