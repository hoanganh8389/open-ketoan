// [2026-12-17 09:20 PM Nguyễn Văn Thủy] DM16-GON — Cơ cấu tổ chức kiểu đơn giản: MỘT bảng thụt cấp (đơn vị, phân kho, bộ phận), ít cột, ít chữ. Kiểu đầy đủ (Cây / Sơ đồ / Danh sách) giữ nguyên. (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, List, Network, Search, SquareMinus, SquarePlus, Users, Warehouse as WarehouseIcon, X } from 'lucide-react';
import { DataGrid, type Column } from '@/components/DataGrid';
import { NutTao } from '@/components/NutTao';
import { plain } from '@/components/pickers';
import { type CC, type HopThoai, ngung } from './du-lieu';
import { PhatSinhModal } from './PhatSinh';
// [2026-12-24 09:17 PM kiennt] BL-15 — mở Hồ sơ theo ngày từ menu dòng; người chỉ xem cũng mở được (đóng góp)
import { HoSoModal } from './HoSoDonVi';
import { SoDo } from './SoDo';

export interface DongGon { key: string; k: 'u' | 'w' | 'b'; code: string; name: string; donVi: string; sau: number; coCon: boolean; mo: boolean; cap: string; mst: string; mstTu: string; ngung: boolean }
export interface LocGon { q: string; kho: boolean; boPhan: boolean; hienNgung: boolean }

/** Trải cây thành các dòng thụt cấp: phân kho, bộ phận của đơn vị đứng trước đơn vị con. Đang tìm thì mở sẵn nhánh có kết quả, giữ các cấp trên. */
export function traiCay(cc: Pick<CC, 'units' | 'roots' | 'kids' | 'khoCua' | 'bpCua' | 'byCode' | 'bpSau' | 'xepCay' | 'pathOf'>, mo: Set<string>, o: LocGon): DongGon[] {
  const w = plain(o.q).split(/\s+/).filter(Boolean);
  const khop = (...s: string[]) => w.every((x) => plain(s.join(' ')).includes(x));
  const hien = (x: { code: string; isActive: boolean }) => o.hienNgung || !ngung(x);
  const khoCua = (c: string) => (o.kho ? (cc.khoCua.get(c) ?? []).filter((x) => hien(x) && (!w.length || khop(x.code, x.name))) : []);
  const bpCua = (c: string) => (o.boPhan ? cc.xepCay((cc.bpCua.get(c) ?? []).filter((x) => hien(x) && (!w.length || khop(x.code, x.name)))) : []);
  let giu: Set<string> | null = null;
  if (w.length) {
    giu = new Set();
    for (const u of cc.units) if (hien(u) && (khop(u.code, u.name, u.taxCode, u.levelLabel) || khoCua(u.code).length || bpCua(u.code).length)) for (const x of cc.pathOf(u)) giu.add(x.code);
  }
  const out: DongGon[] = [];
  const di = (list: CC['units'], sau: number) => {
    for (const u of list) {
      if (giu ? !giu.has(u.code) : !hien(u)) continue;
      const con = (cc.kids.get(u.code) ?? []).filter((x) => (giu ? giu.has(x.code) : hien(x)));
      const kho = khoCua(u.code), bp = bpCua(u.code);
      const coCon = con.length + kho.length + bp.length > 0;
      const dangMo = coCon && (giu ? true : mo.has(u.code));
      out.push({ key: `u:${u.code}`, k: 'u', code: u.code, name: u.name, donVi: u.code, sau, coCon, mo: dangMo, cap: u.levelLabel || `Cấp ${u.level}`, mst: u.taxUsed, mstTu: u.taxFrom ? cc.byCode.get(u.taxFrom)?.name ?? u.taxFrom : '', ngung: ngung(u) });
      if (!dangMo) continue;
      for (const x of kho) out.push({ key: `w:${x.code}`, k: 'w', code: x.code, name: x.name, donVi: u.code, sau: sau + 1, coCon: false, mo: false, cap: 'Phân kho', mst: '', mstTu: '', ngung: ngung(x) });
      for (const x of bp) out.push({ key: `d:${x.code}`, k: 'b', code: x.code, name: x.name, donVi: u.code, sau: sau + 1 + cc.bpSau(x), coCon: false, mo: false, cap: 'Bộ phận', mst: '', mstTu: '', ngung: ngung(x) });
      di(con, sau + 1);
    }
  };
  di(cc.roots, 0);
  return out;
}

