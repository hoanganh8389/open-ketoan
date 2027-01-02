// [2027-01-02 05:40 PM Johnny Chu - Chu Hoàng Anh] LOI-KHOA-HOC — F16: màn sổ có bản nháp riêng (BranchCheckList) phải đăng ký chi nhánh ĐANG ÁP với thanh trên
/** Không đăng ký thì thanh trên không có ô Chi nhánh và sổ lấy số MỌI chi nhánh dù người dùng đang làm việc ở một chi nhánh. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const doc = (tep: string) => readFileSync(new URL(`./${tep}`, import.meta.url), 'utf8');

describe('sổ kế toán đăng ký chi nhánh đang áp với thanh trên', () => {
  for (const tep of ['AccountLedgerPage.tsx', 'JournalPage.tsx']) {
    it(tep, () => {
      const src = doc(tep);
      expect(src).toContain('<BranchCheckList');
      // Giá trị đưa lên thanh là điều kiện đang xem (f), không phải bản nháp: đổi ở thanh là áp ngay.
      expect(src).toMatch(/<DangKyLoc cn=\{\{ value: f\.branchCodes,/);
    });
  }
});
