// [2026-12-10 kiennt] NT-KHO-012 — phiếu đề nghị điều chuyển theo khung phiếu chung (như KHO01): hộp toàn màn (xem trước, Sửa mới sửa), Thông tin phiếu ·
//   Hàng hoá (BangDong, thêm hàng bằng ô gõ mã rồi Enter); tiêu đề chỉ loại phiếu + số; Duyệt / Từ chối / Huỷ hỏi bằng hoiXacNhan / hoiNhap (đóng góp)
// [2026-12-10 kiennt] NT-KHO-013 — Duyệt · Duyệt kiêm tạo phiếu chuyển kho · Tạo phiếu chuyển kho (đề nghị Đã duyệt): lập KHO01 nháp rồi mở ở Chuyển kho để sửa;
//   ô Kho nhập (kho của chi nhánh nhận, mặc định kho mặc định) (đóng góp)
/**
 * Một đề nghị điều chuyển (KHO04): lập / sửa đề nghị Chờ duyệt, xem đề nghị đã xử lý; người duyệt Duyệt (lập phiếu KHO01) / Từ chối;
 * người lập Huỷ đề nghị đang chờ. Máy chủ kiểm lại tồn kho xuất, chi nhánh nhận (cùng cấp hoặc cấp trên theo cơ cấu), quyền.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { useScreenActions } from '@/lib/screenActions';
import { BranchPicker } from '@/components/filters';
import { ItemPicker } from '@/components/pickers';
import { NumInput } from '@/components/ui';
import { NgayInput } from '@/components/NgayInput';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { BlockedHint } from '@/components/BlockedHint';
import { KhungThongTin, NhomThongTin, PhanPhieu, ThanhBang } from '@/components/khung/DauPhieu';
import { BangDong } from '@/components/khung/BangDong';
import { hoiNhap, hoiXacNhan } from '@/components/khung/HopXacNhan';
import { DN_STATUS, chuyenKhoUrl, dnApi, hoiTaoPhieu, qtyText, type DeNghi, type DnInput } from './api';
import '../chuyen-kho/chuyen-kho.css'; // .ck-over: số vượt tồn tô đỏ, như KHO01

interface Dong { key: string; sku: string; name: string; unit: string; qty: number; note: string; lotNo: string; expDate: string }
let seq = 0;
const khoaMoi = () => `d${++seq}`;
const tuPhieu = (p: DeNghi): Dong[] => p.lines.map((l) => ({ key: khoaMoi(), sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, note: l.note, lotNo: l.lotNo, expDate: l.expDate ?? '' }));
/** Lỗi máy chủ theo ô (details.findings) → câu báo. */
const loiTheoO = (err: unknown): string[] =>
  ((err as { details?: { findings?: { field?: string; title?: string }[] } } | null)?.details?.findings ?? []).map((x) => x.title ?? '').filter(Boolean);

