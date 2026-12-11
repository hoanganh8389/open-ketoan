-- [2026-12-11 12:00 PM Johnny Chu - Chu Hoàng Anh] NT-BH-111 — duyệt migration 0230 lý do tiền ship thu hộ máy bán (giao quyền: Võ Hoàng đóng dấu thay)
-- [2026-12-11 12:00 PM Võ Hoàng] NT-BH-111 — lý do phiếu kế toán tiền ship thu hộ máy bán cho đơn vị đang có; không đè lý do đơn vị đã khai (đóng góp)
-- =============================================================================
-- 0230 Lý do tiền ship thu hộ máy bán (docs/nghiem-thu/ban-hang/NT-BH-111-tien-ship-thu-ho.md).
--      Công tắc BH17 "Tiền ship thu hộ" bật: khách trả ship cùng đơn → module pos nộp
--        (1) phiếu thu tiền khách (customer_payment, lý do mặc định): Nợ 111 / 112 theo hình thức / Có 1311;
--        (2) phiếu kế toán (manual_journal) reasonCode = POS-SHIP-THU-HO: Nợ 1311 / Có 33888 — tiền giữ hộ bên ship.
--      Cộng lại Nợ 111 / 112 / Có 33888; không doanh thu, không lên hoá đơn; trả bên ship kế toán lập phiếu chi Nợ 33888.
--        POS-SHIP-THU-HO  loại journal  Nợ 1311 / Có 33888 (đơn vị không có 33888 chi tiết thì 3388)
--      Không đặt flags.default. Chỉ THÊM khi đơn vị chưa có mã (ON CONFLICT DO NOTHING) và có đủ hai tài khoản chi tiết đang dùng;
--      thiếu thì không thêm — phiếu kế toán tiền ship báo "chưa khai lý do" (không chặn bán), kế toán khai ở ACC41. Chạy lại vô hại.
-- =============================================================================

INSERT INTO posting_reasons (tenant_id, code, name, kind, debit_account, credit_account, flags, is_active)
SELECT t.id, 'POS-SHIP-THU-HO', 'Tiền ship thu hộ (máy bán POS)', 'journal', d.code, COALESCE(c1.code, c2.code), '{"module": "pos"}'::jsonb, true
  FROM tenants t
  JOIN accounts d ON d.tenant_id = t.id AND d.code = '1311' AND d.is_posting AND d.is_active
  LEFT JOIN accounts c1 ON c1.tenant_id = t.id AND c1.code = '33888' AND c1.is_posting AND c1.is_active
  LEFT JOIN accounts c2 ON c2.tenant_id = t.id AND c2.code = '3388' AND c2.is_posting AND c2.is_active
 WHERE COALESCE(c1.code, c2.code) IS NOT NULL
ON CONFLICT (tenant_id, code) DO NOTHING;
