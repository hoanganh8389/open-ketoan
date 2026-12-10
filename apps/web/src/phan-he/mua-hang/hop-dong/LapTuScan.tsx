// [2026-12-02 03:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 GĐ2: LẬP TỪ BẢN SCAN — bảng giá theo hợp đồng (mã đã khớp theo mã / mã vạch / tên), chính sách NHÁP
// (Ngừng áp dụng — kiểm tra rồi mới bật), lịch kỳ thanh toán (từ lịch ghi sẵn hoặc giá theo giai đoạn × chu kỳ). Mỗi bảng xem lại, sửa được trước khi Ghi;
// ghi qua đúng API sẵn có (supplier-products, policies, schedules) để mọi quy tắc kiểm vẫn áp (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ListChecks, Tags } from 'lucide-react';
import { POLICY_LABEL, TAX_RATE, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { ErrorBox, Loading, Modal, NumInput } from '@/components/ui';
import { GoiY } from '@/components/GoiY';
import { ItemPicker } from '@/components/pickers';
import { api, errorText } from '@/lib/api';
import { a, aiApi, d, n, o, s, type J } from '@/lib/ai';
import { purchaseApi, vnd, type ContractRow } from '../du-lieu';
import { newPolicy } from '../chinh-sach/PolicyForm';
import { CODE_PREFIX, ruleText } from '../chinh-sach/quyTac';
import { NgayInput } from '@/components/NgayInput';

export interface NguonScan { id: string; ketQua: J; nhan: string }

export function LapTuScan({ c, nguon, coKy }: { c: ContractRow; nguon: NguonScan; /** Loại hợp đồng có kỳ thanh toán. */ coKy: boolean }) {
  const kq = nguon.ketQua;
  const [mo, setMo] = useState<'' | 'gia' | 'cs' | 'ky'>('');
  const bg = a(kq.bang_gia).length;
  const cs = a(kq.chinh_sach).filter((x) => (POLICY_LABEL as Record<string, string>)[s(x.loai_de_xuat)]).length;
  const coLich = a(o(kq.thanh_toan).lich).length > 0 || a(kq.gia_theo_giai_doan).length > 0;
  const khoa = c.status === 'liquidated' || c.status === 'cancelled';
  if (!bg && !cs && !(coKy && coLich)) return null;
  return (
    <div className="lap-scan">
      <span className="muted">Lập từ {nguon.nhan}:</span>
      {bg > 0 && <button type="button" className="btn btn-sm" disabled={khoa || !c.partnerCode} title={!c.partnerCode ? 'Hợp đồng chưa có đối tác' : khoa ? 'Hợp đồng đã huỷ / thanh lý' : 'Xem các dòng giá đọc được, khớp mã hàng rồi ghi vào bảng giá của hợp đồng'} onClick={() => setMo('gia')}><Tags size={13} /> Lập bảng giá ({bg} dòng)</button>}
      {cs > 0 && <button type="button" className="btn btn-sm" disabled={khoa || !c.partnerCode} title={!c.partnerCode ? 'Hợp đồng chưa có đối tác' : khoa ? 'Hợp đồng đã huỷ / thanh lý' : 'Tạo chính sách ở trạng thái Ngừng áp dụng (nháp) — kiểm tra rồi bật'} onClick={() => setMo('cs')}><ListChecks size={13} /> Lập chính sách nháp ({cs})</button>}
      {coKy && coLich && <button type="button" className="btn btn-sm" disabled={khoa} title={khoa ? 'Hợp đồng đã huỷ / thanh lý' : 'Dựng lịch kỳ thanh toán từ lịch ghi trong văn bản hoặc giá theo giai đoạn'} onClick={() => setMo('ky')}><CalendarClock size={13} /> Lập lịch kỳ thanh toán</button>}
      {mo === 'gia' && <LapBangGia c={c} nguon={nguon} onClose={() => setMo('')} />}
      {mo === 'cs' && <LapChinhSach c={c} nguon={nguon} onClose={() => setMo('')} />}
      {mo === 'ky' && <LapKy c={c} nguon={nguon} onClose={() => setMo('')} />}
    </div>
  );
}

// ---------------- Bảng giá
interface DongGia { chon: boolean; stt: string; ten: string; maNcc: string; maVach: string; dvtDoc: string; sku: string; unit: string; gia: number | null; tuNgay: string; ghiChu: string; theo: string }
function LapBangGia({ c, nguon, onClose }: { c: ContractRow; nguon: NguonScan; onClose: () => void }) {
  const qc = useQueryClient();
  const kq = nguon.ketQua;
  const goiY = useQuery({ queryKey: ['ai', 'chi-tiet', nguon.id], queryFn: () => aiApi.chiTiet(nguon.id) });
  const tuNgayMd = d(o(kq.hieu_luc).tu) ?? d(o(kq.van_ban).ngay_ky) ?? c.startDate ?? '';
  const [dong, setDong] = useState<DongGia[] | null>(null);
  const [bao, setBao] = useState('');
  if (goiY.data && !dong) {
    const mh = goiY.data.goiY?.maHang ?? {};
    setDong(a(kq.bang_gia).map((r, i) => {
      const k = String(s(r.stt) || i + 1);
      const m = mh[k];
      return { chon: Boolean(m), stt: k, ten: s(r.ten), maNcc: s(r.ma), maVach: s(r.ma_vach), dvtDoc: s(r.dvt), sku: m?.sku ?? '', unit: '', gia: n(r.gia_chua_thue), tuNgay: tuNgayMd, ghiChu: [s(r.khuyen_mai), s(r.ghi_chu)].filter(Boolean).join('; '), theo: m ? { ma: 'mã', ma_vach: 'mã vạch', ten: 'tên' }[m.theo] : '' };
    }));
  }
  const skus = useMemo(() => [...new Set((dong ?? []).map((x) => x.sku).filter(Boolean))], [dong]);
  const dvt = useQuery({ queryKey: ['mua-hang', 'units', skus.join(',')], enabled: skus.length > 0, queryFn: () => purchaseApi.units(skus) });
  const sp = useQuery({ queryKey: ['mua-hang', 'lookup', skus.join(',')], enabled: skus.length > 0, queryFn: () => purchaseApi.lookupProducts(skus) });
  const thue = (sku: string) => (TAX_RATE[sp.data?.find((p) => p.sku === sku)?.taxInCode ?? ''] ?? 0);
  // Giá chưa thuế: dòng chỉ có giá gồm thuế → quy theo thuế suất đọc được, không có thì theo thuế đầu vào của mặt hàng.
  const giaChuaThue = (r: DongGia, i: number) => {
    if (r.gia !== null) return r.gia;
    const g = n(a(kq.bang_gia)[i]?.gia_gom_thue);
    if (g === null) return null;
    const t = n(a(kq.bang_gia)[i]?.thue_suat) ?? (r.sku ? thue(r.sku) : 0);
    return Math.round((g / (1 + t / 100)) * 100) / 100;
  };
  const dvtCua = (r: DongGia) => { const us = dvt.data?.[r.sku] ?? []; return r.unit || us.find((u) => u.unit.toLowerCase() === r.dvtDoc.toLowerCase())?.unit || us.find((u) => u.isPurchaseDefault)?.unit || us.find((u) => u.isDefault)?.unit || us[0]?.unit || ''; };
  const set = (i: number, p: Partial<DongGia>) => setDong((x) => x!.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const chon = (dong ?? []).map((r, i) => ({ r, i })).filter(({ r }) => r.chon && r.sku);
  const ngoaiHd = c.skus.length ? chon.filter(({ r }) => !c.skus.includes(r.sku)).length : 0;
  const ghi = useMutation({
    mutationFn: async () => {
      const rows = chon.map(({ r, i }) => ({ partnerCode: c.partnerCode, contractCode: c.code, branchCode: '', sku: r.sku, unit: dvtCua(r), price: giaChuaThue(r, i), priceIncludesVat: false, warnPct: 2,
        nccSku: r.maNcc && r.maNcc !== r.sku ? r.maNcc : r.maVach, nccName: r.ten, validFrom: r.tuNgay || undefined, note: r.ghiChu.slice(0, 500), isActive: true }));
      const kqGhi = await purchaseApi.saveSupplierProducts(rows);
      // nuot-loi: dòng ghi nhận ở lịch sử nhận diện — bảng giá đã ghi xong, không chặn người dùng vì dòng này
      await aiApi.apDung(nguon.id, c.code, [`bang-gia:${rows.length}`]).catch(() => undefined);
      return kqGhi;
    },
    onSuccess: (r) => { setBao(`Đã ghi bảng giá: thêm ${r.added}, cập nhật ${r.updated} dòng.`); void qc.invalidateQueries({ queryKey: ['mua-hang'] }); },
  });
  return (
    <Modal wide title={`Lập bảng giá từ bản scan — hợp đồng ${c.code}`} onClose={onClose} footer={<>
      {!bao && <button type="button" className="btn btn-primary" disabled={!chon.length || ghi.isPending || chon.some(({ r }) => !dvtCua(r))} title={!chon.length ? 'Tích ít nhất một dòng đã có mã hàng' : chon.some(({ r }) => !dvtCua(r)) ? 'Có dòng chưa có ĐVT — mặt hàng chưa khai ĐVT' : `Ghi ${chon.length} dòng vào bảng giá hợp đồng`} onClick={() => ghi.mutate()}>Ghi {chon.length} dòng</button>}
      <button type="button" className="btn" onClick={onClose}>Đóng</button></>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        <GoiY style={{ marginBottom: 8 }}>Dòng đã khớp mã được tích sẵn. Dòng chưa khớp: chọn mã hàng trong danh mục rồi tích. Giá lưu <b>chưa thuế</b> (dòng chỉ có giá gồm thuế thì tự quy đổi).</GoiY>
        {ngoaiHd > 0 && <div className="nd-cb" style={{ marginBottom: 8 }}>{ngoaiHd} mã chưa thuộc danh sách hàng hoá của hợp đồng — hợp đồng đã duyệt thì thêm hàng hoá qua phụ lục.</div>}
        {!dong ? (goiY.error ? <ErrorBox error={errorText(goiY.error)} /> : <Loading />) : (
          <div className="hd-cuon-ngang"><table className="mh-mini hd-bang-rong">
            <thead><tr><th /><th>STT</th><th>Tên trên văn bản</th><th>Mã NCC / mã vạch</th><th style={{ minWidth: 260 }}>Mã hàng</th><th>ĐVT</th><th className="num">Giá chưa thuế</th><th>Hiệu lực từ</th><th>Ghi chú</th></tr></thead>
            <tbody>{dong.map((r, i) => (
              <tr key={i} className={r.chon ? '' : 'muted'}>
                <td><input type="checkbox" checked={r.chon} disabled={!r.sku} title={r.sku ? undefined : 'Chọn mã hàng trước'} onChange={(e) => set(i, { chon: e.target.checked })} /></td>
                <td>{r.stt}</td><td style={{ whiteSpace: 'normal', minWidth: 220 }}>{r.ten}</td><td className="mono">{[r.maNcc, r.maVach].filter(Boolean).join(' · ')}</td>
                <td><ItemPicker value={r.sku} onChange={(v) => set(i, { sku: v, chon: Boolean(v), unit: '', theo: v ? 'chọn tay' : '' })} placeholder="Chọn mã hàng" />{r.theo && <div className="muted" style={{ fontSize: 11 }}>khớp theo {r.theo}</div>}</td>
                <td>{r.sku ? <select className="select input" value={dvtCua(r)} onChange={(e) => set(i, { unit: e.target.value })}>{(dvt.data?.[r.sku] ?? []).map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` ×${u.ratio}` : ''}</option>)}</select> : <span className="muted">{r.dvtDoc}</span>}</td>
                <td><NumInput value={giaChuaThue(r, i)} onChange={(v) => set(i, { gia: v })} /></td>
                <td><NgayInput className="input" value={r.tuNgay} onChange={(e) => set(i, { tuNgay: e.target.value })} /></td>
                <td><input className="input" value={r.ghiChu} onChange={(e) => set(i, { ghiChu: e.target.value })} /></td>
              </tr>))}</tbody>
          </table></div>)}
        <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
        {bao && <div className="alert alert-ok" style={{ marginTop: 8 }}>{bao}</div>}
      </div>
    </Modal>
  );
}

// ---------------- Chính sách nháp
interface DongCs { chon: boolean; ten: string; kind: PolicyKind; ruleText: string; tu: string; den: string; moTa: string }
function LapChinhSach({ c, nguon, onClose }: { c: ContractRow; nguon: NguonScan; onClose: () => void }) {
  const qc = useQueryClient();
  const kq = nguon.ketQua;
  const [dong, setDong] = useState<DongCs[]>(() => a(kq.chinh_sach).filter((x) => (POLICY_LABEL as Record<string, string>)[s(x.loai_de_xuat)]).map((x) => {
    const kind = s(x.loai_de_xuat) as PolicyKind;
    const rule = Object.keys(o(x.rule)).length ? o(x.rule) : kind === 'trade_discount' && n(x.ty_le) !== null ? { pct: n(x.ty_le) } : kind === 'payment_term' && n(x.so_tien) === null && n(x.ty_le) === null ? {} : newPolicy(kind).rule;
    return { chon: true, ten: s(x.ten).slice(0, 200) || POLICY_LABEL[kind], kind, ruleText: JSON.stringify(rule, null, 1), tu: d(x.tu) ?? d(o(kq.hieu_luc).tu) ?? c.startDate ?? '', den: d(x.den) ?? d(o(kq.hieu_luc).den) ?? c.endDate ?? '', moTa: [s(x.mo_ta), s(x.dieu_kien), s(x.pham_vi_hang)].filter(Boolean).join(' · ') };
  }));
  const khac = a(kq.chinh_sach).filter((x) => !(POLICY_LABEL as Record<string, string>)[s(x.loai_de_xuat)]);
  // chính sách đã lập trước đó từ văn bản này (cùng hợp đồng, loại, tên) → bỏ tích, không tạo trùng
  const daLap = useQuery({ queryKey: ['mua-hang', 'policies-hd', c.code], queryFn: async () => (await api.get<Policy[]>('/api/v1/purchase/policies')).filter((x) => x.scope.contractCode === c.code) });
  const daCo = (r: DongCs) => (daLap.data ?? []).some((x) => x.kind === r.kind && x.name === r.ten);
  useEffect(() => { if (daLap.data) setDong((ds) => ds.map((r) => (daCo(r) ? { ...r, chon: false } : r))); }, [daLap.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const moTaRule = (r: DongCs) => { try { return ruleText({ ...newPolicy(r.kind), rule: JSON.parse(r.ruleText) as Policy['rule'] }); } catch { return ''; } };
  const [bao, setBao] = useState('');
  const set = (i: number, p: Partial<DongCs>) => setDong((x) => x.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const loiRule = (t: string) => { try { const v = JSON.parse(t) as unknown; return v && typeof v === 'object' && !Array.isArray(v) ? '' : 'phải là đối tượng JSON'; } catch { return 'JSON sai cú pháp'; } };
  const chon = dong.filter((r) => r.chon);
  const ghi = useMutation({
    mutationFn: async () => {
      const ok: string[] = []; const loi: string[] = [];
      const tatCa = await api.get<Policy[]>('/api/v1/purchase/policies');
      // mã theo quy tắc chung của form chính sách: <mã NCC>-<tiền tố loại>, trùng thì thêm -2, -3…
      const dung = new Set(tatCa.map((x) => x.code));
      const maMoi = (k: PolicyKind) => { const g = `${c.partnerCode}-${CODE_PREFIX[k]}`; let m = g; for (let i = 2; dung.has(m); i++) m = `${g}-${i}`; dung.add(m); return m; };
      for (const r of chon) {
        if (tatCa.some((x) => x.scope.contractCode === c.code && x.kind === r.kind && x.name === r.ten)) continue; // bấm lại: không tạo trùng
        const p: Policy = { ...newPolicy(r.kind, { partnerCode: c.partnerCode, contractCode: c.code }), code: maMoi(r.kind), name: r.ten, rule: JSON.parse(r.ruleText) as Policy['rule'], isActive: false, validFrom: r.tu || undefined, validTo: r.den || undefined };
        try { await purchaseApi.savePolicy(p); ok.push(r.ten); } catch (e) { loi.push(`${r.ten}: ${errorText(e)}`); }
      }
      // nuot-loi: dòng ghi nhận ở lịch sử nhận diện — chính sách đã ghi xong, không chặn người dùng vì dòng này
      if (ok.length) await aiApi.apDung(nguon.id, c.code, [`chinh-sach:${ok.length}`]).catch(() => undefined);
      return { ok, loi };
    },
    onSuccess: (r) => { setBao(`Đã tạo ${r.ok.length} chính sách ở trạng thái Ngừng áp dụng — mở thẻ Giá và chính sách, kiểm tra rồi bật Áp dụng.${r.loi.length ? ` Chưa tạo được: ${r.loi.join('; ')}` : ''}`); void qc.invalidateQueries({ queryKey: ['mua-hang'] }); },
  });
  return (
    <Modal wide title={`Lập chính sách nháp từ bản scan — hợp đồng ${c.code}`} onClose={onClose} footer={<>
      {!bao && <button type="button" className="btn btn-primary" disabled={!chon.length || ghi.isPending || chon.some((r) => loiRule(r.ruleText))} title={!chon.length ? 'Tích ít nhất một chính sách' : chon.some((r) => loiRule(r.ruleText)) ? 'Sửa ô quy tắc (JSON) đang lỗi' : undefined} onClick={() => ghi.mutate()}>Tạo {chon.length} chính sách nháp</button>}
      <button type="button" className="btn" onClick={onClose}>Đóng</button></>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        <GoiY style={{ marginBottom: 8 }}>Chính sách tạo ở trạng thái <b>Ngừng áp dụng</b> — phiếu chưa tự áp. Mở từng chính sách ở thẻ Giá và chính sách, kiểm tra quy tắc rồi bật Áp dụng.</GoiY>
        <table className="mh-mini">
          <thead><tr><th /><th>Tên</th><th>Loại</th><th>Quy tắc (JSON)</th><th>Hiệu lực</th><th>Nội dung trên văn bản</th></tr></thead>
          <tbody>{dong.map((r, i) => (
            <tr key={i} className={r.chon ? '' : 'muted'}>
              <td><input type="checkbox" checked={r.chon} disabled={daCo(r)} title={daCo(r) ? 'Đã lập chính sách này cho hợp đồng — không tạo trùng' : undefined} onChange={(e) => set(i, { chon: e.target.checked })} /></td>
              <td><input className="input" value={r.ten} onChange={(e) => set(i, { ten: e.target.value })} />{daCo(r) && <div className="nd-ok" style={{ fontSize: 11.5 }}>đã lập</div>}</td>
              <td><select className="select input" value={r.kind} onChange={(e) => set(i, { kind: e.target.value as PolicyKind })}>{Object.entries(POLICY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></td>
              <td><textarea className={`input mono${loiRule(r.ruleText) ? ' o-loi' : ''}`} rows={3} style={{ minWidth: 240, fontSize: 11.5 }} value={r.ruleText} onChange={(e) => set(i, { ruleText: e.target.value })} />{loiRule(r.ruleText) ? <div className="mh-bad" style={{ fontSize: 11 }}>{loiRule(r.ruleText)}</div> : <div className="muted" style={{ fontSize: 11.5, maxWidth: 260 }}>{moTaRule(r)}</div>}</td>
              <td style={{ whiteSpace: 'nowrap' }}><NgayInput className="input" value={r.tu} onChange={(e) => set(i, { tu: e.target.value })} /><br /><NgayInput className="input" value={r.den} onChange={(e) => set(i, { den: e.target.value })} /></td>
              <td style={{ fontSize: 12, minWidth: 220 }}>{r.moTa}</td>
            </tr>))}</tbody>
        </table>
        {khac.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{khac.length} chương trình không khớp loại chính sách nào ({khac.map((x) => s(x.ten)).join('; ')}) — giữ ở Chi tiết nhận diện.</div>}
        <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
        {bao && <div className="alert alert-ok" style={{ marginTop: 8 }}>{bao}</div>}
      </div>
    </Modal>
  );
}

// ---------------- Lịch kỳ thanh toán
interface Ky { dueDate: string; amount: number; taxAmount: number; description: string }
const congThang = (iso: string, k: number) => { const [y, m, dd] = iso.split('-').map(Number) as [number, number, number]; const t = new Date(Date.UTC(y, m - 1 + k, 1)); const cuoi = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); t.setUTCDate(Math.min(dd, cuoi)); return t.toISOString().slice(0, 10); };
const congNgay = (iso: string, k: number) => { const t = new Date(`${iso}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
const dmy = (iso: string) => iso.split('-').reverse().join('/');

/** Dựng kỳ: ưu tiên lịch ghi sẵn trong văn bản; không có thì theo giá từng giai đoạn × số tháng mỗi kỳ, từ ngày bắt đầu đến ngày kết thúc. */
export function dungKy(kq: J, batDau: string | null, ketThuc: string | null): { ky: Ky[]; cach: string } {
  const tt = o(kq.thanh_toan);
  const lich = a(tt.lich).filter((x) => n(x.so_tien) !== null);
  const gd = a(kq.gia_theo_giai_doan).map((x) => ({ tu: d(x.tu), den: d(x.den), gia: n(x.don_gia), donVi: s(x.don_vi).toLowerCase() })).filter((x) => x.tu && x.gia !== null);
  const thang = Number(/(\d+)\s*tháng/i.exec(s(tt.chu_ky))?.[1] ?? (/năm/i.test(s(tt.chu_ky)) ? 12 : /quý/i.test(s(tt.chu_ky)) ? 3 : 1)) || 1;
  const han = n(tt.han_ngay) ?? 0;
  // [2026-12-02 09:15 PM Nguyễn Văn Thủy] HD — tiền thuê tính từ giai đoạn giá đầu / ngày bàn giao, KHÔNG từ ngày hiệu lực hợp đồng (thường = ngày ký,
  // có thể trước ngày bắt đầu thuê nhiều tháng) — trước đây ra kỳ 0 đ, kỳ lẻ và thừa kỳ (đóng góp)
  const moc = [gd[0]?.tu, d(o(kq.hieu_luc).ngay_ban_giao)].filter((x): x is string => Boolean(x)).sort()[0] ?? null;
  const tu = moc && (!batDau || moc > batDau) ? moc : (batDau ?? moc);
  const den = ketThuc ?? gd[gd.length - 1]?.den ?? null;
  if (gd.length && tu && den) {
    const ky: Ky[] = [];
    for (let k = 0; k < 600; k++) {
      const a0 = congThang(tu, k * thang);
      if (a0 > den) break;
      let tien = 0;
      for (let i = 0; i < thang; i++) {
        const m0 = congThang(tu, k * thang + i);
        if (m0 > den) break;
        const g = gd.find((x) => x.tu! <= m0 && (!x.den || m0 <= x.den)) ?? gd.filter((x) => x.tu! <= m0).pop();
        if (g) tien += g.donVi.includes('năm') ? g.gia! / 12 : g.gia!;
      }
      const b = congNgay(congThang(tu, (k + 1) * thang), -1);
      ky.push({ dueDate: congNgay(a0, Math.max(0, han - 1)), amount: Math.round(tien), taxAmount: 0, description: `Kỳ ${k + 1}: ${dmy(a0)} – ${dmy(b > den ? den : b)}` });
    }
    return { ky, cach: `giá ${gd.length} giai đoạn × ${thang} tháng/kỳ, hạn trả ${han ? `${han} ngày đầu kỳ` : 'ngày đầu kỳ'}` };
  }
  if (lich.length) return { ky: lich.map((x, i) => ({ dueDate: d(x.han_tra) ?? d(x.tu) ?? batDau ?? '', amount: n(x.so_tien) ?? 0, taxAmount: 0, description: s(x.ky) || `Kỳ ${i + 1}${d(x.tu) ? `: ${dmy(d(x.tu)!)}${d(x.den) ? ` – ${dmy(d(x.den)!)}` : ''}` : ''}` })), cach: 'lịch ghi trong văn bản' };
  return { ky: [], cach: '' };
}

function LapKy({ c, nguon, onClose }: { c: ContractRow; nguon: NguonScan; onClose: () => void }) {
  const qc = useQueryClient();
  const dung = useMemo(() => dungKy(nguon.ketQua, c.startDate ?? d(o(nguon.ketQua.hieu_luc).tu), c.endDate ?? d(o(nguon.ketQua.hieu_luc).den)), [nguon, c]);
  const [ky, setKy] = useState<Ky[]>(dung.ky);
  const [bao, setBao] = useState('');
  const cu = useQuery({ queryKey: ['contract-schedules', c.code], queryFn: () => api.get<(Ky & { seq: number; status: string; paidDate: string | null; paidRef: string })[]>(`/api/v1/contracts/${encodeURIComponent(c.code)}/schedules`) });
  const daTra = (cu.data ?? []).filter((x) => x.status !== 'pending');
  const choTra = (cu.data ?? []).filter((x) => x.status === 'pending');
  const ghi = useMutation({
    mutationFn: async () => {
      // Giữ các kỳ đã trả / huỷ; các kỳ chưa trả thay bằng lịch mới.
      const list = [...daTra.map((x) => ({ dueDate: x.dueDate, amount: x.amount, taxAmount: x.taxAmount, description: x.description, status: x.status, paidDate: x.paidDate, paidRef: x.paidRef })),
        ...ky.map((x) => ({ ...x, status: 'pending', paidDate: null, paidRef: '' }))].map((x, i) => ({ ...x, seq: i + 1 }));
      await api.put(`/api/v1/contracts/${encodeURIComponent(c.code)}/schedules`, { schedules: list });
      // nuot-loi: dòng ghi nhận ở lịch sử nhận diện — lịch đã ghi xong, không chặn người dùng vì dòng này
      await aiApi.apDung(nguon.id, c.code, [`ky-thanh-toan:${ky.length}`]).catch(() => undefined);
    },
    onSuccess: () => { setBao(`Đã ghi ${ky.length} kỳ thanh toán — xem ở thẻ Kỳ thanh toán.`); void qc.invalidateQueries({ queryKey: ['contract-schedules'] }); },
  });
  const tong = ky.reduce((t, x) => t + x.amount, 0);
  const set = (i: number, p: Partial<Ky>) => setKy((x) => x.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <Modal wide title={`Lập lịch kỳ thanh toán từ bản scan — hợp đồng ${c.code}`} onClose={onClose} footer={<>
      {!bao && <button type="button" className="btn btn-primary" disabled={!ky.length || ghi.isPending || cu.isLoading} title={!ky.length ? 'Không dựng được kỳ nào' : undefined}
        onClick={() => (!choTra.length || window.confirm(`Hợp đồng đang có ${choTra.length} kỳ chưa trả — thay bằng ${ky.length} kỳ mới? (kỳ đã trả giữ nguyên)`)) && ghi.mutate()}>Ghi {ky.length} kỳ</button>}
      <button type="button" className="btn" onClick={onClose}>Đóng</button></>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        <GoiY style={{ marginBottom: 8 }}>Dựng theo {dung.cach || '—'}. Sửa ngày đến hạn, số tiền nếu cần. {daTra.length ? `${daTra.length} kỳ đã trả giữ nguyên.` : ''}</GoiY>
        <table className="mh-mini">
          <thead><tr><th>Kỳ</th><th>Nội dung</th><th>Đến hạn</th><th className="num">Số tiền</th><th className="num">Thuế</th></tr></thead>
          <tbody>{ky.map((x, i) => (
            <tr key={i}><td>{daTra.length + i + 1}</td><td><input className="input" value={x.description} onChange={(e) => set(i, { description: e.target.value })} /></td>
              <td><NgayInput className="input" value={x.dueDate} onChange={(e) => set(i, { dueDate: e.target.value })} /></td>
              <td><NumInput value={x.amount} onChange={(v) => set(i, { amount: v ?? 0 })} /></td><td><NumInput value={x.taxAmount} onChange={(v) => set(i, { taxAmount: v ?? 0 })} /></td></tr>))}
            <tr><td colSpan={3}><b>Cộng</b></td><td className="num"><b>{vnd(tong)}</b></td><td /></tr></tbody>
        </table>
        <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
        {bao && <div className="alert alert-ok" style={{ marginTop: 8 }}>{bao}</div>}
      </div>
    </Modal>
  );
}
