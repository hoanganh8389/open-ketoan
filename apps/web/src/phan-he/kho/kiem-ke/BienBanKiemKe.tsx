// [2026-11-12 03:30 PM kiennt] NT-KHO-002 — hộp thoại biên bản kiểm kê: biên bản → xác minh → quyết định xử lý
// [2026-12-08 kiennt] NT-KHO-009 — khung phiếu chung: hộp toàn màn, ba thẻ thành các phần ▼ xếp dọc (Thông tin · Hàng hoá · Thành viên · Đính kèm · Xác minh · Quyết định),
//   bảng dòng BangDong, hỏi xác nhận / lý do bằng hoiXacNhan / hoiNhap thay hộp của trình duyệt (đóng góp)
/**
 * BIÊN BẢN KIỂM KÊ (KHO02) — ba thẻ theo ba chứng từ của phiếu nghiệm thu NT-KHO-002:
 *   - Biên bản kiểm kê: chi nhánh, kho, ngày, kho cách ly, mục đích; "Lấy số tồn" (mặt hàng × lô / HSD theo sổ); nhập số kiểm kê,
 *     kém / mất phẩm chất, HSD thực tế; thành viên; kết luận; đính kèm biên bản ký tay. Ghi = lưu nháp (chưa đụng sổ).
 *     "Ghi nhận chênh lệch" = sinh chứng từ điều chỉnh tồn + chuyển hàng kém phẩm chất sang kho cách ly.
 *   - Xác minh: nguyên nhân từng dòng chênh lệch (một dòng tách được nhiều nguyên nhân, tổng = chênh lệch).
 *   - Quyết định xử lý: số, ngày, người ký, lý do phiếu kế toán cho từng hướng → phiếu kế toán tất toán 1381 / 3381.
 * Huỷ quyết định / Bỏ ghi nhận = huỷ chứng từ đã sinh (bút toán đảo), không xoá biên bản.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { BranchPicker } from '@/components/filters';
import { ItemPicker, PartnerPicker } from '@/components/pickers';
import { NumInput } from '@/components/ui';
import { HelpDrawer } from '@/components/HelpDrawer';
import { ChonKho, khoCodeOf, useKho } from '@/components/phieu-hang/ChonKho';
import { TepChungTu } from '@/components/dinh-kem/TepChungTu';
import { useScreenActions } from '@/lib/screenActions';
import { CAUSE_TEXT, causesFor, diffOf, ghepSoTon, kkApi, qty, tuNhiemVu, viDate, type CauseKind, type KkCause, type KkDoc, type KkHang, type KkInput, type KkLine, type KkMember } from './api';
import { BlockedHint } from '@/components/BlockedHint';
import { OQuetMa } from './OQuetMa';
import { NgayInput } from '@/components/NgayInput';
import { FileUp, HelpCircle, Plus } from 'lucide-react';
import { HopThoaiChung, NutBieuTuong } from '@/components/khung/HopThoaiChung';
import { KhungThongTin, NhomThongTin, PhanPhieu, ThanhBang } from '@/components/khung/DauPhieu';
import { BangDong } from '@/components/khung/BangDong';
import { hoiNhap, hoiXacNhan } from '@/components/khung/HopXacNhan';


export function BienBanKiemKe({ value, onClose, onChanged }: { value: KkDoc; onClose: () => void; onChanged: (d: KkDoc) => void }) {
  const tt = useScreenActions('kho.kiem-ke'); // [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: nút theo thao tác đã đăng ký của màn KHO02 (đóng góp)
  const [v, setV] = useState<KkDoc>(value);
  // [2026-12-07 09:40 PM Võ Hoàng] Sửa BH10 (chốt Hoàng) — ô chọn mã hàng hiện tồn của kho đang kiểm (trống = kho mặc định của chi nhánh) (đóng góp)
  const khoKiem = khoCodeOf(useKho(), v.branchCode, v.warehouseCode);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [help, setHelp] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const draft = v.status === 'draft';
  const set = (p: Partial<KkDoc>) => setV((o) => ({ ...o, ...p }));
  const setLine = (i: number, p: Partial<KkLine>) => setV((o) => ({ ...o, lines: o.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) }));
  // [2026-11-27 kiennt] NT-KHO-008 — "+ Thêm dòng" thêm một dòng trống cuối bảng, sửa ngay trên dòng: Mã hàng / Tên hàng là ô tìm
  // (chọn ở ô nào cũng điền mã + tên + ĐVT), Số lô, HSD gõ tay. Dòng thêm tay = lô mới, sổ 0 (đóng góp)
  const tayOf = (l: KkLine) => Boolean(draft && l.newLot && !l.bookQty);
  const themDong = () => set({ lines: [...v.lines, { lineKey: `T${Date.now().toString(36)}`, sku: '', name: '', unit: '', lotNo: '', bookQty: 0, newLot: true, countedQty: 0, poorQty: 0, lostQty: 0, note: 'Thêm tay khi kiểm kê' }] });
  const chonMa = async (i: number, sku: string) => {
    if (!sku) { setLine(i, { sku: '', name: '', unit: '' }); return; }
    setLine(i, { sku });
    let info: { sku: string; name: string; unit?: string } | undefined;
    try { info = (await api.get<{ sku: string; name: string; unit?: string }[]>('/api/v1/inventory/items', { search: sku, limit: 5 })).find((x) => x.sku === sku); } catch { /* nuot-loi: tra tên hàng chỉ để điền sẵn — lỗi thì giữ mã người dùng gõ, tên = mã */ }
    setLine(i, { sku, name: info?.name ?? sku, unit: info?.unit ?? '' });
  };
  // [2026-12-17 09:30 PM kiennt] NT-KHO-017 — ô quét: hàng chưa có trên biên bản → thêm dòng (như "+ Thêm dòng", điền sẵn mã / tên / ĐVT);
  // đã có (kể cả nhiều lô) → nhảy tới dòng đầu của mã đó, không đổi số. Con trỏ vào ô Theo kiểm kê; Enter ở ô đó → về ô quét (đóng góp)
  const quetRef = useRef<HTMLInputElement>(null);
  const [nhay, setNhay] = useState<{ key: string; n: number } | null>(null);
  useEffect(() => {
    if (!nhay) return;
    const el = document.querySelector<HTMLInputElement>(`[data-kk-dem="${CSS.escape(nhay.key)}"] input`);
    el?.scrollIntoView({ block: 'center' }); el?.focus(); el?.select();
    const t = window.setTimeout(() => setNhay((o) => (o?.n === nhay.n ? null : o)), 2500);
    return () => window.clearTimeout(t);
  }, [nhay]);
  const quetDuoc = (h: KkHang) => {
    setErr('');
    const co = v.lines.find((l) => l.sku === h.sku);
    if (co) { setNhay({ key: co.lineKey, n: Date.now() }); setMsg(`${h.sku} — ${h.name} đã có trên biên bản: nhập số đếm ở dòng đang sáng.`); return; }
    const lineKey = `Q${Date.now().toString(36)}`;
    setV((o) => ({ ...o, lines: [...o.lines, { lineKey, sku: h.sku, name: h.name, unit: h.unit, lotNo: '', bookQty: 0, newLot: true, countedQty: 0, poorQty: 0, lostQty: 0, note: 'Thêm khi quét mã' }] }));
    setNhay({ key: lineKey, n: Date.now() });
    setMsg(`Đã thêm dòng ${h.sku} — ${h.name}.`);
  };
  /** Dòng thêm tay chưa chọn mã / trùng mã + lô với dòng khác → không cho ghi. */
  const loiDong = (() => {
    const out: string[] = [];
    const seen = new Map<string, number>();
    v.lines.forEach((l, i) => {
      if (!l.sku) { out.push(`Dòng ${i + 1} chưa chọn mã hàng (xoá dòng nếu không dùng)`); return; }
      const k = `${l.sku}|${l.lotNo ?? ''}`;
      if (seen.has(k)) out.push(`Dòng ${i + 1} trùng mã ${l.sku}${l.lotNo ? ` lô ${l.lotNo}` : ' không lô'} với dòng ${seen.get(k)! + 1}`); else seen.set(k, i);
    });
    return out;
  })();
  const input = (): KkInput => ({ docNo: v.docNo, countDate: v.countDate, branchCode: v.branchCode, warehouseCode: v.warehouseCode, quarantineWarehouse: v.quarantineWarehouse, purpose: v.purpose, conclusion: v.conclusion, members: v.members.filter((m) => m.name.trim()), lines: v.lines });
  const run = async (fn: () => Promise<KkDoc & { message?: string }>, ok?: string) => {
    setBusy(true); setErr(''); setMsg('');
    try { const d = await fn(); setV(d); onChanged(d); setMsg(d.message ?? ok ?? ''); return d; } catch (e) { setErr(errorText(e)); return null; } finally { setBusy(false); }
  };
  const save = () => {
    if (loiDong.length) { setErr(loiDong.join(' · ')); setMsg(''); return Promise.resolve(null); }
    return run(() => (v.id ? kkApi.update(v.id, input()) : kkApi.create(input())), 'Đã ghi biên bản (nháp, chưa đụng sổ).');
  };

  /** Lấy số tồn: số theo sổ đến hết ngày kiểm kê; giữ số đã nhập của dòng cùng mã + lô. */
  const layTon = async () => {
    if (!v.branchCode) { setErr('Chọn chi nhánh trước'); return; }
    setBusy(true); setErr('');
    try {
      const b = await kkApi.book({ branchCode: v.branchCode, warehouse: v.warehouseCode, date: v.countDate, ...(v.id ? { exceptId: v.id } : {}) });
      // [2026-12-23 02:23 PM kiennt] NT-KHO-020 — tồn đã trừ đơn máy bán chờ chốt ngày; dòng từ nhiệm vụ kiểm kê giữ nguyên (đóng góp)
      const giu = v.lines.filter(tuNhiemVu).length;
      set({ warehouseCode: b.warehouse, lines: ghepSoTon(v.lines, b.lines) });
      setMsg([`Đã lấy ${b.lines.length} dòng theo sổ kho ${b.warehouse || 'mặc định'} đến ${viDate(v.countDate)}.`,
        b.pendingDocs ? `Đã tính ${b.pendingDocs} chứng từ máy bán chờ chốt ngày.` : b.pendingDocs === null ? 'Chưa trừ được đơn máy bán chờ chốt ngày — chốt ngày rồi lấy lại số tồn.' : '',
        giu ? `Giữ nguyên ${giu} dòng từ nhiệm vụ kiểm kê (tồn chụp lúc đếm).` : ''].filter(Boolean).join(' '));
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };

  // [2026-11-27 kiennt] NT-KHO-007 — gộp Kém PC + Mất PC thành một cột "Không đủ chất lượng" (hai cột vốn xử lý như nhau: cộng lại,
  // chuyển kho cách ly). Dữ liệu vẫn hai trường: nhập mới ghi vào poorQty, lostQty = 0; biên bản cũ hiện tổng (đóng góp)
  /** Dán từ Excel: Mã hàng | Số lô | Số kiểm kê | Không đủ chất lượng | HSD thực tế (mẫu cũ 6 cột Kém PC | Mất PC vẫn nhận, cộng lại). Lô lạ của mã đã có → dòng lô mới; mã lạ → báo lỗi. */
  const onPaste = (text: string) => {
    const lines = [...v.lines];
    const bad: string[] = [];
    let n = 0;
    for (const raw of text.split(/\r?\n/)) {
      const c = raw.split('\t').map((x) => x.trim());
      if (!c[0] || /^mã/i.test(c[0])) continue;
      const num = (s?: string) => (s ? Number(s.replace(/\./g, '').replace(',', '.')) : 0);
      const cu = c.length >= 6; // mẫu cũ: Kém PC, Mất PC tách hai cột
      const [sku, lot = '', counted] = c;
      const kem = cu ? num(c[3]) + num(c[4]) : num(c[3]);
      const hsd = cu ? c[5] : c[4];
      const i = lines.findIndex((l) => l.sku === sku && l.lotNo === lot);
      const p = { countedQty: num(counted), poorQty: kem, lostQty: 0, ...(hsd ? { actualExpDate: hsd.includes('/') ? hsd.split('/').reverse().join('-') : hsd } : {}) };
      if (i >= 0) { lines[i] = { ...lines[i]!, ...p }; n++; continue; }
      const same = lines.find((l) => l.sku === sku);
      if (!same) { bad.push(sku); continue; }
      lines.push({ lineKey: `N${Date.now().toString(36)}${n}`, sku, name: same.name, unit: same.unit, lotNo: lot, bookQty: 0, newLot: true, ...p, expDate: p.actualExpDate });
      n++;
    }
    set({ lines });
    setPaste(null);
    setMsg(`Đã nhận ${n} dòng.${bad.length ? ` Mã không có trên biên bản / danh mục: ${[...new Set(bad)].join(', ')} — chưa thêm.` : ''}`);
  };

  const totals = useMemo(() => {
    const t = { book: 0, counted: 0, diff: 0, poor: 0 };
    for (const l of v.lines) { t.book += l.bookQty; t.counted += l.countedQty; t.diff += diffOf(l); t.poor += l.poorQty + l.lostQty; }
    return t;
  }, [v.lines]);
  const diffLines = v.lines.filter((l) => diffOf(l) !== 0);

  const ghiNhan = async () => {
    const d = await save();
    if (!d) return;
    if (await hoiXacNhan({ tieuDe: `Ghi nhận chênh lệch ${d.docNo}`, noiDung: `Phần mềm sẽ ghi chứng từ điều chỉnh tồn${totals.poor ? ' và chuyển hàng không đủ chất lượng sang kho cách ly' : ''}.`, dongY: 'Ghi nhận' })) await run(() => kkApi.record(d.id), 'Đã ghi nhận chênh lệch.');
  };
  const boGhiNhan = async () => {
    const r = await hoiNhap({ tieuDe: `Bỏ ghi nhận ${v.docNo}`, noiDung: 'Chứng từ đã sinh sẽ bị huỷ (bút toán đảo), biên bản về nháp.', nhan: 'Lý do', dongY: 'Bỏ ghi nhận', nguyHiem: true });
    if (r !== null) void run(() => kkApi.unrecord(v.id, r), 'Đã bỏ ghi nhận — biên bản về nháp.');
  };
  const huyQd = async () => {
    const r = await hoiNhap({ tieuDe: `Huỷ quyết định ${v.decisionNo}`, noiDung: 'Phiếu kế toán tất toán sẽ bị huỷ (bút toán đảo), biên bản về Đã xác minh.', nhan: 'Lý do', dongY: 'Huỷ quyết định', nguyHiem: true });
    if (r !== null) void run(() => kkApi.undecide(v.id, r), 'Đã huỷ quyết định.');
  };
  const coGhi = (v.id ? tt.update : tt.create);
  const lechSo = (d: number) => `${d > 0 ? '+' : ''}${qty(d)}`;
  return (
    <HopThoaiChung toanMan onClose={onClose} title={<>Biên bản kiểm kê {v.docNo && <span className="mono">{v.docNo}</span>}</>}
      chanTrai={<>
        <NutBieuTuong ten="Hướng dẫn" xemDuoc onClick={() => setHelp(true)}><HelpCircle size={16} /></NutBieuTuong>
        {tt.unrecord && !draft && !(v.status === 'settled' && v.journalDocKey) && <button className="btn" disabled={busy} title={busy ? 'Đang ghi…' : 'Huỷ chứng từ điều chỉnh / chuyển kho đã sinh (bút toán đảo), biên bản về nháp'} onClick={() => void boGhiNhan()}>Bỏ ghi nhận</button>}
        {tt.decideCancel && v.status === 'settled' && v.decisionNo && <button className="btn" disabled={busy} title={busy ? 'Đang ghi…' : 'Huỷ phiếu kế toán tất toán (bút toán đảo), biên bản về Đã xác minh'} onClick={() => void huyQd()}>Huỷ quyết định</button>}
      </>}
      chanPhai={<>
        {draft && coGhi && <>
          <button className="btn" disabled={busy || !v.branchCode} onClick={() => void save()} title={busy ? 'Đang ghi…' : !v.branchCode ? 'Chọn chi nhánh trước' : 'Lưu nháp — chưa đụng sổ'}>Ghi</button>
          {tt.record && <button className="btn btn-primary" disabled={busy || !v.lines.length} title={busy ? 'Đang ghi…' : !v.lines.length ? 'Chưa có dòng — bấm Lấy số tồn' : 'Lưu rồi sinh chứng từ điều chỉnh tồn + chuyển hàng không đủ chất lượng sang kho cách ly'} onClick={() => void ghiNhan()}>Ghi nhận chênh lệch</button>}
        </>}
        <button className="btn" onClick={onClose}>Đóng</button>
      </>}>
      {help && <HelpDrawer guideKey="kiem-ke-kho" onClose={() => setHelp(false)} />}
      {err && <div className="alert alert-bad">{err}</div>}
      {msg && <div className="alert alert-ok">{msg}</div>}
      <div className="ph-the-gop">
        <KhungThongTin khoa={!draft} tomTat={[['Số', v.docNo || 'biên bản mới'], ['Ngày', viDate(v.countDate)], ['Chi nhánh', v.branchCode], ['Kho kiểm', v.warehouseCode], ['Trạng thái', v.statusText ?? 'Nháp']]}>
          <NhomThongTin ten="Kho" className="nhom-ncc">
            <div className="field"><label>Chi nhánh</label><BranchPicker value={v.branchCode} activeOnly onChange={(c) => set({ branchCode: c, warehouseCode: '', quarantineWarehouse: '', lines: [] })} /></div>
            <div className="field"><label title="Phân kho được kiểm; trống = kho mặc định của chi nhánh">Kho kiểm</label><ChonKho branchCode={v.branchCode} value={v.warehouseCode} disabled={!draft} onChange={(c) => set({ warehouseCode: c, lines: [] })} /></div>
            <div className="field"><label title="Hàng không đủ chất lượng chuyển sang kho này (cùng chi nhánh), không ghi giảm 156">Kho cách ly</label><ChonKho branchCode={v.branchCode} value={v.quarantineWarehouse} disabled={!draft} avoid={v.warehouseCode} onChange={(c) => set({ quarantineWarehouse: c })} /></div>
            <div className="field"><label>Mục đích</label><input className="input" placeholder="Cuối tháng, đột xuất…" value={v.purpose} onChange={(e) => set({ purpose: e.target.value })} /></div>
          </NhomThongTin>
          <NhomThongTin ten="Chứng từ" className="nhom-ct">
            <div className="field"><label>Số biên bản</label><input className="input mono" placeholder="Tự sinh" value={v.docNo} onChange={(e) => set({ docNo: e.target.value })} /></div>
            <div className="field"><label title="Số theo sổ tính đến hết ngày này; ngày của chứng từ ghi nhận chênh lệch">Ngày kiểm kê</label><NgayInput className="input" value={v.countDate} onChange={(e) => set({ countDate: e.target.value })} /></div>
            <div className="field"><label>Trạng thái</label><input className="input" readOnly value={v.statusText ?? 'Nháp'} /></div>
          </NhomThongTin>
        </KhungThongTin>
        <PhanPhieu ten="Vật tư, hàng hoá" so={v.lines.length} khongDau>
          <ThanhBang
            trai={draft && <>
              <button type="button" className="btn btn-sm btn-primary" disabled={busy || !v.branchCode} onClick={() => void layTon()} title={!v.branchCode ? 'Chọn chi nhánh trước' : 'Điền mọi mặt hàng × lô có tồn hoặc có phát sinh trong tháng ở kho kiểm, đến hết ngày kiểm kê, đã trừ đơn máy bán chờ chốt ngày'}>Lấy số tồn</button>
              {/* [2026-11-27 kiennt] NT-KHO-008 — thêm tay một dòng: mã hàng / số lô / HSD chưa có hoặc đã hết trong sổ nhưng thực tế còn ở cửa hàng (đóng góp) */}
              <button type="button" className="btn btn-sm" disabled={!v.branchCode} onClick={themDong} title={!v.branchCode ? 'Chọn chi nhánh trước' : 'Hàng có thực tế nhưng sổ không có — số theo sổ = 0, ghi nhận chênh lệch thì nhập thừa đúng lô / HSD'}><Plus size={13} /> Thêm dòng</button>
              <BlockedHint blocked={!v.branchCode ? { why: 'Chưa chọn chi nhánh kiểm kê', fix: 'Chọn chi nhánh (và kho) ở phần thông tin trên rồi quét mã' } : null}>
                <OQuetMa disabled={!v.branchCode} inputRef={quetRef} onPick={quetDuoc} onMsg={(m) => { setErr(m.err ?? ''); setMsg(m.msg ?? ''); }} />
              </BlockedHint>
            </>}
            phai={draft && <NutBieuTuong ten="Nhập kết quả từ Excel" disabled={!v.lines.length} title="Chưa có dòng — bấm Lấy số tồn" onClick={() => setPaste('')}><FileUp size={16} /></NutBieuTuong>} />
          <BangDong<KkLine> rows={v.lines} rowKey={(l) => l.lineKey} rowClass={(l) => [diffOf(l) ? 'kk-diff' : '', nhay?.key === l.lineKey ? 'kk-nhay' : ''].filter(Boolean).join(' ') || undefined} rongToiThieu={1250} className="kk-bang"
            trong="Chưa có dòng — chọn chi nhánh, kho, ngày rồi bấm Lấy số tồn" cot={[
            { key: 'stt', ten: '#', o: (l, i) => (tayOf(l) ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{i + 1}<button type="button" className="kk-xoa" title="Xoá dòng thêm tay" onClick={() => set({ lines: v.lines.filter((_, j) => j !== i) })}>×</button></span> : i + 1), cong: 'Cộng' },
            { key: 'sku', ten: 'Mã hàng', o: (l, i) => (tayOf(l) ? <ItemPicker stockBranch={v.branchCode ?? ''} stockWarehouse={khoKiem} value={l.sku} onChange={(c) => void chonMa(i, c)} placeholder="Mã hàng" style={{ minWidth: 120 }} /> : <span className="mono">{l.sku}</span>) },
            { key: 'name', ten: 'Tên hàng', o: (l, i) => (tayOf(l) ? <ItemPicker stockBranch={v.branchCode ?? ''} stockWarehouse={khoKiem} value={l.sku} nameFirst onChange={(c) => void chonMa(i, c)} placeholder="Gõ tên để tìm" style={{ minWidth: 200 }} /> : <>{l.name}{l.newLot && <span className="badge badge-info" style={{ marginLeft: 6 }}>{l.lotNo ? 'lô mới' : 'thêm tay'}</span>}</>) },
            { key: 'unit', ten: 'ĐVT', o: (l) => l.unit },
            { key: 'lot', ten: 'Số lô', o: (l, i) => (tayOf(l) ? <input className="input mono" value={l.lotNo ?? ''} onChange={(e) => setLine(i, { lotNo: e.target.value })} placeholder="Số lô" style={{ minWidth: 80 }} /> : <span className="mono">{l.lotNo}</span>) },
            { key: 'exp', ten: 'HSD sổ', title: 'HSD ghi trên sổ (lô)', o: (l, i) => (tayOf(l) ? <NgayInput className="input" value={l.expDate ?? ''} title="Hạn dùng của lô (thêm tay)" onChange={(e) => setLine(i, { expDate: e.target.value || undefined, actualExpDate: e.target.value || undefined })} /> : viDate(l.expDate)) },
            { key: 'actExp', ten: 'HSD thực tế', title: 'HSD thực tế trên hàng; khác sổ thì đánh dấu (chưa đổi HSD của lô trong sổ)', o: (l, i) => <NgayInput className={`input ${l.actualExpDate && l.expDate && l.actualExpDate !== l.expDate ? 'kk-warn' : ''}`} disabled={!draft} value={l.actualExpDate ?? ''} title={l.actualExpDate && l.expDate && l.actualExpDate !== l.expDate ? 'HSD thực tế khác sổ' : undefined} onChange={(e) => setLine(i, { actualExpDate: e.target.value || undefined })} /> },
            { key: 'book', ten: 'Theo sổ', so: true, title: 'Tồn theo sổ đến hết ngày kiểm kê, đã trừ đơn máy bán chờ chốt ngày', o: (l) => qty(l.bookQty), cong: qty(totals.book) },
            { key: 'counted', ten: 'Theo kiểm kê', so: true, title: 'Số đếm thực tế (gồm cả hàng không đủ chất lượng)', o: (l, i) => <span data-kk-dem={l.lineKey} onKeyDown={(e) => { if (e.key === 'Enter' && draft) { e.preventDefault(); quetRef.current?.focus(); } }}><NumInput value={l.countedQty} blankZero={false} disabled={!draft} onChange={(n) => setLine(i, { countedQty: n ?? 0 })} /></span>, cong: qty(totals.counted) },
            { key: 'diff', ten: 'Chênh lệch', so: true, title: 'Kiểm kê − sổ: âm = thiếu, dương = thừa', oClass: (l) => (diffOf(l) < 0 ? 'kk-neg' : diffOf(l) > 0 ? 'kk-pos' : undefined), o: (l) => lechSo(diffOf(l)), cong: lechSo(totals.diff) },
            { key: 'poor', ten: 'Không đủ chất lượng', so: true, title: 'Hàng kém hoặc mất phẩm chất (hỏng, móp, hết hạn…) — chuyển kho cách ly chờ xử lý, không ghi giảm 156', o: (l, i) => <NumInput value={(l.poorQty ?? 0) + (l.lostQty ?? 0)} disabled={!draft} onChange={(n) => setLine(i, { poorQty: n ?? 0, lostQty: 0 })} />, cong: qty(totals.poor) },
            { key: 'note', ten: 'Ghi chú', o: (l, i) => <input className="input" disabled={!draft} value={l.note ?? ''} onChange={(e) => setLine(i, { note: e.target.value || undefined })} /> },
          ]} />
          {draft && loiDong.length > 0 && <div style={{ fontSize: 12, color: 'var(--danger, #b42318)' }}>Chưa ghi được: {loiDong.join(' · ')}</div>}
        </PhanPhieu>
      </div>
      <PhanPhieu ten="Thành viên, kết luận" so={v.members.length || undefined} moSan={draft}>
        <div className="kk-two">
          <div>
            <ThanhBang trai={draft && <button type="button" className="btn btn-sm" onClick={() => set({ members: [...v.members, { name: '', title: '', represent: '' }] })}><Plus size={13} /> Thêm thành viên</button>} />
            <BangDong<KkMember> rows={v.members} rowKey={(_, i) => String(i)} khoa={!draft && 'Biên bản đã ghi nhận — không sửa'} trong="Chưa có thành viên" cot={[
              ...(['name', 'title', 'represent'] as const).map((k) => ({ key: k, ten: k === 'name' ? 'Họ và tên' : k === 'title' ? 'Chức danh' : 'Đại diện',
                o: (m: KkMember, i: number) => <input className="input" value={m[k]} onChange={(e) => set({ members: v.members.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)) })} /> })),
              { key: 'xoa', ten: '', an: !draft, o: (_m: KkMember, i: number) => <button type="button" className="btn btn-xs" title="Xoá thành viên" onClick={() => set({ members: v.members.filter((_, j) => j !== i) })}>×</button> },
            ]} />
          </div>
          <div className="field"><label>Kết luận</label><textarea className="input" rows={4} disabled={!draft} value={v.conclusion} onChange={(e) => set({ conclusion: e.target.value })} /></div>
        </div>
      </PhanPhieu>
      <PhanPhieu ten="Tệp đính kèm" moSan={false}><TepChungTu docRef={v.id ? `kho.stock_count:${v.id}` : null} defaultKind="bien_ban" /></PhanPhieu>
      <PhanPhieu ten="Xác minh" so={diffLines.length || undefined} moSan={v.status === 'recorded'}>
        <XacMinh v={v} busy={busy} onSave={(b) => void run(() => kkApi.verify(v.id, b), 'Đã ghi biên bản xác minh.')} />
      </PhanPhieu>
      <PhanPhieu ten="Quyết định xử lý" moSan={v.status === 'verified' || v.status === 'settled'}>
        <QuyetDinh v={v} busy={busy} onSave={(b) => void run(() => kkApi.decide(v.id, b), 'Đã ghi quyết định xử lý.')} />
      </PhanPhieu>
      {paste !== null && <DanExcel onCancel={() => setPaste(null)} onOk={onPaste} />}
    </HopThoaiChung>
  );
}

