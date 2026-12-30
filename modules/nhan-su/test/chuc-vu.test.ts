/** Chức vụ – nơi làm việc – tài khoản (NT-NS-017) — hàm thuần: kiểm cấp đơn vị, trạng thái tài khoản, kế hoạch gán vai. */
// [2026-12-22 10:24 AM khanhtd] PHASE-044 — NT-NS-017: test chức vụ theo cấp đơn vị, trạng thái tài khoản, kế hoạch gán / thu hồi vai (đóng góp)
import { describe, expect, it } from 'vitest';
import { accountState, checkPosition, checkScope, exitState, grantPlan, grantsFor, jobRoles, lockOverdue, nextDay, reopenState, sameLevel, type PositionIn } from '../api/domain/chuc-vu.js';
import { levelsOf, unitsFor, type Unit } from '../web/tai-khoan.js';

const pos = (o: Partial<PositionIn> = {}): PositionIn => ({ id: '1', roleKey: 'r-ban-hang', name: 'Bán hàng', scopeLevel: 'Cửa hàng', scopeMode: 'one', isActive: true, roleActive: true, ...o });
const units = [
  { code: 'VUNG-B', levelLabel: 'Vùng', isActive: true },
  { code: 'CH01', levelLabel: 'Cửa hàng', isActive: true },
  { code: 'CH02', levelLabel: 'cửa hàng ', isActive: true },
  { code: 'CH09', levelLabel: 'Cửa hàng', isActive: false },
];
const codes = (f: { code: string }[]) => f.map((x) => x.code);

describe('kiểm nơi làm việc theo chức vụ', () => {
  it('bán hàng: đúng một cửa hàng; tên cấp so không phân biệt hoa thường / khoảng trắng', () => {
    expect(checkScope(pos(), ['CH01'], units)).toEqual([]);
    expect(checkScope(pos(), ['CH02'], units)).toEqual([]);
    expect(codes(checkScope(pos(), ['CH01', 'CH02'], units))).toEqual(['NS_CV_SCOPE_ONE']);
    expect(codes(checkScope(pos(), ['VUNG-B'], units))).toEqual(['NS_CV_SCOPE_LEVEL']);
    expect(sameLevel('Cửa hàng', ' CỬA HÀNG')).toBe(true);
  });
  it('leader: nhiều cửa hàng; giám đốc vùng: một vùng (cả cây con)', () => {
    expect(checkScope(pos({ scopeMode: 'many' }), ['CH01', 'CH02'], units)).toEqual([]);
    expect(checkScope(pos({ scopeLevel: 'Vùng', scopeMode: 'subtree' }), ['VUNG-B'], units)).toEqual([]);
    expect(codes(checkScope(pos({ scopeLevel: 'Vùng', scopeMode: 'subtree' }), ['VUNG-B', 'CH01'], units))).toEqual(['NS_CV_SCOPE_ONE', 'NS_CV_SCOPE_LEVEL']);
  });
  it('cấp trống = mọi cấp; không có tên cấp (máy chủ) → không kiểm cấp', () => {
    expect(checkScope(pos({ scopeLevel: '' }), ['VUNG-B'], units)).toEqual([]);
    expect(checkScope(pos(), ['VUNG-B'], [{ code: 'VUNG-B' }])).toEqual([]);
  });
  it('thiếu / thừa / không có / ngừng dùng', () => {
    expect(codes(checkScope(null, ['CH01'], units))).toEqual(['NS_CV_SCOPE_NO_POSITION']);
    expect(checkScope(null, [], units)).toEqual([]);
    expect(codes(checkScope(pos(), [' '], units))).toEqual(['NS_CV_SCOPE_EMPTY']);
    expect(codes(checkScope(pos(), ['XX'], units))).toEqual(['NS_CV_SCOPE_UNKNOWN']);
    expect(codes(checkScope(pos(), ['CH09'], units))).toEqual(['NS_CV_SCOPE_INACTIVE']);
    expect(checkScope(pos(), ['CH09'], units, ['CH09'])).toEqual([]);
  });
  it('chức vụ mới chọn phải còn dùng; chức vụ đang ghi thì giữ được', () => {
    expect(codes(checkPosition(pos({ isActive: false }), null))).toEqual(['NS_CV_INACTIVE']);
    expect(codes(checkPosition(pos({ roleActive: false }), '9'))).toEqual(['NS_CV_ROLE_INACTIVE']);
    expect(checkPosition(pos({ isActive: false }), '1')).toEqual([]);
  });
});

