// [2026-12-24 10:15 PM Nguyễn Văn Thủy] HOP-NHAT — ô tích Loại trừ nội bộ thành lựa chọn hiện rõ đầu báo cáo Tính cả nội bộ | Loại trừ nội bộ, kèm nhãn nguồn số (đóng góp)
// [2026-12-24 06:15 PM Nguyễn Văn Thủy] LOAI-TRU — ô Loại trừ nội bộ (mặc định bật khi xem từ 2 chi nhánh): số = Tổng hợp, thêm cột Loại trừ, tóm tắt Đang chuyển / Chưa khớp (đóng góp)
// [2026-11-11 Nguyễn Văn Thủy] Tổng hợp công nợ theo mẫu quản trị: cột TK công nợ, ba dải số dư; phải thu khách hàng / phải trả nhà cung cấp (đóng góp)
/**
 * TỔNG HỢP CÔNG NỢ theo đối tượng — một màn cho nhiều cửa vào (preset):
 *   ACC38  Tổng hợp công nợ theo đối tượng (chọn tài khoản hoặc tất cả TK công nợ)
 *   ACC38A Tổng hợp công nợ phải thu khách hàng (131) · ACC38B Tổng hợp công nợ phải trả nhà cung cấp (331) · ACC61 nội bộ (1368)
 * Tham số: kỳ, tài khoản, nhóm, đối tượng, hiển thị cả đối tượng chỉ có phát sinh; nhiều chi nhánh (lớp gắn thêm): chọn chi nhánh,
 *   tách theo chi nhánh.
 * Cột: Mã · Tên · TK công nợ · Số dư đầu kỳ (Nợ, Có) · Phát sinh (Nợ, Có) · Số dư cuối kỳ (Nợ, Có).
 * Bấm một dòng để mở chi tiết công nợ của đối tượng đó.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { defaultTo, kyText, money as tien, periodFrom } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange, useBranches } from '@/components/filters';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { CheDoNoiBo, type NguonLoaiTru } from '../loai-tru/CheDoNoiBo';
import { useNutBang } from '@/components/khung';
import { AccountPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { PrintButton } from '@/components/print';
import { PARTNER_BALANCE_TEMPLATES, type PartnerBalanceRow } from './mauIn/congNoTongHop';
import { MaThut, gopNhom, usePartnerFamilies, type GopRow } from '../../../features/catalog/nhomChaCon';
import { useT } from '@bizcity/web-shell/i18n';

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Số dư bù trừ một bên (Nợ hoặc Có) — dùng khi cộng cả nhóm mẹ – chi nhánh. */
const net = (d: number, c: number) => (d - c >= 0 ? [r2(d - c), 0] : [0, r2(c - d)]) as [number, number];

type So = Pick<PartnerBalanceRow, 'openingDebit' | 'openingCredit' | 'debit' | 'credit' | 'closingDebit' | 'closingCredit'>;
interface Row extends PartnerBalanceRow { taxCode: string; groupCode?: string; groupName?: string; loaiTru?: So; tongHop?: So }
interface Data { rows: Row[]; loaiTruNoiBo?: { applied: boolean; matched: number; unmatched: number; inTransit: number; pairs: number }; nguonLoaiTru?: NguonLoaiTru }

export interface PartnerBalancesPreset { account: string; title: string; code: string; subtitle: string; /** Gọi đối tượng: khách hàng, nhà cung cấp… */ who?: string; /** Màn chi tiết khi bấm dòng. */ detailPath?: string }
const GENERIC: PartnerBalancesPreset = { account: '131', title: 'Tổng hợp công nợ theo đối tượng', code: 'ACC38', subtitle: 'Số dư đầu kỳ, phát sinh, số dư cuối kỳ của từng đối tượng theo tài khoản công nợ' };

