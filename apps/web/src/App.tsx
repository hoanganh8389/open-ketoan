/**
 * Gốc ứng dụng: các provider (dữ liệu, đăng nhập) và bảng định tuyến.
 * Thêm màn hình mới: tạo trang trong src/features/<nhom>/, thêm Route ở pages.tsx và mục menu ở layout/menu.ts.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MA_MAT_KET_NOI } from '@ketoan/contracts';
import { AuthProvider, useAuth } from './lib/auth';
import { ApiError } from './lib/api';
import { AppLayout } from './layout/AppLayout';
import { Loading } from './components/ui';
import { LoginPage } from './features/auth/LoginPage';
// [2026-12-14 09:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: I18nProvider của lõi ở gốc web, ngôn ngữ khoá vi
import { I18nProvider } from '@bizcity/web-shell/i18n';
// [2026-12-14 11:48 PM Võ Hoàng] PHASE-047 S047-30 — CSS của LineGrid / ScopeSelector / hộp thoại lõi và DialogHost gắn một lần ở gốc, trong I18nProvider (chữ của lõi) (đóng góp)
import { KhungLoiGoc } from '@/components/khung';
// [2026-12-19 11:30 PM Võ Hoàng] PHASE-047 — I18N đợt 1: ngôn ngữ đã chọn trên máy (VFER-015); phần màn bọc GocNgonNgu — số theo ngôn ngữ, đổi không tải lại trang (đóng góp)
import { lazy, Suspense, useState } from 'react';
import { boChu } from './i18n/chu';
import { GocNgonNgu, ngonNguDaChon } from './i18n/ngonNgu';
// [2026-12-23 10:20 AM Võ Hoàng] H2 — H2-1 + H2-2: phiên làm việc của lõi; đổi người / chi nhánh / ghế thì huỷ yêu cầu cũ và xoá bộ nhớ đệm (cờ tắt VITE_TAT_PHIEN_LAM_VIEC) (đóng góp)
import { GanPhienLamViec } from './lib/gan-phien-lam-viec';
// [2026-12-23 10:55 PM Võ Hoàng] H2 — ví dụ phiên làm việc cho lane 3 / lane 4: chỉ bản dev và khi bật khoá máy `ketoan.vi-du-phien`; tải lười, bản sản xuất không có (đóng góp)
import { lazy, Suspense } from 'react';
import { viDuPhienBat } from './features/vi-du-phien/bat';
const ViDuPhienDev = lazy(() => import('./features/vi-du-phien/ViDuPhienDev'));

// [2026-12-24 11:20 AM kiennt] NT-HT-007 — GĐ1: app cửa hàng trên điện thoại /m (khung riêng, nạp khi mở /m — bản máy tính không nạp thêm) (đóng góp)
const DiDongApp = lazy(() => import('./features/di-dong/DiDongApp').then((m) => ({ default: m.DiDongApp })));
// [2026-12-24 11:37 AM kiennt] NT-HT-007 — GĐ3: điện thoại mở trang chủ / đăng nhập ⇒ sang /m (trừ khi đã chọn Bản máy tính); tệp luật nhỏ, không nạp khung /m (đóng góp)
import { dichChuyenNay } from './features/di-dong/tuChuyen';

// [2026-11-22 02:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B4 (S038-9): mất kết nối máy chủ thì không thử lại từng màn (lib/ketNoi.ts thử một chỗ, nối lại thì tải lại cả)
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: (lan, err) => lan < 1 && !(err instanceof ApiError && err.code === MA_MAT_KET_NOI), refetchOnWindowFocus: false } },
});

function Protected() {
  const { user, loading } = useAuth();
  const dich = dichChuyenNay(useLocation().pathname);
  if (dich) return <Navigate to={dich} replace />;
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/dang-nhap" replace />;
  return <AppLayout />;
}

/** Đăng nhập bản máy tính; điện thoại (chưa chọn Bản máy tính) sang đăng nhập của /m. */
function DangNhapGoc() {
  const dich = dichChuyenNay(useLocation().pathname);
  return dich ? <Navigate to={dich} replace /> : <LoginPage />;
}

export function App() {
  const [boChuDau] = useState(() => boChu(ngonNguDaChon()));
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider initial={boChuDau}>
        <KhungLoiGoc />
        <GanPhienLamViec client={queryClient} />
        <AuthProvider>
          <GocNgonNgu>
            <BrowserRouter>
              <Routes>
                <Route path="/dang-nhap" element={<DangNhapGoc />} />
                <Route path="/m/*" element={<Suspense fallback={<Loading />}><DiDongApp /></Suspense>} />
                <Route path="/*" element={<Protected />} />
              </Routes>
              {viDuPhienBat() && <Suspense fallback={null}><ViDuPhienDev /></Suspense>}
            </BrowserRouter>
          </GocNgonNgu>
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
