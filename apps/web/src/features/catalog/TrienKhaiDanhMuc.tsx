// [2026-12-23 11:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — công cụ ẩn ở DM11 (mở bằng mật khẩu) để triển khai danh mục cho đơn vị mới: cấp nhóm, nạp cây, nạp mặt hàng từ tệp cũ, làm mới (đóng góp)
/**
 * TRIỂN KHAI DANH MỤC — nút nhỏ mờ cạnh tiêu đề DM11 → hỏi mật khẩu → bốn thẻ làm theo thứ tự:
 *   1. Cấp nhóm hàng: số cấp, tên cấp, số ký tự mã hoá từng cấp (mã hàng = mã đủ các cấp + 3 số thứ tự).
 *   2. Nạp cây nhóm hàng: tệp có các cặp cột "Mã lớp n / Tên lớp n" (mã đầy đủ, vd 10 / 1001 / 100101…).
 *   3. Nạp mặt hàng: tệp tồn kho phần mềm cũ (Mã hàng, Mã vạch, Tên hàng, Nhóm hàng cũ) — ghép nhóm cũ sang nhóm mới,
 *      mã mới tự cấp, mã hàng + mã vạch cũ vào Barcode.
 *   4. Làm mới: xoá vĩnh viễn mặt hàng chưa dùng, nhóm hàng, bảng nhận diện mã hàng NCC — để nạp lại từ đầu.
 * Mỗi thẻ: Xem trước (bảng thay đổi) → Ghi. API: apps/api/src/modules/catalog/trien-khai.ts.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ErrorBox, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { plain } from '@/components/pickers';
import { capToiThieu, indexNhom, useCapNhom, useNhomHang, type CapNhom } from '@/components/CayNhomHang';

type Gui = <T>(p: string, body: Record<string, unknown>) => Promise<T>;
const num = (n: number) => n.toLocaleString('vi-VN');
const maHien = (code: string) => code.replace(/^N(?=[0-9A-Z])/, '');
const khoa = (s: string) => plain(s).replace(/[^a-z0-9]/g, '');

/** Nút ẩn: bấm → hỏi mật khẩu → mở công cụ. */
export function NutTrienKhai() {
  const { can } = useAuth();
  const [buoc, setBuoc] = useState<'dong' | 'mk' | 'mo'>('dong');
  const [mk, setMk] = useState('');
  const [err, setErr] = useState('');
  const mo = async () => {
    try { await api.post('/api/v1/catalog/deploy/unlock', { password: mk }); setErr(''); setBuoc('mo'); } catch (e) { setErr(errorText(e)); }
  };
  if (!can('settings:write')) return null;
  return (
    <>
      <button type="button" className="tk-an" aria-label="Cài đặt triển khai" onClick={() => setBuoc('mk')}><KeyRound size={13} /></button>
      {buoc === 'mk' && (
        <Modal small title="Cài đặt triển khai danh mục" onClose={() => setBuoc('dong')}
          footer={<><button className="btn" onClick={() => setBuoc('dong')}>Đóng</button><button className="btn btn-primary" disabled={!mk} title={!mk ? 'Nhập mật khẩu trước' : undefined} onClick={() => void mo()}>Mở</button></>}>
          <div className="full">
            <label className="field"><span>Mật khẩu</span>
              <input className="input" type="password" autoFocus value={mk} onChange={(e) => setMk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && mk) void mo(); }} /></label>
            <ErrorBox error={err || null} />
          </div>
        </Modal>
      )}
      {buoc === 'mo' && <CongCu matKhau={mk} onClose={() => { setBuoc('dong'); setMk(''); }} />}
    </>
  );
}

const THE = [['cap', '1. Cấp nhóm hàng'], ['cay', '2. Nạp cây nhóm hàng'], ['hang', '3. Nạp mặt hàng'], ['moi', '4. Làm mới (xoá)']] as const;

