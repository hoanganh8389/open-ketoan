// @bizcity-layer M data/masterdata
// [2026-10-31 08:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — ledger.query (PHASES 3.7): đọc sổ qua khung nhìn bizcity_read.* thay bảng ledger_* (SC-KERNEL-7)
import { db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import type { AuthContext } from '../../core/auth.js';
import { branchRepository, toBranchDto } from './branch.repository.js';
import type { BranchCreate, BranchDto, BranchUpdate } from './branch.schemas.js';
import type { Db } from '../../db/client.js';
import { sameTx, type ActionTx } from '@bizcity/platform/core/actions';
import { sql } from 'kysely';
// [2026-11-03 10:39 AM Nguyễn Văn Thủy] SDTC — đổi nút sơ đồ tổ chức ở DM02 thì tính lại phân cấp chi nhánh (đóng góp)
import { syncBranchLevels } from '../co-cau/cay-tuong-thich.js';
import { doiQuanHe } from '../co-cau/lich-co-cau.js';
import { quyTac } from '@bizcity/platform/core/quy-tac';

/** Mã bộ phận gắn cho chi nhánh phải có trong danh mục Bộ phận. */
async function departmentOf(trx: Db, tenantId: string, code: string | null | undefined): Promise<string | null> {
  if (!code) return null;
  const d = await trx.selectFrom('dimensions').select('code').where('tenant_id', '=', tenantId).where('kind', '=', 'department').where('code', '=', code).executeTakeFirst();
  if (!d) throw quyTac('BR-BLOCK-001', { code });
  return d.code;
}

export const branchService = {
  async list(auth: AuthContext): Promise<BranchDto[]> {
    return (await branchRepository.list(db, auth.tenantId)).map(toBranchDto);
  },

  async create(auth: AuthContext, input: BranchCreate): Promise<BranchDto> {
    return db.transaction().execute((trx) => branchService.createIn(trx, auth, input));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async createIn(trx: ActionTx, auth: AuthContext, input: BranchCreate): Promise<BranchDto> {
    return sameTx(trx, async (trx) => {
      const unitId = input.accountingUnitCode ? await branchRepository.ensureUnit(trx, auth.tenantId, input.accountingUnitCode) : null;
      await branchRepository.insert(trx, {
        tenant_id: auth.tenantId,
        code: input.code,
        name: input.name,
        accounting_unit_id: unitId,
        address: input.address ?? null,
        external_ref: input.externalRef ?? null,
        // [2026-11-13 Nguyễn Văn Thủy] không chọn phòng ban → trigger 0129 tự sinh phòng ban riêng của chi nhánh (đóng góp)
        department_code: await departmentOf(trx, auth.tenantId, input.departmentCode),
        note: input.note ?? '',
        company_name: input.companyName ?? '',
        tax_code: input.taxCode ?? '',
        phone: input.phone ?? '',
        fax: input.fax ?? '',
      });
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'branch.create', objectType: 'branch', objectId: input.code, after: input });
      return toBranchDto((await branchRepository.findByCode(trx, auth.tenantId, input.code))!);
    });
  },

  /** Xoá chi nhánh chưa có chứng từ, bút toán; đã dùng thì bỏ tích "Theo dõi". */
  async remove(auth: AuthContext, code: string): Promise<{ code: string }> {
    return db.transaction().execute((trx) => branchService.removeIn(trx, auth, code));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async removeIn(trx: ActionTx, auth: AuthContext, code: string): Promise<{ code: string }> {
    return sameTx(trx, async (trx) => {
      const before = await branchRepository.findByCode(trx, auth.tenantId, code);
      if (!before) throw Errors.notFound(`chi nhánh ${code}`);
      const used = await trx.selectFrom('bizcity_read.ledger_entries').select('id').where('tenant_id', '=', auth.tenantId).where('branch_id', '=', before.id).limit(1).executeTakeFirst();
      if (used) throw quyTac('BR-BLOCK-002', { code, detail: 'đã có chứng từ, không xoá được' }, 'conflict');
      const wh = await trx.selectFrom('warehouses').select('code').where('tenant_id', '=', auth.tenantId).where('branch_id', '=', before.id).limit(3).execute();
      if (wh.length) throw quyTac('BR-BLOCK-002', { code, detail: `còn kho ${wh.map((w) => w.code).join(', ')}…` }, 'conflict');
      // Còn dữ liệu khác trỏ tới (chứng từ chờ, thẻ tài sản…) thì khoá ngoại chặn và báo đang dùng.
      await trx.deleteFrom('branches').where('id', '=', before.id).execute();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'branch.delete', objectType: 'branch', objectId: code, before });
      return { code };
    });
  },

  async update(auth: AuthContext, code: string, input: BranchUpdate): Promise<BranchDto> {
    return db.transaction().execute((trx) => branchService.updateIn(trx, auth, code, input));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async updateIn(trx: ActionTx, auth: AuthContext, code: string, input: BranchUpdate): Promise<BranchDto> {
    return (await branchService.doiTrongGiaoDich(trx, auth, code, input)).branch;
  },

  // [2026-12-24 09:09 PM kiennt] BL-15 — đổi cơ cấu / MST theo ngày hiệu lực dùng chung doiQuanHe với DM16; `lich` = ngày tới đã lên lịch, null = đã áp (đóng góp)
  async doiTrongGiaoDich(trx: ActionTx, auth: AuthContext, code: string, input: BranchUpdate): Promise<{ branch: BranchDto; lich: string | null }> {
    return sameTx(trx, async (trx) => {
      const before = await branchRepository.findByCode(trx, auth.tenantId, code);
      if (!before) throw Errors.notFound(`chi nhánh ${code}`);
      const patch: Record<string, unknown> = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.address !== undefined) patch.address = input.address;
      if (input.externalRef !== undefined) patch.external_ref = input.externalRef;
      if (input.isActive !== undefined) patch.is_active = input.isActive;
      if (input.note !== undefined) patch.note = input.note;
      if (input.companyName !== undefined) patch.company_name = input.companyName;
      if (input.phone !== undefined) patch.phone = input.phone;
      if (input.fax !== undefined) patch.fax = input.fax;

      if (input.departmentCode !== undefined) patch.department_code = await departmentOf(trx, auth.tenantId, input.departmentCode);
      if (input.accountingUnitCode !== undefined) {
        patch.accounting_unit_id = input.accountingUnitCode ? await branchRepository.ensureUnit(trx, auth.tenantId, input.accountingUnitCode) : null;
      }
      let lich: string | null = null;
      if (input.taxCode !== undefined || input.orgUnitCode !== undefined) await sql`SELECT set_config('ketoan.actor_name', ${auth.actorName || auth.actor}, true)`.execute(trx); // người ghi phiên bản (0121)
      if (input.taxCode !== undefined) lich = (await doiQuanHe(trx, auth.tenantId, { id: String(before.id), code }, 'mst', input.taxCode, input.validFrom)).lich;
      let finalCode = code;
      if (input.newCode && input.newCode !== code) {
        if (await branchRepository.findByCode(trx, auth.tenantId, input.newCode)) throw quyTac('BR-BLOCK-003', { code: input.newCode }, 'conflict');
        patch.code = input.newCode;
        finalCode = input.newCode;
      }
      if (input.orgUnitCode !== undefined) {
        // orgUnitCode = mã ĐƠN VỊ CHA trên cây đơn vị (0174).
        let chaId: string | null = null;
        if (input.orgUnitCode) {
          const o = (await sql<{ id: string; is_active: boolean; unit_path: string }>`SELECT id::text, is_active, unit_path FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${input.orgUnitCode}`.execute(trx)).rows[0];
          if (!o) throw quyTac('BR-BLOCK-004', { code: input.orgUnitCode, detail: 'không có trong cơ cấu tổ chức' });
          if (!o.is_active) throw quyTac('BR-BLOCK-004', { code: input.orgUnitCode, detail: 'đã ngừng dùng' });
          const self = (await sql<{ unit_path: string }>`SELECT unit_path FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${code}`.execute(trx)).rows[0];
          if (input.orgUnitCode === code || (self && (o.unit_path === self.unit_path || o.unit_path.startsWith(`${self.unit_path}/`)))) {
            throw quyTac('BR-BLOCK-004', { code: input.orgUnitCode, detail: 'là chính đơn vị này hoặc đơn vị con của nó' });
          }
          chaId = o.id;
        }
        lich = (await doiQuanHe(trx, auth.tenantId, { id: String(before.id), code }, 'cha', chaId, input.validFrom)).lich ?? lich;
      }
      if (Object.keys(patch).length) await branchRepository.update(trx, auth.tenantId, code, patch);
      if (input.orgUnitCode !== undefined) { await sql`SELECT bizcity_unit_paths(${auth.tenantId})`.execute(trx); await syncBranchLevels(trx, auth.tenantId); }
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: finalCode !== code ? 'branch.rename' : 'branch.update', objectType: 'branch', objectId: code, before, after: input });
      return { branch: toBranchDto((await branchRepository.findByCode(trx, auth.tenantId, finalCode))!), lich };
    });
  },
};
