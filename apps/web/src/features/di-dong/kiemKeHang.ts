// [2026-12-31 11:35 AM kiennt] NT-HT-007 — đọc nhiệm vụ đếm, giữ và gửi hàng đợi số đếm của app điện thoại (đóng góp)
/**
 * Dùng chung hàng đợi trên máy với màn KK03 (cùng khoá theo người × nhiệm vụ). Mỗi lần đếm có mã riêng, máy chủ chỉ ghi một lần dù
 * gửi lặp. Lần đếm đã gửi vẫn tính vào số trên màn cho tới khi tải lại xong, để số không nhảy lùi trong lúc chờ.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { M, dropSent, mergeQueue, readQueue, uid, writeQueue, type Person, type QueuedCount, type Returned, type TaskStatus } from '../../../../../modules/kiem-ke-ksnb/web/lib';
import { useCauLoi, useTenCn } from './KhungMan';
import { apDung, type DongDem } from './kiemKe';

export interface NhiemVuDem { code: string; branchCode: string; branchName: string; dueAt: string; status: TaskStatus; mode: 1 | 2; total: number; done: number; note: string; late: boolean; returned: Returned[] }
export interface HangNgoai { code: string; name: string; qty: number | null; note: string; photos: number; by: string; at: string }
export interface ChiTietDem {
  code: string; branchCode: string; mode: 1 | 2; status: TaskStatus; note: string; me: Person; lines: DongDem[];
  outside: HangNgoai[]; returned: Returned[];
}
interface KetQuaGhi { results: { clientId: string; sku: string; ok: boolean; error?: string }[] }
export interface TuChoi { sku: string; sl: string; loi: string }

export const thietBi = () => (/(iPhone|iPad|Android)/i.exec(navigator.userAgent)?.[1] ?? 'Trình duyệt');

export function useOnline(): boolean {
  const [co, setCo] = useState(() => navigator.onLine);
  useEffect(() => {
    const doi = () => setCo(navigator.onLine);
    window.addEventListener('online', doi); window.addEventListener('offline', doi);
    return () => { window.removeEventListener('online', doi); window.removeEventListener('offline', doi); };
  }, []);
  return co;
}

/** Nhiệm vụ người này đếm được ở chi nhánh đang làm: giao đích danh và giao chung cho cửa hàng, hạn sớm trước. */
export function useNhiemVuDem(bat = true) {
  const { cn } = useTenCn();
  const q = useQuery({ queryKey: ['dd-kk', cn, 'ds'], enabled: bat && !!cn, queryFn: () => api.get<{ items: NhiemVuDem[]; me: Person }>(`${M}/dem`, { branchCodes: cn }) });
  const ds = (q.data?.items ?? []).filter((x) => x.branchCode === cn);
  return { ...q, ds, noiKhac: (q.data?.items.length ?? 0) - ds.length };
}

// [2026-12-31 02:29 PM kiennt] NT-HT-007 — phiếu đã nộp, chỉ xem (đóng góp)
export interface PhieuDaNop { code: string; branchCode: string; status: TaskStatus; total: number; counted: number; submittedAt: string; submittedBy: string }
export interface ChiTietDaNop {
  code: string; status: TaskStatus; submittedAt: string; submittedBy: string; first: string[]; second: string[];
  lines: { sku: string; name: string; baseUnit: string; counted: number | null; notFound: boolean }[]; outside: HangNgoai[];
}
/** Phiếu đã nộp ở chi nhánh đang làm, mới trước. Khoá nằm dưới danh sách nhiệm vụ nên nộp xong là tải lại cả hai. */
export function useDaNop() {
  const { cn } = useTenCn();
  return useQuery({ queryKey: ['dd-kk', cn, 'ds', 'da-nop'], enabled: !!cn, queryFn: () => api.get<{ items: PhieuDaNop[]; days: number }>(`${M}/dem-da-nop`, { branchCodes: cn }) });
}
export function useChiTietDaNop(ma: string) {
  const { cn } = useTenCn();
  return useQuery({ queryKey: ['dd-kk', cn, 'da-nop', ma], enabled: !!cn && !!ma, queryFn: () => api.get<ChiTietDaNop>(`${M}/dem-da-nop/${encodeURIComponent(ma)}`, { branchCode: cn }) });
}

export type LanDem = Pick<QueuedCount, 'sku' | 'how' | 'outer' | 'loose' | 'photos' | 'note'>;