function CongCu({ matKhau, onClose }: { matKhau: string; onClose: () => void }) {
  const [the, setThe] = useState<(typeof THE)[number][0]>('cap');
  const qc = useQueryClient();
  const gui: Gui = async (p, body) => {
    const r = await api.post<never>(`/api/v1/catalog/deploy/${p}`, { ...body, password: matKhau });
    if (body.apply) { void qc.invalidateQueries({ queryKey: ['item-classes'] }); void qc.invalidateQueries({ queryKey: ['catalog'] }); void qc.invalidateQueries({ queryKey: ['products'] }); }
    return r;
  };
  return (
    <Modal wide title="Cài đặt triển khai danh mục" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        <div className="muted" style={{ fontSize: 12 }}>Thứ tự gợi ý khi triển khai đơn vị mới: 4 Làm mới → 1 Cấp nhóm → 2 Nạp cây → 3 Nạp mặt hàng. Sai thì làm mới rồi nạp lại.</div>
        <div className="tk-tab">{THE.map(([k, t]) => <button key={k} type="button" className={the === k ? 'on' : ''} onClick={() => setThe(k)}>{t}</button>)}</div>
        {the === 'cap' && <TheCap gui={gui} />}
        {the === 'cay' && <TheCay gui={gui} />}
        {the === 'hang' && <TheHang gui={gui} />}
        {the === 'moi' && <TheLamMoi gui={gui} />}
      </div>
    </Modal>
  );
}

/** Khung chung một bước: nút Xem trước / Ghi, lỗi, kết quả. */
function useBuoc<T>(chay: (apply: boolean) => Promise<T>) {
  const [xem, setXem] = useState<T | null>(null);
  const [daGhi, setDaGhi] = useState(false);
  const [err, setErr] = useState('');
  const [dang, setDang] = useState(false);
  const lam = async (apply: boolean) => {
    setDang(true); setErr('');
    try { setXem(await chay(apply)); setDaGhi(apply); } catch (e) { setErr(errorText(e)); } finally { setDang(false); }
  };
  const nut = (ghiDuoc: boolean, chu = 'Ghi') => (
    <div className="tk-buoc">
      <button type="button" className="btn" disabled={dang} title={dang ? 'Đang chạy — chờ xong' : undefined} onClick={() => void lam(false)}>Xem trước</button>
      <button type="button" className="btn btn-primary" disabled={dang || !xem || daGhi || !ghiDuoc} title={!xem ? 'Bấm Xem trước để kiểm thay đổi trước khi ghi' : undefined} onClick={() => void lam(true)}>{chu}</button>
      {dang && <span className="muted">Đang chạy…</span>}
      {daGhi && <span className="badge badge-green">Đã ghi</span>}
    </div>
  );
  return { xem, err, nut, datLai: () => { setXem(null); setDaGhi(false); } };
}

