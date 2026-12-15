/**
 * BÁO CÁO CHI TIẾT CHÍNH SÁCH MUA HÀNG (MH14) — khác bảng tổng MH04 (mỗi chính sách một dòng): ở đây mỗi chính sách được TRẢI
 * RA từng dòng ưu đãi cụ thể để thống kê và xuất Excel:
 *   - chiết khấu theo mã: mỗi mã hàng (ĐVT, SL tối thiểu) một dòng · bậc số lượng / thưởng doanh số / chỉ tiêu: mỗi bậc một dòng;
 *   - thưởng theo giai đoạn: mỗi giai đoạn một dòng · hạn mức / chỉ tiêu cung ứng: tổng + mỗi chi nhánh một dòng;
 *   - khuyến mại mua X tặng Y, chiết khấu đơn, CKTT, hạn thanh toán, tồn min–max, hợp đồng… : một dòng có điều kiện + mức hưởng.
 * Cột: NCC · loại · mã chính sách · mã hàng / tên / ĐVT · chi nhánh · điều kiện · mức hưởng · số + giá trị phiếu nhập mua hàng trong kỳ · hiệu lực · trạng thái ·
 * người tạo. Lọc từng cột, xuất Excel; bấm đúp một dòng mở chính sách đó (xem / sửa).
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { scopeBranches, POLICY_LABEL, termFromRule, termText, type ItemDiscount, type Policy, type PolicyKind, giftItemsOf } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { PartnerPicker } from '@/components/pickers';
import { ALL_KINDS, PolicyForm } from './PolicyForm';
// [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: điều kiện so bằng mã, chữ lấy ở bảng chữ
import { CAC_TRANG_THAI, TEN_TRANG_THAI, badgeTrangThai, trangThaiCs, type TrangThaiCs } from './trang-thai';
import { P, purchaseApi, today, useBrands, useMuaHang, useNames } from '../du-lieu';
import { api } from '@/lib/api';
import { dmy } from '../chung';
import '../mua-hang.css';
// [2026-12-15 02:10 AM Võ Hoàng] PHASE-047 S047-32 — bố cục chung như MH11: hàng thẻ Tổng hợp · Chi tiết (thay nút đoạn), thanh ThanhDanhSach (Kỳ | Làm mới · Xuất Excel · Bộ lọc NCC / loại / trạng thái · Cột), bảng gọn (đóng góp)
import { TheDanhSach, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';

const KIEU_XEM = [['tong', 'Tổng hợp'], ['chi', 'Chi tiết từng dòng']] as const;

type R = Record<string, any>;
/** Một dòng ưu đãi của chính sách. */
interface Detail { sku?: string; unit?: string; branch?: string; cond: string; benefit: string; value?: number; valueUnit?: string; note?: string }
interface Row extends Detail { key: string; stt: number; line: number; lines: number; p: Policy; state: TrangThaiCs }

const vn = (n: unknown) => Number(n ?? 0).toLocaleString('vi-VN');
const PERIOD: Record<string, string> = { month: 'tháng', quarter: 'quý', year: 'năm' };