export function useNhiemVu(ma: string) {
  const { cn } = useTenCn();
  const qc = useQueryClient();
  const cauLoi = useCauLoi();
  const online = useOnline();
  const khoa = useMemo(() => ['dd-kk', cn, ma], [cn, ma]);
  const duong = `${M}/dem/${encodeURIComponent(ma)}`;
  const q = useQuery({ queryKey: khoa, enabled: !!cn && !!ma, queryFn: () => api.get<ChiTietDem>(duong, { branchCode: cn }) });
  const toi = q.data?.me;
  /** Chưa gửi. */
  const cho = useRef<QueuedCount[]>([]);
  /** Đã gửi, chưa tải lại số từ máy chủ. */
  const vuaGui = useRef<QueuedCount[]>([]);
  const [hien, setHien] = useState<{ tinh: QueuedCount[]; cho: QueuedCount[] }>({ tinh: [], cho: [] });
  const [dayBoNho, setDayBoNho] = useState(false);
  const [loiGui, setLoiGui] = useState('');
  const [tuChoi, setTuChoi] = useState<TuChoi[]>([]);
  const [dangGui, setDangGui] = useState(false);
  const chay = useRef<Promise<void> | null>(null);
  const ve = useCallback(() => setHien({ tinh: [...vuaGui.current, ...cho.current], cho: cho.current }), []);
  const dong = useRef<DongDem[]>([]);
  dong.current = q.data?.lines ?? [];

  const gui = useCallback(async () => {
    if (!toi) return;
    while (chay.current) await chay.current;
    const lay = () => mergeQueue(readQueue(toi.id, ma), cho.current).slice(0, 100);
    if (!lay().length || !navigator.onLine) return;
    const viec = (async () => {
      setDangGui(true);
      const hong: TuChoi[] = [];
      try {
        for (let items = lay(); items.length; items = lay()) {
          const r = await api.post<KetQuaGhi>(`${duong}/ghi`, { items });
          for (const x of r.results.filter((y) => !y.ok)) {
            const it = items.find((y) => y.clientId === x.clientId);
            const l = dong.current.find((y) => y.sku === x.sku);
            hong.push({ sku: x.sku, sl: it ? `${it.outer * (l?.outerRatio || 1) + it.loose} ${l?.baseUnit ?? ''}`.trim() : '', loi: x.error ?? '' });
          }
          const nhan = new Set(r.results.filter((y) => y.ok).map((y) => y.clientId));
          vuaGui.current = [...vuaGui.current, ...items.filter((y) => nhan.has(y.clientId))];
          cho.current = dropSent(mergeQueue(readQueue(toi.id, ma), cho.current), items);
          setDayBoNho(!writeQueue(toi.id, ma, cho.current));
          ve();
        }
        setLoiGui('');
      } catch (e) {
        // Lỗi mạng hay lỗi nghiệp vụ đều giữ hàng đợi để gửi lại.
        if (navigator.onLine) setLoiGui(cauLoi(e));
      }
      if (hong.length) setTuChoi((x) => [...x, ...hong]);
      if (vuaGui.current.length || hong.length) {
        const daGui = vuaGui.current;
        try {
          const moi = await api.get<ChiTietDem>(duong, { branchCode: cn });
          qc.setQueryData(khoa, moi);
          vuaGui.current = vuaGui.current.filter((x) => !daGui.includes(x));
          ve();
        } catch { /* nuot-loi: chưa tải lại được thì màn vẫn hiện đúng nhờ phần vừa gửi; lần tải sau thay thế */ }
        void qc.invalidateQueries({ queryKey: ['dd-kk', cn, 'ds'] });
      }
    })();
    chay.current = viec;
    try { await viec; } finally { chay.current = null; setDangGui(false); }
  // cauLoi dựng lại mỗi lần vẽ, chỉ dùng để đổi lỗi thành chữ
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toi?.id, ma, duong, cn, qc, khoa, ve]);

  // Mở nhiệm vụ hoặc có mạng lại: lấy phần còn trên máy rồi gửi.
  useEffect(() => {
    if (!toi) return;
    cho.current = mergeQueue(readQueue(toi.id, ma), cho.current);
    ve();
    void gui();
    const co = () => void gui();
    window.addEventListener('online', co);
    return () => window.removeEventListener('online', co);
  }, [toi?.id, ma, gui, ve]); // eslint-disable-line react-hooks/exhaustive-deps

  const ghi = (x: LanDem) => {
    if (!toi) return;
    cho.current = [...mergeQueue(readQueue(toi.id, ma), cho.current), { ...x, clientId: uid(), at: new Date().toISOString(), device: thietBi() }];
    setDayBoNho(!writeQueue(toi.id, ma, cho.current));
    ve();
    void gui();
  };
  const lines = useMemo(() => apDung(q.data?.lines ?? [], hien.tinh, toi?.name ?? ''), [q.data, hien.tinh, toi?.name]);
  return {
    q, t: q.data, lines, cho: hien.cho, online, dangGui, dayBoNho, loiGui, tuChoi, boTuChoi: () => setTuChoi([]), ghi, gui, duong,
    taiLai: () => qc.invalidateQueries({ queryKey: ['dd-kk', cn] }),
    /** Sau khi nộp: chỉ tải lại danh sách — nhiệm vụ đã nộp không mở lại được nữa. */
    taiDanhSach: () => qc.invalidateQueries({ queryKey: ['dd-kk', cn, 'ds'] }),
  };
}
export type NhiemVu = ReturnType<typeof useNhiemVu>;
