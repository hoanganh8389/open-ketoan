// [2026-12-30 02:44 PM Nguyễn Văn Thủy] APPROVAL-FLOW — HT12 › Quy trình duyệt: mỗi loại chứng từ một dòng Lập → các cấp → Duyệt cuối.
//   Cấp duyệt khai trong code (tệp quyền); ở đây chỉ bật / tắt quy trình và từng cấp. Ai duyệt = vai trò được tích dòng "Duyệt cấp …" ở màn Vai trò (chỉ xem) (đóng góp)
// [2026-12-30 03:08 PM Nguyễn Văn Thủy] APPROVAL-FLOW — bỏ liệt kê vai trò; mỗi bước có nút "Người dùng liên quan", bấm mới tải người đang có quyền (kèm vai trò, nơi) (đóng góp)
// [2026-12-30 03:32 PM Nguyễn Văn Thủy] APPROVAL-FLOW — mọi thay đổi (bật / tắt, hạn mức) mở hộp nhỏ, bắt ghi lý do; hạn mức từng cấp sửa được (lưu CSDL, tệp quyền chỉ khởi tạo) (đóng góp)
/**
 * Quy trình duyệt. Đọc: GET /api/v1/approval-flows. Lưu: PUT /api/v1/approval-flows/:type { on, levels, amounts, reason }. Người dùng liên quan: GET /api/v1/approval-flows/people?permission=.
 */
