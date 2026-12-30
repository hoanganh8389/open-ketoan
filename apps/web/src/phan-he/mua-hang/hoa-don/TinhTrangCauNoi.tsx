// [2026-11-23 11:30 AM Nguyễn Văn Thủy] MH22 — dòng tình trạng cầu nối hoá đơn: máy nào, công ty nào, chạy lúc nào, lần tới, mất liên lạc (đóng góp)
// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — thành thẻ "Kết nối cơ quan thuế" (số hoá đơn đã về, hợp lệ, chưa lập, từng cầu nối) + hộp Lịch sử nhận hoá đơn theo ngày (đóng góp)
/**
 * KẾT NỐI CƠ QUAN THUẾ: cầu nối trên máy tải hoá đơn báo về sau mỗi lượt. Mỗi máy × công ty × kết nối một dòng.
 * Quá 1 ngày không báo (mà không tạm ngừng) thì đỏ: máy có thể đã tắt, hoá đơn mới không về.
 * Số "đã về / hợp lệ / chưa lập" đếm trên danh sách hoá đơn đang xem (theo kỳ đang chọn).
 */
import { useQuery } from '@tanstack/react-query';
import { MonitorSmartphone } from 'lucide-react';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { Modal } from '@/components/ui';
import { vnd } from '../du-lieu';
import { dmy } from '../chung';
import type { InvoiceRow } from './api';
import { BangNho } from '@/components/khung';

interface BridgeState {
  machine: string; companyTaxCode: string; companyName: string; connection: string; status: 'running' | 'paused'; pausedBy: string; message: string;
  lastRunAt: string; nextRunAt: string | null; intervalMinutes: number | null; keyName: string; ageHours: number; stale: boolean;
  counts: { saved?: number; duplicate?: number; errors?: number; pending?: number; notDownloaded?: number; onErp?: number };
}
// [2026-12-27 07:13 PM Võ Hoàng] PHASE-047 — VFER-017 lát 6: giờ chạy cầu nối một kiểu dd/mm/yyyy HH:mm giờ Việt Nam (`dateTime`, Q-I18N-2) (đóng góp)
const gio = (s: string | null) => (s ? dateTime(s) : '');
const PAUSED: Record<string, string> = { all: 'tạm dừng cả cầu nối', company: 'tạm ngừng công ty', connection: 'tạm ngừng kết nối' };
const khongDung = (r: InvoiceRow) => [4, 6].includes(Number(((r.data?.gdt ?? {}) as { tthai?: number }).tthai)) || r.status === 'cancelled';

function useCauNoi() {
  return useQuery({ queryKey: ['mua-hang', 'bridge-status'], refetchInterval: 60_000, retry: false, queryFn: async () => (await api.getQuiet<BridgeState[]>('/api/v1/purchase/invoices/bridge/status')).data });
}

function nhanCauNoi(b: BridgeState): [string, string] {
  // [2026-12-03 05:30 PM Nguyễn Văn Thủy] HD — #73 tab Test: câu báo ngắn "Lỗi không đồng bộ với cơ quan thuế"; máy, giờ chạy… rê chuột xem (đóng góp)
  return b.stale ? ['Lỗi không đồng bộ với cơ quan thuế', 'badge-bad'] : b.status === 'paused' ? ['Tạm ngừng', 'badge-gray'] : (b.counts.errors ?? 0) > 0 ? ['Có lỗi', 'badge-warn'] : ['Đang hoạt động', 'badge-ok'];
}
function chiTietCauNoi(b: BridgeState) {
  return [
    `Máy: ${b.machine}`, `Công ty trong tool: ${b.companyTaxCode} ${b.companyName}`, `Kết nối: ${b.connection}`, `Khoá API: ${b.keyName}`,
    `Lần chạy gần nhất: ${gio(b.lastRunAt)}${b.stale ? ` (${Math.floor(b.ageHours)} giờ trước — cầu nối trên máy tải hoá đơn không báo về, danh sách hoá đơn chưa cập nhật)` : ''}`,
    b.status === 'paused' ? `Đang ${PAUSED[b.pausedBy] ?? 'tạm ngừng'}` : b.nextRunAt ? `Lần chạy tới: ${gio(b.nextRunAt)}` : '',
    `Lượt gần nhất: nhập ${b.counts.saved ?? 0}, đã có ${b.counts.duplicate ?? 0}, lỗi ${b.counts.errors ?? 0}`,
    `Đã lên đây: ${b.counts.onErp ?? 0} · chờ gửi: ${b.counts.pending ?? 0} · tool chưa tải: ${b.counts.notDownloaded ?? 0}`,
    b.message,
  ].filter(Boolean).join('\n');
}

