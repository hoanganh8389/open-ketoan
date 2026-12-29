// [2026-12-23 10:20 AM Võ Hoàng] H2 — H2-1 + H2-2 (Workspace Core First): gắn phiên làm việc vào app — nghe chủ máy, chi nhánh đang làm, ghế đã chọn bằng sự kiện có sẵn (không sửa auth.tsx, workBranch.ts, ghe.ts) (đóng góp)
/**
 * Gắn phiên làm việc (`phien-lam-viec.ts`) vào app. Đặt một lần ở gốc (`App.tsx`), trong `QueryClientProvider`.
 * Nguồn ngữ cảnh đều là sự kiện app đã có: `theoDoiChuMay` (đăng nhập, đăng xuất, phiên hết hạn), `workBranch.subscribe`
 * (đổi chi nhánh đang làm), `useGheDaChon` (đổi ghế — `ghe.ts` chỉ báo qua hook nên thành phần này là một hook rỗng giao diện).
 */
import { useEffect, useRef } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { workspaceTransport } from '@bizcity/web-shell/workspace-model';
import { tokenStore } from './api';
import { chuMay, theoDoiChuMay } from './auth';
import { idGheDaChon, useGheDaChon } from './ghe';
import { taoPhienLamViec, type PhienLamViec } from './phien-lam-viec';
import { workBranch } from './workBranch';

/** Đường gửi của phiên lõi: gắn vé đăng nhập của app (WORKSPACE.md mục 4). */
const transport = workspaceTransport({}, { headers: (): Record<string, string> => { const ve = tokenStore.get(); return ve ? { authorization: `Bearer ${ve}` } : {}; } });

/** Gắn phiên làm việc; không vẽ gì. Cờ tắt ⇒ không làm gì (đường cũ). */
export function GanPhienLamViec({ client }: { client: QueryClient }): null {
  const ghe = useGheDaChon();
  const phien = useRef<PhienLamViec | null>(null);
  useEffect(() => {
    const p = taoPhienLamViec({
      transport,
      queryClient: client,
      nguon: { chu: chuMay, theoDoiChu: theoDoiChuMay, chiNhanh: () => workBranch.get(), theoDoiChiNhanh: (f) => workBranch.subscribe(f), ghe: idGheDaChon },
    });
    phien.current = p;
    return () => { p?.dung(); phien.current = null; };
  }, [client]);
  useEffect(() => { phien.current?.xet(); }, [ghe]);
  return null;
}