/** Trải một chính sách thành các dòng ưu đãi (thêm loại chính sách: thêm một nhánh ở đây). */
export function detailsOf(p: Policy, tenNhan?: (code: string) => string): Detail[] {
  const r = p.rule as R;
  switch (p.kind as PolicyKind) {
    case 'item_discount': return ((r.items ?? []) as ItemDiscount[]).map((i) => ({
      sku: i.sku, unit: i.unit || 'mọi ĐVT', cond: i.minQty ? `mua từ ${vn(i.minQty)}` : 'mọi số lượng',
      benefit: `${i.pct ? `CK ${Number(i.pct).toLocaleString('vi-VN')}%` : `giảm ${vn(i.amount)}đ / ${i.unit || 'ĐVT'}`}${i.apply === 'exclusive' || r.apply === 'exclusive' ? `, áp riêng${i.priority != null ? ` (ưu tiên ${i.priority})` : ''}` : ''}`, value: i.pct ?? i.amount, valueUnit: i.pct ? '%' : 'đ / ĐVT', note: i.note,
    }));
    case 'qty_tier': return ((r.tiers ?? []) as R[]).filter((t) => t.pct).map((t) => ({ sku: p.scope.sku, cond: `mua từ ${vn(t.from)}`, benefit: `CK ${Number(t.pct).toLocaleString('vi-VN')}% cả dòng`, value: t.pct, valueUnit: '%' }));
    case 'trade_discount': { const min = Number(r.minOrder) ? `đơn / phiếu nhập có tổng từ ${vn(r.minOrder)}đ` : ''; return [p.scope.sku
      ? { sku: p.scope.sku, cond: min ? `${min}, có mã này` : 'mọi đơn / phiếu nhập có mã này', benefit: r.pct ? `CK ${Number(r.pct).toLocaleString('vi-VN')}% trên dòng mã` : `giảm ${vn(r.amount)}đ trên dòng mã`, value: r.pct ?? r.amount, valueUnit: r.pct ? '%' : 'đ' }
      : { cond: min || 'mọi đơn / phiếu nhập', benefit: r.pct ? `CK ${Number(r.pct).toLocaleString('vi-VN')}% trên tổng đơn` : `giảm ${vn(r.amount)}đ / đơn`, value: r.pct ?? r.amount, valueUnit: r.pct ? '%' : 'đ' }]; }
    case 'payment_discount': return [{ cond: 'trả đúng hạn', benefit: `CK thanh toán ${Number(r.pct).toLocaleString('vi-VN')}%`, value: r.pct, valueUnit: '%' }];
    case 'promo_gift': return giftItemsOf(p).map((i) => ({ sku: i.sku || p.scope.sku, unit: i.buyUnit || undefined, cond: `mua ${vn(i.buyQty)} ${i.buyUnit || 'ĐVT trên phiếu'}`, benefit: `tặng ${vn(i.getQty)} ${i.getUnit || i.buyUnit || ''}${i.giftSku && i.giftSku !== i.sku ? ` × ${i.giftSku}` : ''} — ${r.splitIntoCost ? 'chia vào giá vốn' : 'quà cho người tiêu dùng'}${i.repeat === false ? ', một lần' : ', cộng dồn'}${i.apply === 'exclusive' || r.apply === 'exclusive' ? ', áp riêng' : ''}`, value: i.getQty, valueUnit: 'SL tặng', note: i.note }));
    case 'period_rebate': return ((r.tiers ?? []) as R[]).map((t) => ({ cond: `doanh số ${PERIOD[r.period] ?? 'kỳ'} từ ${vn(t.from)}đ`, benefit: `thưởng ${Number(t.pct).toLocaleString('vi-VN')}%`, value: t.pct, valueUnit: '%' }));
    case 'target_rebate': return ((r.tiers ?? []) as R[]).map((t) => ({ cond: `chỉ tiêu ${PERIOD[r.period] ?? ''} ${vn(r.target)}đ, đạt từ ${Number(t.fromPct).toLocaleString('vi-VN')}%`, benefit: `thưởng ${Number(t.pct).toLocaleString('vi-VN')}%`, value: t.pct, valueUnit: '%' }));
    case 'stage_rebate': return ((r.stages ?? []) as R[]).map((s) => ({
      cond: `ngày ${s.from}–${s.to}, doanh số từ ${vn(s.min)}đ${r.mode === 'cumulative' ? ' (cộng dồn)' : ''}`, benefit: s.amount ? `thưởng ${vn(s.amount)}đ` : `thưởng ${Number(s.pct).toLocaleString('vi-VN')}%`, value: s.amount ?? s.pct, valueUnit: s.amount ? 'đ' : '%',
    }));
    case 'credit_limit': {
      const br = Object.entries((r.branches ?? {}) as Record<string, number>);
      return [{ cond: `toàn ${p.scope.brandCode ? `nhãn ${tenNhan?.(p.scope.brandCode) ?? p.scope.brandCode}` : 'NCC'}`, benefit: `hạn mức ${vn(r.limit)}đ, cảnh báo từ ${Number(r.warnPct ?? 90).toLocaleString('vi-VN')}%`, value: r.limit, valueUnit: 'đ' },
        ...br.map(([b, v]) => ({ branch: b, cond: 'phân bổ cho chi nhánh', benefit: `hạn mức ${vn(v)}đ`, value: v, valueUnit: 'đ' }))];
    }
    case 'supply_target': return Object.entries((r.branches ?? {}) as Record<string, number>).map(([b, v]) => ({ branch: b, cond: `chỉ tiêu cung ứng ${r.period ?? ''}`, benefit: `${vn(v)}đ`, value: v, valueUnit: 'đ' }));
    case 'payment_term': return [{ cond: 'hạn thanh toán', benefit: termText(termFromRule(r)), value: r.days || undefined, valueUnit: r.days ? 'ngày' : undefined }];
    case 'gift_budget': return [{ cond: `chương trình ${r.program ?? ''}`, benefit: `ngân sách quà ${vn(r.amount)}đ`, value: r.amount, valueUnit: 'đ' }];
    case 'lot_tracking': return [{ cond: 'khi nhập hàng', benefit: r.required === false ? 'không bắt buộc số lô' : 'bắt buộc số lô + hạn dùng' }];
    default: return [{ cond: '', benefit: JSON.stringify(r) }];
  }
}

