// [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 — lát 2: khối Thẩm quyền duyệt xuất trên phiếu chuyển kho: giá trị ước tính, vì sao được / không từng bước,
//   người duyệt được, xem như người khác (quản trị); phiếu đã xuất: chữ ký xuất đúng thẩm quyền lúc ký và hôm nay (FR28, FR32)
/**
 * Đọc GET /api/v1/kho/transfers/:id/tham-quyen (BL-16 lát 1). Không quyết gì ở màn: máy chủ quyết khi bấm Duyệt xuất; khối này chỉ giải thích trước.
 * Thiết kế: docs/dac-ta-nghiep-vu/van-hanh-chuoi/bl-16-thiet-ke.md.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { dateTime, num } from '@/lib/format';

export interface BuocQuyen { ok: boolean; step: string; detail?: string }
export interface ThamQuyen {
  quyen: string; giaTri: number; dongChuaGia: number; skuChuaGia: string[];
  giaiThich: { duoc: boolean; lyDo: string; dieuKienTruot: { condition: string; need: unknown; have: unknown } | null; buoc: BuocQuyen[] };
  nguoiDuyetDuoc: { id: string; ten: string }[];
  chuKyXuat: {
    nguoi: string | null; luc: string | null; lucKy: 'dung' | 'khong-dung' | 'khong-ket-luan'; lucKyNhan: string;
    phanCong: { role: string; amountMax?: number | null; validTo?: string | null } | null; buoc: BuocQuyen[]; homNay: { conQuyen: boolean; lyDo: string } | null;
  } | null;
}
interface NguoiDung { id: string; fullName: string; email: string; isActive: boolean }

// [2026-12-27 07:13 PM Võ Hoàng] PHASE-047 — VFER-017 lát 6: tiền tròn đồng theo ngôn ngữ đang chọn (`num`), giờ một kiểu dd/mm/yyyy HH:mm giờ Việt Nam (`dateTime`, Q-I18N-2) (đóng góp)
/** Tiền tròn đồng kèm "đ", dấu nhóm nghìn theo ngôn ngữ đang chọn. */
export const vnd = (n: unknown) => `${num(Math.round(Number(n) || 0), 0)} đ`;
/** Thời điểm → dd/mm/yyyy HH:mm giờ Việt Nam ở mọi ngôn ngữ; trống → "". */
export const gio = (iso: string | null | undefined) => (iso ? dateTime(iso) : '');

/** Tên bước của bộ tính quyền, theo cách nói của người dùng (không hiện mã kỹ thuật). */
const TEN_BUOC: Record<string, string> = {
  catalog: 'Quyền duyệt xuất có trong danh mục quyền', delegation: 'Khoá API / trợ lý không nhận quyền rủi ro cao',
  assignments: 'Phân công còn hiệu lực chứa chi nhánh, kho xuất của phiếu', deny: 'Không có luật Cấm', allow: 'Có luật Cho quyền duyệt xuất',
  condition: 'Trong hạn mức duyệt', separation: 'Người lập, người sửa không tự duyệt',
};

/** Câu kết luận cho người hỏi. */
export function ketLuan(t: ThamQuyen): string {
  const g = t.giaiThich, f = g.dieuKienTruot;
  if (g.duoc) return 'Duyệt xuất được phiếu này.';
  if (g.lyDo === 'AUTHZ-CONDITION' && f?.condition === 'amount_max') return `Không duyệt được: phiếu khoảng ${vnd(t.giaTri)} vượt hạn mức duyệt ${vnd(f.need)}.`;
  if (g.lyDo === 'AUTHZ-NO-ASSIGNMENT') return 'Không duyệt được: không có phân công còn hiệu lực chứa chi nhánh, kho xuất của phiếu.';
  if (g.lyDo === 'AUTHZ-NO-ALLOW') return 'Không duyệt được: phân công chứa phiếu này không có quyền duyệt xuất.';
  if (g.lyDo === 'AUTHZ-DENIED-BY-RULE') return 'Không duyệt được: vai trò có luật Cấm duyệt xuất phiếu chuyển kho.';
  return 'Không duyệt được phiếu này.';
}

function Buoc({ ds }: { ds: BuocQuyen[] }) {
  return (
    <ol style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12.5 }}>
      {ds.map((b, i) => <li key={i} style={{ color: b.ok ? '#0f766e' : '#b91c1c' }}>{b.ok ? '✓' : '✗'} {TEN_BUOC[b.step] ?? b.step}</li>)}
    </ol>
  );
}