describe('trạng thái tài khoản và kế hoạch gán vai', () => {
  const base = { loginEmail: 'a@vd.test', userId: null as string | null, roleKey: 'r-ban-hang', scopeCodes: ['CH01'], accountRole: null as string | null, accountScope: [] as string[] };
  it('không email → không tài khoản; có email chưa tạo → chờ cấp; cấp khớp → đã cấp; đổi nơi → chờ cấp', () => {
    expect(accountState({ ...base, loginEmail: null })).toBe('none');
    expect(accountState(base)).toBe('pending');
    expect(accountState({ ...base, userId: '5', accountRole: 'r-ban-hang', accountScope: ['CH01'] })).toBe('active');
    expect(accountState({ ...base, userId: '5', scopeCodes: ['CH02'], accountRole: 'r-ban-hang', accountScope: ['CH01'] })).toBe('pending');
    expect(accountState({ ...base, userId: '5', roleKey: null, scopeCodes: [], accountRole: null, accountScope: [] })).toBe('active');
  });
  it('gán theo chi nhánh; cả cây con gán theo nút cơ cấu', () => {
    expect(grantsFor('r-ban-hang', 'many', ['CH01', 'CH02', 'CH01'])).toEqual([
      { role: 'r-ban-hang', scope: { type: 'branch', code: 'CH01' } }, { role: 'r-ban-hang', scope: { type: 'branch', code: 'CH02' } }]);
    expect(grantsFor('r-gd', 'subtree', ['VUNG-B'])).toEqual([{ role: 'r-gd', scope: { type: 'org_unit', code: 'VUNG-B' } }]);
    expect(grantsFor(null, 'one', ['CH01'])).toEqual([]);
  });
  it('không đổi → không làm gì; đổi chức vụ → thu hồi lần gán cũ rồi gán lại; bỏ chức vụ → chỉ thu hồi', () => {
    const cur = { roleKey: 'r-ban-hang', mode: 'one' as const, scopeCodes: ['CH01'], accountRole: 'r-ban-hang', accountScope: ['CH01'], assignmentIds: ['11'] };
    expect(grantPlan(cur)).toEqual({ revoke: [], assign: [] });
    expect(grantPlan({ ...cur, roleKey: 'r-leader', mode: 'many', scopeCodes: ['CH01', 'CH02'] })).toEqual({
      revoke: ['11'], assign: [{ role: 'r-leader', scope: { type: 'branch', code: 'CH01' } }, { role: 'r-leader', scope: { type: 'branch', code: 'CH02' } }] });
    expect(grantPlan({ ...cur, roleKey: null, mode: null, scopeCodes: [] })).toEqual({ revoke: ['11'], assign: [] });
  });
  it('chỉ vai loại vị trí công việc thành chức vụ', () => {
    expect(jobRoles([{ key: 'r-a', label: 'A', kind: 'job', isActive: true }, { key: 'r-b', label: 'B', kind: 'privilege', isActive: true }]).map((r) => r.key)).toEqual(['r-a']);
  });
});