// ── 1. Cấp nhóm ───────────────────────────────────────────────────────────
const MAU_5_CAP: CapNhom = { lens: [2, 2, 2, 2, 2], names: ['Ngành hàng', 'Phân ngành', 'Nhóm hàng', 'Phân nhóm', 'Chủng loại'] };
function TheCap({ gui }: { gui: Gui }) {
  const dang = useCapNhom();
  const [cap, setCap] = useState<CapNhom>(dang);
  const b = useBuoc((apply) => gui<{ truoc: CapNhom; sau: CapNhom; nhomLech: number; viDuLech: { name: string; level: number; skuCode: string }[] }>('group-levels', { ...cap, apply }));
  const dat = (c: CapNhom) => { setCap(c); b.datLai(); };
  const soCap = (n: number) => dat({ lens: Array.from({ length: n }, (_, i) => cap.lens[i] ?? 2), names: Array.from({ length: n }, (_, i) => cap.names[i] ?? `Cấp ${i + 1}`) });
  // [2026-12-23 12:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — mã hàng = mã đủ các cấp + 3 số thứ tự (đóng góp)
  const viDu = cap.lens.map((n, i) => (i === 0 ? '1'.padEnd(n, '0') : '0'.repeat(n - 1) + '1')).join('') + '001';
  return (
    <>
      <div className="tk-buoc">
        <label>Số cấp <select className="select input" value={cap.lens.length} onChange={(e) => soCap(Number(e.target.value))}>{[3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <button type="button" className="btn btn-sm" onClick={() => dat(MAU_5_CAP)}>Dùng mẫu 5 cấp 2 · 2 · 2 · 2 · 2</button>
        <button type="button" className="btn btn-sm" onClick={() => dat({ lens: [2, 3, 1], names: ['Ngành hàng', 'Nhãn hàng', 'Nhóm hàng'] })}>Mẫu 3 cấp 2 · 3 · 1</button>
      </div>
      <div className="tk-cap">
        <b>Cấp</b><b>Tên cấp</b><b>Ký tự mã hoá</b>
        {cap.names.map((ten, i) => (
          <FragmentCap key={i} i={i} ten={ten} len={cap.lens[i]!}
            onTen={(v) => dat({ ...cap, names: cap.names.map((x, j) => (j === i ? v : x)) })}
            onLen={(v) => dat({ ...cap, lens: cap.lens.map((x, j) => (j === i ? v : x)) })} />
        ))}
      </div>
      <p className="muted" style={{ fontSize: 12 }}>Mã hàng = mã đủ {cap.lens.length} cấp + 3 số thứ tự — ví dụ <b className="mono">{viDu}</b> ({viDu.length} số; mã dài 10–12 số không dùng được vì trùng dáng mã biến thể). Khai mặt hàng phải chọn đủ tới cấp cuối (trừ nhóm mã linh động như Dịch vụ, CCDC).</p>
      {b.nut(true)}
      <ErrorBox error={b.err || null} />
      {b.xem && (
        <div className="tk-tom">
          <span>Đang: <b>{b.xem.truoc.lens.length} cấp ({b.xem.truoc.lens.join(' · ')})</b></span>
          <span>Sau: <b>{b.xem.sau.lens.length} cấp ({b.xem.sau.lens.join(' · ')})</b> — {b.xem.sau.names.join(' → ')} · mặt hàng chọn tới <b>cấp {capToiThieu(b.xem.sau)}</b></span>
          <span>Nhóm có mã hoá lệch độ dài mới: <b>{num(b.xem.nhomLech)}</b>{b.xem.nhomLech ? ' (nên Làm mới nhóm hàng trước)' : ''}</span>
        </div>
      )}
    </>
  );
}
function FragmentCap({ i, ten, len, onTen, onLen }: { i: number; ten: string; len: number; onTen: (v: string) => void; onLen: (v: number) => void }) {
  return (
    <>
      <span>Cấp {i + 1}</span>
      <input className="input" value={ten} maxLength={40} onChange={(e) => onTen(e.target.value)} />
      <input className="input mono" type="number" min={1} max={4} value={len} onChange={(e) => onLen(Number(e.target.value))} />
    </>
  );
}

// ── Đọc tệp Excel ─────────────────────────────────────────────────────────
interface Tep { ten: string; sheets: string[]; doc: (s: string) => string[][] }
async function moTep(f: File): Promise<Tep> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
  return { ten: f.name, sheets: wb.SheetNames, doc: (s) => XLSX.utils.sheet_to_json<string[]>(wb.Sheets[s]!, { header: 1, raw: false, defval: '' }).map((r) => r.map((x) => String(x ?? '').trim())) };
}
function ChonTep({ tep, onTep, sheet, onSheet }: { tep: Tep | null; onTep: (t: Tep) => void; sheet?: string; onSheet?: (s: string) => void }) {
  return (
    <div className="tk-buoc">
      <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) void moTep(f).then(onTep); e.target.value = ''; }} />
      {tep && <b>{tep.ten}</b>}
      {tep && onSheet && <select className="select input" value={sheet} onChange={(e) => onSheet(e.target.value)}>{tep.sheets.map((s) => <option key={s}>{s}</option>)}</select>}
    </div>
  );
}