/** Thẻ đầu màn MH22: số hoá đơn trong kỳ + tình trạng từng cầu nối. */
export function TheKetNoiThue({ rows, onLichSu }: { rows: InvoiceRow[]; onLichSu: () => void }) {
  const q = useCauNoi();
  const ds = q.data ?? [];
  const dung = rows.filter((r) => !khongDung(r));
  const so = [
    { ten: 'Hoá đơn đầu vào trong kỳ', gt: rows.length },
    { ten: 'Hợp lệ', gt: dung.filter((r) => r.kiemTra === 'hop_le').length, mau: 'ok' },
    { ten: 'Chưa lập chứng từ', gt: dung.filter((r) => !r.daLap).length, mau: 'viec' },
    { ten: 'Tổng tiền thanh toán', gt: vnd(dung.reduce((s, r) => s + (Number(r.total) || 0), 0)) },
  ];
  return (
    <div className="hd-ket-noi">
      <div className="hd-kn-so">
        {so.map((x) => <div key={x.ten} className={`hd-kn-o${x.mau ? ` ${x.mau}` : ''}`}><b>{x.gt}</b><span>{x.ten}</span></div>)}
      </div>
      <div className="hd-kn-cau-noi">
        <div className="hd-kn-tieu-de"><MonitorSmartphone size={14} /> Kết nối cơ quan thuế
          <button type="button" className="hd-so-link" style={{ marginLeft: 'auto' }} onClick={onLichSu}>Lịch sử nhận hoá đơn</button>
        </div>
        {q.isLoading ? <span className="muted">Đang kiểm…</span>
          : q.isError ? <span className="muted">Không đọc được tình trạng cầu nối</span>
            : !ds.length ? <span className="muted" title="Tạo khoá ở HT02 Khoá API (chỉ tích Gửi chứng từ), dán vào cầu nối trên máy tải hoá đơn">Chưa có cầu nối nào báo về — hoá đơn chỉ vào bằng tay (Lấy hoá đơn)</span>
              : ds.map((b) => {
                const [nhan, mau] = nhanCauNoi(b);
                return (
                  <div key={`${b.machine}|${b.companyTaxCode}|${b.connection}`} className="hd-kn-dong" title={chiTietCauNoi(b)}>
                    <span className={`badge ${mau}`}>{nhan}</span>
                    <span className="hd-kn-ten">{b.companyName || b.companyTaxCode}</span>
                    <span className="muted">{b.stale ? `lần cuối ${gio(b.lastRunAt)}` : `chạy ${gio(b.lastRunAt)}${b.status === 'running' && b.nextRunAt ? ` · lần tới ${gio(b.nextRunAt)}` : ''}`}</span>
                  </div>
                );
              })}
      </div>
    </div>
  );
}