describe('cây đơn vị cho ô nơi làm việc', () => {
  const u = (code: string, name: string, parentCode: string | null, levelLabel: string, isActive = true): Unit => ({ code, name, parentCode, levelLabel, isActive, id: code });
  const all = [u('CTY', 'Công ty', null, 'Công ty'), u('VB', 'Vùng Bắc', 'CTY', 'Vùng'), u('C2', 'Cửa hàng 2', 'VB', 'Cửa hàng'), u('C1', 'Cửa hàng 1', 'VB', 'Cửa hàng'), u('C9', 'Cửa hàng 9', 'VB', 'cửa hàng', false)];
  it('liệt kê đúng các cấp đang có, không trùng', () => {
    expect(levelsOf(all)).toEqual(['Công ty', 'Vùng', 'Cửa hàng']);
  });
  it('lọc theo cấp của chức vụ, bỏ đơn vị ngừng dùng trừ khi đang ghi ở hồ sơ, kèm đường dẫn cha', () => {
    const p = { scopeLevel: 'Cửa hàng' } as any;
    expect(unitsFor(p, all).map((x) => [x.code, x.path])).toEqual([['C1', 'Công ty / Vùng Bắc'], ['C2', 'Công ty / Vùng Bắc']]);
    expect(unitsFor(p, all, ['C9']).map((x) => x.code)).toEqual(['C1', 'C2', 'C9']);
    expect(unitsFor(null, all)).toHaveLength(4);
  });
});

// [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: test nghỉ việc → chờ thu hồi, khoá tài khoản (đóng góp)
describe('nghỉ việc / ngừng dùng hồ sơ: thu hồi quyền, khoá tài khoản', () => {
  it('ngày phải khoá = ngày sau ngày làm việc cuối, qua tháng / năm / 29-02', () => {
    expect([nextDay('2026-12-15'), nextDay('2026-12-31'), nextDay('2028-02-28'), nextDay('2026-02-28')]).toEqual(['2026-12-16', '2027-01-01', '2028-02-29', '2026-03-01']);
  });
  it('có người dùng → chờ thu hồi (kể cả đang chờ cấp dở); đã khoá giữ khoá; chưa có người dùng → không tài khoản', () => {
    expect(exitState({ userId: '7', state: 'active' })).toBe('revoke');
    expect(exitState({ userId: '7', state: 'pending' })).toBe('revoke');
    expect(exitState({ userId: '7', state: 'locked' })).toBe('locked');
    expect(exitState({ userId: null, state: 'pending' })).toBe('none');
    expect(exitState({ userId: null, state: 'pending', wpSub: 'wp:4', wpState: 'ready' })).toBe('revoke');
    expect(exitState({ userId: null, state: 'pending', wpSub: 'wp:4', wpState: 'locked' })).toBe('locked');
    expect(exitState({ userId: null, state: 'pending', wpSub: null, wpState: 'none' })).toBe('none');
  });
  it('dùng lại: đã khoá → chờ cấp; chưa kịp khoá → tính lại theo hồ sơ; trạng thái khác giữ', () => {
    const base = { loginEmail: 'a@b.vn', userId: '7', roleKey: 'r-ban-hang', scopeCodes: ['CH01'], accountRole: 'r-ban-hang', accountScope: ['CH01'] };
    expect(reopenState({ ...base, state: 'locked', accountRole: null, accountScope: [] })).toBe('pending');
    expect(reopenState({ ...base, state: 'revoke' })).toBe('active');
    expect(reopenState({ ...base, state: 'active' })).toBe('active');
  });
  it('Việc cần làm: chỉ chờ thu hồi và đã tới ngày phải khoá', () => {
    expect(lockOverdue({ state: 'revoke', revokeFrom: '2026-12-16' }, '2026-12-16')).toBe(true);
    expect(lockOverdue({ state: 'revoke', revokeFrom: '2026-12-16' }, '2026-12-15')).toBe(false);
    expect(lockOverdue({ state: 'locked', revokeFrom: '2026-12-16' }, '2026-12-20')).toBe(false);
    expect(lockOverdue({ state: 'revoke', revokeFrom: null }, '2026-12-20')).toBe(true);
  });
});