// ── 2. Cây nhóm ───────────────────────────────────────────────────────────
interface DongCay { code: string; ma: string; name: string; level: number; skuCode: string; action: 'create' | 'rename' | 'same' | 'error'; ghiChu: string }
const NHAN_CAY: Record<DongCay['action'], ReactNode> = { create: <span className="badge badge-green">Tạo mới</span>, rename: <span className="badge badge-blue">Đổi tên</span>, same: <span className="muted">Giữ nguyên</span>, error: <span className="badge badge-red">Lỗi</span> };

/** Các cặp cột "Mã … / Tên …" liền nhau ở dòng tiêu đề → mọi nút (mã, tên) của tệp. */
function docCay(aoa: string[][]): { code: string; name: string }[] {
  const h = aoa.findIndex((r) => r.some((x, j) => /^mã/i.test(x) && /^tên/i.test(r[j + 1] ?? '')));
  if (h < 0) return [];
  const cap = aoa[h]!.map((x, j) => (/^mã/i.test(x) && /^tên/i.test(aoa[h]![j + 1] ?? '') ? j : -1)).filter((j) => j >= 0);
  const out = new Map<string, string>();
  for (const r of aoa.slice(h + 1)) for (const j of cap) if (r[j] && r[j + 1] && !out.has(r[j]!)) out.set(r[j]!, r[j + 1]!);
  return [...out].map(([code, name]) => ({ code, name }));
}
function TheCay({ gui }: { gui: Gui }) {
  const [tep, setTep] = useState<Tep | null>(null);
  const [sheet, setSheet] = useState('');
  const [chiDoi, setChiDoi] = useState(true);
  const nut = useMemo(() => (tep && sheet ? docCay(tep.doc(sheet)) : []), [tep, sheet]);
  const b = useBuoc((apply) => gui<{ taoMoi: number; doiTen: number; giuNguyen: number; loi: number; nhomCuConLai: number; rows: DongCay[] }>('tree', { rows: nut, apply }));
  const cot: Column<DongCay>[] = [
    { key: 'ma', header: 'Mã', width: 120, render: (d) => <span className="mono">{d.ma}</span> },
    { key: 'level', header: 'Cấp', width: 50, type: 'number' },
    { key: 'skuCode', header: 'Mã hoá', width: 70, render: (d) => <span className="mono">{d.skuCode}</span> },
    { key: 'name', header: 'Tên', width: 360 },
    { key: 'action', header: 'Thay đổi', width: 100, render: (d) => NHAN_CAY[d.action] },
    { key: 'ghiChu', header: 'Ghi chú', width: 280 },
  ];
  const dong = (b.xem?.rows ?? []).filter((d) => !chiDoi || d.action !== 'same');
  return (
    <>
      <ChonTep tep={tep} onTep={(t) => { setTep(t); setSheet(t.sheets[0] ?? ''); b.datLai(); }} sheet={sheet} onSheet={(s) => { setSheet(s); b.datLai(); }} />
      {tep && <div className="muted" style={{ fontSize: 12 }}>Đọc được {num(nut.length)} nút (các cặp cột "Mã … / Tên …"). Mã là mã đầy đủ từng cấp, vd 10 → 1001 → 100101.</div>}
      {b.nut(Boolean(b.xem && !b.xem.loi))}
      <ErrorBox error={b.err || null} />
      {b.xem && <>
        <div className="tk-tom">
          <span>Tạo mới <b>{num(b.xem.taoMoi)}</b></span><span>Đổi tên <b>{num(b.xem.doiTen)}</b></span><span>Giữ nguyên <b>{num(b.xem.giuNguyen)}</b></span>
          <span>Lỗi <b>{num(b.xem.loi)}</b></span>{b.xem.nhomCuConLai > 0 && <span className="text-warn">Còn {num(b.xem.nhomCuConLai)} nhóm cũ ngoài tệp — Làm mới để bỏ</span>}
          <label><input type="checkbox" checked={chiDoi} onChange={(e) => setChiDoi(e.target.checked)} /> Chỉ hiện dòng thay đổi</label>
        </div>
        <DataGrid gon rows={dong} rowKey={(d) => d.code} columns={cot} maxHeight="45vh" footerLabel={false} />
      </>}
    </>
  );
}