export function ThamQuyenXuat({ id, status }: { id: string; status: string }) {
  const [xemNhu, setXemNhu] = useState('');
  const [moBuoc, setMoBuoc] = useState(false);
  const nhap = status === 'draft';
  const tq = useQuery({
    queryKey: ['ck-tham-quyen', id, xemNhu || null],
    queryFn: () => api.getQuiet<ThamQuyen>(`/api/v1/kho/transfers/${id}/tham-quyen`, xemNhu ? { userId: xemNhu } : undefined).then((r) => r.data),
    retry: false,
  });
  // Danh sách người dùng chỉ quản trị đọc được (users:write): không đọc được thì không hiện ô "Xem như"
  const users = useQuery({ queryKey: ['ck-tham-quyen-users'], queryFn: () => api.getQuiet<NguoiDung[]>('/api/v1/users').then((r) => r.data), retry: false, enabled: nhap });
  const t = tq.data;
  if (!t) return null;
  const ck = t.chuKyXuat;
  return (
    <div className="ck-tham-quyen" role="status" style={{ border: '1px solid var(--line, #e2e8f0)', borderRadius: 6, padding: '8px 10px', margin: '6px 0', fontSize: 13 }}>
      {nhap ? (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <b>Thẩm quyền duyệt xuất</b>
            <span>Giá trị ước tính {vnd(t.giaTri)} <span className="muted">(giá vốn bình quân gần nhất)</span></span>
            {users.data?.length ? (
              <label style={{ marginLeft: 'auto' }} title="Thử quyền của một người khác trên phiếu này (quản trị)">Xem như{' '}
                <select className="input input-sm" value={xemNhu} onChange={(e) => setXemNhu(e.target.value)}>
                  <option value="">Tôi</option>
                  {users.data.filter((u) => u.isActive).map((u) => <option key={u.id} value={String(u.id)}>{u.fullName || u.email}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          {t.dongChuaGia > 0 && <div className="alert alert-warn" style={{ margin: '4px 0', fontSize: 12.5 }}>{t.dongChuaGia} dòng chưa có giá vốn ({t.skuChuaGia.join(', ')}) nên chưa tính vào giá trị: hạn mức chưa xét đủ.</div>}
          <div style={{ marginTop: 4, color: t.giaiThich.duoc ? '#0f766e' : '#b91c1c' }}>
            {ketLuan(t)}{' '}
            <button type="button" className="btn btn-xs" data-view-ok onClick={() => setMoBuoc((x) => !x)}>{moBuoc ? 'Ẩn từng bước' : 'Vì sao?'}</button>
          </div>
          {moBuoc && <Buoc ds={t.giaiThich.buoc} />}
          {!t.giaiThich.duoc && <div style={{ marginTop: 4 }}>{t.nguoiDuyetDuoc.length ? <>Người duyệt được phiếu này: <b>{t.nguoiDuyetDuoc.map((u) => u.ten).join(', ')}</b></> : 'Chưa có ai khác duyệt được phiếu này: nhờ quản trị giao phân công.'}</div>}
        </>
      ) : ck ? (
        <>
          <b>Thẩm quyền chữ ký xuất</b>
          <div style={{ marginTop: 4 }}>
            {ck.nguoi ?? 'Không rõ người duyệt'}{ck.luc ? <> · {gio(ck.luc)}</> : null} — lúc ký:{' '}
            <b style={{ color: ck.lucKy === 'dung' ? '#0f766e' : ck.lucKy === 'khong-dung' ? '#b91c1c' : '#a16207' }}>{ck.lucKyNhan}</b>
            {ck.homNay ? <> · hôm nay: <b style={{ color: ck.homNay.conQuyen ? '#0f766e' : '#64748b' }}>{ck.homNay.lyDo}</b></> : null}
          </div>
          {ck.lucKy === 'khong-ket-luan' && <div className="muted" style={{ fontSize: 12.5 }}>Phiếu duyệt trước khi phần mềm ghi bằng chứng thẩm quyền: không kết luận đúng hay sai.</div>}
          {ck.lucKy === 'dung' && ck.homNay && !ck.homNay.conQuyen && <div className="muted" style={{ fontSize: 12.5 }}>Chữ ký vẫn đúng: thẩm quyền xét tại lúc ký, người ký đã thôi phân công sau đó.</div>}
          {ck.phanCong?.amountMax != null && <div className="muted" style={{ fontSize: 12.5 }}>Phân công lúc ký có hạn mức duyệt {vnd(ck.phanCong.amountMax)}{ck.phanCong.validTo ? `, hiệu lực đến ${gio(ck.phanCong.validTo)}` : ''}.</div>}
          {ck.buoc.length > 0 && <><button type="button" className="btn btn-xs" data-view-ok onClick={() => setMoBuoc((x) => !x)}>{moBuoc ? 'Ẩn từng bước' : 'Các bước lúc ký'}</button>{moBuoc && <Buoc ds={ck.buoc} />}</>}
        </>
      ) : null}
    </div>
  );
}
