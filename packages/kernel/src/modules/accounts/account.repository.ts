// @bizcity-layer K kernel/accounts
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/accounts/account.repository.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * Đọc/ghi bảng accounts.
 */
import type { Insertable } from 'kysely';
import type { Db } from '@bizcity/platform/db/client';
import type { Account, AccountsTable } from '@ketoan/legacy/db-types';
import { CHIEU_CHI_TIET, chuanQuyTacChiTiet } from '@ketoan/contracts';
import { getSetting } from '@bizcity/platform/core/settings';
import type { AccountDto, AccountListQuery } from './account.schemas.js';

export function toAccountDto(a: Account): AccountDto {
  return {
    code: a.code,
    name: a.name,
    description: a.description ?? '',
    parentCode: a.parent_code,
    level: a.level,
    normalSide: a.normal_side,
    isPosting: a.is_posting,
    trackPartner: a.track_partner,
    trackCostItem: a.track_cost_item,
    trackDepartment: a.track_department,
    trackContract: a.track_contract,
    trackEmployee: a.track_employee,
    trackCase: a.track_case,
    trackProject: a.track_project,
    trackCapitalSource: a.track_capital_source,
    trackCashItem: a.track_cash_item,
    trackCashflow: a.track_cashflow,
    // [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — mức ràng buộc chiều chi tiết (0200) (đóng góp)
    detailRule: chuanQuyTacChiTiet(a.detail_rule),
    isForeignCurrency: a.is_foreign_currency,
    trackProduct: a.track_product,
    trackInternalDebt: a.track_internal_debt,
    isVat: a.is_vat,
    isDebt: a.is_debt,
    isLoan: a.is_loan,
    alwaysIncrease: a.always_increase,
    isLedger: a.is_ledger,
    isCost: a.is_cost,
    isActive: a.is_active,
  };
}

export const accountRepository = {
  list(db: Db, tenantId: string, q: AccountListQuery) {
    let query = db.selectFrom('accounts').selectAll().where('tenant_id', '=', tenantId);
    if (!q.includeInactive) query = query.where('is_active', '=', true);
    if (q.postingOnly) query = query.where('is_posting', '=', true);
    if (q.search) {
      const s = `%${q.search.toLowerCase()}%`;
      query = query.where((eb) => eb.or([eb('code', 'like', `${q.search}%`), eb(eb.fn('lower', ['name']), 'like', s)]));
    }
    return query.orderBy('code').execute();
  },

  findByCode(db: Db, tenantId: string, code: string) {
    return db.selectFrom('accounts').selectAll().where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  },

  /** Toàn bộ tài khoản của đơn vị dạng Map — dùng cho bộ định khoản và báo cáo. */
  async mapByCode(db: Db, tenantId: string): Promise<Map<string, Account>> {
    const rows = await db.selectFrom('accounts').selectAll().where('tenant_id', '=', tenantId).execute();
    return new Map(rows.map((r) => [r.code, r]));
  },

  insert(db: Db, row: Insertable<AccountsTable>) {
    return db.insertInto('accounts').values(row).returningAll().executeTakeFirstOrThrow();
  },

  update(db: Db, tenantId: string, code: string, patch: Record<string, unknown>) {
    return db.updateTable('accounts').set(patch).where('tenant_id', '=', tenantId).where('code', '=', code).returningAll().executeTakeFirst();
  },

  markNonPosting(db: Db, tenantId: string, code: string) {
    return db.updateTable('accounts').set({ is_posting: false }).where('tenant_id', '=', tenantId).where('code', '=', code).execute();
  },

  hasLedgerLines(db: Db, tenantId: string, code: string) {
    return db
      .selectFrom('ledger_lines')
      .select('id')
      .where('tenant_id', '=', tenantId)
      .where('account_code', '=', code)
      .limit(1)
      .executeTakeFirst()
      .then((r) => Boolean(r));
  },
};

// [2026-12-14 03:00 PM Nguyễn Văn Thủy] TDCT — công tắc "Theo dõi chi tiết theo tài khoản" (khoá bizcity.ketoan.track_detail, HT13 / ACC1)
/**
 * Tắt (off) = cả hệ thống thôi bắt chọn khoản mục / bộ phận / hợp đồng / nhân viên / vụ việc / dự án / nguồn vốn / mục thu chi
 * khi hạch toán: danh sách tài khoản trả các cờ này = false (mọi màn nhập tự ẩn cột, không chặn), máy chủ ghi sổ không kiểm,
 * sửa tài khoản không ghi đè cờ đã khai. Cờ trong CSDL giữ nguyên — bật lại là dùng tiếp như cũ.
 * Đối tượng (công nợ) không thuộc công tắc: sổ công nợ cần đối tượng, mọi luồng tự động đã điền sẵn.
 */

export const KHOA_THEO_DOI_CHI_TIET = 'bizcity.ketoan.track_detail';

/** Đơn vị đang bật theo dõi chi tiết theo tài khoản (mặc định bật). */
export async function theoDoiChiTietBat(trx: Db, tenantId: string): Promise<boolean> {
  return (await getSetting(trx, tenantId, KHOA_THEO_DOI_CHI_TIET)).value !== 'off';
}

const COT = CHIEU_CHI_TIET.map((c) => c.col);
const CO = CHIEU_CHI_TIET.map((c) => c.flag);

/** Bản tài khoản (dòng CSDL) đã tắt các chiều chi tiết. */
export function tatChiTietDong<T extends object>(a: T): T {
  const r = { ...a } as Record<string, unknown>;
  for (const c of COT) if (c in r) r[c] = false;
  if ('detail_rule' in r) r.detail_rule = {};
  return r as T;
}

/** Bản tài khoản (DTO camelCase) đã tắt các chiều chi tiết. */
export function tatChiTietDto<T extends object>(a: T): T {
  const r = { ...a } as Record<string, unknown>;
  for (const c of CO) if (c in r) r[c] = false;
  if ('detailRule' in r) r.detailRule = {};
  return r as T;
}

/** Bỏ các trường chiều chi tiết khỏi bản sửa / thêm (công tắc tắt thì không ghi đè cờ đã khai). */
export function boTruongChiTiet<T extends object>(input: T): T {
  const r = { ...input } as Record<string, unknown>;
  for (const c of CO) delete r[c];
  delete r.detailRule;
  return r as T;
}