/** Lịch sử nhận hoá đơn theo ngày hoá đơn (trong kỳ đang chọn) + lượt gần nhất của từng cầu nối. */
export function LichSuNhanHoaDon({ rows, from, to, onClose }: { rows: InvoiceRow[]; from: string; to: string; onClose: () => void }) {
  const q = useCauNoi();
  const theoNgay = [...rows.reduce((m, r) => {
    const c = m.get(r.date) ?? { n: 0, hopLe: 0, khongHopLe: 0, daLap: 0, chuaLap: 0, khongDung: 0, tien: 0, tuDong: 0 };
    c.n += 1;
    if (khongDung(r)) c.khongDung += 1;
    else { if (r.kiemTra === 'khong_hop_le') c.khongHopLe += 1; else c.hopLe += 1; if (r.daLap) c.daLap += 1; else c.chuaLap += 1; c.tien += Number(r.total) || 0; }
    if (r.source === 'api') c.tuDong += 1;
    m.set(r.date, c); return m;
  }, new Map<string, { n: number; hopLe: number; khongHopLe: number; daLap: number; chuaLap: number; khongDung: number; tien: number; tuDong: number }>()).entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const tong = theoNgay.reduce((s, [, c]) => ({ n: s.n + c.n, hopLe: s.hopLe + c.hopLe, khongHopLe: s.khongHopLe + c.khongHopLe, daLap: s.daLap + c.daLap, chuaLap: s.chuaLap + c.chuaLap, khongDung: s.khongDung + c.khongDung, tien: s.tien + c.tien, tuDong: s.tuDong + c.tuDong }),
    { n: 0, hopLe: 0, khongHopLe: 0, daLap: 0, chuaLap: 0, khongDung: 0, tien: 0, tuDong: 0 });
  return (
    <Modal wide title={`Lịch sử nhận hoá đơn${from || to ? ` — ngày HĐ ${from ? dmy(from) : '…'} đến ${to ? dmy(to) : '…'}` : ''}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        {(q.data ?? []).length > 0 && <div className="hd-ls-cau-noi">
          {(q.data ?? []).map((b) => { const [nhan, mau] = nhanCauNoi(b); return (
            <div key={`${b.machine}|${b.companyTaxCode}|${b.connection}`} className="hd-kn-dong" title={chiTietCauNoi(b)}>
              <span className={`badge ${mau}`}>{nhan}</span><b>{b.companyName || b.companyTaxCode}</b>
              <span className="muted">máy {b.machine} · lượt {gio(b.lastRunAt)}: nhập {b.counts.saved ?? 0}, trùng {b.counts.duplicate ?? 0}, lỗi {b.counts.errors ?? 0} · chờ gửi {b.counts.pending ?? 0} · chưa tải được {b.counts.notDownloaded ?? 0}</span>
            </div>); })}
        </div>}
        <div className="hd-ls">
        {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={theoNgay} rowKey={([d]) => d} emptyText="Không có hoá đơn trong kỳ." footerLabel={false} columns={[
          { key: 'd', header: 'Ngày hoá đơn', value: ([d]) => d, render: ([d]) => dmy(d), footer: () => <b>Tổng</b> },
          { key: 'n', header: <span title="Số hoá đơn có trên phần mềm">Đã về (1)</span>, title: 'Đã về', className: 'num', value: ([, c]) => c.n, render: ([, c]) => <b>{c.n}</b>, footer: () => <b>{tong.n}</b> },
          { key: 'tuDong', header: <span title="Về tự động qua cầu nối cơ quan thuế">Qua cầu nối</span>, title: 'Qua cầu nối', className: 'num', value: ([, c]) => c.tuDong, render: ([, c]) => c.tuDong || '', footer: () => tong.tuDong },
          { key: 'hopLe', header: 'Hợp lệ', className: 'num', value: ([, c]) => c.hopLe, render: ([, c]) => c.hopLe || '', footer: () => tong.hopLe },
          { key: 'khongHopLe', header: 'Không hợp lệ', className: 'num', value: ([, c]) => c.khongHopLe, render: ([, c]) => <span className={c.khongHopLe ? 'mh-bad' : ''}>{c.khongHopLe || ''}</span>, footer: () => tong.khongHopLe },
          { key: 'daLap', header: 'Đã lập chứng từ', className: 'num', value: ([, c]) => c.daLap, render: ([, c]) => c.daLap || '', footer: () => tong.daLap },
          { key: 'chuaLap', header: 'Chưa lập', className: 'num', value: ([, c]) => c.chuaLap, render: ([, c]) => <span className={c.chuaLap ? 'hd-ls-viec' : ''}>{c.chuaLap || ''}</span>, footer: () => tong.chuaLap },
          { key: 'khongDung', header: <span title="Bị thay thế / bị huỷ: chỉ theo dõi">Bị thay thế / huỷ</span>, title: 'Bị thay thế / huỷ', className: 'num muted', value: ([, c]) => c.khongDung, render: ([, c]) => c.khongDung || '', footer: () => tong.khongDung },
          { key: 'tien', header: 'Tổng thanh toán', className: 'num', value: ([, c]) => c.tien, render: ([, c]) => vnd(c.tien), footer: () => <b>{vnd(tong.tien)}</b> },
        ]} />
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Số hoá đơn trên cổng thuế mà cầu nối chưa tải được theo từng ngày: cầu nối mới báo tổng ở lượt gần nhất (dòng trên), chưa báo theo ngày.</div>
      </div>
    </Modal>
  );
}
