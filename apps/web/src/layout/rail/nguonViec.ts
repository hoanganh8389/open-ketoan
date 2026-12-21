// [2026-12-21 08:10 PM kiennt] BL-01 — trạng thái từng nguồn việc (FR34, UAT34): hết việc, thiếu quyền, lỗi, thiếu dữ liệu là bốn câu khác nhau (đóng góp)
/**
 * NGUỒN VIỆC của thanh "Nghiệp vụ cần xử lý" (M04). Mỗi nguồn ở một trạng thái: đang tải, đã đọc, không được cấp quyền (403 hoặc không
 * được gọi vì thiếu quyền), lỗi (5xx, mất mạng), chưa nhận đủ dữ liệu (ca bán: còn cửa hàng chưa gửi), vắng mặt (404: máy chủ không có
 * nguồn này, vd chưa cài POS — không tính). Danh sách trống chỉ là "hết việc" khi mọi nguồn có mặt đều đã đọc và đủ dữ liệu.
 * Hàm thuần, không gọi API — useViec.ts gọi, ViecPanel.tsx vẽ.
 */

export type NguonState = 'loading' | 'ok' | 'denied' | 'error' | 'missing' | 'absent';
export interface NguonViec { key: string; label: string; state: NguonState; /** Nói rõ thiếu gì (ca bán: cửa hàng chưa gửi, lần gửi cuối). */ detail?: string }

/** Các nguồn việc của thanh việc, theo thứ tự hiện. */
export const NGUON_GOC: readonly { key: string; label: string }[] = [
  { key: 'hang-viec', label: 'Hàng việc chứng từ' },
  { key: 'mua', label: 'Mua hàng' },
  { key: 'cong-no', label: 'Công nợ' },
  { key: 'ca-ban', label: 'Ca bán' },
];

export const NHAN: Record<Exclude<NguonState, 'absent'>, { label: string; tone: string }> = {
  loading: { label: 'Đang đọc', tone: 'info' },
  ok: { label: 'Đã đọc', tone: 'ok' },
  denied: { label: 'Không được cấp quyền', tone: 'gray' },
  error: { label: 'Lỗi', tone: 'bad' },
  missing: { label: 'Chưa nhận đủ dữ liệu', tone: 'warn' },
};

/** Cột "Nghĩa là" của bảng nguồn. */
export function nghiaLa(n: NguonViec): string {
  switch (n.state) {
    case 'ok': return 'Số đếm là đủ';
    case 'denied': return 'Không hiện số 0. Cần quyền thì hỏi kế toán trưởng';
    case 'error': return 'Không đọc được, bấm làm mới để thử lại. Số đếm của nguồn này chưa có';
    case 'missing': return n.detail ?? 'Chưa nhận đủ dữ liệu';
    case 'loading': return 'Đang đọc';
    default: return '';
  }
}

/** Trạng thái một nguồn từ kết quả truy vấn. Không được gọi (thiếu quyền) = không được cấp quyền, không phải hết việc. */
export function trangThaiNguon(q: { enabled: boolean; isLoading: boolean; error: unknown }): NguonState {
  if (!q.enabled) return 'denied';
  if (q.error) {
    const status = (q.error as { status?: number }).status;
    return status === 403 || status === 401 ? 'denied' : status === 404 ? 'absent' : 'error';
  }
  return q.isLoading ? 'loading' : 'ok';
}

/** Mọi nguồn "Không được cấp quyền" — người chưa có phân công hiệu lực. */
export const nguonKhongQuyen = (): NguonViec[] => NGUON_GOC.map((n) => ({ ...n, state: 'denied' }));

/** Phần trả về của GET /api/v1/m/pos/data-completeness (BL-08) mà nguồn ca bán cần. */
export interface DoDuCaBan {
  date: string; expected: number; sent: number; missingCount: number; missing: { code: string; name: string }[];
  stores: { code: string; name: string; status: 'sent' | 'missing'; lastReceivedAt: string | null }[];
}

/** Giờ Việt Nam dd/MM HH:mm của một mốc ISO. */
const gioVn = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)} ${d.slice(11, 16)}`;
};
const ngay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Nguồn ca bán: còn cửa hàng chưa gửi ca đã chốt ngày D thì "Chưa nhận đủ dữ liệu", nêu từng nơi và lần gửi cuối. */
export function nguonCaBan(q: { enabled: boolean; isLoading: boolean; error: unknown; data?: DoDuCaBan | null }): NguonViec {
  const base = { key: 'ca-ban', label: 'Ca bán' };
  const state = trangThaiNguon(q);
  if (state !== 'ok' || !q.data) return { ...base, state: state === 'ok' ? 'loading' : state };
  const d = q.data;
  if (d.missingCount === 0) return { ...base, state: 'ok' };
  const gui = new Map(d.stores.map((s) => [s.code, s.lastReceivedAt]));
  const noi = d.missing.map((m) => { const t = gui.get(m.code); return `${m.name || m.code} (${t ? `gửi lần cuối ${gioVn(t)}` : 'chưa gửi trong 30 ngày'})`; });
  return { ...base, state: 'missing', detail: `Ngày ${ngay(d.date)} thiếu ${noi.join(', ')}` };
}

/** Ngày hôm qua theo giờ Việt Nam (yyyy-mm-dd): ca hôm nay còn mở là chuyện thường, nên nguồn ca bán xét ngày hôm qua. */
export const homQuaVn = (now = new Date()) => new Date(now.getTime() + 7 * 3600_000 - 86_400_000).toISOString().slice(0, 10);

export type Trong = { kind: 'loading' | 'empty' | 'denied' | 'partial'; title: string; desc?: string };

/** Câu khi danh sách việc trống — ba câu khác nhau: hết việc, chưa được cấp quyền, chưa đọc đủ nguồn (thiếu quyền / lỗi / thiếu dữ liệu). */
export function viecTrong({ coQuyen, nguon }: { coQuyen: boolean; nguon: NguonViec[] }): Trong {
  if (!coQuyen) return { kind: 'denied', title: 'Bạn chưa có phân công hiệu lực lúc này', desc: 'Đây là thiếu quyền, không phải hết việc. Cần quyền thì hỏi kế toán trưởng.' };
  const co = nguon.filter((n) => n.state !== 'absent');
  if (co.some((n) => n.state === 'loading')) return { kind: 'loading', title: 'Đang đọc các nguồn việc' };
  const dem = (s: NguonState) => co.filter((n) => n.state === s).length;
  const phan = [
    dem('denied') && `${dem('denied')} nguồn không được cấp quyền`,
    dem('error') && `${dem('error')} nguồn bị lỗi`,
    dem('missing') && `${dem('missing')} nguồn chưa nhận đủ dữ liệu`,
  ].filter(Boolean) as string[];
  if (!phan.length) return { kind: 'empty', title: 'Không có việc cần xử lý' };
  return { kind: 'partial', title: 'Chưa đọc được đủ nguồn việc', desc: `${phan.join(', ')} — xem bảng Nguồn việc đã đọc. Đây không phải hết việc.` };
}