import { useState, type ReactNode } from 'react';
import { ErrorBox, Loading, Modal, errorText, useApi, useKhoaQuyen, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';

interface Level { key: string; label: string; permission: string; minAmount?: number; defaultMinAmount?: number; on: boolean }
/** Một thay đổi đang chờ ghi lý do. `sua` = mã cấp đang sửa hạn mức. */
interface Doi { f: Flow; on: boolean; levels: Record<string, boolean>; amounts: Record<string, number>; selfApprove?: boolean; tieuDe: string; sua?: string }
interface Flow {
  type: string; label: string; moduleLabel: string; on: boolean; saved: boolean;
  // [2026-12-31 10:20 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — không có = loại chứng từ không áp luật người lập không tự duyệt
  selfApprove?: boolean;
  submit: { label: string; permission: string }; levels: Level[]; final: { label: string; permission: string; posts: boolean };
}
const tien = (n: number) => (n >= 1_000_000 && n % 1_000_000 === 0 ? `${(n / 1_000_000).toLocaleString('vi-VN')} triệu` : `${n.toLocaleString('vi-VN')} đ`);

interface Nguoi { userId: string; name: string; email: string | null; vaiTro: string }
/** Nút "Người dùng liên quan": bấm mới tải ai đang có quyền `k` (kèm vai trò, nơi). */
function NguoiLienQuan({ k }: { k: string }): ReactNode {
  const api = useApi();
  const [mo, setMo] = useState(false);
  const q = useQuery({ queryKey: ['phan-quyen', 'approval-people', k], enabled: mo, queryFn: () => api.get<{ items: Nguoi[] }>(`/api/v1/approval-flows/people?permission=${encodeURIComponent(k)}`) });
  return (
    <div>
      <button type="button" onClick={() => setMo((x) => !x)} style={{ fontSize: 12, background: 'none', border: 0, padding: 0, color: '#1a5fb4', cursor: 'pointer' }}>
        {mo ? '▾' : '▸'} Người dùng liên quan{q.data ? ` (${q.data.items.length})` : ''}
      </button>
      {mo ? (q.isLoading ? <div className="muted">Đang tải…</div> : q.error ? <div className="muted">{errorText(q.error)}</div>
        : !q.data?.items.length ? <div className="muted">Chưa ai có quyền này</div>
        : <div style={{ display: 'grid', gap: 2, marginTop: 2 }}>{q.data.items.map((n) => (
          <div key={n.userId} title={n.email ?? undefined}><b>{n.name}</b> <span className="muted">· {n.vaiTro}</span></div>
        ))}</div>) : null}
    </div>
  );
}

function Buoc({ nhan, phu, vai, tat, children }: { nhan: string; phu?: ReactNode; vai?: ReactNode; tat?: boolean; children?: ReactNode }) {
  return (
    <div style={{ border: '1px solid #dbe3ea', borderRadius: 6, padding: '6px 10px', minWidth: 150, maxWidth: 260, background: tat ? '#f8fafc' : '#fff', opacity: tat ? 0.55 : 1 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>{children}{nhan}</div>
      {phu ? <div className="muted" style={{ fontSize: 12 }}>{phu}</div> : null}
      {vai ? <div style={{ fontSize: 12, marginTop: 2 }}>{vai}</div> : null}
    </div>
  );
}
const Mui = () => <span className="muted" style={{ alignSelf: 'center' }}>→</span>;

export function QuyTrinhDuyetTab() {
  const api = useApi();
  const { t } = useT();
  const qc = useQueryClient();
  const khoa = useKhoaQuyen()('settings:write');
  const ds = useQuery({ queryKey: ['phan-quyen', 'approval-flows'], queryFn: () => api.get<{ items: Flow[] }>('/api/v1/approval-flows') });
  const [ban, setBan] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  // [2026-12-30 06:17 PM Nguyễn Văn Thủy] APPROVAL-FLOW — hook đặt trước lệnh return sớm (lỗi React #310 lần mở đầu) (đóng góp)
  const [doi, setDoi] = useState<Doi | null>(null);
  if (ds.isLoading) return <Loading />;
  if (ds.error) return <ErrorBox error={errorText(ds.error)} />;
  const items = ds.data?.items ?? [];

  const am = (f: Flow) => Object.fromEntries(f.levels.map((l) => [l.key, l.minAmount ?? 0]));
  const luu = async (d: Doi, reason: string) => {
    setBan(d.f.type); setLoi(null);
    try {
      await api.put(`/api/v1/approval-flows/${encodeURIComponent(d.f.type)}`, { type: d.f.type, on: d.on, levels: d.levels, amounts: d.amounts, ...(d.selfApprove === undefined ? {} : { selfApprove: d.selfApprove }), reason });
      await qc.invalidateQueries({ queryKey: ['phan-quyen', 'approval-flows'] });
      setDoi(null);
    } catch (e) { setLoi(errorText(e)); } finally { setBan(null); }
  };
  const lv = (f: Flow) => Object.fromEntries(f.levels.map((l) => [l.key, l.on]));
  const nhom = [...new Set(items.map((f) => f.moduleLabel))];

  return (
    <div className="card card-body">
      <div className="muted" style={{ marginBottom: 10 }}>
        Bật / tắt quy trình và từng cấp. Ai duyệt được một cấp = người có quyền của cấp đó (tích ở thẻ Danh sách vai trò, cột Duyệt).
      </div>
      {loi && !doi ? <ErrorBox error={loi} /> : null}
      {doi ? <HopDoi doi={doi} dang={ban === doi.f.type} loi={loi} onDoi={setDoi} onGhi={(r) => void luu(doi, r)} onHuy={() => { setDoi(null); setLoi(null); }} /> : null}
      {nhom.map((m) => (
        <div key={m} style={{ marginBottom: 14 }}>
          <div style={{ fontWeight: 700, color: '#0f7b6c', margin: '4px 0 6px' }}>{m}</div>
          {items.filter((f) => f.moduleLabel === m).map((f) => (
            <div key={f.type} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '8px 0', borderTop: '1px solid #eef2f6' }}>
              <label style={{ width: 230, flex: '0 0 230px', display: 'flex', gap: 8, alignItems: 'center', cursor: khoa ? 'default' : 'pointer' }} title={khoa ?? (f.on ? 'Tắt: chỉ còn Trình duyệt → Duyệt cuối' : 'Bật quy trình')}>
                <input type="checkbox" checked={f.on} disabled={!!khoa || ban === f.type} onChange={(e) => setDoi({ f, on: e.target.checked, levels: lv(f), amounts: am(f), tieuDe: `${e.target.checked ? 'Bật' : 'Tắt'} quy trình — ${f.label}` })} />
                <span style={{ fontWeight: 600 }}>{f.label}</span>
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'stretch' }}>
                <Buoc nhan="Lập, trình duyệt" />
                {f.levels.map((l) => (
                  <span key={l.key} style={{ display: 'contents' }}>
                    <Mui />
                    <Buoc nhan={l.label} phu={<>{l.minAmount ? `khi phiếu từ ${tien(l.minAmount)}` : 'mọi phiếu'}{!khoa ? <> · <button type="button" onClick={() => setDoi({ f, on: f.on, levels: lv(f), amounts: am(f), tieuDe: `Hạn mức — ${l.label}`, sua: l.key })} style={{ background: 'none', border: 0, padding: 0, color: '#1a5fb4', cursor: 'pointer', fontSize: 12 }}>Sửa</button></> : null}</>} vai={<NguoiLienQuan k={l.permission} />} tat={!f.on || !l.on}>
                      <input type="checkbox" checked={l.on} disabled={!!khoa || !f.on || ban === f.type} title={l.on ? 'Tắt cấp này' : 'Bật cấp này'}
                        onChange={(e) => setDoi({ f, on: f.on, levels: { ...lv(f), [l.key]: e.target.checked }, amounts: am(f), tieuDe: `${e.target.checked ? 'Bật' : 'Tắt'} cấp — ${l.label}` })} />
                    </Buoc>
                  </span>
                ))}
                <Mui />
                <Buoc nhan={f.final.label} vai={<NguoiLienQuan k={f.final.permission} />} />
                {f.selfApprove === undefined ? null : (
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, cursor: khoa ? 'default' : 'pointer' }} title={khoa ?? t('phan-quyen:tu_duyet.goi_y')}>
                    <input type="checkbox" checked={f.selfApprove} disabled={!!khoa || ban === f.type}
                      onChange={(e) => setDoi({ f, on: f.on, levels: lv(f), amounts: am(f), selfApprove: e.target.checked, tieuDe: t(e.target.checked ? 'phan-quyen:tu_duyet.bat' : 'phan-quyen:tu_duyet.tat', { loai: f.label }) })} />
                    {t('phan-quyen:tu_duyet.nhan')}
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Hộp ghi một thay đổi: hạn mức (khi sửa) + lý do bắt buộc. */
function HopDoi({ doi, dang, loi, onDoi, onGhi, onHuy }: { doi: Doi; dang: boolean; loi: string | null; onDoi: (d: Doi) => void; onGhi: (reason: string) => void; onHuy: () => void }) {
  const [lyDo, setLyDo] = useState('');
  const cap = doi.sua ? doi.f.levels.find((l) => l.key === doi.sua) : undefined;
  const du = lyDo.trim().length >= 3;
  return (
    <Modal title={doi.tieuDe} onClose={onHuy} footer={<>
      <button type="button" className="btn btn-primary" disabled={!du || dang} title={du ? undefined : 'Ghi lý do (ít nhất 3 ký tự)'} onClick={() => onGhi(lyDo.trim())}>{dang ? 'Đang ghi…' : 'Ghi'}</button>
      <button type="button" className="btn" onClick={onHuy}>Huỷ</button>
    </>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 10 }}>
        {loi ? <ErrorBox error={loi} /> : null}
        {cap ? (
          <label style={{ display: 'grid', gap: 4 }}>
            <span>Áp khi phiếu từ (đồng) <span className="muted">· 0 = mọi phiếu{cap.defaultMinAmount ? ` · khởi tạo ${tien(cap.defaultMinAmount)}` : ''}</span></span>
            <input className="input" type="number" min={0} step={1000000} value={doi.amounts[cap.key] ?? 0}
              onChange={(e) => onDoi({ ...doi, amounts: { ...doi.amounts, [cap.key]: Math.max(0, Number.parseInt(e.target.value, 10) || 0) } })} />
            <span className="muted" style={{ fontSize: 12 }}>{(doi.amounts[cap.key] ?? 0) ? `= ${tien(doi.amounts[cap.key]!)}` : 'Mọi phiếu đều qua cấp này'}</span>
          </label>
        ) : null}
        <label style={{ display: 'grid', gap: 4 }}>
          <span>Lý do thay đổi (*)</span>
          <textarea className="input" rows={2} value={lyDo} autoFocus onChange={(e) => setLyDo(e.target.value)} placeholder="Vd: Giám đốc yêu cầu duyệt đơn từ 200 triệu" />
        </label>
      </div>
    </Modal>
  );
}