export function ChiTietChinhSachPage() {
  const navigate = useNavigate();
  const { data, isLoading, refresh } = useMuaHang();
  const names = useNames();
  const [kind, setKind] = useState<PolicyKind | ''>('');
  const [partner, setPartner] = useState('');
  const [state, setState] = useState<TrangThaiCs | ''>('active');
  const [editing, setEditing] = useState<Policy | null>(null);
  /** Tổng hợp = mỗi chính sách một dòng (mặc định); chi tiết = trải từng dòng ưu đãi. */
  const [chiTiet, setChiTiet] = useState(false);
  const brands = useBrands(data?.policies ?? []);
  const tenNhan = useMemo(() => new Map(brands.map((b) => [b.code, b.name])), [brands]);
  const now = today();
  // [2026-11-26 08:00 PM Nguyễn Văn Thủy] MH14 — tổng hợp thực hiện từng chính sách trong kỳ: số / giá trị đơn đặt, doanh số luỹ kế, quyền lợi được hưởng, đã nhận, còn phải nhận (cùng nguồn MH32) (đóng góp)
  const [tu, setTu] = useState(`${now.slice(0, 4)}-01-01`);
  const [den, setDen] = useState(now);
  const bl = useBoLoc({ partner, kind, state }, (v) => { setPartner(v.partner); setKind(v.kind); setState(v.state); }, { partner: '', kind: '' as PolicyKind | '', state: 'active' as TrangThaiCs | '' });
  const nb = useNutBang();
  const exec = useQuery({ queryKey: ['mua-hang', 'policy-execution', 'mh14', tu, den], staleTime: 30_000,
    queryFn: () => api.get<{ policy: string; base: number; entitled: number; expected: number; received: number; remaining: number }[]>(`${P}/policy-execution`, { from: tu, to: den }) });
  const thucHien = useMemo(() => new Map((exec.data ?? []).map((x) => [x.policy, x])), [exec.data]);
  // [2026-12-15 11:50 AM Nguyễn Văn Thủy] MH14 — theo dõi phiếu nhập mua hàng (đã ghi sổ) thay đơn đặt hàng: phiếu nhập thuộc phạm vi chính sách trong kỳ — cùng NCC, cùng hợp đồng, trong hiệu lực, đúng nhãn / mã nếu chính sách ghi
  const phieuNhap = useMemo(() => {
    const m = new Map<string, { so: number; giaTri: number }>();
    for (const p of data?.policies ?? []) {
      const a = [tu, p.validFrom ?? ''].sort()[1]!, b = [den, p.validTo || '9999-12-31'].sort()[0]!;
      const ds = (data?.docs ?? []).filter((d) => d.kind === 'receipt' && d.status === 'approved' && d.docDate >= a && d.docDate <= b
        && (!p.scope.partnerCode || d.partnerCode === p.scope.partnerCode) && (d.contractCode ?? '') === (p.scope.contractCode ?? '')
        && (!p.scope.brandCode || d.brandCode === p.scope.brandCode || d.lines.some((l) => l.brandCode === p.scope.brandCode))
        && (!p.scope.sku || d.lines.some((l) => l.sku === p.scope.sku)));
      m.set(p.code, { so: ds.length, giaTri: Math.round(ds.reduce((t, d) => t + d.totals.beforeTax, 0)) });
    }
    return m;
  }, [data, tu, den]);
  const stateOf = (p: Policy) => trangThaiCs(p, now);
  const rows: Row[] = useMemo(() => {
    const out: Row[] = [];
    let stt = 0;
    const list = (data?.policies ?? []).filter((p) => (!kind || p.kind === kind) && (!partner || p.scope.partnerCode === partner) && (!state || stateOf(p) === state))
      .sort((a, b) => Number(!a.scope.partnerCode) - Number(!b.scope.partnerCode) || (a.scope.partnerCode ?? '').localeCompare(b.scope.partnerCode ?? '') || ALL_KINDS.indexOf(a.kind) - ALL_KINDS.indexOf(b.kind) || a.code.localeCompare(b.code));
    for (const p of list) {
      const ds = detailsOf(p, (c) => tenNhan.get(c) ?? c);
      const branch = scopeBranches(p.scope).join(', ') || undefined;
      if (!chiTiet) {
        // Một dòng / chính sách: điều kiện → được hưởng gộp gọn, đủ đọc trong một ô (rê chuột xem hết).
        const tom = (k: 'cond' | 'benefit') => [...new Set(ds.map((d) => d[k]).filter(Boolean))];
        const c = tom('cond'), b = tom('benefit');
        out.push({ cond: c.length > 2 ? `${c[0]} … ${c[c.length - 1]} (${c.length} bậc)` : c.join('; '), benefit: b.length > 2 ? `${b[0]} … ${b[b.length - 1]}` : b.join('; '),
          sku: p.scope.sku, branch, key: p.id, stt: ++stt, line: 1, lines: ds.length, p, state: stateOf(p) });
        continue;
      }
      ds.forEach((d, i) => out.push({ ...d, sku: d.sku ?? p.scope.sku, branch: d.branch ?? branch, key: `${p.id}-${i}`, stt: ++stt, line: i + 1, lines: ds.length, p, state: stateOf(p) }));
    }
    return out;
  }, [data, kind, partner, state, chiTiet, tenNhan]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tên hàng của các mã trong bảng (tra theo lô 500 mã).
  const skus = useMemo(() => [...new Set(rows.map((r) => r.sku).filter(Boolean) as string[])], [rows]);
  const prods = useQuery({ queryKey: ['mua-hang', 'ct-cs-names', skus.join(',')], enabled: skus.length > 0, staleTime: 60_000, queryFn: async () => {
    const m = new Map<string, string>();
    for (let i = 0; i < skus.length; i += 500) for (const p of await purchaseApi.lookupProducts(skus.slice(i, i + 500))) m.set(p.sku, p.name);
    return m;
  } });

  const columns: Column<Row>[] = [
    { key: 'stt', header: 'STT', type: 'number', width: 55 },
    { key: 'partnerCode', header: 'Mã nhà cung cấp', type: 'code', width: 100, value: (r) => r.p.scope.partnerCode ?? '', render: (r) => r.p.scope.partnerCode ? <Link to={`/danh-muc/nha-cung-cap?ma=${encodeURIComponent(r.p.scope.partnerCode)}`}>{r.p.scope.partnerCode}</Link> : <span className="muted">Mọi NCC</span> },
    { key: 'partnerName', header: 'Tên nhà cung cấp', width: 170, value: (r) => (r.p.scope.partnerCode ? names.partnerName(r.p.scope.partnerCode) : ''), render: (r) => (r.p.scope.partnerCode ? <span title={names.partnerName(r.p.scope.partnerCode)}>{names.partnerName(r.p.scope.partnerCode)}</span> : null) },
    // [2026-12-02 11:00 PM Nguyễn Văn Thủy] HD — KHAI MỘT CHỖ: chính sách đi theo hợp đồng — báo cáo có cột hợp đồng (lọc / nhóm theo hợp đồng), bấm mở hợp đồng (đóng góp)
    { key: 'contractCode', header: 'Hợp đồng', type: 'code', width: 140, value: (r) => r.p.scope.contractCode ?? '', render: (r) => (r.p.scope.contractCode
      ? <Link to={`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(r.p.scope.contractCode)}&the=gia`} onClick={(e) => e.stopPropagation()}>{r.p.scope.contractCode}</Link>
      : <span className="mh-warn" title="Chính sách cũ khai ngoài hợp đồng — nên đưa vào hợp đồng">ngoài hợp đồng</span>) },
    { key: 'code', header: 'Mã chính sách', type: 'code', width: 150, value: (r) => r.p.code },
    { key: 'kind', header: 'Loại chính sách', width: 170, value: (r) => POLICY_LABEL[r.p.kind] },
    { key: 'brand', header: 'Nhãn hàng', width: 130, title: 'Nhãn hàng chính sách áp (trống = mọi nhãn của NCC)', value: (r) => (r.p.scope.brandCode ? tenNhan.get(r.p.scope.brandCode) ?? r.p.scope.brandCode : '') },
    { key: 'partnerTax', hidden: true, header: 'MST NCC', type: 'code', width: 110, value: (r) => (r.p.scope.partnerCode ? names.partner(r.p.scope.partnerCode)?.taxCode ?? '' : '') },
    { key: 'partnerPhone', hidden: true, header: 'SĐT NCC', type: 'code', width: 110, value: (r) => (r.p.scope.partnerCode ? names.partner(r.p.scope.partnerCode)?.phone ?? '' : '') },
    { key: 'partnerAddress', hidden: true, header: 'Địa chỉ NCC', width: 220, value: (r) => (r.p.scope.partnerCode ? names.partner(r.p.scope.partnerCode)?.address ?? '' : ''), render: (r) => <span title={r.p.scope.partnerCode ? names.partner(r.p.scope.partnerCode)?.address ?? '' : ''}>{r.p.scope.partnerCode ? names.partner(r.p.scope.partnerCode)?.address : ''}</span> },
    { key: 'cond', header: 'Điều kiện', width: 220 },
    { key: 'benefit', header: 'Được hưởng', width: 240 },
    { key: 'value', hidden: !chiTiet, header: 'Mức', type: 'number', width: 90, value: (r) => r.value ?? '' },
    { key: 'valueUnit', hidden: !chiTiet, header: 'Đơn vị mức', width: 70, value: (r) => r.valueUnit ?? '' },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 100, value: (r) => r.sku ?? '' },
    { key: 'skuName', hidden: !chiTiet, header: 'Tên hàng', width: 180, value: (r) => (r.sku ? prods.data?.get(r.sku) ?? '' : '') },
    { key: 'unit', hidden: !chiTiet, header: 'ĐVT', width: 70, value: (r) => r.unit ?? '' },
    { key: 'branch', header: 'Chi nhánh', width: 110, value: (r) => (r.branch ? names.branchName(r.branch) : '') },
    { key: 'note', hidden: true, header: 'Ghi chú', width: 160, value: (r) => r.note ?? '' },
    // Số tổng hợp của cả chính sách: chỉ ghi ở dòng đầu của chính sách (cộng cột không bị trùng).
    { key: 'soPhieu', header: 'Số phiếu nhập', type: 'money', width: 90, sum: true, title: 'Phiếu nhập mua hàng đã ghi sổ trong kỳ, thuộc phạm vi chính sách (NCC, hợp đồng, nhãn / mã, hiệu lực)', value: (r) => (r.line === 1 ? phieuNhap.get(r.p.code)?.so ?? 0 : '') },
    { key: 'giaTriPhieu', header: 'Giá trị phiếu nhập', type: 'money', width: 120, sum: true, title: 'Tiền hàng chưa thuế của các phiếu nhập trên', value: (r) => (r.line === 1 ? phieuNhap.get(r.p.code)?.giaTri ?? 0 : '') },
    { key: 'doanhSo', header: 'Doanh số luỹ kế', type: 'money', width: 130, sum: true, title: 'Tiền hàng chưa thuế đủ điều kiện tính ưu đãi / thưởng trong kỳ (phiếu nhập đã duyệt) — cùng số MH32', value: (r) => (r.line === 1 ? thucHien.get(r.p.code)?.base ?? '' : '') },
    { key: 'duocHuong', header: 'Quyền lợi được hưởng', type: 'money', width: 130, sum: true, title: 'Chiết khấu / thưởng / quà được hưởng trong kỳ (đã chốt + tạm tính kỳ chưa lập phiếu thưởng)', value: (r) => (r.line === 1 ? thucHien.get(r.p.code)?.entitled ?? '' : '') },
    { key: 'daNhan', header: 'Đã nhận', type: 'money', width: 120, sum: true, title: 'Đã trừ trên hoá đơn / đã hạch toán phiếu thưởng', value: (r) => (r.line === 1 ? thucHien.get(r.p.code)?.received ?? '' : '') },
    { key: 'conNhan', header: 'Còn phải nhận', type: 'money', width: 120, sum: true, title: 'Được hưởng − đã nhận (gồm phần tạm tính chưa lập phiếu thưởng)', value: (r) => { const x = thucHien.get(r.p.code); return r.line === 1 && x ? Math.max(0, Math.round(x.entitled - x.received)) : ''; } },
    { key: 'validFrom', header: 'Hiệu lực từ', width: 90, value: (r) => dmy(r.p.validFrom) },
    { key: 'validTo', header: 'Đến', width: 90, value: (r) => dmy(r.p.validTo) },
    { key: 'state', header: 'Trạng thái', width: 110, render: (r) => <span className={`badge ${badgeTrangThai(r.state)}`}>{TEN_TRANG_THAI[r.state]}</span>, value: (r) => TEN_TRANG_THAI[r.state] },
    { key: 'createdBy', hidden: true, header: 'Người tạo', width: 110, value: (r) => r.p.createdBy ?? '' },
    { key: 'createdAt', hidden: true, header: 'Ngày giờ tạo', width: 140, value: (r) => (r.p.createdAt ? new Date(r.p.createdAt).toLocaleString('vi-VN', { hour12: false }) : '') },
  ];
  const policies = new Set(rows.map((r) => r.p.id)).size;
  // [2026-12-15 11:03 AM Võ Hoàng] PHASE-047 — S047-40: §3g — dòng đếm / nhắc từ `trai` xuống chú thích bảng; Xem (mở chính sách) trên thanh "Đã chọn N" như MH04 (đóng góp)
  const { t } = useT();
  const ch = useChonDong(rows, (r) => r.key);
  const mot = ch.so === 1 ? ch.daChon[0] : undefined;
  const moDong = (r: Row) => (r.p.scope.contractCode ? navigate(`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(r.p.scope.contractCode)}&the=gia`) : setEditing(r.p));

  return (
    <>
      <PageHeader title="Báo cáo chi tiết chính sách mua hàng" code="MH14" helpKey="mua-hang-chi-tiet-chinh-sach"
        subtitle="Mỗi chính sách: điều kiện, quyền lợi và số thực hiện trong kỳ theo phiếu nhập mua hàng (số phiếu, giá trị, doanh số, được hưởng, đã nhận, còn phải nhận)" />
      <div className="card">
        <TheDanhSach ds={KIEU_XEM} chon={chiTiet ? 'chi' : 'tong'} onChon={(k) => setChiTiet(k === 'chi')} />
        <ThanhDanhSach huongDan="mua-hang-chi-tiet-chinh-sach" lamMoi={() => void refresh()} bang={nb} inDs={false}
          ky={{ from: tu, to: den, onChange: (a, b) => { if (a) setTu(a); if (b) setDen(b); } }}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? undefined : t('ketoan:hint.select_row')} onClick={() => mot && moDong(mot)}>{t('ketoan:action.view')}</button> }}
          boLoc={bl.boLoc(<>
            <PartnerPicker kind="supplier" value={bl.nhap.partner} onChange={(v) => bl.dat('partner', v)} placeholder="Lọc theo nhà cung cấp" />
            <select className="select input" style={{ width: 230 }} value={bl.nhap.kind} onChange={(e) => bl.dat('kind', e.target.value as PolicyKind | '')}><option value="">Mọi loại chính sách</option>{ALL_KINDS.map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}</select>
            <select className="select input" style={{ width: 170 }} value={bl.nhap.state} onChange={(e) => bl.dat('state', e.target.value as TrangThaiCs | '')}><option value="">Mọi trạng thái</option>{CAC_TRANG_THAI.map((s) => <option key={s} value={s}>{TEN_TRANG_THAI[s]}</option>)}</select>
          </>)} />
        {isLoading || !data ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="mh-chi-tiet-chinh-sach-v4" exportName="bao-cao-chi-tiet-chinh-sach-mua-hang" exportTitle="BÁO CÁO CHI TIẾT CHÍNH SÁCH MUA HÀNG"
            note={<span className="muted" style={{ fontSize: 12 }}>{policies} chính sách{chiTiet ? ` · ${rows.length.toLocaleString('vi-VN')} dòng ưu đãi` : ''} · nhấp đúp vào dòng để mở chính sách · khai báo / sửa trong <Link to="/mua-hang/hop-dong">hợp đồng</Link> (thẻ Giá và chính sách)</span>}
            rows={rows} rowKey={(r) => r.key} columns={[ch.cot, ...columns]} onRowDoubleClick={moDong} groupable
            rowClassName={(r) => (r.state === 'active' ? '' : 'muted')} footerLabel="Cộng" emptyText="Chưa có chính sách khớp bộ lọc" />
        )}
      </div>
      {editing && <PolicyForm value={editing} all={data?.policies ?? []} onClose={() => setEditing(null)} onSaved={(_code, stay) => { if (!stay) setEditing(null); void refresh(); }} />}
    </>
  );
}
