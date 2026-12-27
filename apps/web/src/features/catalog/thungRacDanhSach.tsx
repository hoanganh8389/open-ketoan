// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Xoá / Thùng rác / Xoá hết của danh mục theo khuôn MH11 (§3g) — Thùng rác thành lựa chọn "Đã xoá" trong Bộ lọc, Xoá / Khôi phục / Xoá vĩnh viễn thành việc trên dòng đã tích (đóng góp)
/**
 * THÙNG RÁC DANH MỤC theo khuôn MH11 — cùng API catalog-trash như `ThungRacDanhMuc` (0146), đổi chỗ đặt nút:
 *   const tr = useThungRacDanhSach('unit-names', 'Đơn vị tính');
 *   Bộ lọc:     <OXemThungRac value={bl.nhap.xem} onChange={(v) => bl.dat('xem', v)} so={tr.so} />  (bl có khoá `xem`, áp → tr.setXem)
 *   Đang dùng:  chon.thaoTac có {tr.nutXoa(ch.daChon.map(…), tatCa, ch.boChon)} — tích hết cả danh mục (ô tiêu đề) = "Xoá hết" cũ: hỏi mật khẩu.
 *   Đã xoá:     ThanhDanhSach chon={tr.chon}, bảng = tr.luoi(nb) — tích dòng → Khôi phục / Xoá vĩnh viễn (tích hết = Khôi phục hết / Xoá hết vĩnh viễn).
 * Dòng đang được chứng từ / sổ dùng thì máy chủ bỏ qua và báo lại danh sách.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ErrorBox, Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { useChonDong, type useNutBang } from '@/components/khung';
import { dateTime } from '@/lib/format';

type Res = { done: number; skipped: { key: string; reason: string }[]; keptItems?: number };
export type DongThungRac = { id: string; key: string; label: string; deletedBy: string; deletedAt: string };
export type XemThungRac = 'dung' | 'xoa';

const bao = (r: Res, viec: string) => {
  const bo = r.skipped.length ? `\nKhông làm được ${r.skipped.length} dòng:\n${r.skipped.slice(0, 15).map((s) => `• ${s.key}: ${s.reason}`).join('\n')}${r.skipped.length > 15 ? '\n…' : ''}` : '';
  const giu = r.keptItems ? `\n${r.keptItems} mặt hàng đã có chứng từ: giữ định danh (ngừng dùng), chỉ bỏ khỏi thùng rác.` : '';
  window.alert(`${viec} ${r.done} dòng.${bo}${giu}`);
};

/** Ô "Xem" trong ngăn Bộ lọc: Đang dùng · Đã xoá (thùng rác). */
export function OXemThungRac({ value, onChange, so }: { value: XemThungRac; onChange: (v: XemThungRac) => void; so?: number }) {
  return (
    <div className="field"><label>Xem</label>
      <select className="select input" value={value} onChange={(e) => onChange(e.target.value as XemThungRac)}>
        <option value="dung">Đang dùng</option>
        <option value="xoa">Đã xoá (thùng rác){so ? ` — ${so}` : ''}</option>
      </select>
    </div>
  );
}