export function PartnerBalancesPage({ preset }: { preset?: PartnerBalancesPreset }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const nb = useNutBang(); // [2026-12-19 12:47 AM Võ Hoàng] PHASE-047 — rà soát MH11 nhóm A (đóng góp)
  const p = preset ?? GENERIC;
  const who = p.who ?? 'đối tượng';
  const navigate = useNavigate();
  const multi = (useBranches().data?.length ?? 0) > 1;
  const [f, setF] = useState({ account: p.account, from: periodFrom(), to: defaultTo(), branchCodes: '', byBranch: false, groupCode: '', partnerCode: '', withMovement: true, loaiTru: true });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const groups = useQuery({ queryKey: ['partner-groups'], queryFn: () => api.get<{ code: string; name: string }[]>('/api/v1/partner-groups'), staleTime: 60_000 }).data ?? [];
  // Loại trừ nội bộ chỉ có nghĩa khi phạm vi từ 2 chi nhánh (trống = mọi chi nhánh).
  const coLoaiTru = multi && f.branchCodes.split(',').filter(Boolean).length !== 1;
  const lt = coLoaiTru && f.loaiTru;
  const query = { account: f.account, from: f.from, to: f.to, branchCodes: f.branchCodes, byBranch: f.byBranch, hideZero: false, ...(lt ? { loaiTruNoiBo: true } : {}) };
  const q = useQuery({ queryKey: ['partner-balances', query], queryFn: () => api.get<Data>('/api/v1/reports/partner-balances', query), enabled: Boolean(f.account) });
  const all = f.account === '*';
  // Lọc nhóm, đối tượng; bỏ đối tượng chỉ có phát sinh (đầu kỳ, cuối kỳ đều 0) nếu không tích.
  const tt = lt ? q.data?.loaiTruNoiBo : undefined;
  /** Bật loại trừ: số trên bảng là Tổng hợp (đã loại trừ). */
  const rows = (q.data?.rows ?? []).map((r) => (lt && r.tongHop ? { ...r, ...r.tongHop } : r)).filter((r) => (!f.groupCode || r.groupCode === f.groupCode) && (!f.partnerCode || r.partnerCode === f.partnerCode)
    && (f.withMovement || r.openingDebit || r.openingCredit || r.closingDebit || r.closingCredit));
  // [2026-11-13 Nguyễn Văn Thủy] gộp theo đơn vị mẹ: mỗi nhóm mẹ – chi nhánh một dòng (số dư bù trừ cả nhóm), bấm +n đơn vị để bung (đóng góp)
  const fam = usePartnerFamilies();
  const [gop, setGop] = useState(false);
  const sumK = (list: Row[], k: keyof PartnerBalanceRow) => list.reduce((s, x) => s + Number(x[k] ?? 0), 0);
  const shown = gopNhom(rows, gop, fam, {
    partnerOf: (r) => r.partnerCode, keyOf: (r) => `${r.accountCode}|${r.branchCode ?? ''}`, nameKey: 'partnerName',
    merge: (list) => {
      const [od, oc] = net(sumK(list, 'openingDebit'), sumK(list, 'openingCredit'));
      const [cd, cc] = net(sumK(list, 'closingDebit'), sumK(list, 'closingCredit'));
      return { ...list[0]!, partnerCode: '', taxCode: '', groupCode: undefined, groupName: undefined, openingDebit: od, openingCredit: oc, debit: r2(sumK(list, 'debit')), credit: r2(sumK(list, 'credit')), closingDebit: cd, closingCredit: cc };
    },
  });
  const openDetail = (r: GopRow<Row>) => {
    if (r._kind) return;
    const s = new URLSearchParams({ account: r.accountCode, from: f.from, to: f.to, partnerCode: r.partnerCode, ...(f.branchCodes ? { branchCodes: f.branchCodes } : {}), ...(r._head ? { gop: '1' } : {}) });
    navigate(`${p.detailPath ?? '/bao-cao/so-chi-tiet-cong-no'}?${s.toString()}`);
  };
  const money = (key: keyof PartnerBalanceRow, band: string, header: string): Column<Row> => ({ key, header, band, type: 'money', sum: true, width: 130 });

  return (
    <>
      <PageHeader title={p.title} code={p.code} subtitle={p.subtitle} helpKey="tong-hop-cong-no" />
      <FilterLayout bang={nb} boThamSo={{ value: f, onApply: setF }}
        print={<PrintButton screen={p.code} templates={PARTNER_BALANCE_TEMPLATES} disabled={!rows.length} title={!rows.length ? t("bang:khoa.no_rows") : undefined}
          getDocs={() => [{ title: p.title, who, from: f.from, to: f.to, branchCodes: f.branchCodes, account: f.account, byBranch: f.byBranch, rows }]} />}
        filters={
          <>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
            <div className="field"><label>Tài khoản</label>
              <AccountPicker className="input w-md" value={all ? '' : f.account} disabled={all} title={all ? t("bang:khoa.all_accounts") : undefined} onChange={(account) => set({ account })} placeholder={all ? 'Tất cả' : p.account} />
            </div>
            {!preset && <label className="checkbox"><input type="checkbox" checked={all} onChange={(e) => set({ account: e.target.checked ? '*' : p.account })} /> Tất cả TK công nợ</label>}
            <div className="field"><label>Nhóm {who}</label><ListPicker items={groups} value={f.groupCode} onChange={(groupCode) => set({ groupCode })} placeholder="Tất cả" /></div>
            <div className="field"><label>{who[0]!.toUpperCase() + who.slice(1)}</label><PartnerPicker value={f.partnerCode} onChange={(partnerCode) => set({ partnerCode })} placeholder="Tất cả" /></div>
            <label className="checkbox"><input type="checkbox" checked={f.withMovement} onChange={(e) => set({ withMovement: e.target.checked })} /> Hiển thị cả {who} chỉ có phát sinh trong kỳ</label>
            {multi && <BranchSelect value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes })} />}
            {multi && <label className="checkbox"><input type="checkbox" checked={f.byBranch} onChange={(e) => set({ byBranch: e.target.checked })} /> Tách theo chi nhánh</label>}
            {fam.count > 0 && <label className="checkbox" title={`${who[0]!.toUpperCase() + who.slice(1)} có đơn vị mẹ – chi nhánh: chi nhánh xếp ngay dưới đơn vị mẹ, cuối nhóm có dòng Cộng nhóm (số dư bù trừ Nợ / Có của cả nhóm)`}><input type="checkbox" checked={gop} onChange={(e) => setGop(e.target.checked)} /> Xem theo nhóm mẹ – chi nhánh ({fam.count} nhóm)</label>}
          </>
        }
      >
        <div className="card">
          <div className="rp-tieu-de"><h2>{p.title.toUpperCase()}</h2><i>Tài khoản: {all ? 'Tất cả' : f.account}; {kyText(f.from, f.to)}</i></div>
          {coLoaiTru && <CheDoNoiBo value={f.loaiTru ? 'loai_tru' : 'tinh_ca'} onChange={(v) => set({ loaiTru: v === 'loai_tru' })} nguon={q.data?.nguonLoaiTru} />}
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {tt?.applied && (
            <div className="muted" style={{ margin: '4px 0 8px' }}>
              Số đã loại trừ nội bộ (Tổng hợp = Cộng − Loại trừ). Đã loại {tien(tt.matched)}
              {tt.inTransit ? <> · <span className="text-warn">Đang chuyển {tien(tt.inTransit)}</span></> : null}
              {tt.unmatched ? <> · <span className="text-bad">Chưa khớp {tien(tt.unmatched)}</span> — xem Bảng loại trừ nội bộ</> : null}
            </div>
          )}
          {q.isLoading ? <Loading /> : !rows.length ? <Empty text="Không có công nợ trong kỳ này" /> : (
            <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot}
              storageKey={`${p.code.toLowerCase()}-v3`}
              rows={shown}
              rowKey={(r) => `${r._kind ? `cong:${r.partnerName}:` : ''}${r.accountCode}-${r.partnerCode}-${r.branchCode}`}
              rowKind={(r) => r._kind ?? 'data'}
              rowClassName={(r) => (r._kind ? 'mh-cong-nhom' : r._head ? 'mh-me' : '')}
              onRowClick={(r) => r.partnerCode && openDetail(r)}
              footerLabel="Tổng cộng"
              exportName={p.title} exportTitle={`${p.title} — ${kyText(f.from, f.to)}`}
              columns={[
                { key: 'partnerCode', header: `Mã ${who}`, type: 'code', width: 150, render: (r) => <MaThut depth={r._depth}>{r.partnerCode}</MaThut> },
                { key: 'partnerName', header: `Tên ${who}`, width: 300 },
                { key: 'accountCode', header: 'TK công nợ', type: 'code', width: 90 },
                money('openingDebit', 'Số dư đầu kỳ', 'Nợ'), money('openingCredit', 'Số dư đầu kỳ', 'Có'),
                money('debit', 'Phát sinh', 'Nợ'), money('credit', 'Phát sinh', 'Có'),
                money('closingDebit', 'Số dư cuối kỳ', 'Nợ'), money('closingCredit', 'Số dư cuối kỳ', 'Có'),
                { key: 'ltClosing', header: 'Loại trừ cuối kỳ', type: 'money', sum: true, width: 130, hidden: !tt?.applied, value: (r) => (r.loaiTru ? r2(r.loaiTru.closingDebit - r.loaiTru.closingCredit) : 0), title: 'Số dư nội bộ đã loại (Nợ − Có)' },
                { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90, hidden: !f.byBranch },
                { key: 'taxCode', header: 'Mã số thuế', type: 'code', hidden: true },
                { key: 'groupName', header: `Nhóm ${who}`, hidden: true, value: (r) => (r.groupCode ? `${r.groupCode} — ${r.groupName ?? ''}` : '') },
              ]}
            />
          )}
        </div>
      </FilterLayout>
    </>
  );
}