export function BangGon({ cc, sel, canWrite, mo }: { cc: CC; sel: string | null; canWrite: boolean; mo: (h: HopThoai) => void }) {
  const [loc, setLoc] = useState<LocGon>({ q: '', kho: false, boPhan: false, hienNgung: false });
  const [nhanh, setNhanh] = useState<Set<string>>(() => new Set(cc.roots.filter((u) => cc.kids.get(u.code)?.length).map((u) => u.code)));
  // Vừa lưu một đơn vị: mở các cấp trên để thấy ngay dòng đó.
  useEffect(() => {
    const u = sel ? cc.byCode.get(sel) : null;
    if (u) setNhanh((o) => new Set([...o, ...cc.pathOf(u).slice(0, -1).map((x) => x.code)]));
  }, [sel, cc]);
  const [soDo, setSoDo] = useState(false);
  const [phatSinh, setPhatSinh] = useState<DongGon | null>(null);
  const [hoSo, setHoSo] = useState<DongGon | null>(null);
  const [menu, setMenu] = useState<{ d: DongGon; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!menu) return;
    const dong = (e: Event) => { if (!(e.target as HTMLElement).closest?.('.ccg-menu')) setMenu(null); };
    document.addEventListener('mousedown', dong); document.addEventListener('scroll', dong, true);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('scroll', dong, true); };
  }, [menu]);
  const rows = useMemo(() => traiCay(cc, nhanh, loc), [cc, nhanh, loc]);
  const bat = (c: string) => setNhanh((o) => { const s = new Set(o); if (!s.delete(c)) s.add(c); return s; });
  const sua = (d: DongGon) => {
    if (!canWrite) { setPhatSinh(d); return; }
    mo(d.k === 'u' ? { loai: 'donvi', code: d.code, cha: null } : d.k === 'w' ? { loai: 'kho', code: d.code, donVi: d.donVi } : { loai: 'bophan', code: d.code, donVi: d.donVi });
  };
  const chay = (f: () => void) => () => { setMenu(null); f(); };
  const khongLoc = { noFilter: true, noSort: true };
  const cot: Column<DongGon>[] = [
    { key: 'code', header: 'Mã đơn vị', width: 230, ...khongLoc, render: (d) => (
      <span className="ccg-ma" style={{ paddingLeft: d.sau * 20 }}>
        {d.coCon ? <button type="button" className="ccg-tog" aria-expanded={d.mo} title={d.mo ? 'Thu gọn' : 'Mở ra'} disabled={!!loc.q.trim()} onClick={(e) => { e.stopPropagation(); bat(d.code); }} onDoubleClick={(e) => e.stopPropagation()}>{d.mo ? <SquareMinus size={15} /> : <SquarePlus size={15} />}</button> : <span className="ccg-tog" />}
        {d.code}
      </span>) },
    { key: 'name', header: 'Tên đơn vị', width: 340, ...khongLoc, render: (d) => <span className="ccg-ten">{d.k === 'w' && <WarehouseIcon size={14} />}{d.k === 'b' && <Users size={14} />}{d.name}</span> },
    { key: 'cap', header: 'Cấp tổ chức', width: 150, ...khongLoc },
    { key: 'mst', header: 'Mã số thuế', width: 150, ...khongLoc, render: (d) => <span className={d.mstTu ? 'ccg-mo' : undefined} title={d.mstTu ? `Theo ${d.mstTu}` : undefined}>{d.mst}</span> },
    { key: 'tt', header: 'Trạng thái', width: 140, ...khongLoc, value: (d) => (d.ngung ? 'Ngừng hoạt động' : 'Đang hoạt động') },
    { key: '_cn', header: 'Chức năng', width: 110, ...khongLoc, noExport: true, ghim: 'phai', value: () => '', render: (d) => (
      <span className="ccg-cn">
        <button type="button" className="ccm-link" onClick={(e) => { e.stopPropagation(); sua(d); }}>{canWrite ? 'Sửa' : 'Phát sinh'}</button>
        {!canWrite && d.k === 'u' && <button type="button" className="ccm-link" onClick={(e) => { e.stopPropagation(); setHoSo(d); }}>Hồ sơ</button>}
        {canWrite && <button type="button" className="ccm-link ccg-mui" aria-label={`Thao tác khác với ${d.name}`} title="Thao tác khác" onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ d, x: window.innerWidth - r.right, y: Math.min(r.bottom + 4, window.innerHeight - 200) }); }}><ChevronDown size={15} /></button>}
      </span>) },
  ];
  const goc = cc.roots[0]?.code ?? null;
  const coNhanh = cc.units.filter((u) => cc.kids.get(u.code)?.length || cc.khoCua.get(u.code)?.length || cc.bpCua.get(u.code)?.length).map((u) => u.code);
  const daMo = nhanh.size > cc.roots.length;
  const dem = rows.filter((d) => d.k === 'u').length;
  const tick = (k: 'kho' | 'boPhan' | 'hienNgung', nhan: string) => <label className="checkbox"><input type="checkbox" checked={loc[k]} onChange={(e) => setLoc((x) => ({ ...x, [k]: e.target.checked }))} /> {nhan}</label>;
  return (
    <div className="ccm-the-trang ccg">
      <div className="ccg-thanh">
        {canWrite && <NutTao onClick={() => mo({ loai: 'donvi', code: null, cha: goc })} menu={[{ key: 'kho', label: 'Thêm phân kho', onClick: () => mo({ loai: 'kho', code: null, donVi: goc }) }, { key: 'bp', label: 'Thêm bộ phận', onClick: () => mo({ loai: 'bophan', code: null, donVi: goc }) }]}>Thêm</NutTao>}
        <button type="button" className="btn btn-sm" onClick={() => setSoDo((x) => !x)}>{soDo ? <List size={15} /> : <Network size={15} />} {soDo ? 'Xem bảng' : 'Xem sơ đồ'}</button>
        {!soDo && <><div className="ccm-tim"><Search size={15} /><input placeholder="Tìm kiếm" aria-label="Tìm theo mã, tên, MST" value={loc.q} onChange={(e) => setLoc((x) => ({ ...x, q: e.target.value }))} />{loc.q && <button type="button" onClick={() => setLoc((x) => ({ ...x, q: '' }))} title="Xoá ô tìm"><X size={13} /></button>}</div>
        <span className="spacer" />
        {tick('kho', 'Phân kho')}{tick('boPhan', 'Bộ phận')}{tick('hienNgung', 'Ngừng hoạt động')}
        <button type="button" className="ccm-link" onClick={() => setNhanh(new Set(daMo ? cc.roots.map((u) => u.code) : coNhanh))}>{daMo ? 'Thu gọn' : 'Mở rộng'}</button></>}
      </div>
      {soDo ? <SoDo gon cc={cc} sel={null} onChon={() => undefined} /> : <>
      <DataGrid compact rows={rows} columns={cot} rowKey={(d) => d.key} footerLabel={false} maxHeight="calc(100vh - 290px)" onRowDoubleClick={sua}
        rowClassName={(d) => `ccg-${d.k}${d.k === 'u' && d.coCon && cc.kids.get(d.code)?.length ? ' ccg-cha' : ''}${d.ngung ? ' ccg-ngung' : ''}`} emptyText={loc.q ? 'Không tìm thấy' : 'Chưa có đơn vị nào'} />
      <div className="ccg-chan">Đơn vị đang hiện: <b>{dem}</b> / {cc.units.length}</div></>}
      {phatSinh && <PhatSinhModal khoa={phatSinh.key} ma={phatSinh.code} onClose={() => setPhatSinh(null)} />}
      {hoSo && <HoSoModal code={hoSo.code} name={hoSo.name} canWrite={canWrite} onClose={() => setHoSo(null)} />}
      {menu && (
        <div className="ccm-menu ccg-menu" style={{ position: 'fixed', right: menu.x, left: 'auto', top: menu.y }}>
          {menu.d.k === 'u' && <>
            <button type="button" onClick={chay(() => mo({ loai: 'donvi', code: null, cha: menu.d.code }))}>Thêm đơn vị con</button>
            <button type="button" onClick={chay(() => mo({ loai: 'kho', code: null, donVi: menu.d.code }))}>Thêm phân kho</button>
            <button type="button" onClick={chay(() => mo({ loai: 'bophan', code: null, donVi: menu.d.code }))}>Thêm bộ phận</button>
          </>}
          {menu.d.k === 'u' && <button type="button" onClick={chay(() => setHoSo(menu.d))}>Xem hồ sơ theo ngày</button>}
          <button type="button" onClick={chay(() => setPhatSinh(menu.d))}>Xem dữ liệu phát sinh</button>
          <button type="button" onClick={chay(() => mo({ loai: 'xoa', key: menu.d.key, ten: menu.d.name, ma: menu.d.code }))}>Xoá</button>
        </div>
      )}
    </div>
  );
}