export function DeNghiForm({ phieu, chiNhanhLoc, onClose, onDone }: {
  phieu: DeNghi | null; chiNhanhLoc: string; onClose: () => void;
  /** Xong một thao tác: phiếu sau thao tác (null = đóng) + câu báo. */
  onDone: (p: DeNghi | null, msg: string) => void;
}) {
  const tt = useScreenActions('de-nghi-dieu-chuyen.phieu');
  const nav = useNavigate();
  const isNew = !phieu;
  const pending = isNew || phieu.status === 'pending';
  const editable = pending && tt.create;
  const [branch, setBranch] = useState(phieu?.branchCode ?? (chiNhanhLoc && chiNhanhLoc !== '-' ? chiNhanhLoc.split(',')[0] ?? '' : ''));
  const [toBranch, setToBranch] = useState(phieu?.toBranchCode ?? '');
  const [toWh, setToWh] = useState(phieu?.toWarehouseCode ?? '');
  const [partnerCode, setPartnerCode] = useState(phieu?.partner?.code ?? '');
  const [reasonCode, setReasonCode] = useState(phieu?.reasonCode ?? '');
  const [staffName, setStaffName] = useState(phieu?.staffName ?? '');
  const [note, setNote] = useState(phieu?.note ?? '');
  const [dong, setDong] = useState<Dong[]>(phieu ? tuPhieu(phieu) : []);
  const [pickKey, setPickKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);

  const dm = useQuery({ queryKey: ['dndc', 'danh-muc', branch], queryFn: () => dnApi.danhMuc(branch), enabled: !!branch, retry: false });
  const skus = useMemo(() => [...new Set(dong.map((r) => r.sku).filter(Boolean))].sort(), [dong]);
  const hang = useQuery({ queryKey: ['dndc', 'hang', branch, skus.join(',')], enabled: !!branch && skus.length > 0, retry: false, queryFn: () => dnApi.hang(branch, skus) });
  const info = new Map((hang.data ?? []).map((h) => [h.sku, h]));
  const canSo = new Map<string, number>();
  for (const r of dong) canSo.set(r.sku, (canSo.get(r.sku) ?? 0) + (r.qty || 0));
  const vuot = [...canSo].filter(([s, n]) => info.has(s) && n > info.get(s)!.stock).map(([s]) => s);
  const setDongI = (i: number, p: Partial<Dong>) => setDong((ds) => ds.map((d, j) => (j === i ? { ...d, ...p } : d)));
  /** Thêm mã từ ô gõ: trùng mã thì cộng 1. */
  const themMa = (sku: string) => {
    const s = sku.trim(); if (!s) return;
    setDong((ds) => (ds.some((d) => d.sku === s) ? ds.map((d) => (d.sku === s ? { ...d, qty: (d.qty || 0) + 1 } : d)) : [...ds, { key: khoaMoi(), sku: s, name: '', unit: '', qty: 1, note: '', lotNo: '', expDate: '' }]));
    setPickKey((k) => k + 1);
  };
  const nhanCn = dm.data?.receiveBranches ?? [];
  const khoNhan = (dm.data?.receiveWarehouses ?? []).filter((w) => w.branchCode === toBranch);
  /** Đổi chi nhánh nhận → kho nhập về kho mặc định của chi nhánh đó (một kho thì lấy kho đó). */
  const chonCnNhan = (c: string) => {
    setToBranch(c);
    const ws = (dm.data?.receiveWarehouses ?? []).filter((w) => w.branchCode === c);
    setToWh((ws.find((w) => w.isDefault) ?? (ws.length === 1 ? ws[0] : undefined))?.code ?? '');
  };

  const thieu = [
    !branch && 'Chưa chọn chi nhánh đề nghị',
    !toBranch && 'Chưa chọn chi nhánh nhận',
    !dong.length && 'Chưa có dòng hàng',
    dong.some((d) => !(d.qty > 0)) && 'Có dòng chưa nhập số lượng',
    vuot.length > 0 && `Vượt tồn kho xuất: ${vuot.join(', ')}`,
  ].filter(Boolean) as string[];

  const chay = async (fn: () => Promise<{ p: DeNghi | null; msg: string }>) => {
    setBusy(true); setLoi(null);
    try { const r = await fn(); onDone(r.p, r.msg); } catch (e) { const ct = loiTheoO(e); setLoi([errorText(e), ...ct].join(' — ')); } finally { setBusy(false); }
  };
  const ghi = () => chay(async () => {
    const body: DnInput = {
      ...(phieu ? { id: phieu.id, version: phieu.version } : {}), branchCode: branch, toBranchCode: toBranch, toWarehouseCode: toWh || undefined, partnerCode: partnerCode.trim() || undefined,
      reasonCode: reasonCode.trim() || undefined, staffName: staffName.trim() || undefined, note: note.trim() || undefined, source: 'ketoan',
      lines: dong.map((d) => ({ sku: d.sku, name: d.name || info.get(d.sku)?.name, unit: info.get(d.sku)?.unit || d.unit, qty: d.qty, note: d.note || undefined, lotNo: d.lotNo || undefined, expDate: d.expDate || undefined })),
    };
    const p = await dnApi.save(body);
    return { p, msg: phieu ? `Đã lưu đề nghị ${p.docNo}` : `Đã lập đề nghị ${p.docNo} — chờ duyệt` };
  });
  const duyet = async () => {
    if (!phieu || !(await hoiXacNhan({ tieuDe: `Duyệt đề nghị ${phieu.docNo}`, noiDung: 'Đề nghị chuyển sang Đã duyệt, chưa lập phiếu chuyển kho. Người có quyền lập phiếu chuyển kho bấm Tạo phiếu chuyển kho sau.', dongY: 'Duyệt' }))) return;
    void chay(async () => ({ p: await dnApi.duyet(phieu), msg: `Đã duyệt đề nghị ${phieu.docNo} — chưa lập phiếu chuyển kho` }));
  };
  /** Tạo phiếu KHO01 nháp (Chờ duyệt thì duyệt luôn) rồi mở phiếu ở Chuyển kho để sửa. */
  const taoPhieu = async (duyetLuon: boolean) => {
    if (!phieu || !(await hoiXacNhan(hoiTaoPhieu(phieu, duyetLuon)))) return;
    setBusy(true); setLoi(null);
    try {
      const x = await dnApi.taoPhieu(phieu);
      onDone(null, `${duyetLuon ? `Đã duyệt ${phieu.docNo}, ` : ''}lập phiếu chuyển kho nháp ${x.transfer.docNo}`);
      nav(chuyenKhoUrl(String(x.transfer.id)));
    } catch (e) { setLoi([errorText(e), ...loiTheoO(e)].join(' — ')); setBusy(false); }
  };
  const tuChoi = async () => {
    if (!phieu) return;
    const l = await hoiNhap({ tieuDe: `Từ chối đề nghị ${phieu.docNo}`, nhan: 'Lý do (gửi lại người lập)', toiThieu: 5, dongY: 'Từ chối', nguyHiem: true });
    if (l !== null) void chay(async () => ({ p: await dnApi.reject(phieu, l), msg: `Đã từ chối đề nghị ${phieu.docNo}` }));
  };
  const huy = async () => {
    if (!phieu || !(await hoiXacNhan({ tieuDe: `Huỷ đề nghị ${phieu.docNo}`, noiDung: 'Đề nghị đang chờ duyệt sẽ chuyển sang Đã huỷ, giữ để tra cứu.', dongY: 'Huỷ đề nghị', huy: 'Không', nguyHiem: true }))) return;
    void chay(async () => ({ p: await dnApi.cancel(phieu), msg: `Đã huỷ đề nghị ${phieu.docNo}` }));
  };

  const coDuyet = !!phieu && pending && tt.approve;
  const daDuyet = !!phieu && phieu.status === 'approved' && !phieu.transfer && tt.approve;
  const lapDuoc = !!dm.data?.canCreateTransfer;
  const lyDoLap = busy ? 'Đang ghi…' : lapDuoc ? '' : 'Cần thêm quyền Lập phiếu chuyển kho (KHO01)';
  const ketQua = phieu?.status === 'converted' && phieu.transfer ? `Đã lập phiếu chuyển kho ${phieu.transfer.docNo}${phieu.decidedByName ? ` · ${phieu.decidedByName}` : ''}`
    : phieu?.status === 'approved' && !phieu.transfer ? `Đã duyệt, chưa lập phiếu chuyển kho${phieu.decidedByName ? ` · ${phieu.decidedByName}` : ''}`
    : phieu?.status === 'rejected' ? `Từ chối: ${phieu.rejectReason ?? ''}${phieu.decidedByName ? ` · ${phieu.decidedByName}` : ''}`
      : phieu?.status === 'cancelled' ? `Đã huỷ${phieu.cancelReason ? `: ${phieu.cancelReason}` : ''}${phieu.decidedByName ? ` · ${phieu.decidedByName}` : ''}` : '';
  const tenCn = (c: string) => nhanCn.find((b) => b.code === c)?.name ?? (c === phieu?.toBranchCode ? phieu.toBranchName : '');

  return (
    <HopThoaiChung toanMan onClose={onClose} title={<>Đề nghị điều chuyển {phieu?.docNo && <span className="mono">{phieu.docNo}</span>}</>}
      // Duyệt / Từ chối / Huỷ chỉ khi đang XEM (đề nghị đã ghi) — đang sửa thì Ghi trước rồi mới duyệt
      xem={{ viewFirst: !isNew, viewActions: <>
        {coDuyet && <button className="btn btn-primary" data-view-ok disabled={busy} title={busy ? 'Đang ghi…' : 'Duyệt đề nghị — chưa lập phiếu chuyển kho'} onClick={() => void duyet()}>Duyệt</button>}
        {coDuyet && <button className="btn" data-view-ok disabled={busy || !lapDuoc} title={lyDoLap || 'Duyệt và lập phiếu chuyển kho KHO01 nháp, mở ra để sửa rồi Ghi và duyệt xuất'} onClick={() => void taoPhieu(true)}>Duyệt kiêm tạo phiếu chuyển kho</button>}
        {daDuyet && <button className="btn btn-primary" data-view-ok disabled={busy || !lapDuoc} title={lyDoLap || 'Lập phiếu chuyển kho KHO01 nháp, mở ra để sửa rồi Ghi và duyệt xuất'} onClick={() => void taoPhieu(false)}>Tạo phiếu chuyển kho</button>}
        {(coDuyet || daDuyet) && <button className="btn" data-view-ok disabled={busy} title="Từ chối đề nghị (lý do bắt buộc)" onClick={() => void tuChoi()}>Từ chối</button>}
        {phieu?.transfer && <button className="btn btn-primary" data-view-ok title={`Mở phiếu chuyển kho ${phieu.transfer.docNo} ở KHO01 — nháp thì sửa / Duyệt xuất, đã xuất thì theo dõi nhận hàng`}
          onClick={() => { onClose(); nav(chuyenKhoUrl(phieu.transfer!.id)); }}>Mở phiếu chuyển kho {phieu.transfer.docNo}</button>}
        {!isNew && editable && <button className="btn" data-view-ok disabled={busy} title="Huỷ đề nghị đang chờ duyệt" onClick={() => void huy()}>Huỷ đề nghị</button>}
      </> }}
      chanPhai={<>
        {editable && <button className="btn btn-primary" disabled={busy || thieu.length > 0} title={busy ? 'Đang ghi…' : thieu.join('; ') || 'Lưu đề nghị (Chờ duyệt) — máy chủ kiểm lại tồn kho xuất'} onClick={() => void ghi()}>Ghi</button>}
        <button className="btn" onClick={onClose}>Đóng</button>
      </>}>
      {loi && <div className="alert alert-bad">{loi}</div>}
      {dm.error && <div className="alert alert-bad">{errorText(dm.error)}</div>}
      <div className="ph-the-gop">
        <KhungThongTin khoa={!editable} tomTat={[['Số', phieu?.docNo || 'đề nghị mới'], ['Ngày', phieu?.docDate ?? today()], ['Xuất', [branch, dm.data?.warehouseCode].filter(Boolean).join(' · ')], ['Nhận', [toBranch, toWh].filter(Boolean).join(' · ')], ['Trạng thái', phieu ? DN_STATUS[phieu.status] : ''], ['Ghi chú', note]]}>
          <NhomThongTin ten="Điều chuyển" className="nhom-ncc">
            <div className="field"><label title="Chi nhánh xuất hàng; kho xuất = kho mặc định của chi nhánh">Chi nhánh đề nghị</label>
              <BlockedHint blocked={phieu || !editable ? { why: phieu ? 'Đề nghị đã ghi — không đổi chi nhánh đề nghị' : 'Chưa có quyền lập đề nghị', fix: phieu ? 'Huỷ đề nghị rồi lập đề nghị mới cho chi nhánh khác' : 'Xin quyền Lập đề nghị điều chuyển (HT12)' } : null}>
                <BranchPicker value={branch} activeOnly onChange={(c) => { setBranch(c); setToBranch(''); setToWh(''); }} /></BlockedHint></div>
            <div className="field"><label title="Kho mặc định của chi nhánh đề nghị">Kho xuất</label><input className="input mono" readOnly value={dm.data?.warehouseCode ?? ''} /></div>
            <div className="field"><label title="Cùng cấp hoặc chi nhánh cấp trên theo cơ cấu tổ chức">Chi nhánh nhận</label>
              <select className="input" value={toBranch} disabled={!editable} title={editable ? undefined : 'Đề nghị đã xử lý hoặc chưa có quyền sửa — không đổi chi nhánh nhận'} onChange={(e) => chonCnNhan(e.target.value)}>
                <option value="">{branch ? '— Chọn chi nhánh nhận —' : 'Chọn chi nhánh đề nghị trước'}</option>
                {nhanCn.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}{b.isParent ? ' (cấp trên)' : ''}</option>)}
                {toBranch && !nhanCn.some((b) => b.code === toBranch) && <option value={toBranch}>{toBranch} — {tenCn(toBranch)}</option>}
              </select></div>
            <div className="field"><label title="Kho của chi nhánh nhận sẽ nhập hàng; phiếu chuyển kho lập theo kho này">Kho nhập</label>
              <select className="input mono" value={toWh} disabled={!editable || !toBranch}
                title={!editable ? 'Đề nghị đã xử lý hoặc chưa có quyền sửa — không đổi kho nhập' : !toBranch ? 'Chọn chi nhánh nhận trước' : undefined} onChange={(e) => setToWh(e.target.value)}>
                <option value="">{toBranch ? '— Kho mặc định —' : 'Chọn chi nhánh nhận trước'}</option>
                {khoNhan.map((w) => <option key={w.code} value={w.code}>{w.code} — {w.name}{w.isDefault ? ' (mặc định)' : ''}</option>)}
                {toWh && !khoNhan.some((w) => w.code === toWh) && <option value={toWh}>{toWh}</option>}
              </select></div>
            <div className="field span4"><label>Ghi chú</label><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          </NhomThongTin>
          <NhomThongTin ten="Chứng từ" className="nhom-ct">
            <div className="field"><label>Số đề nghị</label><input className="input mono" readOnly value={phieu?.docNo ?? ''} placeholder="Tự sinh" /></div>
            <div className="field"><label>Ngày đề nghị</label><input className="input" readOnly value={phieu?.docDate ?? today()} /></div>
            <div className="field"><label>Trạng thái</label><input className="input" readOnly title={ketQua || undefined} value={phieu ? DN_STATUS[phieu.status] : 'Mới'} /></div>
            <div className="field"><label title="Mã khách hàng liên quan (nếu có)">Khách hàng</label><input className="input mono" value={partnerCode} onChange={(e) => setPartnerCode(e.target.value)} /></div>
            <div className="field"><label title="Mã lý do — gửi sang phiếu KHO01 khi duyệt">Lý do</label><input className="input mono" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)} /></div>
            <div className="field"><label>Nhân viên</label><input className="input" value={staffName} onChange={(e) => setStaffName(e.target.value)} /></div>
            {ketQua && <div className="field span2"><label>Kết quả</label><input className="input" readOnly value={ketQua} title={ketQua} /></div>}
          </NhomThongTin>
        </KhungThongTin>
        <PhanPhieu ten="Hàng hoá" so={dong.length} khongDau>
          <ThanhBang trai={editable && <div style={{ width: 300 }} title={branch ? 'Gõ mã / tên / mã vạch rồi Enter để thêm dòng; trùng mã thì cộng số lượng' : 'Chọn chi nhánh đề nghị trước'}>
            {branch ? <ItemPicker key={pickKey} stockBranch={branch} stockWarehouse={dm.data?.warehouseCode ?? ''} value="" onChange={themMa} placeholder="Thêm hàng: mã / tên / mã vạch" />
              : <input className="input" disabled title="Chọn chi nhánh đề nghị trước" placeholder="Thêm hàng: mã / tên / mã vạch" />}
          </div>} />
          <BangDong<Dong> rows={dong} rowKey={(d) => d.key} khoa={!editable && 'Đề nghị đã xử lý — không sửa được'} dinhCotCuoi rongToiThieu={1000}
            trong={editable ? 'Chưa có dòng hàng — gõ mã hàng ở ô Thêm hàng rồi Enter' : 'Không có dòng hàng'} cot={[
              { key: 'stt', ten: '#', o: (_, i) => i + 1, cong: String(dong.length) },
              { key: 'sku', ten: 'Mã hàng', oClass: () => 'mono', o: (d) => d.sku },
              { key: 'name', ten: 'Tên hàng', rong: 220, o: (d) => info.get(d.sku)?.name || d.name },
              { key: 'unit', ten: 'ĐVT', title: 'Đơn vị tính tồn kho', o: (d) => info.get(d.sku)?.unit || d.unit },
              { key: 'ton', ten: 'Tồn', so: true, title: `Tồn kho xuất ${dm.data?.warehouseCode ?? ''} của chi nhánh đề nghị. Đỏ = cả đề nghị vượt tồn`,
                oClass: (d) => (vuot.includes(d.sku) ? 'ck-over' : undefined), o: (d) => (hang.isFetching && !info.has(d.sku) ? '…' : qtyText(info.get(d.sku)?.stock)) },
              { key: 'qty', ten: 'Số lượng', so: true, rong: 90, o: (d, i) => (editable ? <NumInput value={d.qty} onChange={(n) => setDongI(i, { qty: n ?? 0 })} /> : qtyText(d.qty)),
                cong: qtyText(dong.reduce((t, d) => t + (d.qty || 0), 0)) },
              { key: 'lot', ten: 'Số lô', rong: 110, o: (d, i) => (editable ? <input className="input mono" value={d.lotNo} placeholder="không bắt buộc" onChange={(e) => setDongI(i, { lotNo: e.target.value.trim() })} /> : d.lotNo) },
              { key: 'exp', ten: 'Hạn dùng', rong: 120, o: (d, i) => (editable ? <NgayInput className="input" value={d.expDate} onChange={(e) => setDongI(i, { expDate: e.target.value })} /> : d.expDate) },
              { key: 'note', ten: 'Ghi chú', rong: 160, o: (d, i) => (editable ? <input className="input" value={d.note} onChange={(e) => setDongI(i, { note: e.target.value })} /> : d.note) },
              { key: 'xoa', ten: '', an: !editable, o: (_, i) => <button type="button" className="btn btn-xs" title="Bỏ dòng" onClick={() => setDong((ds) => ds.filter((_, j) => j !== i))}>×</button> },
            ]} />
          {editable && thieu.length > 0 && <div className="muted" style={{ fontSize: 12 }}>Chưa ghi được: {thieu.join(' · ')}</div>}
        </PhanPhieu>
      </div>
    </HopThoaiChung>
  );
}