// ── 3. Mặt hàng ───────────────────────────────────────────────────────────
interface HangTep { row: number; oldSku: string; barcode: string; name: string; unit: string; nhomCu: string }
interface DongHang { row: number; oldSku: string; sku: string; name: string; unit: string; barcode: string; groupName: string; action: 'create' | 'skip' | 'error'; ghiChu: string[] }
/** Gợi ý ghép nhóm cũ (3 cấp) sang nút cấp 5 của cây mẫu ngành bán lẻ (mục "khác" của nhánh gần nhất) — sửa lại được trên bảng ghép. */
const GOI_Y: Record<string, string> = {
  hoaqua: '1001010201', raucuqua: '1001010101', dogiadung: '3002010106', luongthucthucpham: '2003030305', dauangiavi: '2003020107',
  suatuoisuabotsuachua: '2001020205', banhkeohoaquasay: '2001010111', hoachattayrua: '2006010112', thucphamtuoisong: '1001020401',
  chaypot: '3003010101', vattutieuhao: '3002010604', thucphamdonglanh: '1002020506', thucphamchebien: '1002040202', ruoubia: '2002010203',
  thucphamchucnang: '2002010701', bophomaitrungkem: '1002010102', hoamypham: '2005020211', tracafenuocngot: '2002010509', khangiay: '2007010103', taisancodinh: '3003010101',
};
function docHang(aoa: string[][]): HangTep[] {
  const h = aoa.findIndex((r) => r.some((x) => /^mã hàng$/i.test(x)) && r.some((x) => /^tên hàng$/i.test(x)));
  if (h < 0) return [];
  const hd = aoa[h]!;
  const o = (re: RegExp) => hd.findIndex((x) => re.test(x));
  const [cMa, cVach, cTen, cNhom, cDvt, cTon] = [o(/^mã hàng$/i), o(/^mã vạch/i), o(/^tên hàng$/i), o(/^nhóm hàng/i), o(/^(đvt|đơn vị)/i), o(/^tồn/i)];
  const o2 = { cMa, cVach, cTen, cNhom, cDvt, cTon };
  return aoa.slice(h + 1).map((r, i) => dongHang(r, h + i + 2, o2)).filter((x) => x.oldSku || x.name);
}
const oTep = (r: string[], j: number) => (j >= 0 ? r[j] ?? '' : '');
/** Một dòng tệp tồn kho: ĐVT trống mà tồn có số lẻ thì gợi ý Kg. */
function dongHang(r: string[], row: number, c: { cMa: number; cVach: number; cTen: number; cNhom: number; cDvt: number; cTon: number }): HangTep {
  const ton = Number(oTep(r, c.cTon).replace(',', '.'));
  const le = Number.isFinite(ton) && !Number.isInteger(ton);
  return { row, oldSku: oTep(r, c.cMa), barcode: oTep(r, c.cVach), name: oTep(r, c.cTen), nhomCu: oTep(r, c.cNhom), unit: oTep(r, c.cDvt) || (le ? 'Kg' : '') };
}
function TheHang({ gui }: { gui: Gui }) {
  const [tep, setTep] = useState<Tep | null>(null);
  const [sheet, setSheet] = useState('');
  const [dvt, setDvt] = useState('Cái');
  const [ghep, setGhep] = useState<Record<string, string>>({});
  const q = useNhomHang();
  const ix = useMemo(() => indexNhom(q.data), [q.data]);
  const hang = useMemo(() => (tep && sheet ? docHang(tep.doc(sheet)) : []), [tep, sheet]);
  const nhomCu = useMemo(() => { const m = new Map<string, number>(); for (const h of hang) m.set(h.nhomCu, (m.get(h.nhomCu) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }, [hang]);
  const capMin = capToiThieu(useCapNhom());
  const chonDuoc = useMemo(() => (q.data ?? []).filter((c) => ix.level(c.code) >= capMin && !c.flexibleCode).map((c) => ({ code: c.code, nhan: `${maHien(c.code)} · ${ix.path(c.code)}` })).sort((a, b) => a.nhan.localeCompare(b.nhan)), [q.data, ix, capMin]);
  const coMa = new Set(chonDuoc.map((x) => x.code));
  const nhomMoi = (cu: string) => ghep[cu] ?? (coMa.has(`N${GOI_Y[khoa(cu)] ?? ''}`) ? `N${GOI_Y[khoa(cu)]}` : '');
  const b = useBuoc((apply) => gui<{ taoMoi: number; boQua: number; loi: number; rows: DongHang[] }>('items', {
    apply, rows: hang.map((h) => ({ row: h.row, oldSku: h.oldSku, barcode: h.barcode, name: h.name, unit: h.unit || dvt, groupCode: nhomMoi(h.nhomCu) || h.nhomCu })),
  }));
  const cot: Column<DongHang>[] = [
    { key: 'row', header: 'Dòng', width: 55, type: 'number' },
    { key: 'oldSku', header: 'Mã cũ', width: 130, render: (d) => <span className="mono">{d.oldSku}</span> },
    { key: 'sku', header: 'Mã mới', width: 100, render: (d) => <span className="mono">{d.sku}</span> },
    { key: 'name', header: 'Tên hàng', width: 260 },
    { key: 'unit', header: 'ĐVT', width: 60 },
    { key: 'barcode', header: 'Barcode', width: 200, render: (d) => <span className="mono">{d.barcode}</span> },
    { key: 'groupName', header: 'Nhóm mới', width: 260 },
    { key: 'action', header: 'Kết quả', width: 80, render: (d) => (d.action === 'create' ? <span className="badge badge-green">Tạo mới</span> : d.action === 'skip' ? <span className="muted">Bỏ qua</span> : <span className="badge badge-red">Lỗi</span>) },
    { key: 'ghiChu', header: 'Ghi chú', width: 260, value: (d) => d.ghiChu.join('; ') },
  ];
  return (
    <>
      <ChonTep tep={tep} onTep={(t) => { setTep(t); setSheet(t.sheets.find((s) => /t[oổ]ng/i.test(plain(s))) ?? t.sheets[0] ?? ''); b.datLai(); }} sheet={sheet} onSheet={(s) => { setSheet(s); b.datLai(); }} />
      {tep && <div className="tk-buoc">
        <span className="muted" style={{ fontSize: 12 }}>{num(hang.length)} mặt hàng · {num(nhomCu.length)} nhóm cũ. Mã hàng + mã vạch cũ vào Barcode; tồn kho không nạp ở đây.</span>
        <label>ĐVT mặc định <input className="input" style={{ width: 90 }} value={dvt} onChange={(e) => { setDvt(e.target.value); b.datLai(); }} /></label>
      </div>}
      {nhomCu.length > 0 && (
        <div className="tk-cap" style={{ gridTemplateColumns: '240px 60px minmax(0, 640px)', maxWidth: 'none', marginBottom: 8 }}>
          <b>Nhóm cũ</b><b>Số MH</b><b>Ghép vào nhóm mới (cấp {capMin})</b>
          {nhomCu.map(([cu, n]) => (
            <FragmentGhep key={cu} cu={cu} n={n} value={nhomMoi(cu)} ds={chonDuoc} onChange={(v) => { setGhep({ ...ghep, [cu]: v }); b.datLai(); }} />
          ))}
        </div>
      )}
      {b.nut(Boolean(b.xem && b.xem.taoMoi > 0))}
      <ErrorBox error={b.err || null} />
      {b.xem && <>
        <div className="tk-tom"><span>Tạo mới <b>{num(b.xem.taoMoi)}</b></span><span>Bỏ qua (đã nạp) <b>{num(b.xem.boQua)}</b></span><span>Lỗi <b>{num(b.xem.loi)}</b> — dòng lỗi không ghi, các dòng khác vẫn ghi</span></div>
        <DataGrid gon rows={b.xem.rows} rowKey={(d) => String(d.row)} columns={cot} maxHeight="45vh" footerLabel={false} />
      </>}
    </>
  );
}
function FragmentGhep({ cu, n, value, ds, onChange }: { cu: string; n: number; value: string; ds: { code: string; nhan: string }[]; onChange: (v: string) => void }) {
  return (
    <>
      <span>{cu || '(trống)'}</span><span className="mono">{num(n)}</span>
      <select className="select input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— chưa ghép —</option>
        {ds.map((x) => <option key={x.code} value={x.code}>{x.nhan}</option>)}
      </select>
    </>
  );
}

// ── 4. Làm mới ────────────────────────────────────────────────────────────
interface KqLamMoi { hangXoa: number; hangGiu: number; nhomXoa: number; nhanDienXoa: number; viDuGiu: { sku: string; name: string; lyDo: string }[] }
function TheLamMoi({ gui }: { gui: Gui }) {
  const [chon, setChon] = useState({ items: true, groups: true, aliases: true });
  const [hieu, setHieu] = useState(false);
  const b = useBuoc((apply) => gui<KqLamMoi>('purge', { ...chon, apply }));
  const o = (k: keyof typeof chon, t: string) => <label><input type="checkbox" checked={chon[k]} onChange={(e) => { setChon({ ...chon, [k]: e.target.checked }); b.datLai(); }} /> {t}</label>;
  return (
    <>
      <div className="tk-buoc">{o('items', 'Xoá toàn bộ mặt hàng')}{o('groups', 'Xoá nhóm hàng (trừ nhóm cố định)')}{o('aliases', 'Xoá bảng nhận diện mã hàng NCC')}</div>
      <p className="muted" style={{ fontSize: 12 }}>Xoá vĩnh viễn, không vào thùng rác (dòng xoá được chép vào nhật ký kiểm toán). Mặt hàng đã có chứng từ, sổ, tồn kho thì giữ lại.</p>
      {b.xem && <label className="tk-buoc"><input type="checkbox" checked={hieu} onChange={(e) => setHieu(e.target.checked)} /> Tôi hiểu dữ liệu trên bị xoá vĩnh viễn</label>}
      {b.nut(hieu, 'Xoá vĩnh viễn')}
      <ErrorBox error={b.err || null} />
      {b.xem && <>
        <div className="tk-tom">
          <span>Mặt hàng xoá <b>{num(b.xem.hangXoa)}</b></span><span>Mặt hàng giữ (đã dùng) <b>{num(b.xem.hangGiu)}</b></span>
          <span>Nhóm hàng xoá <b>{num(b.xem.nhomXoa)}</b></span><span>Dòng nhận diện NCC xoá <b>{num(b.xem.nhanDienXoa)}</b></span>
        </div>
        {b.xem.viDuGiu.length > 0 && <DataGrid gon rows={b.xem.viDuGiu} rowKey={(d) => d.sku} maxHeight="30vh" footerLabel={false}
          columns={[{ key: 'sku', header: 'Mã giữ lại', width: 120 }, { key: 'name', header: 'Tên hàng', width: 300 }, { key: 'lyDo', header: 'Đang dùng ở', width: 200 }]} />}
      </>}
    </>
  );
}
