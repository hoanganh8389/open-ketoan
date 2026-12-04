/**
 * [2026-12-04 09:45 PM Nguyễn Văn Thủy] HD — ghi tăng thẻ từ chứng từ mua (tài liệu 40 B4, 0205) (đóng góp)
 *   - Chứng từ mua đã ghi sổ Nợ 2112 / Có phải trả → hiện ở danh sách chờ ghi tăng TSCĐ; chưa duyệt (nháp) thì chưa hiện.
 *   - Lập thẻ từ dòng đó: thẻ mang số chứng từ nguồn, KHÔNG sinh bút toán mới (số dư 2112 giữ nguyên).
 *   - Lập thẻ thứ hai cho cùng dòng bị chặn; dòng đã có thẻ không còn trong danh sách chờ.
 *   - Dòng Nợ 242 không hiện ở danh sách TSCĐ (đúng loại thẻ theo tài khoản).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let t: TestCtx;
const NCC = 'NCC-GT';
let phaiTra = '';
let tkCcdc = '';
let tkTscd = '';
interface UngVien { eventId: string; lineNo: number; docNo: string; account: string; amount: number }

const lapChungTu = async (docNo: string, tk: string, amount: number, duyet: boolean) => {
  const voucher = { docType: 'manual', branchCode: 'CN01', docDate: '2026-10-05', docNo, description: `Mua ${docNo}`, partnerCode: NCC,
    lines: [{ debitAccount: tk, creditAccount: phaiTra, amount, partnerCode: NCC, creditPartnerCode: NCC, description: `Máy ${docNo}` }] };
  const r = await call(t, 'POST', '/api/v1/vouchers/import', { dryRun: false, vouchers: [{ rows: [1], voucher }] });
  expect(r.body.data.vouchers[0].ok, JSON.stringify(r.body)).toBe(true);
  if (!duyet) return;
  const ds = (await call(t, 'GET', '/api/v1/documents?docType=manual&status=pending&pageSize=100')).body.data as { id: string; docNo: string }[];
  expect((await call(t, 'POST', `/api/v1/vouchers/${ds.find((d) => d.docNo === docNo)!.id}/approve`, {})).status).toBe(200);
};
const choGhiTang = async (kind: string) => (await call(t, 'GET', `/api/v1/assets/from-purchases?kind=${kind}`)).body.data as UngVien[];
const soDu = async (tk: string) => {
  const tb = (await call(t, 'GET', '/api/v1/reports/trial-balance?from=2026-01-01&to=2026-12-31')).body.data;
  const row = (tb.rows ?? tb).find((r: { code: string }) => r.code === tk);
  return row ? (row.closingDebit ?? 0) - (row.closingCredit ?? 0) : 0;
};
const the = (code: string, uv: UngVien) => ({
  code, name: 'Máy tính văn phòng', kind: 'fixed_asset', categoryCode: 'TS-MAY', branchCode: 'CN01', startDate: '2026-10-05',
  originalCost: uv.amount, usefulLifeMonths: 36, assetAccount: uv.account, depreciationAccount: '2141', expenseAccount: '6424',
  source: { eventId: uv.eventId, lineNo: uv.lineNo },
});

beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử ghi tăng', kind: 'supplier' });
  phaiTra = ((await call(t, 'GET', '/api/v1/posting/defaults')).body.data as { key: string; accountCode: string }[]).find((x) => x.key === 'payable')!.accountCode;
  const md = (await call(t, 'GET', '/api/v1/posting/purposes')).body.data as { code: string; accountCode: string }[];
  tkCcdc = md.find((x) => x.code === 'MUA-CCDC')!.accountCode;
  tkTscd = md.find((x) => x.code === 'MUA-TSCD')!.accountCode;
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('Ghi tăng thẻ từ chứng từ mua', () => {
  it('chỉ chứng từ đã ghi sổ mới chờ ghi tăng; lập thẻ không ghi sổ lại; không lập trùng', async () => {
    await lapChungTu('GT-NHAP', tkTscd, 40_000_000, false);
    await lapChungTu('GT-TSCD', tkTscd, 36_000_000, true);
    await lapChungTu('GT-CCDC', tkCcdc, 5_000_000, true);
    const ds = await choGhiTang('fixed_asset');
    expect(ds.map((x) => x.docNo)).toEqual(['GT-TSCD']);
    expect((await choGhiTang('tool')).map((x) => x.docNo)).toEqual(['GT-CCDC']);
    const truoc = await soDu(tkTscd);
    const r = await call(t, 'POST', '/api/v1/assets', the('MAY-GT1', ds[0]!));
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(await soDu(tkTscd)).toBe(truoc);
    const list = (await call(t, 'GET', '/api/v1/assets?code=MAY-GT1')).body.data as { code: string; sourceDocNo: string | null }[];
    expect(list.find((x) => x.code === 'MAY-GT1')?.sourceDocNo).toBe('GT-TSCD');
    expect(await choGhiTang('fixed_asset')).toEqual([]);
    const lai = await call(t, 'POST', '/api/v1/assets', the('MAY-GT2', ds[0]!));
    expect(lai.status).toBe(409);
  }, 90_000);
});