/** Biên bản xác minh: nguyên nhân từng dòng chênh lệch; mặc định "Chưa rõ" đủ số chênh lệch. */
function XacMinh({ v, busy, onSave }: { v: KkDoc; busy: boolean; onSave: (b: { causes: KkCause[]; note: string }) => void }) {
  const lines = v.lines.filter((l) => diffOf(l) !== 0);
  const [causes, setCauses] = useState<KkCause[]>(() => (v.causes.length ? v.causes : lines.map((l) => ({ lineKey: l.lineKey, cause: 'unknown' as CauseKind, qty: Math.abs(diffOf(l)) }))));
  const [note, setNote] = useState(v.verifyNote);
  const coQuyen = useScreenActions('kho.kiem-ke').verify; // [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: không có quyền xác minh → chỉ xem (đóng góp)
  const open = (v.status === 'recorded' || v.status === 'verified') && coQuyen;
  if (v.status === 'draft') return <div className="full muted">Ghi nhận chênh lệch trước khi xác minh.</div>;
  if (!lines.length) return <div className="full muted">Biên bản không có chênh lệch số lượng.</div>;
  const upd = (i: number, p: Partial<KkCause>) => setCauses((c) => c.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return <>
    <div className="bang-dong-khung">
      <table className="bang-dong" style={{ width: '100%' }}>
        <thead><tr><th>Mã hàng</th><th>Số lô</th><th className="num">Chênh lệch</th><th>Nguyên nhân</th><th className="num">Số lượng</th><th title="Người bồi thường (đối tượng công nợ 1388)">Đối tượng bồi thường</th><th title="Số phiếu nhập đã bổ sung">Phiếu nhập bổ sung</th><th>Ghi chú</th><th /></tr></thead>
        <tbody>
          {lines.map((l) => {
            const d = diffOf(l);
            const rows = causes.map((c, i) => ({ c, i })).filter((x) => x.c.lineKey === l.lineKey);
            const sum = rows.reduce((s, x) => s + x.c.qty, 0);
            return rows.map(({ c, i }, k) => (
              <tr key={`${l.lineKey}-${i}`} className={k === 0 && Math.abs(sum - Math.abs(d)) > 1e-9 ? 'kk-diff' : ''}>
                {k === 0 && <><td rowSpan={rows.length} className="mono">{l.sku}</td><td rowSpan={rows.length} className="mono">{l.lotNo}</td>
                  <td rowSpan={rows.length} className={`num ${d < 0 ? 'kk-neg' : 'kk-pos'}`} title={Math.abs(sum - Math.abs(d)) > 1e-9 ? `Tổng nguyên nhân ${qty(sum)} ≠ ${qty(Math.abs(d))}` : undefined}>{d > 0 ? '+' : ''}{qty(d)}</td></>}
                <td><select className="select input" disabled={!open} value={c.cause} onChange={(e) => upd(i, { cause: e.target.value as CauseKind })}>{causesFor(d).map((x) => <option key={x} value={x}>{CAUSE_TEXT[x]}</option>)}</select></td>
                <td><NumInput value={c.qty} disabled={!open} onChange={(n) => upd(i, { qty: n ?? 0 })} /></td>
                <td>{c.cause === 'compensate' ? <PartnerPicker value={c.partnerCode ?? ''} disabled={!open} onChange={(x) => upd(i, { partnerCode: x || undefined })} placeholder="Gõ mã / tên người bồi thường" /> : null}</td>
                <td>{c.cause === 'missing_receipt' ? <input className="input mono" disabled={!open} value={c.receiptDocNo ?? ''} onChange={(e) => upd(i, { receiptDocNo: e.target.value || undefined })} /> : null}</td>
                <td><input className="input" disabled={!open} value={c.note ?? ''} onChange={(e) => upd(i, { note: e.target.value || undefined })} /></td>
                <td>{open && (k === 0
                  ? <button type="button" className="btn btn-xs" title="Tách thêm nguyên nhân cho dòng này" onClick={() => setCauses((cs) => [...cs.slice(0, i + 1), { lineKey: l.lineKey, cause: 'unknown', qty: 0 }, ...cs.slice(i + 1)])}>+</button>
                  : <button type="button" className="btn btn-xs" onClick={() => setCauses((cs) => cs.filter((_, j) => j !== i))}>×</button>)}</td>
              </tr>));
          })}
        </tbody>
      </table>
    </div>
    {/* [2026-12-23 04:05 PM Nguyễn Văn Thủy] LOI-HDSD-#52 — nhãn Ghi chú xác minh nằm trên, ô ghi chú dưới nhãn, không đè cạnh nhau (đóng góp) */}
    <div className="full" style={{ display: "flex", flexDirection: "column", gap: 4 }}><label className="muted" style={{ display: "block" }}>Ghi chú xác minh</label><textarea className="input" rows={2} style={{ width: "100%" }} disabled={!open} value={note} onChange={(e) => setNote(e.target.value)} /></div>
    {open && <div className="full"><button className="btn btn-primary" disabled={busy} onClick={() => onSave({ causes: causes.filter((c) => c.qty > 0), note })}>Ghi biên bản xác minh</button></div>}
  </>;
}

/** Quyết định xử lý: số, ngày, người ký, lý do phiếu kế toán cho từng hướng (gợi ý KKBT / KKCP / KKTN nếu đơn vị đã khai). */
function QuyetDinh({ v, busy, onSave }: { v: KkDoc; busy: boolean; onSave: (b: { decisionNo: string; decisionDate: string; signer: string; reasons: KkDoc['decisionReasons'] }) => void }) {
  const reasons = useQuery({ queryKey: ['posting-reasons', 'journal'], queryFn: kkApi.journalReasons, staleTime: 60_000 });
  const journal = (reasons.data ?? []).filter((r) => r.kind === 'journal' && r.isActive !== false);
  const has = (code: string) => journal.some((r) => r.code === code);
  const [no, setNo] = useState(v.decisionNo);
  const [date, setDate] = useState(v.decisionDate ?? today());
  const [signer, setSigner] = useState(v.decisionSigner);
  const [rs, setRs] = useState<KkDoc['decisionReasons']>(v.decisionReasons);
  const pick = (k: 'compensate' | 'expense' | 'owned', fallback: string) => rs[k] ?? (has(fallback) ? fallback : '');
  const need = new Set(v.causes.map((c) => c.cause));
  const coQuyen = useScreenActions('kho.kiem-ke').decide; // [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: không có quyền quyết định → chỉ xem (đóng góp)
  const open = v.status === 'verified' && coQuyen;
  if (v.status === 'draft' || v.status === 'recorded') return <div className="full muted">Ghi biên bản xác minh trước khi ghi quyết định xử lý.</div>;
  const sel = (k: 'compensate' | 'expense' | 'owned', label: string, fallback: string, hint: string) => need.has(k) && (
    <><label title={hint}>{label}</label>
      <select className="select input" disabled={!open} value={pick(k, fallback)} onChange={(e) => setRs({ ...rs, [k]: e.target.value || undefined })}>
        <option value="">— chọn lý do phiếu kế toán —</option>
        {journal.map((r) => <option key={r.code} value={r.code}>{r.code} — {r.name} (Nợ {r.debitAccount} / Có {r.creditAccount})</option>)}
      </select></>
  );
  return <>
    <fieldset className="full kk-grid" disabled={!open}>
      <label>Số quyết định</label><input className="input mono" value={no} onChange={(e) => setNo(e.target.value)} />
      <label title="Ngày của phiếu kế toán tất toán">Ngày quyết định</label><NgayInput className="input" value={date} onChange={(e) => setDate(e.target.value)} />
      <label>Người ký</label><input className="input" value={signer} onChange={(e) => setSigner(e.target.value)} />
      {sel('compensate', 'Lý do: bồi thường', 'KKBT', 'Thiếu kiểm kê — cá nhân bồi thường (Nợ 1388 / Có 1381)')}
      {sel('expense', 'Lý do: tính vào chi phí', 'KKCP', 'Thiếu kiểm kê — tính vào chi phí (Nợ 632 / Có 1381)')}
      {sel('owned', 'Lý do: thừa thuộc DN', 'KKTN', 'Thừa kiểm kê — thuộc doanh nghiệp (Nợ 3381 / Có 711)')}
    </fieldset>
    <div className="full muted" style={{ fontSize: 12 }}>
      Giá trị = số lượng × đơn giá bình quân tháng {v.countDate.slice(5, 7)}/{v.countDate.slice(0, 4)} (tính giá vốn tháng trước). "Chưa rõ nguyên nhân" không tất toán — còn trên 1381 / 3381.
      "Do ghi thiếu phiếu nhập": không ghi 711, phần mềm bỏ phần thừa đó khỏi chứng từ điều chỉnh.
    </div>
    {v.status === 'settled' && <div className="full alert alert-ok">Đã ghi quyết định {v.decisionNo} ngày {viDate(v.decisionDate)}{v.journalDocKey ? ' — phiếu kế toán tất toán đã vào sổ.' : ' — không phát sinh bút toán.'}</div>}
    {open && <div className="full"><button className="btn btn-primary" disabled={busy || !no.trim()} onClick={() => onSave({ decisionNo: no.trim(), decisionDate: date, signer, reasons: { compensate: pick('compensate', 'KKBT') || undefined, expense: pick('expense', 'KKCP') || undefined, owned: pick('owned', 'KKTN') || undefined } })}>Ghi quyết định xử lý</button></div>}
  </>;
}

function DanExcel({ onOk, onCancel }: { onOk: (text: string) => void; onCancel: () => void }) {
  const [t, setT] = useState('');
  return (
    <HopThoaiChung hep title="Nhập kết quả kiểm kê từ Excel" onClose={onCancel} chanPhai={<><button className="btn btn-primary" disabled={!t.trim()} title={t.trim() ? undefined : 'Dán dữ liệu từ Excel trước'} onClick={() => onOk(t)}>Nhận</button><button className="btn" onClick={onCancel}>Huỷ</button></>}>
      <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Chép các cột theo thứ tự: <b>Mã hàng · Số lô · Số kiểm kê · Không đủ chất lượng · HSD thực tế</b> (ô trống được). Lô chưa có của mã đã có thì thêm dòng lô mới; mã không có trên biên bản thì báo, không thêm.</div>
      <textarea className="input" style={{ width: '100%' }} rows={10} autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder={'HANG01\tL01\t80\t2\nHANG01\tL02\t38\t\t15/12/2026'} />
    </HopThoaiChung>
  );
}