export function useThungRacDanhSach(catalog: string, title: string) {
  const { can } = useAuth();
  const canWrite = can('catalog:write');
  const canPurge = can('settings:write');
  const qc = useQueryClient();
  const [xem, setXem] = useState<XemThungRac>('dung');
  const trash = useQuery({ queryKey: ['catalog-trash', catalog], queryFn: () => api.get<DongThungRac[]>('/api/v1/catalog-trash', { catalog }) });
  const rows = trash.data ?? [];
  const ch = useChonDong(rows, (r) => r.id);
  const xong = () => { ch.boChon(); void qc.invalidateQueries(); };
  const loi = (e: unknown) => window.alert(errorText(e));
  const xoaM = useMutation({ mutationFn: (b: { keys?: string[]; all?: boolean; password?: string }) => api.post<Res>('/api/v1/catalog-trash/trash', { catalog, ...b }), onSuccess: (r) => { bao(r, 'Đã chuyển vào thùng rác'); xong(); }, onError: loi });
  const restoreM = useMutation({ mutationFn: (b: { ids?: string[]; all?: boolean }) => api.post<Res>('/api/v1/catalog-trash/restore', { catalog, ...b }), onSuccess: (r) => { bao(r, 'Đã khôi phục'); xong(); }, onError: loi });
  const purgeM = useMutation({ mutationFn: (b: { ids?: string[]; all?: boolean; password?: string }) => api.post<Res>('/api/v1/catalog-trash/purge', { catalog, ...b }), onSuccess: (r) => { bao(r, 'Đã xoá vĩnh viễn'); xong(); }, onError: loi });
  const busy = xoaM.isPending || restoreM.isPending || purgeM.isPending;
  const dangXoa = xem === 'xoa';

  /** Xoá vào thùng rác (hỏi xác nhận); `tatCa` = đã tích mọi dòng của danh mục → xoá hết (mật khẩu), như nút Xoá hết cũ. */
  const xoa = (ds: { key: string; label?: string }[], tatCa: boolean, xongXoa?: () => void) => {
    if (tatCa) {
      const pw = window.prompt(`Xoá HẾT ${title} vào Thùng rác?\nNhập mật khẩu để xác nhận:`);
      if (pw) xoaM.mutate({ all: true, password: pw }, { onSuccess: () => xongXoa?.() });
      return;
    }
    if (!ds.length) return;
    const ten = ds.length === 1 ? `${ds[0]!.key}${ds[0]!.label ? ` - ${ds[0]!.label}` : ''}` : `${ds.length} dòng đã chọn`;
    if (window.confirm(`Xoá ${ten}?\nChuyển vào Thùng rác (khôi phục được).`)) xoaM.mutate({ keys: ds.map((d) => d.key) }, { onSuccess: () => xongXoa?.() });
  };
  /** Nút Xoá của thanh "Đã chọn". */
  const nutXoa = (ds: { key: string; label?: string }[], tatCa: boolean, xongXoa?: () => void) => (
    <button type="button" className="btn btn-sm" style={{ color: '#d92d20' }} disabled={!canWrite || !ds.length || busy}
      title={canWrite ? (tatCa ? `Xoá hết ${title} vào Thùng rác (cần mật khẩu) — để làm mới, nhập lại` : 'Chuyển các dòng đã chọn vào Thùng rác — vẫn lưu, khôi phục được') : 'Cần quyền ghi danh mục (catalog:write)'}
      onClick={() => xoa(ds, tatCa, xongXoa)}>{xoaM.isPending ? 'Đang xoá…' : 'Xoá'}</button>
  );

  const tatCaRac = ch.so > 0 && ch.so === rows.length;
  const thaoTac = (
    <>
      <button type="button" className="btn btn-sm" disabled={!canWrite || busy} title={canWrite ? 'Khôi phục các dòng đã chọn về danh mục' : 'Cần quyền ghi danh mục (catalog:write) để khôi phục'}
        onClick={() => {
          if (tatCaRac) { if (window.confirm(`Khôi phục hết ${rows.length} dòng?`)) restoreM.mutate({ all: true }); return; }
          if (ch.so === 1 || window.confirm(`Khôi phục ${ch.so} dòng đã chọn?`)) restoreM.mutate({ ids: ch.daChon.map((r) => r.id) });
        }}>Khôi phục</button>
      <button type="button" className="btn btn-sm" style={{ color: '#d92d20' }} disabled={!canPurge || busy} title={canPurge ? 'Bỏ hẳn khỏi dữ liệu — không khôi phục được' : 'Cần quyền quản trị'}
        onClick={() => {
          if (tatCaRac) { const pw = window.prompt(`Xoá HẾT VĨNH VIỄN ${rows.length} dòng trong thùng rác ${title}? Không khôi phục được.\nNhập mật khẩu:`); if (pw) purgeM.mutate({ all: true, password: pw }); return; }
          const ten = ch.so === 1 ? `${ch.daChon[0]!.key} - ${ch.daChon[0]!.label}` : `${ch.so} dòng đã chọn`;
          if (window.confirm(`Xoá vĩnh viễn ${ten}? Không khôi phục được.`)) purgeM.mutate({ ids: ch.daChon.map((r) => r.id) });
        }}>Xoá vĩnh viễn</button>
      {busy && <span className="muted">Đang làm…</span>}
    </>
  );

  const cot: Column<DongThungRac>[] = [
    ch.cot,
    { key: 'key', header: 'Mã', type: 'code', width: 160 },
    { key: 'label', header: 'Tên', width: 320 },
    { key: 'deletedAt', header: 'Xoá lúc', width: 150, value: (r) => dateTime(r.deletedAt) },
    { key: 'deletedBy', header: 'Người xoá', width: 140 },
  ];
  /** Bảng thùng rác thay bảng danh mục khi Bộ lọc chọn "Đã xoá". */
  const luoi = (nb: ReturnType<typeof useNutBang>) => (
    <>
      <ErrorBox error={trash.error ? errorText(trash.error) : null} />
      {trash.isLoading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey={`thung-rac-${catalog}`} exportName={`thung-rac-${catalog}`}
          rows={rows} rowKey={(r) => r.id} columns={cot} footerLabel={false} emptyText="Thùng rác trống." />
      )}
    </>
  );

  return { xem, setXem, dangXoa, so: rows.length, canWrite, busy, xoa, nutXoa, chon: { so: ch.so, boChon: ch.boChon, thaoTac }, luoi, refetch: () => trash.refetch() };
}
